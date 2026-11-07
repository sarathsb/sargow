# Database

PostgreSQL + Prisma.

## Design notes

- UUID primary keys for externally exposed IDs
- Soft deletes (`deleted_at`) on content/user entities
- JSON/JSONB for localized content and flexible metadata
- Hard FK constraints + indexes on hot paths
- Large tables (`attempt_answers`, `analytics_events`, `audit_logs`, `notifications`) kept append-friendly for later partitioning

## Critical transactional flows

- Quiz / mock submission + scoring
- Payment verification → subscription activation
- Admin publish operations (with audit log)

## Local

```bash
npm run docker:up
cd apps/api
npx prisma migrate dev --name init
npx prisma db seed
```
