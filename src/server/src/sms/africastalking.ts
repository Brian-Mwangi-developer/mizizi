/**
 * Africa's Talking SMS over plain fetch.
 *
 * - Always the live host: the sandbox host isn't functional, and sandbox credentials
 *   (username "sandbox") are routed to the sandbox from the live URL.
 * - Production: the new bulk API, POST /version1/messaging/bulk, JSON body { username, message, senderId, phoneNumbers[] }.
 * - Sandbox: the legacy API, POST /version1/messaging (`to`, `from`); the new API needs a sender ID the sandbox doesn't have.
 * - Legacy is form-encoded; bulk is JSON (verified live: form-encoded gets HTTP 415). Both use the `apiKey` header.
 *
 * Reference: https://github.com/AI-ML-Community/africastalking-api-skills (sms.md)
 */

export const AT_BASE = "https://api.africastalking.com/version1";

/** 100 Processed, 101 Sent, 102 Queued. */
const ACCEPTED = new Set([100, 101, 102]);
/** 500 InternalServerError, 501 GatewayError, 502 RejectedByGateway: worth another try. */
const TRANSIENT = new Set([500, 501, 502]);

/** Plain-language help for the codes people hit most, shown in the app's SMS outbox. */
const HINT: Record<number, string> = {
  401: "held for risk review by Africa's Talking",
  402: "sender ID isn't approved on this account",
  403: "the phone number is invalid",
  406: "the recipient blocked promotional SMS (Safaricom: *456# → 9 → 5)",
  407: "no route to this number",
};

export type SendResult =
  | { ok: true; messageId: string | null; cost: string | null; status: string }
  | { ok: false; transient: boolean; error: string };

export type AtOptions = { username: string; apiKey: string; senderId?: string; api: "legacy" | "bulk"; timeoutMs?: number; fetch?: typeof fetch };

type Recipient = { statusCode?: number | string; status?: string; messageId?: string; cost?: string; number?: string };

export function createAtSms({ username, apiKey, senderId, api, timeoutMs = 15_000, fetch: doFetch = fetch }: AtOptions) {
  if (api === "bulk" && !senderId) throw new Error("The bulk SMS API needs a sender ID (AT_SENDER_ID)");
  const url = api === "bulk" ? `${AT_BASE}/messaging/bulk` : `${AT_BASE}/messaging`;

  /** The bulk API only accepts JSON (it answers 415 to form-encoded bodies); the legacy API takes a form. */
  function request(to: string, message: string): { contentType: string; body: string } {
    if (api === "bulk") return { contentType: "application/json", body: JSON.stringify({ username, message, senderId, phoneNumbers: [to] }) };
    const b = new URLSearchParams({ username, message, bulkSMSMode: "1", to });
    if (senderId) b.set("from", senderId);
    return { contentType: "application/x-www-form-urlencoded", body: b.toString() };
  }

  /** Send one message to one number (each farmer's message is different). */
  async function send(to: string, message: string): Promise<SendResult> {
    let res: Response;
    const req = request(to, message);
    try {
      res = await doFetch(url, {
        method: "POST",
        headers: { apiKey, Accept: "application/json", "Content-Type": req.contentType },
        body: req.body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      return { ok: false, transient: true, error: `Network error: ${(e as Error).message}` };
    }
    const text = await res.text();
    if (!res.ok) {
      const hint = res.status === 401 ? " (check AT_API_KEY and AT_USERNAME; the key goes in the apiKey header)" : "";
      return { ok: false, transient: res.status >= 500, error: `HTTP ${res.status}${hint}: ${text.slice(0, 200)}` };
    }
    let data: { SMSMessageData?: { Message?: string; Recipients?: Recipient[] } };
    try {
      data = JSON.parse(text);
    } catch {
      return { ok: false, transient: false, error: `Unexpected response: ${text.slice(0, 200)}` };
    }
    const r = data.SMSMessageData?.Recipients?.[0];
    if (!r) return { ok: false, transient: false, error: data.SMSMessageData?.Message || "No recipient in the response" };
    const code = Number(r.statusCode);
    if (ACCEPTED.has(code)) return { ok: true, messageId: r.messageId ?? null, cost: r.cost ?? null, status: r.status ?? "Sent" };
    const hint = HINT[code];
    return { ok: false, transient: TRANSIENT.has(code), error: `${r.status ?? "Failed"} (${code})${hint ? `: ${hint}` : ""}` };
  }

  return { send, url, api };
}

export type AtSms = ReturnType<typeof createAtSms>;
