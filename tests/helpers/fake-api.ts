/** Scriptable stand-in for the Django API: route handlers receive the parsed request. */
export interface FakeRequest {
  method: string;
  path: string; // without the /api/v1/ prefix
  headers: Record<string, string>;
  body: unknown;
  credentials?: RequestCredentials;
}

export type Handler = (req: FakeRequest) => { status: number; body?: unknown; raw?: string } | Promise<{ status: number; body?: unknown; raw?: string }>;

export function fakeApi(routes: Record<string, Handler>) {
  const calls: FakeRequest[] = [];
  const doc = { cookie: "" };
  const fetch = (async (url: string, init: RequestInit = {}) => {
    const path = url.replace(/^\/api\/v1\//, "");
    const method = init.method ?? "GET";
    const req: FakeRequest = {
      method,
      path,
      headers: (init.headers ?? {}) as Record<string, string>,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
      credentials: init.credentials,
    };
    calls.push(req);
    const handler = routes[`${method} ${path}`] ?? routes[`* ${path}`];
    if (path === "auth/csrf/" && !handler) {
      doc.cookie = "csrftoken=tok1";
      return new Response(JSON.stringify({ csrfToken: "tok1" }), { status: 200 });
    }
    if (!handler) return new Response(JSON.stringify({ error: { code: "not_found", message: "no route" } }), { status: 404 });
    const out = await handler(req);
    const text = out.raw ?? (out.body === undefined ? null : JSON.stringify(out.body));
    return new Response(out.status === 204 ? null : text, { status: out.status });
  }) as typeof globalThis.fetch;
  return { fetch, doc, calls };
}
