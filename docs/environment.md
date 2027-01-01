# Environment variables

## API (`apps/api/.env`)

| Key | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis for jobs/cache (optional at MVP) |
| `JWT_ACCESS_SECRET` | Access token signing secret |
| `JWT_REFRESH_SECRET` | Refresh token signing secret |
| `JWT_ACCESS_TTL` | Access token lifetime |
| `JWT_REFRESH_TTL` | Refresh token lifetime |
| `CORS_ORIGINS` | Comma-separated allowed origins |
| `STORAGE_DRIVER` | `local` (default) or `s3` (S3/R2-compatible). Runtime key used by API. |
| `STORAGE_PROVIDER` | Legacy alias in some docs; prefer `STORAGE_DRIVER` |
| `S3_ENDPOINT` / `S3_BUCKET` / `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Required when `STORAGE_DRIVER=s3`. In production boot fails unless `S3_ENDPOINT` is a full `https://` address (Cloudflare R2: `https://<account id>.r2.cloudflarestorage.com`, without the bucket name) |
| `GOOGLE_CLIENT_IDS` | Web client ID(s) from `google-services.json` (`client_type` 3), comma-separated. Without it `POST /auth/google` answers 503 |
| `PAYMENT_PROVIDER` | Payment adapter key |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay Orders API (stub without keys in non-prod) |
| `RAZORPAY_WEBHOOK_SECRET` | Razorpay webhook HMAC (required in production) |
| `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_JSON` | Push via FCM HTTP v1 (service-account JSON on one line). In production boot fails when either is missing unless `ALLOW_FCM_STUB=true` is set explicitly (then no push is delivered and a warning is logged at boot), and when the JSON does not parse to an object (the content is never printed). Outside production the stub is on by default. |
| `QUEUE_ENABLED` | `auto` / `true` / `false` |
| `ALLOW_OTP_DEBUG` | Dev-only OTP `debugCode` response; ignored in production |
| `REMINDERS_CRON_ENABLED` | Set `false` on API when a dedicated worker runs the cron |

## Admin (`apps/admin/.env`)

| Key | Purpose |
|---|---|
| `VITE_API_BASE_URL` | API base, default `http://localhost:3000/api/v1` |

## Mobile

Pass compile-time API base:

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

Android emulator uses `10.0.2.2` for host localhost. iOS simulator can use `http://localhost:3000/api/v1`.
