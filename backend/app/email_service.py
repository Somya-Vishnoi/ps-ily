"""Resend email delivery & external audit head-hash anchoring service."""

from collections import deque
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from email.message import EmailMessage
import html
import logging
import smtplib
from threading import Lock
import uuid

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)
RESEND_ENDPOINT = "https://api.resend.com/emails"


@dataclass
class OutboxEmail:
    id: str
    vault_id: str
    kind: str
    recipient: str
    subject: str
    text_body: str
    html_body: str
    head_hash: str | None
    status: str  # sent_resend | captured_outbox | failed
    provider_id: str | None
    error: str | None
    sent_at: str


_outbox_lock = Lock()
_demo_outbox: deque[OutboxEmail] = deque(maxlen=200)


def get_vault_outbox(vault_id: uuid.UUID) -> list[dict]:
    vid = str(vault_id)
    with _outbox_lock:
        return [asdict(entry) for entry in _demo_outbox if entry.vault_id == vid]


def clear_demo_outbox(vault_id: uuid.UUID | None = None) -> None:
    with _outbox_lock:
        if vault_id is None:
            _demo_outbox.clear()
            return
        vid = str(vault_id)
        remaining = [entry for entry in _demo_outbox if entry.vault_id != vid]
        _demo_outbox.clear()
        _demo_outbox.extend(remaining)


def send_email(
    settings: Settings,
    *,
    vault_id: uuid.UUID,
    kind: str,
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
    head_hash: str | None = None,
) -> OutboxEmail | None:
    """Send an email via Resend when configured, or capture in demo outbox otherwise."""
    mode = settings.email_mode.lower()
    if mode == "disabled":
        return None

    has_smtp = bool(settings.smtp_host and settings.smtp_user and settings.smtp_password)
    use_smtp = mode == "smtp" or (mode == "auto" and has_smtp)
    use_resend = not use_smtp and (mode == "resend" or (mode == "auto" and bool(settings.resend_api_key)))
    now_iso = datetime.now(timezone.utc).isoformat()
    record_id = str(uuid.uuid4())

    if use_smtp:
        if not has_smtp:
            record = OutboxEmail(
                id=record_id,
                vault_id=str(vault_id),
                kind=kind,
                recipient=to_email,
                subject=subject,
                text_body=text_body,
                html_body=html_body,
                head_hash=head_hash,
                status="failed",
                provider_id=None,
                error="SMTP_HOST, SMTP_USER, or SMTP_PASSWORD is not configured",
                sent_at=now_iso,
            )
            if settings.is_demo_enabled:
                with _outbox_lock:
                    _demo_outbox.append(record)
            return record

        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = settings.smtp_from_email or f"P.S. ily <{settings.smtp_user}>"
            msg["To"] = to_email
            msg.set_content(text_body)
            msg.add_alternative(html_body, subtype="html")

            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as server:
                server.starttls()
                server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)

            record = OutboxEmail(
                id=record_id,
                vault_id=str(vault_id),
                kind=kind,
                recipient=to_email,
                subject=subject,
                text_body=text_body,
                html_body=html_body,
                head_hash=head_hash,
                status="sent_smtp",
                provider_id=None,
                error=None,
                sent_at=now_iso,
            )
        except Exception as exc:
            logger.warning("SMTP email delivery failed (%s): %s", kind, exc)
            record = OutboxEmail(
                id=record_id,
                vault_id=str(vault_id),
                kind=kind,
                recipient=to_email,
                subject=subject,
                text_body=text_body,
                html_body=html_body,
                head_hash=head_hash,
                status="failed",
                provider_id=None,
                error=str(exc),
                sent_at=now_iso,
            )
    elif use_resend:
        if not settings.resend_api_key:
            record = OutboxEmail(
                id=record_id,
                vault_id=str(vault_id),
                kind=kind,
                recipient=to_email,
                subject=subject,
                text_body=text_body,
                html_body=html_body,
                head_hash=head_hash,
                status="failed",
                provider_id=None,
                error="RESEND_API_KEY is not configured",
                sent_at=now_iso,
            )
            if settings.is_demo_enabled:
                with _outbox_lock:
                    _demo_outbox.append(record)
            return record

        try:
            response = httpx.post(
                RESEND_ENDPOINT,
                headers={
                    "Authorization": f"Bearer {settings.resend_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": settings.resend_from_email,
                    "to": [to_email],
                    "subject": subject,
                    "text": text_body,
                    "html": html_body,
                },
                timeout=10.0,
            )
            response.raise_for_status()
            data = response.json()
            record = OutboxEmail(
                id=record_id,
                vault_id=str(vault_id),
                kind=kind,
                recipient=to_email,
                subject=subject,
                text_body=text_body,
                html_body=html_body,
                head_hash=head_hash,
                status="sent_resend",
                provider_id=data.get("id"),
                error=None,
                sent_at=now_iso,
            )
        except Exception as exc:
            logger.warning("Resend email delivery failed (%s): %s", kind, exc)
            record = OutboxEmail(
                id=record_id,
                vault_id=str(vault_id),
                kind=kind,
                recipient=to_email,
                subject=subject,
                text_body=text_body,
                html_body=html_body,
                head_hash=head_hash,
                status="failed",
                provider_id=None,
                error=str(exc),
                sent_at=now_iso,
            )
    else:
        record = OutboxEmail(
            id=record_id,
            vault_id=str(vault_id),
            kind=kind,
            recipient=to_email,
            subject=subject,
            text_body=text_body,
            html_body=html_body,
            head_hash=head_hash,
            status="captured_outbox",
            provider_id=None,
            error=None,
            sent_at=now_iso,
        )

    if settings.is_demo_enabled:
        with _outbox_lock:
            _demo_outbox.append(record)

    return record


