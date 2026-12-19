# Production deploy checklist

Use this checklist before pointing traffic at **peach-finder.com**. The app **fails closed** when `NODE_ENV=production` and required settings are missing or invalid (`assertProductionConfig` in `server.js` and `bootApp()`).

Canonical production origin: **`https://peach-finder.com`** (`PUBLIC_APP_ORIGIN`). `www.peach-finder.com` is allowed for the origin and OAuth return URLs; pick one canonical host for redirects and marketing links.

---

## 1. DNS, TLS, and edge

- [ ] Apex and/or `www` A/AAAA (or CNAME) records point at the production host or CDN (planned: Cloudflare → origin).
- [ ] Valid TLS certificates cover `peach-finder.com` and `www.peach-finder.com` if both are served.
- [ ] HTTP → HTTPS redirect is enforced at the edge or reverse proxy.
- [ ] WebSocket upgrades reach the Node `web` process (same host as HTML).

---

## 2. Build and release artifact

- [ ] Node.js **24 LTS** on the host or in the image (see `package.json` `engines`).
- [ ] `npm ci` and `npm run build` on the release revision (or equivalent CI image build).
- [ ] Deploy includes both entrypoints from the same image/revision:
  - **Web:** `npm start` → `server.js` (port `PORT`, default `3000`).
  - **Worker:** `npm run worker` → `src/worker/index.ts` (outbox, scheduled jobs).

---

## 3. Core environment

Set `NODE_ENV=production` on **both** web and worker.

### 3.1 Required before the web process listens

These names match `PRODUCTION_REQUIRED_ENV` in `src/lib/server/production-config.ts`. Each must be non-empty; additional validation applies to origin and SMTP.

| Variable | Notes |
| -------- | ----- |
| `DATABASE_URL` | Application role URL (`peach_app`). Not the migrate superuser. |
| `PHONE_PEPPER` | Long random secret for hashing provider phone numbers. Never commit production values. |
| `TOTP_ENCRYPTION_KEY` | Base64-encoded 32-byte key for admin TOTP secrets. Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `PUBLIC_APP_ORIGIN` | HTTPS only; host `peach-finder.com` or `www.peach-finder.com`; **origin only** (no path/query/hash). Must match the OAuth client redirect base you register. |
| `SMTP_HOST` | Production relay (e.g. `mail.smtp2go.com`). **Not** `127.0.0.1`, `localhost`, or `mailhog`. |
| `SMTP_USER` | Relay username (required for production SMTP hosts). |
| `SMTP_PASS` | Relay password. |
| `SMTP_FROM` | Sender on `@peach-finder.com`, e.g. `Peach Finder <noreply@peach-finder.com>`. |
| `GOOGLE_CLIENT_ID` | OAuth web client ID. |
| `GOOGLE_CLIENT_SECRET` | OAuth web client secret. |
| `APPLE_CLIENT_ID` | Apple **Services ID** (web). |
| `APPLE_TEAM_ID` | Apple Developer team ID. |
| `APPLE_KEY_ID` | Sign in with Apple key ID. |
| `APPLE_PRIVATE_KEY` | `.p8` PEM (newlines may be escaped as `\n` in env). |

Optional SMTP tuning (see `.env.example`): `SMTP_PORT` (SMTP2GO default `2525`), `SMTP_SECURE`.

### 3.2 Object storage (required for media and identity uploads)

Not enforced by `assertProductionConfig` today, but the app expects S3-compatible storage:

| Variable | Notes |
| -------- | ----- |
| `MINIO_ENDPOINT` | HTTPS endpoint for object storage (production MinIO or S3-compatible service). |
| `MINIO_ACCESS_KEY` | Access key. |
| `MINIO_SECRET_KEY` | Secret key. |
| `MINIO_MEDIA_BUCKET` | Public media bucket (default `media`). |
| `MINIO_IDENTITY_DOCS_BUCKET` | Private identity-doc bucket (default `identity-docs`). |
| `MINIO_REGION` | Optional; defaults `us-east-1` in client config. |

### 3.3 Migrations (one-off or release job)

| Variable | Notes |
| -------- | ----- |
| `DATABASE_URL_MIGRATE` | Superuser or migrate role for `npm run db:migrate` only. Do not use for runtime web/worker. |

### 3.4 Optional product integrations

| Variable | Notes |
| -------- | ----- |
| `PAYSTACK_SECRET_KEY` | Live Paystack secret for featuring purchases. Omit only if billing is not enabled in production. |
| `BODY_SIZE_LIMIT` | Default `11M` in `server.js` if unset (10 MiB photo + multipart headroom). |

