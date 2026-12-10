import type { Argon2Params } from "../crypto/envelope";
import type {
  AuditVerifyResult,
  CheckinConfirmResult,
  CheckinStatus,
  EncryptedVaultItem,
  ItemType,
  OutboxEmail,
  UnlockPayload,
  User,
  Vault,
} from "../types";

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof body.detail === "string") {
        detail = body.detail;
      } else if (Array.isArray(body.detail) && body.detail[0]?.msg) {
        detail = body.detail[0].msg;
      }
    } catch {
      // Ignore JSON parse errors on error payloads
    }
    throw new ApiError(res.status, detail);
  }

  return (await res.json()) as T;
}

export const api = {
  signup(data: { email: string; display_name: string; password: string }): Promise<User> {
    return request("/api/auth/signup", { method: "POST", body: JSON.stringify(data) });
  },

  login(data: { email: string; password: string }): Promise<User> {
    return request("/api/auth/login", { method: "POST", body: JSON.stringify(data) });
  },

  logout(): Promise<{ ok: boolean }> {
    return request("/api/auth/logout", { method: "POST" });
  },

  me(): Promise<User> {
    return request("/api/auth/me");
  },

  createVault(data: {
    title: string;
    checkin_interval_days: number;
    grace_period_days: number;
    threshold_m: number;
    total_shares_n: number;
    wrapped_dek: string;
    dek_salt: string;
    argon2_params: Argon2Params;
    secondary_contact_email?: string | null;
    trustees: Array<{ name: string; email: string; share_index: number }>;
  }): Promise<Vault> {
    return request("/api/vault", { method: "POST", body: JSON.stringify(data) });
  },

  getVault(): Promise<Vault> {
    return request("/api/vault");
  },

  createItem(data: {
    item_type: ItemType;
    encrypted_title: string;
    encrypted_payload: string;
    iv: string;
    content_sha256: string;
  }): Promise<EncryptedVaultItem> {
    return request("/api/vault/items", { method: "POST", body: JSON.stringify(data) });
  },

  updateItem(
    itemId: string,
    data: {
      item_type: ItemType;
      encrypted_title: string;
      encrypted_payload: string;
      iv: string;
      content_sha256: string;
    },
  ): Promise<EncryptedVaultItem> {
    return request(`/api/vault/items/${itemId}`, { method: "PUT", body: JSON.stringify(data) });
  },

  deleteItem(itemId: string): Promise<{ ok: boolean }> {
    return request(`/api/vault/items/${itemId}`, { method: "DELETE" });
  },

  pauseVault(): Promise<Vault> {
    return request("/api/vault/pause", { method: "POST" });
  },

  resumeVault(): Promise<Vault> {
    return request("/api/vault/resume", { method: "POST" });
  },

  simulateTick(steps = 1): Promise<Vault> {
    return request("/api/vault/simulate-tick", {
      method: "POST",
      body: JSON.stringify({ steps }),
    });
  },

  verifyAudit(): Promise<AuditVerifyResult> {
    return request("/api/vault/audit/verify");
  },

  getCheckinStatus(token: string): Promise<CheckinStatus> {
    return request(`/api/checkin/${encodeURIComponent(token)}`);
  },

  confirmCheckin(token: string): Promise<CheckinConfirmResult> {
    return request("/api/checkin/confirm", {
      method: "POST",
      body: JSON.stringify({ token }),
    });
  },

  getUnlockPayload(unlockToken: string): Promise<UnlockPayload> {
    return request(`/api/unlock/${encodeURIComponent(unlockToken)}`);
  },

  completeUnlock(unlockToken: string): Promise<{ ok: boolean; status: string }> {
    return request(`/api/unlock/${encodeURIComponent(unlockToken)}/complete`, {
      method: "POST",
    });
  },

  rotateVault(data: {
    expected_share_epoch: number;
    threshold_m: number;
    total_shares_n: number;
    wrapped_dek: string;
    dek_salt: string;
    argon2_params: Argon2Params;
    trustees: Array<{ name: string; email: string; share_index: number }>;
    items: Array<{
      id: string;
      item_type: ItemType;
      encrypted_title: string;
      encrypted_payload: string;
      iv: string;
      content_sha256: string;
    }>;
  }): Promise<Vault> {
    return request("/api/vault/rotate", {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  getOutbox(): Promise<OutboxEmail[]> {
    return request("/api/vault/outbox");
  },
};
