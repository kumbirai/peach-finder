# Production deploy checklist

Use this checklist before pointing traffic at **peach-finder.com**. The app **fails closed** when `NODE_ENV=production` and required settings are missing or invalid (`assertProductionConfig` in `server.js` and `bootApp()`).

Canonical production origin: **`https://peach-finder.com`** (`PUBLIC_APP_ORIGIN`). `www.peach-finder.com` is allowed for the origin and OAuth return URLs; pick one canonical host for redirects and marketing links.

---

## 1. DNS, TLS, and edge

- [ ] Apex and/or `www` A/AAAA (or CNAME) records point at the production host or CDN (planned: Cloudflare → origin).
- [ ] Valid TLS certificates cover `peach-finder.com` and `www.peach-finder.com` if both are served.
- [ ] HTTP → HTTPS redirect is enforced at the edge or reverse proxy.
- [ ] WebSocket upgrades reach the Node `web` process (same host as HTML).
- [ ] Cloudflare WAF custom rule (defence in depth; the app also enforces it): block requests where `http.request.uri.path eq "/api/billing/webhooks/paystack"` and `not ip.src in {52.31.139.75 52.49.173.169 52.214.14.220}`. Keep the list in step with `PAYSTACK_WEBHOOK_ALLOWED_IPS` if that is set.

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
| `BILLING_DEFAULT_LISTING_PRICE_CENTS` | Launch monthly listing price in whole ZAR cents for `npm run db:seed`. Approved launch value: `19900` (R199). |
| `BILLING_DEFAULT_FEATURING_PRICE_CENTS` | Launch monthly featuring price in whole ZAR cents for `npm run db:seed`. Approved launch value: `9900` (R99). |

The seed refuses to run when either price is missing or is not a whole number of cents. It writes them to `listing-billing.listing_price_cents` and `listing-billing.featuring_price_cents` while no admin has saved that price in Admin → Platform config. Each seed-applied change is audited as a `system` `config.change` with `source: deployment_default` and published as `ConfigChanged`, so running web processes pick it up without a restart. Once an admin saves a price, the console value wins and later seeds leave it alone. Web and worker processes never read these two variables.

### 3.4 Optional product integrations

| Variable | Notes |
| -------- | ----- |
| `PAYSTACK_WEBHOOK_SECRET` | The `whsec_` webhook signing secret from Paystack Developers → API configuration. Required whenever `PAYSTACK_SECRET_KEY` is set (startup fails without it); every webhook is verified with it (`Paystack-Signature`). |
| `PAYSTACK_WEBHOOK_ALLOWED_IPS` | Optional. Comma-separated Paystack webhook source addresses; replaces the built-in list (`52.31.139.75`, `52.49.173.169`, `52.214.14.220`) if Paystack publishes new ones. Production only. |
| `BANK_FEED_SECRET` | Optional, ≥ 32 characters. Turns on `POST /api/billing/bank-feed` for an automated bank connector (see §11). Unset = endpoint returns 404. |
| `PAYSTACK_SECRET_KEY` | Live Paystack secret for card and instant-EFT/Capitec Pay payments. Without it a production build offers neither rail (it never falls back to the test fake); providers can still pay by bank transfer once EFT bank details are configured. |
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
- [ ] After migration 0017 (payment rails), set the EFT bank details and choose `listing-billing.enabled_rails` in Admin → Platform config; in Paystack Developers → API configuration set the webhook URL to `https://peach-finder.com/api/billing/webhooks/paystack` and copy the webhook signing secret into `PAYSTACK_WEBHOOK_SECRET`. Vouchers and open banking stay unavailable in production until real adapters ship (billing LLD §12 Q12).
- [ ] After migrations, run the platform seed on the release revision: `npm run db:seed` with **no** `SEED_PACK` and with both `BILLING_DEFAULT_*` prices set (§3.3). It inserts missing settings, service areas and lexicon terms, re-applies the built-in lexicon mappings, and updates prices only where no admin has saved them. Never set `SEED_PACK` or `SEED_CORE` in production; those load browse fixtures.
- [ ] Confirm the persisted prices in Admin → Platform config match the approved launch values and record them as BIL-E02 evidence ([launch inputs](../10-feature-packs/01-billing/09-deployment-operational-documents/launch-inputs-and-evidence.md)).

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

## 11. Connecting an automated bank feed (optional)

This describes the existing line-only feed contract. It can supply individual bank credits. The manual EFT launch requires an authenticated statement source or feed that certifies the account and contiguous coverage through a posting date before it can advance the lapse watermark.

1. Generate a secret and set it on the web process: `openssl rand -hex 32`, then `BANK_FEED_SECRET=<that value>`. Restart web. `POST /api/billing/bank-feed` now answers 401 instead of 404 to an unsigned request.
2. Configure the connector to `POST https://peach-finder.com/api/billing/bank-feed` with `Content-Type: application/json` and body `{"lines":[{"transactionId":"<bank's unique id>","postedOn":"YYYY-MM-DD","amountCents":<integer>,"description":"<narrative as the bank shows it>"}]}` — at most 500 lines per request; debits may be included and are skipped.
3. Sign every request: header `Bank-Feed-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>" with the secret>`. The clock must be within 5 minutes of the server's.
4. Check with a single test line (the payment then appears under Admin → Payments → Needs a decision):

```bash
BODY='{"lines":[{"transactionId":"FEED-TEST-1","postedOn":"2026-12-23","amountCents":100,"description":"FEED TEST"}]}'
T=$(date +%s)
SIG=$(printf '%s.%s' "$T" "$BODY" | openssl dgst -sha256 -hmac "$BANK_FEED_SECRET" -hex | sed 's/^.* //')
curl -sS https://peach-finder.com/api/billing/bank-feed \
  -H 'content-type: application/json' \
  -H "bank-feed-signature: t=$T,v1=$SIG" \
  --data "$BODY"
```

Expected: `{"data":{"imported":1,"duplicates":0,"suggested":0,"unmatched":1,"skippedDebits":0}}`. Sending it again returns `"duplicates":1`. Dismiss the test line in Admin → Payments with the reason "feed test".

Troubleshooting: `404` — `BANK_FEED_SECRET` is unset or shorter than 32 characters; `401` — wrong secret, body changed after signing, or clock skew over 5 minutes; `422` — a line breaks the body rules (the response lists which field).

## 12. Manual EFT launch gate

- [ ] Record [BIL-E01–E05](../10-feature-packs/01-billing/09-deployment-operational-documents/launch-inputs-and-evidence.md#bil-l06--activation-evidence) for the verified beneficiary, launch configuration, authorized export, real bank confirmation, retention and rollback. Assign business-day reconciliation ownership and backup.
- [ ] Verify legacy alias ownership, bank-line identity and credit totals before enabling the new invoice issue path.
- [ ] Run the [manual EFT release and rollback gates](../10-feature-packs/01-billing/09-deployment-operational-documents/manual-eft-billing-runbook.md#release-and-rollback-gates), including a real bank confirmation path and delayed-source lapse protection.
- [ ] Verify alerts, authorized exception/refund actions, and the switch that stops new issue while reconciliation, existing cover, credit, and lapse holds continue.

## Quick reference: `PRODUCTION_REQUIRED_ENV`

`DATABASE_URL`, `PHONE_PEPPER`, `TOTP_ENCRYPTION_KEY`, `PUBLIC_APP_ORIGIN`, `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APPLE_CLIENT_ID`, `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`.

Keep this list in sync with `src/lib/server/production-config.ts` (enforced by `production-deploy-checklist.test.ts`).