# Mizizi Trace server

The long-running work that can't live in the serverless web app. Today that's **SMS through Africa's Talking**. Future background features go in their own folder under `src/` and register their routes in `src/index.ts`.

It lives inside `web/` so it shares the same git repo. It's still a **separate Node package with its own tooling**, and the web app never touches it:

| Tool | How the server is kept out |
|---|---|
| Next.js and `tsc` | `src/server` is excluded in `web/tsconfig.json` |
| ESLint | It's in `globalIgnores`, and a `no-restricted-imports` rule blocks any web import of it |
| Vitest | It's excluded in `web/vitest.config.mts`; the server runs its own tests |
| Tailwind | `@source not "../server"` in `globals.css` |
| pnpm | It's a workspace package (`web/pnpm-workspace.yaml`), with its own `package.json` |

## How SMS flows

```
web app (serverless)          Postgres                          this server                    Africa's Talking
recordDelivery, payouts … ──► INSERT sms_outbox (queued) ──► NOTIFY ──► claim → send ──────► /version1/messaging[/bulk]
SMS outbox page ◄──────────── status, provider_id, cost ◄──────────── write result ◄──────── delivery report callback
```

- The web app **only inserts rows**. It never calls Africa's Talking.
- A trigger (migration `0002_sms_delivery`) fires `NOTIFY sms_outbox` on each insert, so a message goes out within a second. A poll every 15 s catches anything the notification missed.
- Status moves `queued → sending → sent → delivered`, or ends at `failed` or `skipped`. The reason for a `failed` or `skipped` row is stored in `error`, and the web outbox page shows it.
- Errors 500, 501 and 502 and network failures are retried, up to `SMS_MAX_ATTEMPTS` times. Errors 401, 402, 403, 406 and 407 fail at once with a plain-language reason.
- **Run one instance.** Rows are claimed with `FOR UPDATE SKIP LOCKED`, and rows stuck in `sending` are requeued on start.

## Africa's Talking

This follows the [Africa's Talking API skills](https://github.com/AI-ML-Community/africastalking-api-skills) (`sms.md`):

- It always calls the live host, `https://api.africastalking.com/version1`. Sandbox credentials route correctly from it.
- **Sandbox** (`AT_USERNAME=sandbox`) uses the legacy `POST /messaging` with `to` (and `from`). Messages appear in the AT simulator, not on real phones.
- **Production** uses the bulk `POST /messaging/bulk` with `phoneNumber` and `senderId`. A sender ID is required. Set `AT_SMS_API=legacy` to force the legacy endpoint.
- **406 UserInBlacklist** usually means the phone has blocked promotional SMS. On Safaricom, dial `*456#`, choose 9 (STOP), then 5 (Marketing Messages), and re-enable them.

## Modes (safe demos)

| `SMS_MODE` | Behaviour |
|---|---|
| `demo` (default) | Only numbers in `SMS_ALLOWLIST` get a real SMS. Every other message is marked `skipped`, so a payout run never texts the seeded farmers. |
| `live` | Everyone gets a real SMS. |
| `dry-run` | Nothing is sent, and no AT credentials are needed. |

## Run it

From `web/`:

```bash
pnpm install                       # installs the server package too
cp src/server/.env.example src/server/.env   # fill in DATABASE_URL, SERVER_TOKEN, AT_*, SMS_*
pnpm db:migrate                    # needs migration 0002 (sms delivery columns + trigger)
pnpm server:dev                    # http://localhost:4010, restarts on change
pnpm sms:test +2547XXXXXXXX "Habari kutoka Mizizi Trace"   # queue one SMS and wait for the result
```

Other commands: `pnpm server:test`, `pnpm server:typecheck`, `pnpm server:start`. Inside `src/server` you can also run `pnpm build` and `pnpm start`.

### Demo with one phone

1. In `src/server/.env`, set `SMS_MODE=demo` and `SMS_ALLOWLIST=+2547…` (your number).
2. Reseed so Wanjiku Kamau (`GK-04127`) has your number: `SEED_DEMO_PHONE=+2547… pnpm db:reset`.
3. Run `pnpm server:dev` and `pnpm dev`. Record a delivery for GK-04127, and the receipt arrives on your phone. Every other member's SMS shows "not sent: Demo mode".

## API

Every route except `/health` needs `Authorization: Bearer <SERVER_TOKEN>`. Callback URLs can pass `?token=<SERVER_TOKEN>` instead.

| Route | What it does |
|---|---|
| `GET /health` | Mode, API in use, allowlist size, and queue counts by status |
| `POST /sms/messages` `{to, message}` | Queues a test SMS. The response says whether it will really send. |
| `GET /sms/messages/:id` | The status of one message |
| `POST /sms/callbacks/delivery` | The AT delivery report. In the AT dashboard (SMS → Callback URLs → Delivery Reports), set it to `https://<host>/sms/callbacks/delivery?token=<SERVER_TOKEN>`. |

## Deploy

Any host that runs a long-lived container: Railway, Fly.io, Render, or a small VM.

```bash
# from web/
docker build -f src/server/Dockerfile -t mizizi-server .
docker run --env-file src/server/.env -p 4010:4010 mizizi-server
```

Only `src/server` goes into the image (see `Dockerfile.dockerignore`).

## Environment

See [`.env.example`](.env.example). The server refuses to start, and lists what's wrong, if a required value is missing. That includes demo mode without an allowlist, and production credentials without a sender ID.
