# REST API

The API is mounted under `/api`. JSON responses usually contain `success` and `data`. Errors include a message and an appropriate HTTP status. The health endpoint reports connectivity without exposing database credentials.

## Authentication and requests

1. Request `GET /api/auth/csrf-token` and keep the response cookies.
2. Send the returned CSRF token in the `X-CSRF-Token` header for state-changing requests. Send cookies with requests, including login and registration.
3. Registration creates the account and returns a safe user profile without an authenticated session. The user must log in separately.
4. Successful login sets the HttpOnly session cookie. Use `GET /api/auth/me` to read the authenticated user's safe profile.
5. Logout uses CSRF protection and invalidates the session version. Protected routes check the session on the server.

The browser uses an explicit origin allow-list and credentialed requests. Never put tokens in URLs or browser storage. Demo sessions have additional write restrictions.

## Endpoint groups

| Method and path | Purpose |
| --- | --- |
| `GET /api/health` | Service and database readiness |
| `GET /api/auth/csrf-token` | Obtain CSRF state |
| `POST /api/auth/register`, `/login`, `/logout` | Account and session actions |
| `GET /api/auth/me` | Current user |
| `PATCH /api/users/profile`, `/password` | Update account details |
| `GET /api/users/profile-photo` | Read the current user's authenticated photo |
| `POST /api/users/profile-photo`, `DELETE /api/users/profile-photo` | Upload or remove a photo |
| `GET /api/categories` | List available categories |
| `GET /api/dashboard/summary` | Monthly summary |
| `GET /api/transactions`, `POST /api/transactions` | List or create ledger entries |
| `GET /api/transactions/:id`, `PATCH /api/transactions/:id`, `DELETE /api/transactions/:id` | Read, correct or soft-delete an entry |
| `GET /api/transactions/:id/history` | Correction history |
| `GET /api/transactions/recently-deleted`, `POST /api/transactions/:id/restore` | Review and restore deleted entries |
| `DELETE /api/transactions` | Clear the user's transactions with confirmation in the UI |
| `GET /api/reports/spending`, `/spending/export` | Basic report and CSV |
| `GET /api/reports/spending/compare`, `/spending/pdf-data` | Active-Pro comparison and PDF data |
| `GET /api/budgets`, `POST /api/budgets`, `PATCH /api/budgets/:id`, `DELETE /api/budgets/:id` | Active-Pro monthly category limits |
| `GET /api/savings-goals`, `POST /api/savings-goals` | Active-Pro goals |
| `PATCH /api/savings-goals/:goalId`, `DELETE /api/savings-goals/:goalId` | Update or remove a goal |
| `GET /api/savings-goals/:goalId/contributions`, `POST /api/savings-goals/:goalId/contributions` | List or add contributions |
| `PATCH /api/savings-goals/:goalId/contributions/:contributionId`, `DELETE` at the same path | Correct or remove a contribution |
| `POST /api/money-guide/guidance` | Rule-based guidance |
| `GET /api/payments/history` | Payment history |
| `POST /api/payments/create-order`, `/verify`, `/:orderId/reconcile` | Test checkout and server verification |

The public guide does not dispatch to Gemini. Internal chat routes require development-only gates and are not a public API feature.

## Example transaction

This fictional request uses a placeholder category ID. Replace it with an ID from the signed-in user's category list. Include the CSRF header and cookies.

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

On success, HTTP 201 returns a transaction. This example shows selected fields only.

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

Amounts are decimal strings in rupees on input and integer paise for calculations. Dates must be valid calendar dates or supported ISO timestamps. Corrections and restores can include a revision to detect stale changes.

## Example guidance

Send `POST /api/money-guide/guidance` with cookies and CSRF protection.

```json
{
  "tool": "purchaseAssistant",
  "amount": "2500.00"
}
```

The response contains a guidance object in `data`. It includes a rule-based mode, summary, facts, assumptions and recommendations. The server calculates financial values from the signed-in user's records. It can request clarification when the question is unclear.

The tool names are `askAi`, `spendingInsights`, `budgetPlanner`, `purchaseAssistant`, `savingsPlanner` and `monthlyReview`. The public `askAi` name is a compatibility identifier. It does not mean the public route calls Gemini. A savings plan also needs a month count; the question tool needs a question.

## Common parameters

- Dashboard: `month=YYYY-MM` and optional `recentLimit` from 1 to 10.
- Transactions: optional `type`, `categoryId`, `paymentMethod`, `search`, `startDate` and `endDate`. Sort by `date`, `amountPaise` or `createdAt` with `sortOrder=asc` or `desc`. Pages start at 1 and the limit is at most 50.
- Budgets: use `year` and `month` for listing. Creation also needs `categoryId` and a decimal-string `limitAmount`. Updating a budget changes its limit.
- Goals: create with `title`, `targetAmount` and an optional `targetDate`. Contributions take a decimal-string `amount`, optional date and note. Updates and deletions use revisions to prevent stale writes.
- Profile photos: send a multipart field named `photo`. The server accepts still JPEG, PNG or WebP images up to 5 MB and validates the image before storing it.

## Validation and limits

Zod validates route inputs. Ownership is checked in services; active Pro is checked on the server for restricted features. A contribution creation requires a UUID `Idempotency-Key` header to prevent duplicate submissions. Goal updates and deletions require the current revision.

Monthly reports use `period=month&year=2026&month=12`. Yearly reports use `period=year&year=2026`. Comparison also accepts two equal-duration, non-overlapping custom ranges of at most 366 days each. Periods use UTC and exclude future records beyond the effective cutoff.

Common outcomes include 400 for invalid input, 401 for missing or expired sessions, 403 for denied access or CSRF, 404 for unavailable records, 409 for conflicts and 429 for rate limits. Gateway or database failures must not grant membership.

CSV is returned as a file with formula protection. PDF report data is returned as JSON to the browser for PDF generation. Receipts require verified paid records. See the [payment flow](assets/diagrams/payment-flow.svg) and [authentication flow](assets/diagrams/authentication-flow.svg).
