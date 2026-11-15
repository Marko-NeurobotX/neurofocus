/**
 * Persistence errors shared by every repository adapter. The HTTP adapter will
 * map status codes onto the same codes, so the UI handles one vocabulary.
 */
export type PersistErrorCode =
  | "quota" // storage full (localStorage) / 413
  | "unavailable" // storage disabled or blocked (private mode, policy) / 503
  | "corrupt" // stored data cannot be read; nothing was overwritten
  | "conflict" // record changed elsewhere / 409
  | "network" // request failed before a response
  | "unauthorized" // 401 / 403
  | "invalid" // the server refused the data (400)
  | "unknown";

export class PersistError extends Error {
  readonly code: PersistErrorCode;
  /** Storage key involved, for corrupt data. */
  readonly key?: string;
  readonly cause?: unknown;
  /** HTTP status, when the error came from the API. */
  readonly status?: number;
  /** Per-field messages from a 400 response. */
  readonly fields?: Record<string, unknown>;

  constructor(code: PersistErrorCode, message: string, opts: { key?: string; cause?: unknown; status?: number; fields?: Record<string, unknown> } = {}) {
    super(message);
    this.name = "PersistError";
    this.code = code;
    this.key = opts.key;
    this.cause = opts.cause;
    this.status = opts.status;
    this.fields = opts.fields;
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
    return new PersistError("unavailable", "Storage is not available", { cause: e });
  }
  return new PersistError("unknown", (e as Error)?.message ?? "Unknown storage error", { cause: e });
}

export type WriteResult = { ok: true } | { ok: false; error: PersistError };
