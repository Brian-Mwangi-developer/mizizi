/**
 * Mizizi Trace server: the long-running work that can't live in the serverless web app.
 * Today that's SMS (Africa's Talking). New features add a folder under src/ and register routes here.
 */
import { loadConfig } from "./config.js";
import { connect } from "./db.js";
import { createHttp } from "./http.js";
import { log } from "./lib/log.js";
import { mask } from "./lib/phone.js";
import { createAtSms } from "./sms/africastalking.js";
import { createOutbox } from "./sms/outbox.js";
import { smsRoutes } from "./sms/routes.js";

let cfg;
try {
  cfg = loadConfig();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}

const sql = connect(cfg.databaseUrl);
const at = cfg.sms.mode === "dry-run" || !cfg.at ? null : createAtSms(cfg.at);
const outbox = createOutbox(sql, at, cfg.sms);

const server = createHttp(
  [
    {
      method: "GET",
      path: "/health",
      handler: async () => {
        await sql`select 1`;
        return { json: { ok: true, sms: { mode: cfg.sms.mode, api: at?.api ?? null, sandbox: cfg.at?.sandbox ?? null, allowlist: cfg.sms.allowlist.size, queue: await outbox.counts() } } };
      },
    },
    ...smsRoutes(sql, outbox),
  ],
  cfg.token,
);

await sql`select 1`.catch((e) => {
  console.error(`✕ Can't reach the database: ${e.message}`);
  process.exit(1);
});
server.on("error", (e: NodeJS.ErrnoException) => {
  console.error(e.code === "EADDRINUSE" ? `✕ Port ${cfg.port} is already in use. Another Mizizi Trace server is probably running; stop it first (lsof -ti tcp:${cfg.port}).` : `✕ ${e.message}`);
  process.exit(1);
});
await outbox.start();
server.listen(cfg.port, () =>
  log("ready", { port: cfg.port, sms: { mode: cfg.sms.mode, api: at?.api ?? "none", sandbox: cfg.at?.sandbox ?? null, sender: cfg.at?.senderId ?? null, allowlist: [...cfg.sms.allowlist].map(mask) } }),
);

for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, async () => {
    log("stopping", { signal: sig });
    outbox.stop();
    server.close();
    await sql.end({ timeout: 5 });
    process.exit(0);
  });
}