### 3.5 Optional worker health pings

Configure ping URLs if you use an external cron monitor (see privacy/messaging purge DDDs):

- `HEALTHCHECK_IDENTITY_DOC_PURGE`
- `HEALTHCHECK_DORMANT_THREAD_PURGE`
- `HEALTHCHECK_ACCOUNT_ANONYMIZATION`

---

## 4. Database

- [ ] Postgres reachable from web and worker with `DATABASE_URL`.
- [ ] Run migrations on the release revision: `npm run db:migrate` with `DATABASE_URL_MIGRATE` set.
- [ ] Confirm platform configuration seed/migrate strategy for production (no destructive reseed in prod unless runbook says so).

---

## 5. Google OAuth (Google Cloud Console)

Web client credentials → **APIs & Services → Credentials**.

- [ ] **Authorized JavaScript origins**
  - `https://peach-finder.com`
  - `https://www.peach-finder.com` (if used)
- [ ] **Authorized redirect URIs** (must match `PUBLIC_APP_ORIGIN` + callback path):
  - `https://peach-finder.com/api/identity/oauth/google/callback`
  - `https://www.peach-finder.com/api/identity/oauth/google/callback` (if used)
- [ ] Deploy env: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.

---

## 6. Sign in with Apple (Apple Developer)

Services ID for the web app → **Identifiers**.

- [ ] **Domains:** `peach-finder.com`, `www.peach-finder.com` (if used).
- [ ] **Return URLs:**
  - `https://peach-finder.com/api/identity/oauth/apple/callback`
  - `https://www.peach-finder.com/api/identity/oauth/apple/callback` (if used)
- [ ] Deploy env: `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`.

---

## 7. Transactional email (SMTP relay)

- [ ] DNS SPF/DKIM/DMARC for `peach-finder.com` per your relay provider (e.g. SMTP2GO).
- [ ] Relay account allows sending from `noreply@peach-finder.com` (matches `SMTP_FROM`).
- [ ] Support inbox `support@peach-finder.com` receives mail from the `/contact` form (configured in your mail provider; not exposed as `SMTP_FROM`).
- [ ] Example SMTP2GO: `SMTP_HOST=mail.smtp2go.com`, `SMTP_PORT=2525`, `SMTP_SECURE=false`, plus `SMTP_USER` / `SMTP_PASS`.

---

## 8. Start processes and verify boot

- [ ] Web starts without `assertProductionConfig` errors.
- [ ] Worker starts and logs `worker started`.
- [ ] Logs show platform configuration cache loaded on first request/boot path.

---

## 9. Post-deploy smoke checks

Manual or scripted against production origin:

| Check | Expected |
| ----- | -------- |
| `GET /robots.txt` | 200; allows public crawl rules for marketing routes |
| `GET /sitemap.xml` | 200; XML with home, legal/safety/contact, providers, area pages as implemented |
| `GET /` | 200; canonical meta uses `PUBLIC_APP_ORIGIN` |
| `GET /sign-in` | “Continue with Google” and “Continue with Apple” when credentials are set |
| Google sign-in E2E | Start → Google → callback → signed-in session (cookie `Secure` on HTTPS) |
| Apple sign-in E2E | Start → Apple → `form_post` callback → signed-in session |
| `POST /contact` (or UI form) | Delivers to `support@peach-finder.com`; rate limit behaves |
| Test transactional email | Trigger a notification path that sends mail; arrives from `noreply@peach-finder.com` |
| Media upload (provider flow) | Writes to `MINIO_MEDIA_BUCKET` and serves/processes via worker if applicable |
| Worker tick | Outbox/notifications advance; optional `HEALTHCHECK_*` pings succeed |

For automated regression against a staging stack, use Playwright with non-production guards (`testing/playwright/seeding/production-guard.ts` blocks seeding against production apex).

---

## 10. Security and operations (release hygiene)

- [ ] Secrets only in the deployment secret store — never in git.
- [ ] `DATABASE_URL_MIGRATE` and `TOTP_ENCRYPTION_KEY` access restricted to deploy role and break-glass.
- [ ] Off-host backups and monitoring per `documentation/04-solution-architecture/hld.md`.
- [ ] Record release git revision and migration version in your change log.

---

## Quick reference: `PRODUCTION_REQUIRED_ENV`

`DATABASE_URL`, `PHONE_PEPPER`, `TOTP_ENCRYPTION_KEY`, `PUBLIC_APP_ORIGIN`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`.

Keep this list in sync with `src/lib/server/production-config.ts` (enforced by `production-deploy-checklist.test.ts`).