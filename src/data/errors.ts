/**
 * Persistence errors shared by every repository adapter. The HTTP adapter will
 * map status codes onto the same codes, so the UI handles one vocabulary.
 */
export type PersistErrorCode =
  // Browser storage
  | "quota" // storage full (localStorage / IndexedDB) or 413
  | "storage-unavailable" // browser storage disabled or blocked (private mode, policy)
  | "corrupt" // stored data cannot be read; nothing was overwritten
  // Server and connection
  | "network" // the request never got a response (offline, DNS, connection refused)
  | "server-unavailable" // the server or its proxy is down or overloaded: 502/503/504/429, non-JSON 5xx
  | "server-error" // the server answered with an unexpected error (JSON 5xx, unknown status)
  | "auth-expired" // the login session is no longer valid (401, or 403 "unauthorized")
  | "forbidden" // signed in, but not allowed (403)
  | "invalid" // the server refused the data as invalid (400); retrying cannot help
  | "conflict" // a record with this id exists with different content (409); retrying cannot help
  | "unknown";

/** Worth retrying later: the record itself is fine, the connection or session is not. */
export function isTransient(e: unknown): boolean {
  return isPersistError(e) && ["network", "server-unavailable", "server-error", "auth-expired"].includes(e.code);
}

/** The server looked at the record and refused it; retrying the same record cannot succeed. */
export function isPermanent(e: unknown): boolean {
  return isPersistError(e) && ["invalid", "conflict", "forbidden", "quota"].includes(e.code);
}

export class PersistError extends Error {
  readonly code: PersistErrorCode;
  /** Storage key involved, for corrupt data. */
  readonly key?: string;
  readonly cause?: unknown;
  /** HTTP status, when the error came from the API. */
  readonly status?: number;
  /** Per-field messages from a 400 response. */
  readonly fields?: Record<string, unknown>;

  /** True when a write failed and could not be kept on this device either: nothing was stored anywhere. */
  readonly notQueued?: boolean;

  constructor(
    code: PersistErrorCode,
    message: string,
    opts: { key?: string; cause?: unknown; status?: number; fields?: Record<string, unknown>; notQueued?: boolean } = {},
  ) {
    super(message);
    this.name = "PersistError";
    this.code = code;
    this.key = opts.key;
    this.cause = opts.cause;
    this.status = opts.status;
    this.fields = opts.fields;
    this.notQueued = opts.notQueued;
  }
}

export function isPersistError(e: unknown): e is PersistError {
  return e instanceof PersistError;
}

/** Maps browser storage exceptions to a PersistError. */
export function fromStorageException(e: unknown): PersistError {
  if (isPersistError(e)) return e;
  const name = (e as { name?: string })?.name ?? "";
  const code = (e as { code?: number })?.code;
  if (name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" || code === 22 || code === 1014) {
    return new PersistError("quota", "Storage quota exceeded", { cause: e });
  }
  if (name === "SecurityError" || name === "InvalidStateError") {
    return new PersistError("storage-unavailable", "Storage is not available", { cause: e });
  }
  return new PersistError("unknown", (e as Error)?.message ?? "Unknown storage error", { cause: e });
}

/**
 * Outcome of one write, as the UI must present it:
 * - "saved": stored where it belongs (this browser for guests, the server when signed in) and confirmed;
 * - "queued": kept durably on this device and waiting to be sent to the account; never shown as synced;
 * - ok: false: not stored anywhere; the caller keeps the user's input for a retry or export.
 */
export type WriteResult =
  | { ok: true; status: "saved" | "queued"; validation?: import("@/domain/types").ResultValidation }
  | { ok: false; error: PersistError };

/** What a repository write may report back. Plain adapters return nothing (= saved). */
export interface WriteReceipt {
  queued: boolean;
  /** For exercise results confirmed by the server: its scoring check. */
  validation?: import("@/domain/types").ResultValidation;
}
