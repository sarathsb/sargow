# Vidhyamithru deploy notes (Phase 8)

## Local stack

```bash
npm run docker:up          # postgres + redis + mailpit
npm run db:setup           # migrate + seed
npm run dev:api            # API (inline queues if Redis down)
```

Full compose with API + worker images:

```bash
# Set secrets in env before production:
# JWT_*, RAZORPAY_*, FCM_SERVER_KEY, STORAGE_DRIVER=s3 + S3_*
npm run docker:up:stack
```

## Process roles

| Process | Cron reminders | BullMQ workers | HTTP |
|---------|----------------|----------------|------|
| `api` (`node dist/main.js`) | `REMINDERS_CRON_ENABLED=false` when worker present | optional in-process | yes |
| `worker` (`node dist/worker.js`) | `REMINDERS_CRON_ENABLED=true` | yes | no |

## Health

- `GET /api/v1/health` — liveness
- `GET /api/v1/health/ready` — DB + Redis optional status + payments/FCM configured flags

## Production requirements (ops-owned)

1. Real `RAZORPAY_*` + webhook secret; `ALLOW_PAYMENT_STUB=false`
2. Real `FCM_SERVER_KEY` (or HTTP v1 later); `ALLOW_FCM_STUB=false`
3. `REDIS_URL` + `QUEUE_ENABLED=true`
4. `STORAGE_DRIVER=s3` with credentials (or equivalent object store)
5. HTTPS termination in front of API; Flutter release `API_BASE_URL=https://...`
6. Postgres backups / restore drills (schedule outside this repo)
