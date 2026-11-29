# Sargow

Scalable mobile-first education and exam-preparation platform (Kerala PSC first, expandable to SSC, Banking, placements, and more).

## Monorepo

```
apps/
  api/      NestJS modular monolith + Prisma + PostgreSQL
  admin/    React + Vite admin CMS shell
  learner/  React + Vite study space for learners
  mobile/   Flutter app (Riverpod + GoRouter)
  website/  Public Sargow website
packages/
  shared/   Shared TS constants/types
infra/
  docker-compose.yml   Postgres + Redis + Mailpit
docs/
  architecture.md
  database.md
  environment.md
  question-bank.md
  quiz-player.md
  multi-tenancy.md
  organization-management.md
```

## Prerequisites

- Node.js 20+
- Flutter SDK
- Docker Desktop (for local Postgres/Redis)
- Windows: enable Developer Mode for Flutter plugin symlinks

## Quick start

```bash
# 1. Start infrastructure (Docker Desktop must be running)
npm run docker:up

# 2. Install JS workspace deps (from repo root)
npm install

# 3. API env + DB
cp apps/api/.env.example apps/api/.env
npm run prisma:generate
cd apps/api && npx prisma migrate deploy && npx prisma db seed && cd ../..

# 4. Run API and the web apps you need
npm run dev:api
npm run dev:admin
npm run dev:learner

# 5. Flutter
cd apps/mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

### Seeded admin

- Email: `admin@sargow.local`
- Password: `Admin@12345`
- Demo institute code: `DEMO-INST`

### Useful URLs

- API: `http://localhost:3000/api/v1`
- Health: `http://localhost:3000/api/v1/health`
- Swagger: `http://localhost:3000/docs`
- Admin: `http://localhost:5173`
- Study space: `http://localhost:5175` ([setup and build](apps/learner/README.md))
- Mailpit: `http://localhost:8025`

## MVP spine included

- NestJS modular domains: auth, users, exams, quizzes, mock-tests, blogs, study-materials, progress, subscriptions, leaderboards, feature-flags, admin dashboard, organizations
- Prisma schema for core EdTech entities (RBAC, question bank, attempts, subscriptions/payments, audit, analytics events)
- Multi-tenancy foundation: organizations, memberships, branches, academic years, tenant guards (`docs/multi-tenancy.md`)
- Server-side quiz start/submit scoring
- React admin shell with institute switcher + CMS navigation
- Flutter feature-first shell with Study / Quiz / Mock / Progress tabs
- Question Bank CMS (`docs/question-bank.md`)
- Flutter quiz player (`docs/quiz-player.md`)

After schema/permission changes:

```bash
cd apps/api && npx prisma migrate deploy && npx prisma db seed
```

## Priority order

MVP validation → retention → content quality → monetization → performance → scale