def send_audit_anchor_email(
    settings: Settings,
    *,
    vault_id: uuid.UUID,
    kind: str,
    owner_email: str,
    owner_name: str,
    vault_title: str,
    next_checkin_due_at: datetime,
    checkin_token: str,
    head_hash: str,
    headline: str,
) -> OutboxEmail | None:
    base = settings.app_base_url.rstrip("/")
    checkin_url = f"{base}/checkin?t={checkin_token}"
    due_str = next_checkin_due_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    short_hash = head_hash[:12]

    subject = f"[P.S. ily] {headline} — Audit Anchor {short_hash}"
    text_body = (
        f"Hello {owner_name},\n\n"
        f"{headline} for your vault \"{vault_title}\".\n"
        f"Next check-in due: {due_str}\n\n"
        f"External Audit Chain Anchor (SHA-256 head_hash):\n{head_hash}\n\n"
        f"Save this email as an external anchor to detect database history rewriting.\n\n"
        f"Bot-scanner-safe check-in link (requires explicit button click):\n{checkin_url}\n\n"
        f"Note: P.S. ily stores zero keys and zero plaintext; trust shifts to the open-source client code it serves. Not a legal will / not legally binding.\n"
    )
    html_body = (
        f"<div style=\"font-family:system-ui,-apple-system,sans-serif;max-width:580px;color:#1f2421;line-height:1.55\">"
        f"<h2 style=\"margin-bottom:8px\">{html.escape(headline)}</h2>"
        f"<p>Hello {html.escape(owner_name)},</p>"
        f"<p>This confirms an update to your vault <strong>{html.escape(vault_title)}</strong>. "
        f"Your next check-in is due on <strong>{html.escape(due_str)}</strong>.</p>"
        f"<div style=\"background:#faf8f4;border:1px solid #e6e1d6;border-radius:8px;padding:12px;margin:16px 0\">"
        f"<div style=\"font-size:12px;color:#6b726d;margin-bottom:4px\">External Audit Chain Anchor (SHA-256 head_hash)</div>"
        f"<code style=\"font-size:12px;word-break:break-all\">{html.escape(head_hash)}</code>"
        f"</div>"
        f"<p><a href=\"{html.escape(checkin_url)}\" style=\"display:inline-block;background:#2f5d50;color:#fff;"
        f"padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600\">Open Safe Check-in Page</a></p>"
        f"<p style=\"font-size:12px;color:#6b726d;margin-top:20px\">"
        f"Opening the check-in page alone will not reset your timer. "
        f"Not a legal will / not legally binding.</p></div>"
    )
    return send_email(
        settings,
        vault_id=vault_id,
        kind=kind,
        to_email=owner_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
        head_hash=head_hash,
    )


def send_grace_warning_email(
    settings: Settings,
    *,
    vault_id: uuid.UUID,
    owner_email: str,
    owner_name: str,
    vault_title: str,
    grace_ends_at: datetime,
    checkin_token: str,
    head_hash: str,
) -> OutboxEmail | None:
    base = settings.app_base_url.rstrip("/")
    checkin_url = f"{base}/checkin?t={checkin_token}"
    ends_str = grace_ends_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    subject = f"[P.S. ily] Action needed: Grace period started for \"{vault_title}\""
    text_body = (
        f"Hello {owner_name},\n\n"
        f"Your check-in for \"{vault_title}\" is overdue and the grace window is now active.\n"
        f"Grace window ends: {ends_str}\n"
        f"Audit Head Hash: {head_hash}\n\n"
        f"Confirm you are okay here:\n{checkin_url}\n"
    )
    html_body = (
        f"<div style=\"font-family:system-ui,-apple-system,sans-serif;max-width:580px;color:#1f2421\">"
        f"<h2>Check-in Overdue — Grace Period Active</h2>"
        f"<p>Hello {html.escape(owner_name)}, your check-in for <strong>{html.escape(vault_title)}</strong> is overdue. "
        f"Your grace window ends on <strong>{html.escape(ends_str)}</strong>.</p>"
        f"<p>Audit Head Hash: <code>{html.escape(head_hash)}</code></p>"
        f"<p><a href=\"{html.escape(checkin_url)}\" style=\"display:inline-block;background:#6d1f32;color:#fff;"
        f"padding:10px 16px;border-radius:999px;text-decoration:none;font-weight:600\">Check In &amp; Keep Letters Sealed</a></p></div>"
    )
    return send_email(
        settings,
        vault_id=vault_id,
        kind="grace_warning",
        to_email=owner_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
        head_hash=head_hash,
    )


