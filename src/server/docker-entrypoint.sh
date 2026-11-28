#!/bin/sh
set -eu

export DATABASE_URL="$(node -e 'const e=process.env; const u=encodeURIComponent(e.POSTGRES_USER||"mizizi"); const p=encodeURIComponent(e.POSTGRES_PASSWORD||""); const h=e.POSTGRES_HOST||"mizizi-db"; const port=e.POSTGRES_PORT||"5432"; const d=encodeURIComponent(e.POSTGRES_DB||"mizizi"); process.stdout.write(`postgres://${u}:${p}@${h}:${port}/${d}`)')"

if [ -z "${POSTGRES_PASSWORD:-}" ]; then
  echo "POSTGRES_PASSWORD is required." >&2
  exit 1
fi

exec "$@"
