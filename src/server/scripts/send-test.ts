/**
 * Queue one SMS through the running server and wait for the result.
 *   pnpm sms:test +254712345678 "Habari kutoka Mizizi Trace"
 */
const [to, ...words] = process.argv.slice(2);
const message = words.join(" ") || "Mizizi Trace: test SMS. Habari!";
const base = process.env.SERVER_URL ?? `http://localhost:${process.env.PORT ?? 4010}`;
const token = process.env.SERVER_TOKEN;
if (!to || !token) {
  console.error('Usage: pnpm sms:test <phone> "<message>"   (SERVER_TOKEN must be set in .env)');
  process.exit(1);
}
const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
const res = await fetch(`${base}/sms/messages`, { method: "POST", headers, body: JSON.stringify({ to, message }) });
const queued = (await res.json()) as { id?: string; hold?: string | null; error?: string };
if (!res.ok || !queued.id) {
  console.error("✕", queued.error ?? res.statusText);
  process.exit(1);
}
console.log(`Queued ${queued.id}${queued.hold ? ` (will not send: ${queued.hold})` : ""}`);
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const row = (await (await fetch(`${base}/sms/messages/${queued.id}`, { headers })).json()) as { status: string; error?: string; provider_id?: string; cost?: string };
  if (!["queued", "sending"].includes(row.status)) {
    console.log(row.status === "sent" || row.status === "delivered" ? "✓" : row.status === "skipped" ? "–" : "✕", row.status, row.provider_id ?? "", row.cost ?? "", row.error ?? "");
    process.exit(row.status === "sent" || row.status === "delivered" || row.status === "skipped" ? 0 : 1);
  }
}
console.error("✕ Still queued after 20 s. Is the server running?");
process.exit(1);
