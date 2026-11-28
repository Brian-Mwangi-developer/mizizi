/** Formatting for East Africa: kg, KES and dates in EAT (UTC+3, no daylight saving). */
const EAT = 3 * 3600_000;
const toEat = (d: Date | string) => new Date(new Date(d).getTime() + EAT);

export const kg = (n: number | null | undefined, dp = 0) => (n == null ? "–" : `${n.toLocaleString("en-KE", { maximumFractionDigits: dp, minimumFractionDigits: dp })} kg`);
export const num = (n: number | null | undefined, dp = 0) => (n == null ? "–" : n.toLocaleString("en-KE", { maximumFractionDigits: dp, minimumFractionDigits: dp }));
export const kes = (n: number | null | undefined) => (n == null ? "–" : `KES ${Math.round(n).toLocaleString("en-KE")}`);
export const kesShort = (n: number) => (n >= 1e6 ? `KES ${(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `KES ${Math.round(n / 1e3)}k` : kes(n));
export const usd = (n: number) => `USD ${n.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const pct = (n: number, dp = 0) => `${(n * 100).toFixed(dp)}%`;

export const date = (d: Date | string | null | undefined) =>
  d == null ? "–" : toEat(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
export const shortDate = (d: Date | string | null | undefined) => (d == null ? "–" : toEat(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }));
export const time = (d: Date | string) => toEat(d).toISOString().slice(11, 16);
export const dateTime = (d: Date | string | null | undefined) => (d == null ? "–" : `${date(d)}, ${time(d)}`);
/** A plain date column ("2026-11-05") shown as "5 Nov 2026". */
export const day = (s: string | null | undefined) => (s ? new Date(`${s}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "–");
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