def send_secondary_escalation_email(
    settings: Settings,
    *,
    vault_id: uuid.UUID,
    secondary_email: str,
    owner_name: str,
    vault_title: str,
    grace_ends_at: datetime,
) -> OutboxEmail | None:
    ends_str = grace_ends_at.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    subject = f"[P.S. ily] Please check on {owner_name}"
    text_body = (
        f"Hello,\n\n"
        f"{owner_name} listed you as a secondary escalation contact for their P.S. ily vault (\"{vault_title}\").\n"
        f"They missed a scheduled check-in. Please reach out to confirm they are safe before {ends_str}.\n\n"
        f"For security, this notice contains no check-in links or vault keys.\n"
    )
    html_body = (
        f"<div style=\"font-family:system-ui,-apple-system,sans-serif;max-width:580px;color:#1f2421\">"
        f"<h2>Escalation Notice</h2>"
        f"<p>{html.escape(owner_name)} listed you as a secondary contact for their P.S. ily vault "
        f"(<strong>{html.escape(vault_title)}</strong>).</p>"
        f"<p>They missed a check-in. Please reach out directly to verify they are well before "
        f"<strong>{html.escape(ends_str)}</strong>.</p>"
        f"<p style=\"font-size:12px;color:#6b726d\">For security, no check-in links or vault data are included.</p></div>"
    )
    return send_email(
        settings,
        vault_id=vault_id,
        kind="secondary_escalation",
        to_email=secondary_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
        head_hash=None,
    )


def send_trustee_trigger_email(
    settings: Settings,
    *,
    vault_id: uuid.UUID,
    trustee_email: str,
    trustee_name: str,
    owner_name: str,
    vault_title: str,
    unlock_token: str,
    threshold_m: int,
    total_shares_n: int,
) -> OutboxEmail | None:
    base = settings.app_base_url.rstrip("/")
    unlock_url = f"{base}/unlock/{unlock_token}"
    subject = f"[P.S. ily] Recovery portal ready for \"{vault_title}\""
    text_body = (
        f"Hello {trustee_name},\n\n"
        f"{owner_name}'s legacy vault (\"{vault_title}\") has triggered because check-ins stopped.\n"
        f"Any {threshold_m} of the {total_shares_n} trustees can combine their recovery keys at:\n{unlock_url}\n\n"
        f"Not a legal will / not legally binding.\n"
    )
    html_body = (
        f"<div style=\"font-family:system-ui,-apple-system,sans-serif;max-width:580px;color:#1f2421\">"
        f"<h2>Trustee Recovery Portal Ready</h2>"
        f"<p>Hello {html.escape(trustee_name)},</p>"
        f"<p>{html.escape(owner_name)}'s legacy vault (<strong>{html.escape(vault_title)}</strong>) has triggered. "
        f"Any <strong>{threshold_m} of the {total_shares_n}</strong> trustees can combine their recovery keys in the browser:</p>"
        f"<p><a href=\"{html.escape(unlock_url)}\" style=\"display:inline-block;background:#2f5d50;color:#fff;"
        f"padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600\">Open Trustee Recovery Portal</a></p>"
        f"<p style=\"font-size:12px;color:#6b726d\">Not a legal will / not legally binding.</p></div>"
    )
    return send_email(
        settings,
        vault_id=vault_id,
        kind="trustee_triggered",
        to_email=trustee_email,
        subject=subject,
        text_body=text_body,
        html_body=html_body,
        head_hash=None,
    )


def dispatch_tick_notifications(settings: Settings, notifications: list) -> None:
    """Send owner, secondary-contact, and trustee emails after switch state commits."""
    for note in notifications:
        if note.new_status == "GRACE" and note.grace_ends_at is not None:
            send_grace_warning_email(
                settings,
                vault_id=note.vault_id,
                owner_email=note.owner_email,
                owner_name=note.owner_name,
                vault_title=note.vault_title,
                grace_ends_at=note.grace_ends_at,
                checkin_token=note.checkin_token,
                head_hash=note.head_hash,
            )
            if note.secondary_contact_email:
                send_secondary_escalation_email(
                    settings,
                    vault_id=note.vault_id,
                    secondary_email=note.secondary_contact_email,
                    owner_name=note.owner_name,
                    vault_title=note.vault_title,
                    grace_ends_at=note.grace_ends_at,
                )
        elif note.new_status == "TRIGGERED":
            for t_name, t_email, t_token in note.trustees:
                send_trustee_trigger_email(
                    settings,
                    vault_id=note.vault_id,
                    trustee_email=t_email,
                    trustee_name=t_name,
                    owner_name=note.owner_name,
                    vault_title=note.vault_title,
                    unlock_token=t_token,
                    threshold_m=note.threshold_m,
                    total_shares_n=note.total_shares_n,
                )
