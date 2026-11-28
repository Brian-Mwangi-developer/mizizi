/** Kenyan numbers to E.164: 0712 345 678, 254712345678 and +254712345678 all become +254712345678. Other countries must already be E.164. */
export function toE164(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = String(raw).replace(/[\s()-]/g, "");
  if (/^\+[1-9]\d{7,14}$/.test(d)) return d;
  const ke = d.match(/^(?:254|0)?([17]\d{8})$/);
  return ke ? `+254${ke[1]}` : null;
}

/** For logs: +254722···903. Full numbers never go to stdout. */
export const mask = (n: string | null | undefined) => (n && n.length > 7 ? `${n.slice(0, 7)}···${n.slice(-3)}` : "···");
