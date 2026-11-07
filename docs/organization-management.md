# Organization management

## APIs

- `GET /api/v1/organizations/mine`
- `GET /api/v1/organizations` (platform `organization.create`)
- `POST /api/v1/organizations` (platform `organization.create`)
- `GET /api/v1/organizations/:id`
- `PATCH /api/v1/organizations/:id` (tenant)
- `GET|POST /api/v1/organizations/:id/branches`
- `PATCH /api/v1/organizations/:id/branches/:branchId`
- `GET|POST /api/v1/organizations/:id/academic-years`
- `PATCH /api/v1/organizations/:id/academic-years/:yearId`
- `GET|POST /api/v1/organizations/:id/members`

## Admin UI

- Sidebar institute switcher (`X-Organization-Id`)
- `/institute` — profile, branches, academic years, create institute
- `/people` — courses, batches, students, staff, parents

## Seed

- Demo institute code: `DEMO-INST`
- Owner: `admin@vidhyamithru.local`
- Teacher: `teacher@vidhyamithru.local`
- Student: `student@vidhyamithru.local`
