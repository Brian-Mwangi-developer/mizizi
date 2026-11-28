import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { log } from "./lib/log.js";

/** A small router on node:http. Each feature (SMS today) registers its own routes. */

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Ctx = { req: IncomingMessage; url: URL; body: () => Promise<Record<string, unknown>>; authorised: () => boolean };
export type Handler = (ctx: Ctx) => Promise<{ status?: number; json: unknown }>;
export type Route = { method: "GET" | "POST"; path: string | RegExp; auth?: boolean; handler: Handler };

async function readBody(req: IncomingMessage, limit = 32_768): Promise<Record<string, unknown>> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > limit) throw new HttpError(413, "Body too large");
    chunks.push(c as Buffer);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if ((req.headers["content-type"] ?? "").includes("application/json")) {
    try {
      return raw ? JSON.parse(raw) : {};
    } catch {
      throw new HttpError(400, "Invalid JSON");
    }
  }
  // Africa's Talking callbacks are form-encoded.
  return Object.fromEntries(new URLSearchParams(raw));
}

export function createHttp(routes: Route[], token: string) {
  const check = (req: IncomingMessage, url: URL) => {
    // Header for API calls; ?token= for callback URLs configured in the Africa's Talking dashboard.
    const given = (req.headers.authorization ?? "").replace(/^Bearer\s+/i, "") || url.searchParams.get("token") || "";
    const a = Buffer.from(given);
    const b = Buffer.from(token);
    return a.length === b.length && timingSafeEqual(a, b);
  };

  const send = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };

  return createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const route = routes.find((r) => r.method === req.method && (typeof r.path === "string" ? r.path === url.pathname : r.path.test(url.pathname)));
    if (!route) return send(res, 404, { error: "Not found" });
    const authorised = () => check(req, url);
    if (route.auth && !authorised()) return send(res, 401, { error: "Unauthorised" });
    try {
      const out = await route.handler({ req, url, body: () => readBody(req), authorised });
      send(res, out.status ?? 200, out.json);
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      log("http.error", { path: url.pathname, error: (e as Error).message });
      send(res, 500, { error: "Internal error" });
    }
  });
}
