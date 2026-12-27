# REST API

The API is mounted under `/api`. JSON responses usually contain `success` and `data`, with an optional `message`. Errors contain `success: false` and a message; validation errors can also include `errors` with `field` and `message`. The server derives ownership from the authenticated session, never from a client-supplied user ID.

## Authentication and requests

1. Call `GET /api/auth/csrf-token` with credentials enabled. Keep the cookie and the returned `data.csrfToken`.
2. Send cookies and `X-CSRF-Token` on mutations, including registration and login. The server compares the header with the CSRF cookie using a timing-safe comparison. It checks Origin against configured origins, or Referer when Origin is absent. Requests without either header still need the matching token.
3. Registration creates an account without a session. Log in separately. Login returns a safe user object and a CSRF token and sets the `token` HttpOnly cookie. The JWT includes the user ID and session version. The server verifies both before allowing protected requests.
4. `GET /api/auth/me` reads the current safe profile and returns `data.user` and `data.csrfToken`. It sets the CSRF cookie as well. Logout checks CSRF, clears the cookie and invalidates the matching session version when a valid token is present.

Production auth cookies are Secure, HttpOnly, SameSite=None and scoped to `/`. The CSRF cookie is not HttpOnly; it uses the same production Secure and SameSite settings. Development uses the configured non-production SameSite setting. Browser requests must use `credentials: 'include'`. The client can use the CSRF token returned in JSON when the API cookie is not readable from the frontend origin. Do not store JWTs in browser storage.

| Method and path | Access and behavior |
| --- | --- |
| `GET /api/health` | Public readiness check |
| `GET /api/auth/csrf-token` | Public; issues CSRF cookie and token |
| `POST /api/auth/register` | CSRF and auth rate limit; creates account only |
| `POST /api/auth/login` | CSRF and auth rate limit; creates session |
| `POST /api/auth/logout` | CSRF; clears a valid session |
| `GET /api/auth/me` | Authenticated safe profile |

Registration takes `name` (trimmed 2–80 characters), `email` (valid, trimmed, lowercase, max 254), `password` (at least 8 characters, a letter and a number, max 72 UTF-8 bytes) and matching `confirmPassword`. Login takes `email` and a nonempty `password`. Invalid credentials return 401; duplicate email returns 409.

Example registration body

```json
{
  "name": "Example Student",
  "email": "student@example.test",
  "password": "ExamplePass123",
  "confirmPassword": "ExamplePass123"
}
```

Successful registration returns 201 with `data.user` and no auth cookie. Successful login returns 200 with `data.user` and `data.csrfToken`; the JWT is not in JSON. A missing or expired session returns 401 on protected reads.

## Account and categories

| Method and path | Body or result |
| --- | --- |
| `PATCH /api/users/profile` | Full account, CSRF; `{ "name": "Example Student" }`, same name limits as registration; 200 with user |
| `PATCH /api/users/password` | Full account, CSRF; `currentPassword`, `newPassword`, `confirmNewPassword`. New password follows registration rules, must match confirmation and differ from current. 200 on success; 400 for incorrect current password |
| `POST /api/users/profile-photo` | Full account, CSRF; multipart field `photo`. Still JPEG, PNG or WebP up to 5 MB, max 4096 pixels per dimension. Server re-encodes a 256 × 256 avatar |
| `GET /api/users/profile-photo` | Authenticated private avatar; no-store response |
| `DELETE /api/users/profile-photo` | Full account, CSRF; removes the photo reference and queues cleanup |
| `GET /api/categories` | Authenticated; optional `type=income` or `expense` |

Photo updates return a safe user DTO. Invalid images return 400, conflicting changes 409 and provider failures 503. Demo sessions cannot change account settings.

## Transactions

All routes require authentication. Mutations also require CSRF. The server checks the category is accessible and matches the transaction type.

