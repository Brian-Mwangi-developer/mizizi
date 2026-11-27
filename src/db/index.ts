import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is missing. Run `pnpm setup:local` to generate .env.local.");

// One pool per server process; reused across hot reloads in dev.
const g = globalThis as unknown as { __mizizi_sql?: ReturnType<typeof postgres> };
const sql = g.__mizizi_sql ?? postgres(url, { max: 10 });
if (process.env.NODE_ENV !== "production") g.__mizizi_sql = sql;

export const db = drizzle(sql, { schema, casing: "snake_case" });
export type DB = typeof db;
export { schema };
