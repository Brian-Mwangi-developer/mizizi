// Waits until the Postgres container reports healthy.
import { execSync } from "node:child_process";
for (let i = 0; i < 60; i++) {
  try {
    const s = execSync("docker inspect -f '{{.State.Health.Status}}' mizizi-db", { encoding: "utf8" }).trim();
    if (s === "healthy") { console.log("Postgres is ready"); process.exit(0); }
  } catch {}
  await new Promise((r) => setTimeout(r, 1000));
}
console.error("Postgres did not become healthy in 60s. Is Docker running?");
process.exit(1);