| Method and path | Contract |
| --- | --- |
| `GET /api/transactions` | Optional filters below; 200 with `transactions`, `pagination` and `summary` |
| `POST /api/transactions` | Required `type`, `amount`, `categoryId`, `date`; optional `title`, `paymentMethod`, `note`. 201 with `data.transaction` |
| `GET /api/transactions/:id` | 200 with owned transaction; 404 if unavailable |
| `PATCH /api/transactions/:id` | At least one editable field; optional integer `revision`. 200 with updated transaction; 409 for a stale revision |
| `GET /api/transactions/:id/history` | 200 with timestamped before/after snapshots |
| `DELETE /api/transactions/:id` | Optional `revision` query; 200 with deleted ID, time and revision |
| `GET /api/transactions/recently-deleted` | Paginated owned entries still within the recovery window |
| `POST /api/transactions/:id/restore` | Optional JSON `revision`; 200 with restored transaction |
| `DELETE /api/transactions` | Soft-delete all active owned entries; demo restrictions apply |

`type` is `income` or `expense`. Amounts are positive decimal strings with at most two fractional digits, up to ₹100 crore. The server converts to integer paise. Title is optional, max 120 characters; note max 500. Payment method is optional `Cash` or `Digital / UPI`; null or empty clears it on update. Dates must be valid calendar dates or supported ISO timestamps. IDs must be valid ObjectIds.

List filters are `type`, `categoryId`, `paymentMethod`, `search` (max 100 characters), `startDate` and `endDate`. Date-only end dates include the UTC day. `sortBy` is `date`, `amountPaise` or `createdAt`; default `date`. `sortOrder` is `asc` or `desc`, default `desc`. `page` defaults to 1; `limit` defaults to 10 and ranges from 1 to 50. A stale revision returns 409. Deleted entries can be restored for 30 days; cleanup permanently removes expired entries. Active reports exclude deleted entries.

Example creation body; replace the category ID with an accessible expense category

```json
{
  "type": "expense",
  "title": "Practice notebook",
  "amount": "125.50",
  "categoryId": "000000000000000000000001",
  "date": "2026-12-01",
  "paymentMethod": "Cash"
}
```

A 201 response includes the saved transaction. Selected fields

```json
{
  "success": true,
  "message": "Transaction saved successfully",
  "data": {
    "transaction": {
      "type": "expense",
      "title": "Practice notebook",
      "amountPaise": 12550
    }
  }
}
```

## Reports and budgets

| Method and path | Contract |
| --- | --- |
| `GET /api/dashboard/summary` | Authenticated; optional `month=YYYY-MM` and `recentLimit` 1–10 |
| `GET /api/reports/spending` | Authenticated; `period=month&year=2026&month=12` or `period=year&year=2026` |
| `GET /api/reports/spending/export` | Same period query; CSV download with formula protection |
| `GET /api/reports/spending/compare` | Active Pro; month/year query above or `period=custom` with `startDate`, `endDate`, `compareStartDate`, `compareEndDate` |
| `GET /api/reports/spending/pdf-data` | Active Pro; month/year query plus optional `comparison=none|previous|custom`. Custom requires the four dates above. Returns JSON for browser PDF generation |
| `GET /api/budgets` | Active Pro; required `year` and `month`, current or past UTC month |
| `POST /api/budgets` | Active Pro, CSRF; `categoryId`, `year`, `month`, `limitAmount`. 201; duplicate category/month 409 |
| `PATCH /api/budgets/:id` | Active Pro, CSRF; `limitAmount` only. 200 |
| `DELETE /api/budgets/:id` | Active Pro, CSRF; deletes the limit, not transactions. 200 |

Budget amounts are decimal strings. A create body can be `{ "categoryId": "000000000000000000000001", "year": 2026, "month": 12, "limitAmount": "10000.00" }`. The category must be an accessible expense category. Spending and remaining amounts are derived from active expenses through the current time. Report periods use UTC; future periods are rejected. Custom comparison periods must be valid, equal in length, non-overlapping, at most 366 days each and not in the future. Undefined percentage changes and zero-income savings rates are null. PDF data is bounded; CSV exports are separately limited. See report validators and services for current limits.

## Savings goals

All routes require active Pro. Mutations require CSRF and a full account. Expiry preserves records. Contributions record progress only; they do not transfer money or change transactions.

