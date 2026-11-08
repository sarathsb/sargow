# Institute enquiries (CRM)

Tenant routes under `organizations/:orgId/leads`, shown on the admin panel's **Enquiries** page.

| Method | Path | Permission |
|---|---|---|
| GET | `/leads`, `/leads/:leadId` | `lead.read` |
| POST | `/leads` | `lead.manage` |
| PATCH | `/leads/:leadId` | `lead.manage` |
| POST | `/leads/:leadId/activities` | `lead.manage` |
| POST | `/leads/:leadId/admit` | `lead.manage` + `student.create` |

- **Stages:** New → Contacted → Follow-up → Demo class → Admitted or Lost. Admitted is set only by `admit`, and an admitted enquiry can't be edited.
- **Admit** creates or links the student through `StudentsService` and needs an email. It does not enrol a batch or assign fees yet.
- **Access:** org-wide staff see every enquiry; branch staff see only their branches (`leadScopeWhere`). Out-of-scope enquiries return 404.
- **Super admins** also see enquiries across every institute: `GET /admin/institutes/leads` (permission `organization.read`).
- **Not built yet:** public enquiry form or QR capture, CSV import, assigning a counsellor, reminder notifications.

Existing memberships with explicit permission rows need `lead.read` and `lead.manage` granted; role defaults include them for owners, admins and staff.
