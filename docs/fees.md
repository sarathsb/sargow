# Fees & payments (Phase 6)

## Models

- `FeePlan` — org-scoped plan (amount, installment count, optional year/course/batch)
- `FeeAssignment` — plan assigned to a student (gross/discount/net/paid)
- `FeeInstallment` — due dates + balances
- `FeeDiscount` — FIXED / PERCENT
- `Payment` — extended with `purpose` (`SUBSCRIPTION` | `INSTITUTE_FEE`), org/student/installment links
- `FeeReceipt` — issued on successful fee payment
- `FeeRefund` — refunds of a fee payment. Online ones are saved as `PENDING` before Razorpay is called and become `SUCCESS` when it accepts; if its answer is lost, refund the same amount again to finish it (never sent twice). Cash refunds are recorded at once
- `PaymentTransaction` — webhook/verify idempotency via `providerEventId`

## APIs

`/organizations/:orgId/fees`

| Method | Path | Permission |
|---|---|---|
| GET | `/plans` | `fee.read` |
| POST | `/plans` | `fee.manage` |
| GET | `/assignments` | `fee.read` |
| POST | `/assignments` | `fee.assign` |
| POST | `/assignments/:id/discounts` | `fee.discount` |
| POST | `/installments/:id/checkout` | `fee.pay` |
| POST | `/installments/:id/manual-payments` | `fee.collect` |
| GET | `/students/:studentProfileId/ledger` | `fee.read` |
| GET | `/reports/summary` | `fee.report` |
| GET | `/receipts` | `fee.read` |
| POST | `/refunds` | `fee.collect` |

Global payment endpoints:

| Method | Path | Notes |
|---|---|---|
| POST | `/payments/verify` | JWT; Razorpay client signature verify |
| POST | `/payments/webhooks/razorpay` | Public; HMAC webhook verify + idempotent capture |

## Razorpay

- `RazorpayClient` calls live Orders API when `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` are set
- Without keys: stub orders + `stub_` signatures accepted in verify/webhook
- Optional `RAZORPAY_WEBHOOK_SECRET` for webhook HMAC

## Visibility

- Staff/admin: full org fee data + reports + manual collect
- Students/parents: own / linked student assignments + online pay
- Receipts created automatically on success (manual or online)

## Admin

`/fees` — create plans, assign students, record cash, start online checkout, pending/overdue summary

## Migration

`apps/api/prisma/migrations/20261004200000_fees_payments/`
