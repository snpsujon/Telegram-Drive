# Payment gateways (v2)

Multi-gateway billing with **dynamic enable/disable** from the admin API. **Credentials are stored encrypted in Postgres** (`payment_gateways.config_encrypted`) and edited under **Admin → Payments → Credentials**. `v2/.env` is optional fallback for local dev; use **Import .env → DB** once to copy env values into the database.

## Supported gateways

| ID | Region | Sandbox test creds | Status |
|----|--------|-------------------|--------|
| `stripe` | Global | [Stripe test keys](https://dashboard.stripe.com/test/apikeys) `sk_test_...` | Implemented |
| `paypal` | Global | PayPal Developer sandbox | Stub (enable after wiring) |
| `paddle` | Global | Paddle sandbox | Stub |
| `razorpay` | India | Razorpay test keys | Stub |
| `sslcommerz` | Bangladesh | **Built-in:** `testbox` / `qwerty` | Implemented |
| `bkash` | Bangladesh | [bKash Developer](https://developer.bka.sh) sandbox app | Implemented (needs env) |
| `nagad` | Bangladesh | [Nagad merchant](https://nagad.com.bd) sandbox keys | Partial (RSA signing TBD) |

## Environment variables

Copy into `v2/.env` (see `.env.example`).

**Admin (required for `/admin` UI):**

```env
ADMIN_API_KEY=your-long-random-admin-secret
NEXT_PUBLIC_ADMIN_API_KEY=same-value-for-local-admin-ui-only
```

**Stripe (test):**

```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_ID_PRO=price_...   # optional; else uses ad-hoc price_data
```

**SSLCommerz (sandbox defaults — works without extra signup):**

```env
SSLCOMMERZ_STORE_ID=testbox
SSLCOMMERZ_STORE_PASSWORD=qwerty
SSLCOMMERZ_SANDBOX=true
```

**bKash (sandbox — from developer portal):**

```env
BKASH_APP_KEY=
BKASH_APP_SECRET=
BKASH_USERNAME=
BKASH_PASSWORD=
BKASH_SANDBOX=true
```

**Nagad (sandbox — merchant portal):**

```env
NAGAD_MERCHANT_ID=
NAGAD_MERCHANT_NUMBER=
NAGAD_PUBLIC_KEY=
NAGAD_PRIVATE_KEY=
NAGAD_SANDBOX=true
```

**App URLs for redirects:**

```env
WEB_APP_URL=http://localhost:3000
```

## API

### Public / user

| Method | Path | Auth |
|--------|------|------|
| GET | `/billing/gateways` | — (lists enabled + configured) |
| POST | `/billing/checkout` | Bearer — body: `{ "gateway_id": "sslcommerz", "plan": "pro", "currency": "BDT" }` |

### Admin (`X-Admin-Key: $ADMIN_API_KEY`)

- `GET /admin/gateways/{id}/config` — masked credential status (no plaintext secrets)
- `PUT /admin/gateways/{id}/config` — save `{ "sandbox": true, "fields": { "sslcommerz_store_id": "testbox", ... } }`; empty secret field = keep existing
- `PUT` with `{ "clear": true }` — remove DB credentials for a gateway

| Method | Path | Description |
|--------|------|-------------|
| GET | `/admin/gateways` | List all gateways + enabled/configured flags |
| POST | `/admin/gateways/sync` | Refresh `configured` from env |
| PATCH | `/admin/gateways/{id}` | `{ "enabled": true }` (only if configured) |
| GET | `/admin/users` | List users (email, plan) |

## Quick test (SSLCommerz)

1. Add `ADMIN_API_KEY` to `v2/.env`, restart API.
2. `POST http://localhost:8080/admin/gateways/sync` with header `X-Admin-Key`.
3. `PATCH http://localhost:8080/admin/gateways/sslcommerz` body `{ "enabled": true }`.
4. Open http://localhost:3000/admin — toggle SSLCommerz on.
5. Login as user → future billing UI calls `POST /billing/checkout`.

Use the full admin panel at **http://localhost:3000/admin** (Users, Payments, Audit — see Step 11 in GETTING_STARTED.md).

## Dynamic control

- **Configured** = API has valid env credentials for that provider (auto on sync).
- **Enabled** = admin turned the gateway on for customer checkout.
- Checkout only allows gateways that are **both** configured and enabled.

## Not implemented yet

- Webhooks (payment confirmed → upgrade `users.plan`)
- Admin “login as user”
- PayPal / Paddle / Razorpay live checkout flows
- Full Nagad RSA signing

See [GETTING_STARTED.md](../GETTING_STARTED.md) Steps 10–12.
