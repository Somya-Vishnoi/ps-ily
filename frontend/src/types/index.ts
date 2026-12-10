import type { Argon2Params } from "../crypto/envelope";

export type VaultStatus = "ACTIVE" | "GRACE" | "TRIGGERED" | "UNLOCKED" | "PAUSED";
export type ItemType = "letter" | "instruction";

export interface User {
  id: string;
  email: string;
  display_name: string;
  created_at: string;
}

export interface Trustee {
  id: string;
  name: string;
  email: string;
  share_index: number;
  share_epoch: number;
  unlock_token: string;
  notified_at: string | null;
}

export interface EncryptedVaultItem {
  id: string;
  vault_id: string;
  item_type: ItemType;
  encrypted_title: string;
  encrypted_payload: string;
  iv: string;
  content_sha256: string;
  created_at: string;
  updated_at: string;
}

export interface SwitchEvent {
  id: number;
  vault_id: string;
  event_type: string;
  payload_json: string;
  prev_hash: string;
  event_hash: string;
  created_at: string;
}

export interface Vault {
  id: string;
  user_id: string;
  title: string;
  status: VaultStatus;
  checkin_interval_days: number;
  grace_period_days: number;
  last_checkin_at: string;
  next_checkin_due_at: string;
  grace_ends_at: string | null;
  triggered_at: string | null;
  threshold_m: number;
  total_shares_n: number;
  share_epoch: number;
  wrapped_dek: string;
  dek_salt: string;
  argon2_params: Argon2Params;
  checkin_token: string;
  secondary_contact_email: string | null;
  created_at: string;
  trustees: Trustee[];
  items: EncryptedVaultItem[];
  switch_events: SwitchEvent[];
  head_hash: string | null;
  demo_mode_enabled: boolean;
}

export interface CheckinStatus {
  vault_title: string;
  status: VaultStatus;
  last_checkin_at: string;
  next_checkin_due_at: string;
  grace_ends_at: string | null;
  triggered_at: string | null;
  checkin_interval_days: number;
  grace_period_days: number;
  can_confirm: boolean;
}

export interface CheckinConfirmResult {
  ok: boolean;
  status: VaultStatus;
  last_checkin_at: string;
  next_checkin_due_at: string;
  head_event_hash: string;
}

export interface AuditVerifyResult {
  valid: boolean;
  event_count: number;
  head_hash: string | null;
  broken_at_event_id: number | null;
  reason: string | null;
  events: SwitchEvent[];
}

export interface UnlockPayload {
  vault_id: string;
  vault_title: string;
  status: VaultStatus;
  threshold_m: number;
  total_shares_n: number;
  share_epoch: number;
  triggered_at: string | null;
  trustee_name: string;
  trustee_share_index: number;
  items: EncryptedVaultItem[];
}

export interface OutboxEmail {
  id: string;
  vault_id: string;
  kind: string;
  recipient: string;
  subject: string;
  text_body: string;
  html_body: string;
  head_hash: string | null;
  status: string;
  provider_id: string | null;
  error: string | null;
  sent_at: string;
}
