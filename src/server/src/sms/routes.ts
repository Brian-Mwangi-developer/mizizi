import { HttpError, type Route } from "../http.js";
import { toE164 } from "../lib/phone.js";
import type { Outbox } from "./outbox.js";
import type { Sql } from "../db.js";

export function smsRoutes(sql: Sql, outbox: Outbox): Route[] {
  return [
    {
      // Queue a message through the same path the web app uses. Handy for a demo or a smoke test.
      method: "POST",
      path: "/sms/messages",
      auth: true,
      handler: async ({ body }) => {
        const b = await body();
        const to = toE164(String(b.to ?? ""));
        if (!to) throw new HttpError(400, "to must be a phone number, e.g. +254712345678 or 0712345678");
        const message = String(b.message ?? "").trim();
        if (!message || message.length > 918) throw new HttpError(400, "message is required, at most 918 characters (6 SMS parts)");
        const id = await outbox.enqueue(to, message);
        const hold = outbox.holdReason(to);
        return { status: 202, json: { id, status: "queued", willSend: !hold, hold } };
      },
    },
    {
      method: "GET",
      path: /^\/sms\/messages\/[\w-]+$/,
      auth: true,
      handler: async ({ url }) => {
        const id = url.pathname.split("/").pop()!;
        const [row] = await sql`select id, kind, status, attempts, provider_id, cost, error, sent_at, created_at from sms_outbox where id = ${id}`;
        if (!row) throw new HttpError(404, "Not found");
        return { json: row };
      },
    },
    {
      // In the Africa's Talking dashboard (SMS → Callback URLs → Delivery Reports) set:
      // https://<this server>/sms/callbacks/delivery?token=<SERVER_TOKEN>
      method: "POST",
      path: "/sms/callbacks/delivery",
      auth: true,
      handler: async ({ body }) => {
        const b = await body();
        if (!b.id || !b.status) throw new HttpError(400, "Missing id or status");
        await outbox.deliveryReport(String(b.id), String(b.status), b.failureReason ? String(b.failureReason) : undefined);
        return { json: { ok: true } };
      },
    },
  ];
}