| Method and path | Contract |
| --- | --- |
| `GET /api/savings-goals` | Optional `before` cursor and `limit` 1–20, default 20 |
| `POST /api/savings-goals` | Strict body: `title` (1–80), `targetAmount` (decimal string), optional `targetDate` (UTC date or null). 201 |
| `PATCH /api/savings-goals/:goalId` | At least one editable field plus required integer `revision`. 200 or 409 if stale |
| `DELETE /api/savings-goals/:goalId` | Body `{ "revision": 0 }` with current revision. Deletes goal and contributions atomically |
| `GET /api/savings-goals/:goalId/contributions` | Optional `before` cursor and `limit` 1–50, default 20 |
| `POST /api/savings-goals/:goalId/contributions` | UUID `Idempotency-Key` header; `amount`, optional `contributionDate` and `note` (max 160). 201 new, 200 replay |
| `PATCH /api/savings-goals/:goalId/contributions/:contributionId` | At least one of amount, contributionDate or note, plus required `revision` |
| `DELETE /api/savings-goals/:goalId/contributions/:contributionId` | Body with required `revision`. 200 with updated goal progress |

For example, create `{ "title": "Laptop", "targetAmount": "45000.00", "targetDate": "2027-12-31" }`, then submit `{ "amount": "500.00", "note": "Monthly savings" }` with a new UUID header. The contribution date defaults to today in UTC; future dates are rejected. Target dates may be in the past. Amounts use the same positive decimal-string limit as transactions.

A repeated key with the same normalized original payload returns the existing contribution, even after correction. Different payloads or a retry after removal return 409. A user can have 20 goals and 500 distinct contribution submissions per goal; removing a contribution does not free its key or submission allowance. Goal and contribution revisions prevent stale changes. Missing or unowned resources return 404.

## Payments

| Method and path | Contract |
| --- | --- |
| `GET /api/payments/history` | Authenticated history, membership expiry and days remaining |
| `POST /api/payments/create-order` | Full account, CSRF; 201 with `orderId`, `amount` (19900 paise), `currency` and public `keyId` |
| `POST /api/payments/verify` | Full account, CSRF; `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`. 200 with status, user or null, order and payment IDs |
| `POST /api/payments/:orderId/reconcile` | Full account, CSRF; optional `{ "checkoutClosed": true }`. 200 with status and receipt eligibility |

The server verifies the HMAC signature and checks the gateway payment against the stored owned order, amount and currency. Only a captured payment grants Pro. Authorized or created attempts remain pending; failed attempts do not grant access. A closed checkout can be marked cancelled only when the gateway confirms a created order with no attempts. Recheck can discover a later capture.

Verification and reconciliation share atomic fulfillment. A unique payment ID and MongoDB transaction prevent a second extension. A successful renewal adds 30 days to an unexpired membership, otherwise to the current time. Provider or transaction failures do not grant membership. Paid receipts require an eligible recorded timestamp; missing historical details are not invented. Razorpay is restricted to Test Mode.

## Money Guide and errors

`POST /api/money-guide/guidance` requires authentication and CSRF. `tool` is one of `askAi`, `spendingInsights`, `budgetPlanner`, `purchaseAssistant`, `savingsPlanner` or `monthlyReview`. The first requires a `question` of 1–300 characters. Budget, purchase and savings tools require a decimal-string `amount`. Purchase may include a different `comparisonAmount`; savings also requires integer `months` from 1–120. Other fields are rejected.

For example, `{ "tool": "purchaseAssistant", "amount": "2500.00" }` returns guidance in `data` with recorded facts, assumptions and recommendations. Unclear questions can return a clarification. The public route uses local rules, not Gemini. Internal chat routes require separate development gates and are unavailable in production.

| Status | Typical meaning |
| --- | --- |
| 400 | Invalid input, ID, date or signature |
| 401 | Missing/expired session or invalid login |
| 403 | CSRF/origin check, demo restriction or inactive Pro |
| 404 | Missing or unowned resource |
| 409 | Duplicate, stale revision, capacity or idempotency conflict |
| 413 | Request or export exceeds a configured bound |
| 429 | Rate limit |
| 503 | Database, provider or required transaction capability unavailable |

See [database rules](DATABASE.md) for integrity constraints and [architecture](ARCHITECTURE.md) for request handling. Route validators and services remain authoritative for exact contracts.
