import type { Config } from "../config.js";
import type { Sql } from "../db.js";
import { log } from "../lib/log.js";
import { mask, toE164 } from "../lib/phone.js";
import type { AtSms } from "./africastalking.js";

/**
 * Sends what the web app queues in `sms_outbox`.
 * queued → sending → sent → delivered (from the delivery report), or failed / skipped.
 * Run one instance: rows are claimed with FOR UPDATE SKIP LOCKED, and rows stuck in "sending" are requeued on start.
 */
export function createOutbox(sql: Sql, at: AtSms | null, cfg: Config["sms"]) {
  /** Why a message must not go out, or null when it may be sent. */
  function holdReason(to: string | null): string | null {
    if (!to) return "Not a phone number";
    if (cfg.mode === "dry-run" || !at) return "Dry run: SMS_MODE=dry-run";
    if (cfg.mode === "demo" && !cfg.allowlist.has(to)) return "Demo mode: number not on SMS_ALLOWLIST";
    return null;
  }

  type Row = { id: string; to: string; body: string; kind: string; attempts: number };

  const claim = () => sql<Row[]>`
    update sms_outbox set status = 'sending', attempts = attempts + 1
    where id in (
      select id from sms_outbox where status = 'queued'
      order by created_at limit 20 for update skip locked
    )
    returning id, "to", body, kind, attempts`;

  async function deliver(row: Row) {
    const to = toE164(row.to);
    const hold = holdReason(to);
    if (hold) {
      await sql`update sms_outbox set status = 'skipped', error = ${hold} where id = ${row.id}`;
      log("sms.skipped", { id: row.id, kind: row.kind, to: mask(to), reason: hold });
      return;
    }
    const r = await at!.send(to!, row.body);
    if (r.ok) {
      await sql`update sms_outbox set status = 'sent', provider_id = ${r.messageId}, cost = ${r.cost}, error = null, sent_at = now() where id = ${row.id}`;
      log("sms.sent", { id: row.id, kind: row.kind, to: mask(to), messageId: r.messageId, cost: r.cost });
    } else if (r.transient && row.attempts < cfg.maxAttempts) {
      await sql`update sms_outbox set status = 'queued', error = ${`Retrying: ${r.error}`} where id = ${row.id}`;
      log("sms.retry", { id: row.id, to: mask(to), attempt: row.attempts, error: r.error });
    } else {
      await sql`update sms_outbox set status = 'failed', error = ${r.error} where id = ${row.id}`;
      log("sms.failed", { id: row.id, to: mask(to), error: r.error });
    }
  }

  let running = false;
  let again = false;

  /** Empty the queue. A call that arrives mid-run makes it go round once more instead of running twice. */
  async function drain(): Promise<void> {
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        for (let rows = await claim(); rows.length; rows = await claim()) {
          for (const row of rows) {
            try {
              await deliver(row);
            } catch (e) {
              // A database or code error: put the row back rather than lose the message.
              await sql`update sms_outbox set status = 'queued', error = ${`Server error: ${(e as Error).message}`} where id = ${row.id}`.catch(() => {});
              log("sms.error", { id: row.id, error: (e as Error).message });
            }
          }
        }
      } while (again);
    } catch (e) {
      log("sms.error", { where: "drain", error: (e as Error).message });
    } finally {
      running = false;
    }
  }

  let timer: NodeJS.Timeout | undefined;

  async function start() {
    const stuck = await sql`update sms_outbox set status = 'queued' where status = 'sending' returning id`;
    if (stuck.length) log("sms.requeued", { count: stuck.length });
    // Instant: the web app's insert fires a NOTIFY (trigger from migration 0002). Polling covers anything missed.
    await sql.listen("sms_outbox", () => void drain());
    timer = setInterval(() => void drain(), cfg.pollMs);
    void drain();
  }

  const stop = () => clearInterval(timer);

  /** Queue a message exactly as the web app does. */
  async function enqueue(to: string, body: string, kind = "test") {
    const [row] = await sql<{ id: string }[]>`insert into sms_outbox (id, "to", body, kind) values (${crypto.randomUUID()}, ${to}, ${body}, ${kind}) returning id`;
    return row!.id;
  }

  /** Africa's Talking delivery reports: Success → delivered; Failed, Rejected and similar → failed. */
  async function deliveryReport(messageId: string, status: string, reason?: string) {
    if (status === "Success") await sql`update sms_outbox set status = 'delivered', error = null where provider_id = ${messageId}`;
    else if (["Failed", "Rejected", "AbsentSubscriber", "Expired"].includes(status)) await sql`update sms_outbox set status = 'failed', error = ${`Not delivered: ${reason || status}`} where provider_id = ${messageId}`;
    log("sms.delivery-report", { messageId, status, reason });
  }

  const counts = async () => Object.fromEntries((await sql<{ status: string; n: number }[]>`select status, count(*)::int as n from sms_outbox group by status`).map((c) => [c.status, c.n]));

  return { start, stop, drain, enqueue, deliveryReport, holdReason, counts };
}

export type Outbox = ReturnType<typeof createOutbox>;
