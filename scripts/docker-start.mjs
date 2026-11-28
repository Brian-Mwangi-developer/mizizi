import { spawn, spawnSync } from "node:child_process";

const env = { ...process.env };
const user = env.POSTGRES_USER ?? "mizizi";
const password = env.POSTGRES_PASSWORD;
const host = env.POSTGRES_HOST ?? "mizizi-db";
const port = env.POSTGRES_PORT ?? "5432";
const database = env.POSTGRES_DB ?? "mizizi";

if (!password) throw new Error("POSTGRES_PASSWORD is required.");

env.DATABASE_URL = `postgres://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}`;

const run = (command, args) => {
  const result = spawnSync(command, args, { env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run("pnpm", ["db:migrate"]);

if (["1", "true", "yes"].includes((env.AUTO_SEED ?? "").toLowerCase())) {
  run("pnpm", ["db:seed"]);
}

const [command, ...args] = process.argv.slice(2);
if (!command) throw new Error("Usage: node scripts/docker-start.mjs <command> [args...]");

const child = spawn(command, args, { env, stdio: "inherit" });
child.on("error", (error) => {
  console.error(error);
  process.exit(1);
});
child.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
