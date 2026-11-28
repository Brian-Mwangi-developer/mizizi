import postgres from "postgres";

/** The web app's database. Tables and migrations are owned by the web app (web/drizzle); this server only reads and updates rows. */
export function connect(url: string) {
  return postgres(url, { max: 5, onnotice: () => {} });
}

export type Sql = ReturnType<typeof connect>;
