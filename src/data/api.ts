import { PersistError } from "./errors";

/**
 * Minimal client for the Django API (neurofocus-backend), served on the same
 * origin through the Next.js rewrite in next.config.ts. Authentication is the
 * HttpOnly `sessionid` cookie; nothing is ever stored in localStorage. Unsafe
 * methods carry Django's CSRF token from the (intentionally readable) cookie.
 */

export const API_BASE = "/api/v1";

type FetchLike = typeof fetch;

export interface ApiErrorBody {
  error?: { code?: string; message?: string; fields?: Record<string, unknown> };
}

function readCookie(doc: Pick<Document, "cookie"> | undefined, name: string) {
  const m = doc?.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Maps an HTTP status (and Django error code) onto the shared PersistError vocabulary. */
export function errorFromResponse(status: number, body: ApiErrorBody | null): PersistError {
  const e = body?.error;
  const message = e?.message ?? `HTTP ${status}`;
  const opts = { status, fields: e?.fields };
  if (status === 401 || status === 403) return new PersistError("unauthorized", message, opts);
  if (status === 409) return new PersistError("conflict", message, opts);
  if (status === 413) return new PersistError("quota", message, opts);
  if (status === 400) return new PersistError("invalid", message, opts);
  if (status === 404) return new PersistError("unknown", message, opts);
  if (status === 429 || status >= 500) return new PersistError("unavailable", message, opts);
  return new PersistError("unknown", message, opts);
}

export interface ApiClient {
  request<T>(method: string, path: string, body?: unknown): Promise<{ status: number; data: T }>;
  /** Ensures a CSRF cookie exists (GET auth/csrf/). */
  primeCsrf(): Promise<void>;
}

export function createApiClient(opts: { base?: string; fetch?: FetchLike; document?: Pick<Document, "cookie"> } = {}): ApiClient {
  const base = opts.base ?? API_BASE;
  const doFetch: FetchLike = opts.fetch ?? ((...a) => fetch(...a));
  const doc = () => opts.document ?? (typeof document === "undefined" ? undefined : document);

  async function raw(method: string, path: string, body?: unknown) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (method !== "GET" && method !== "HEAD") {
      const token = readCookie(doc(), "csrftoken");
      if (token) headers["X-CSRFToken"] = token;
    }
    let res: Response;
    try {
      res = await doFetch(`${base}/${path}`, {
        method,
        headers,
        credentials: "same-origin",
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (cause) {
      throw new PersistError("network", "Request failed before a response", { cause });
    }
    const text = res.status === 204 ? "" : await res.text();
    let data: unknown = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        // A proxy error page (e.g. backend down behind the Next.js rewrite).
        if (res.ok) throw new PersistError("unknown", "Response was not JSON", { status: res.status });
      }
    }
    return { res, data };
  }

  async function primeCsrf() {
    const { res, data } = await raw("GET", "auth/csrf/");
    if (!res.ok) throw errorFromResponse(res.status, data as ApiErrorBody);
  }

  return {
    primeCsrf,
    async request<T>(method: string, path: string, body?: unknown) {
      const unsafe = method !== "GET" && method !== "HEAD";
      if (unsafe && !readCookie(doc(), "csrftoken")) await primeCsrf();
      let { res, data } = await raw(method, path, body);
      // Token missing or rotated (e.g. after login in another tab): refresh once and retry.
      if (unsafe && res.status === 403 && (data as ApiErrorBody)?.error?.code === "csrf") {
        await primeCsrf();
        ({ res, data } = await raw(method, path, body));
      }
      if (!res.ok) throw errorFromResponse(res.status, data as ApiErrorBody);
      return { status: res.status, data: data as T };
    },
  };
}

export const api = createApiClient();
