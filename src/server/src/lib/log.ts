/** One JSON line per event, so logs are greppable locally and parseable on a host. */
export function log(event: string, data: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...data }));
}
