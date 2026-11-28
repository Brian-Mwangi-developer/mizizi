import { describe, expect, it } from "vitest";
import { createAtSms } from "../src/sms/africastalking.js";

function fake(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const ok = (code: number, status: string) => ({ SMSMessageData: { Message: "Sent to 1/1", Recipients: [{ statusCode: code, status, number: "+254712345678", cost: "KES 0.8000", messageId: "ATXid_1" }] } });

describe("Africa's Talking SMS", () => {
  it("sandbox uses the legacy endpoint on the live host with to/from", async () => {
    const { f, calls } = fake(201, ok(101, "Success"));
    const at = createAtSms({ username: "sandbox", apiKey: "k", api: "legacy", fetch: f });
    const r = await at.send("+254712345678", "Habari");
    expect(r).toEqual({ ok: true, messageId: "ATXid_1", cost: "KES 0.8000", status: "Success" });
    expect(calls[0]!.url).toBe("https://api.africastalking.com/version1/messaging");
    const body = new URLSearchParams(String(calls[0]!.init.body));
    expect(Object.fromEntries(body)).toEqual({ username: "sandbox", message: "Habari", bulkSMSMode: "1", to: "+254712345678" });
    expect((calls[0]!.init.headers as Record<string, string>).apiKey).toBe("k");
  });

  it("production uses the bulk endpoint with a JSON body (form-encoded gets HTTP 415)", async () => {
    const { f, calls } = fake(201, ok(102, "Queued"));
    const at = createAtSms({ username: "mizizi", apiKey: "k", senderId: "MIZIZI", api: "bulk", fetch: f });
    expect((await at.send("+254712345678", "Hi")).ok).toBe(true);
    expect(calls[0]!.url).toBe("https://api.africastalking.com/version1/messaging/bulk");
    expect((calls[0]!.init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ username: "mizizi", message: "Hi", senderId: "MIZIZI", phoneNumbers: ["+254712345678"] });
  });

  it("refuses the bulk API without a sender ID", () => {
    expect(() => createAtSms({ username: "mizizi", apiKey: "k", api: "bulk" })).toThrow(/sender ID/);
  });

  it("treats 406 blacklist as permanent, with the Safaricom fix", async () => {
    const { f } = fake(201, ok(406, "UserInBlacklist"));
    const r = await createAtSms({ username: "sandbox", apiKey: "k", api: "legacy", fetch: f }).send("+254712345678", "x");
    expect(r).toMatchObject({ ok: false, transient: false });
    expect(!r.ok && r.error).toMatch(/\*456#/);
  });

  it("retries gateway errors and 5xx, not auth errors", async () => {
    const gw = await createAtSms({ username: "sandbox", apiKey: "k", api: "legacy", fetch: fake(201, ok(501, "GatewayError")).f }).send("+254712345678", "x");
    expect(gw).toMatchObject({ ok: false, transient: true });
    const down = await createAtSms({ username: "sandbox", apiKey: "k", api: "legacy", fetch: fake(503, "down").f }).send("+254712345678", "x");
    expect(down).toMatchObject({ ok: false, transient: true });
    const auth = await createAtSms({ username: "sandbox", apiKey: "bad", api: "legacy", fetch: fake(401, "The supplied authentication is invalid").f }).send("+254712345678", "x");
    expect(auth).toMatchObject({ ok: false, transient: false });
    expect(!auth.ok && auth.error).toMatch(/apiKey header/);
  });
});
