import { z } from "zod";
import { toE164 } from "./lib/phone.js";

/** Every setting comes from the environment and is checked once at startup, with a clear message. */
const schema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4010),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required (the same database the web app uses)"),
    /** Protects the API and Africa's Talking callbacks. */
    SERVER_TOKEN: z.string().min(16, "SERVER_TOKEN must be at least 16 characters"),

    AT_USERNAME: z.string().optional(),
    AT_API_KEY: z.string().optional(),
    /** Alphanumeric sender ID. Required in production, ignored in the sandbox. */
    AT_SENDER_ID: z.string().optional(),
    /** Which bulk endpoint to call. Defaults: legacy for the sandbox, bulk for production. */
    AT_SMS_API: z.enum(["legacy", "bulk"]).optional(),

    /**
     * demo: only numbers in SMS_ALLOWLIST really receive SMS; everything else is marked skipped.
     * live: everyone receives SMS. dry-run: nothing is sent.
     */
    SMS_MODE: z.enum(["demo", "live", "dry-run"]).default("demo"),
    SMS_ALLOWLIST: z.string().default(""),
    SMS_POLL_INTERVAL_MS: z.coerce.number().int().min(1000).default(15_000),
    SMS_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
  })
  .superRefine((c, ctx) => {
    if (c.SMS_MODE !== "dry-run" && (!c.AT_USERNAME || !c.AT_API_KEY)) ctx.addIssue({ code: "custom", message: "AT_USERNAME and AT_API_KEY are required unless SMS_MODE=dry-run" });
    if (c.SMS_MODE === "demo" && !c.SMS_ALLOWLIST.trim()) ctx.addIssue({ code: "custom", message: "SMS_MODE=demo needs SMS_ALLOWLIST: the phone numbers allowed to receive real SMS" });
    if (c.AT_USERNAME && c.AT_USERNAME !== "sandbox" && c.SMS_MODE !== "dry-run" && !c.AT_SENDER_ID) ctx.addIssue({ code: "custom", message: "AT_SENDER_ID is required with production credentials" });
  });

export type Config = ReturnType<typeof loadConfig>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const r = schema.safeParse(env);
  if (!r.success) {
    const lines = r.error.issues.map((i) => `  ✕ ${i.path.length ? `${i.path.join(".")}: ` : ""}${i.message}`);
    throw new Error(`Invalid configuration:\n${lines.join("\n")}`);
  }
  const c = r.data;
  const sandbox = c.AT_USERNAME === "sandbox";
  return {
    port: c.PORT,
    databaseUrl: c.DATABASE_URL,
    token: c.SERVER_TOKEN,
    at: c.AT_USERNAME && c.AT_API_KEY ? { username: c.AT_USERNAME, apiKey: c.AT_API_KEY, senderId: sandbox ? undefined : c.AT_SENDER_ID, api: c.AT_SMS_API ?? (sandbox ? "legacy" : "bulk"), sandbox } : null,
    sms: {
      mode: c.SMS_MODE,
      allowlist: new Set(c.SMS_ALLOWLIST.split(",").map((n) => toE164(n.trim())).filter((n): n is string => !!n)),
      pollMs: c.SMS_POLL_INTERVAL_MS,
      maxAttempts: c.SMS_MAX_ATTEMPTS,
    },
  };
}
