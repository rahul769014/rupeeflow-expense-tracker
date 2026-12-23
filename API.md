# REST API Specification (`API.md`)

**Document Status:** Draft — Pending Stakeholder Review  
**Product Name:** RupeeFlow *(Project Workspace Folder: `Expense Tracker`)*  
**Baseline Documents:** `PRD.md` (v1.1), `DESIGN.md`, `ARCHITECTURE.md` (Approved), `DATABASE.md`  
**Last Updated:** December 17, 2026

---

## 1. API Conventions & Overview

- **Base URL Path:** `/api` (e.g., `http://localhost:5000/api` in development; `https://<api-domain>/api` in production).
- **Data Format:** `application/json; charset=utf-8` for all request and response bodies.
- **Currency & Monetary Precision:**
  - **Requests:** Clients submit INR rupee amounts in `amount` (finite positive number `> 0`, at most `2` decimal places, max `1000000000` / ₹100 Crore). The backend converts `amount` to integer paise via `Math.round(amount * 100)` before storing `amountPaise`.
  - **Responses:** Endpoints return exact integer `amountPaise` (source of truth for arithmetic) alongside derived `amount` (`amountPaise / 100`) for convenient UI rendering and edit-form pre-filling.
- **Standard Success Envelope:**
  ```json
  {
    "success": true,
    "message": "Optional human-readable status message",
    "data": {}
  }
  ```
- **Standard Error Envelope:**
  ```json
  {
    "success": false,
    "message": "Human-readable error summary",
    "errors": [
      { "field": "amount", "message": "Amount must be greater than 0" }
    ]
  }
  ```
  *(The `errors` array is included for `400` validation errors and omitted for general errors.)*

---

## 2. Authentication, Cookies & CSRF Security

### 2.1 Cookie-Based JWT Authentication
- On successful registration or login, the server signs a JWT (`{ userId }`, HS256) and sets it in an `HttpOnly` cookie named **`token`**:
  - `httpOnly: true` (inaccessible to client JavaScript)
  - `sameSite`: `'lax'` (dev / same-site) or `'none'` (cross-origin HTTPS prod)
  - `secure`: `false` in development (`localhost`), `true` in production (`HTTPS`)
  - `path: '/'`, `maxAge`: matches `JWT_EXPIRES_IN` (e.g., 7 days)
- The raw JWT is **never** returned in JSON response bodies or stored in `localStorage`.
- Every frontend `fetch` / `axios` call must include `credentials: 'include'`.

### 2.2 CSRF Protection (Double-Submit Token + Origin Check)
- A non-`HttpOnly` cookie named **`csrfToken`** is issued on `GET /api/auth/csrf-token` (called on SPA startup) and refreshed on login/register.
- All state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) must send the token value in the **`X-CSRF-Token`** request header.
- `csrfMiddleware` verifies:
  1. `req.headers['x-csrf-token']` exists and matches `req.cookies.csrfToken` (constant-time comparison).
  2. `Origin` (or `Referer`) matches the configured `CLIENT_URL` allow-list.
- Failed CSRF checks return **`403 Forbidden`**.

### 2.3 Authorization & Rate Limiting
- **Protected Endpoints:** Require valid `token` cookie verified by `requireAuth` (`req.user = { id }`). Unauthenticated or expired sessions return **`401 Unauthorized`**.
- **Per-User Isolation:** Every transaction query, update, delete, and dashboard aggregation scopes strictly by `userId: req.user.id`. Accessing or modifying another user's transaction ID returns **`404 Not Found`**.
- **Rate Limiting:** `POST /api/auth/register` and `POST /api/auth/login` enforce stricter auth rate limits (e.g., `10–20` requests per 15 minutes per IP) returning **`429 Too Many Requests`**.

---

## 3. MVP Endpoint Summary

| Group | Method | Endpoint | Auth | CSRF | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **System** | `GET` | `/api/health` | Public | No | Server & MongoDB readiness check |
| **Auth** | `GET` | `/api/auth/csrf-token` | Public | No | Issue/refresh CSRF cookie & token |
| **Auth** | `POST` | `/api/auth/register` | Public | Yes | Create account (`name`, `email`, `password`, `confirmPassword`) |
| **Auth** | `POST` | `/api/auth/login` | Public | Yes | Authenticate user & set `HttpOnly` JWT cookie |
| **Auth** | `POST` | `/api/auth/logout` | Required | Yes | Clear `token` cookie |
| **Auth** | `GET` | `/api/auth/me` | Required | No | Hydrate authenticated user session |
| **Users** | `PATCH` | `/api/users/profile` | Required | Yes | Update display name |
| **Users** | `PATCH` | `/api/users/password` | Required | Yes | Change password (`currentPassword`, `newPassword`, `confirmNewPassword`) |
| **Categories** | `GET` | `/api/categories` | Required | No | List the 14 seeded MVP default categories |
| **Dashboard** | `GET` | `/api/dashboard/summary` | Required | No | KPIs, monthly summary, 6-month Cash Flow, Category Breakdown, recent items |
| **Transactions** | `GET` | `/api/transactions` | Required | No | Search, filter, sort, paginate transaction history + filtered summary |
| **Transactions** | `GET` | `/api/transactions/:id` | Required | No | Get full details of a single owned transaction |
| **Transactions** | `POST` | `/api/transactions` | Required | Yes | Create income or expense transaction |
| **Transactions** | `PATCH` | `/api/transactions/:id` | Required | Yes | Update an owned transaction |
| **Transactions** | `DELETE` | `/api/transactions/:id` | Required | Yes | Delete an owned transaction |

---

## 4. Detailed Endpoint Specifications

### 4.1 System Health

#### `GET /api/health`
- **Auth / CSRF:** Public / No.
- **200 OK (Connected):**
  ```json
  {
    "success": true,
    "data": {
      "status": "ok",
      "database": "connected",
      "timestamp": "2026-12-08T13:00:00.000Z"
    }
  }
  ```
- **503 Service Unavailable (DB Down):**
  ```json
  {
    "success": false,
    "message": "Service temporarily unavailable"
  }
  ```

---

### 4.2 Authentication (`/api/auth`)

#### `GET /api/auth/csrf-token`
Issues or refreshes the `csrfToken` cookie so the SPA can attach `X-CSRF-Token` on `register`, `login`, and subsequent mutations.
- **Auth / CSRF:** Public / No.
- **200 OK:**
  ```json
  {
    "success": true,
    "data": {
      "csrfToken": "a9f3e8c2d1b4..."
    }
  }
  ```

#### `POST /api/auth/register`
Creates a new user account and immediately starts an authenticated session.
- **Auth / CSRF:** Public / **Yes (`X-CSRF-Token`)** | **Rate Limited**
- **Validation Rules:**
  - `name`: required string, trimmed, `2–80` characters.
  - `email`: required valid email, normalized (`trim`, `lowercase`), max `254` chars.
  - `password`: required string, minimum `8` characters and maximum `72` UTF-8 bytes (`Buffer.byteLength(password, 'utf8') <= 72` for bcrypt safety), at least 1 letter and 1 number.
  - `confirmPassword`: required string, must strictly equal `password`.
- **Request Body:**
  ```json
  {
    "name": "Arjun Mehta",
    "email": "arjun.mehta@gmail.com",
    "password": "Password123",
    "confirmPassword": "Password123"
  }
  ```
- **201 Created:** *(Sets `HttpOnly` `token` cookie + refreshes `csrfToken` cookie)*
  ```json
  {
    "success": true,
    "message": "Account created successfully",
    "data": {
      "user": {
        "id": "6755a1b2c3d4e5f607182901",
        "name": "Arjun Mehta",
        "email": "arjun.mehta@gmail.com",
        "createdAt": "2026-12-08T13:05:00.000Z"
      }
    }
  }
  ```
- **Error Responses:** `400` validation error (e.g., passwords do not match), `403` CSRF mismatch, `409` `"An account with this email already exists"`, `429` rate limit exceeded.

#### `POST /api/auth/login`
Authenticates an existing user.
- **Auth / CSRF:** Public / **Yes (`X-CSRF-Token`)** | **Rate Limited**
- **Validation Rules:**
  - `email`: required valid email (trimmed, lowercased).
  - `password`: required non-empty string.
- **Request Body:**
  ```json
  {
    "email": "arjun.mehta@gmail.com",
    "password": "Password123"
  }
  ```
- **200 OK:** *(Sets `HttpOnly` `token` cookie + refreshes `csrfToken` cookie)*
  ```json
  {
    "success": true,
    "message": "Logged in successfully",
    "data": {
      "user": {
        "id": "6755a1b2c3d4e5f607182901",
        "name": "Arjun Mehta",
        "email": "arjun.mehta@gmail.com",
        "createdAt": "2026-12-08T13:05:00.000Z"
      }
    }
  }
  ```
- **401 Unauthorized (Wrong email OR wrong password — non-revealing):**
  ```json
  {
    "success": false,
    "message": "Invalid email or password"
  }
  ```

#### `POST /api/auth/logout`
Clears the `token` cookie (`res.clearCookie('token', cookieOptions)`).
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **200 OK:**
  ```json
  {
    "success": true,
    "message": "Logged out successfully",
    "data": null
  }
  ```

#### `GET /api/auth/me`
Returns the currently authenticated user profile for SPA session hydration on reload.
- **Auth / CSRF:** **Required** / No
- **200 OK:**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "6755a1b2c3d4e5f607182901",
        "name": "Arjun Mehta",
        "email": "arjun.mehta@gmail.com",
        "createdAt": "2026-12-08T13:05:00.000Z"
      }
    }
  }
  ```
- **401 Unauthorized:** Missing, invalid, or expired `token` cookie.

---

### 4.3 User Profile & Settings (`/api/users`)

#### `PATCH /api/users/profile`
Updates the authenticated user's display name (`/settings` page). *(Email remains immutable in MVP to avoid unverified email changes.)*
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **Validation Rules:** `name`: required string, trimmed, `2–80` characters.
- **Request Body:**
  ```json
  {
    "name": "Arjun K. Mehta"
  }
  ```
- **200 OK:**
  ```json
  {
    "success": true,
    "message": "Profile updated successfully",
    "data": {
      "user": {
        "id": "6755a1b2c3d4e5f607182901",
        "name": "Arjun K. Mehta",
        "email": "arjun.mehta@gmail.com",
        "createdAt": "2026-12-08T13:05:00.000Z"
      }
    }
  }
  ```

#### `PATCH /api/users/password`
Updates the authenticated user's password after verifying `currentPassword`.
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **Validation Rules:**
  - `currentPassword`: required non-empty string.
  - `newPassword`: required string, minimum `8` characters and maximum `72` UTF-8 bytes (`Buffer.byteLength(newPassword, 'utf8') <= 72` for bcrypt safety), at least 1 letter and 1 number, must differ from `currentPassword`.
  - `confirmNewPassword`: required string, must strictly equal `newPassword`.
- **Request Body:**
  ```json
  {
    "currentPassword": "Password123",
    "newPassword": "NewPassword456",
    "confirmNewPassword": "NewPassword456"
  }
  ```
- **200 OK:**
  ```json
  {
    "success": true,
    "message": "Password updated successfully",
    "data": null
  }
  ```
- **Errors:** `400` validation error (`newPassword` mismatch or same as current), `401` `"Current password is incorrect"`.

---

### 4.4 Categories (`/api/categories`)

#### `GET /api/categories`
Returns the **14 seeded MVP default categories** (`isDefault: true`, `userId: null`).
- **Auth / CSRF:** **Required** / No
- **Query Parameters:**
  - `type` *(optional)*: `'income'` or `'expense'`
- **200 OK:**
  ```json
  {
    "success": true,
    "data": {
      "categories": [
        {
          "id": "6755a2000000000000000001",
          "name": "Salary",
          "slug": "salary",
          "type": "income",
          "isDefault": true
        },
        {
          "id": "6755a2000000000000000006",
          "name": "Food & Dining",
          "slug": "food-and-dining",
          "type": "expense",
          "isDefault": true
        }
      ]
    }
  }
  ```
- **400 Bad Request:** Invalid `type` query value.

---

### 4.5 Dashboard (`/api/dashboard`)

#### `GET /api/dashboard/summary`
Computes all Dashboard KPIs, Monthly Summary, 6-month Cash Flow chart series, Category Expense Breakdown chart data, and Recent Transactions strictly for `req.user.id`.
- **Auth / CSRF:** **Required** / No
- **Query Parameters:**
  - `month` *(optional)*: `YYYY-MM` format (defaults to current calendar month, e.g., `"2026-10"`).
  - `recentLimit` *(optional)*: integer `1–10` (default `6`).
- **200 OK:**
  ```json
  {
    "success": true,
    "data": {
      "overall": {
        "totalIncomePaise": 6500000,
        "totalIncome": 65000,
        "totalExpensesPaise": 1980000,
        "totalExpenses": 19800,
        "availableBalancePaise": 4520000,
        "availableBalance": 45200
      },
      "monthlySummary": {
        "month": "2026-10",
        "incomePaise": 6500000,
        "income": 65000,
        "expensesPaise": 1980000,
        "expenses": 19800,
        "netPaise": 4520000,
        "net": 45200,
        "previousMonth": {
          "month": "2026-09",
          "incomePaise": 5780000,
          "income": 57800,
          "expensesPaise": 2067000,
          "expenses": 20670
        },
        "incomeChangePercent": 12.46,
        "expenseChangePercent": -4.21
      },
      "monthlyCashFlow": [
        { "month": "2026-05", "label": "May", "incomePaise": 5400000, "income": 54000, "expensesPaise": 2800000, "expenses": 28000 },
        { "month": "2026-10", "label": "Oct", "incomePaise": 6500000, "income": 65000, "expensesPaise": 1980000, "expenses": 19800 }
      ],
      "categoryExpenseBreakdown": [
        {
          "categoryId": "6755a2000000000000000008",
          "name": "Housing/Rent",
          "slug": "housing-rent",
          "totalPaise": 1450000,
          "total": 14500,
          "percentage": 73.23,
          "transactionCount": 1
        },
        {
          "categoryId": "6755a2000000000000000006",
          "name": "Food & Dining",
          "slug": "food-and-dining",
          "totalPaise": 124000,
          "total": 1240,
          "percentage": 6.26,
          "transactionCount": 1
        }
      ],
      "recentTransactions": [
        {
          "id": "6755a3000000000000000010",
          "type": "expense",
          "title": "Swiggy Instamart Groceries",
          "amountPaise": 124000,
          "amount": 1240,
          "category": {
            "id": "6755a2000000000000000006",
            "name": "Food & Dining",
            "slug": "food-and-dining",
            "type": "expense"
          },
          "date": "2026-10-14T00:00:00.000Z",
          "paymentMethod": "Digital / UPI",
          "note": ""
        }
      ]
    }
  }
  ```
  *(Note: When `previousMonth` income or expenses is `0`, `incomeChangePercent` / `expenseChangePercent` returns `null` rather than dividing by zero. When no transactions exist, arrays return `[]` and totals return `0`.)*

---

### 4.6 Transactions (`/api/transactions`)

#### `GET /api/transactions`
Retrieves a paginated, filtered, sorted list of the authenticated user's transactions along with filtered summary totals.
- **Auth / CSRF:** **Required** / No
- **Query Parameters:**

| Parameter | Type | Default | Validation / Behavior |
| :--- | :--- | :--- | :--- |
| `type` | `String` | *(all)* | Optional `'income'` or `'expense'`. |
| `categoryId` | `ObjectId` | *(all)* | Optional valid `ObjectId` matching a category. |
| `paymentMethod` | `String` | *(all)* | Optional `'Cash'` or `'Digital / UPI'`. |
| `search` | `String` | `""` | Optional trimmed keyword (`max 100` chars); escaped regex case-insensitive match on `title` or `note`. |
| `startDate` | `ISO Date` | *(none)* | Optional inclusive start date (`YYYY-MM-DD` → `00:00:00.000Z`). |
| `endDate` | `ISO Date` | *(none)* | Optional inclusive end date (`YYYY-MM-DD` → `23:59:59.999Z`). Must be `>= startDate` if both provided. |
| `sortBy` | `String` | `'date'` | Allow-listed: `'date'`, `'amountPaise'`, `'createdAt'`. |
| `sortOrder` | `String` | `'desc'` | `'asc'` or `'desc'`. Secondary tie-breaker `_id: -1` ensures deterministic pagination. |
| `page` | `Integer` | `1` | Integer `>= 1`. |
| `limit` | `Integer` | `10` | Integer `1–50`. |

- **Example Request:**
  `GET /api/transactions?type=expense&paymentMethod=Digital%20%2F%20UPI&search=swiggy&startDate=2026-10-01&endDate=2026-10-31&sortBy=date&sortOrder=desc&page=1&limit=10`
- **200 OK:**
  ```json
  {
    "success": true,
    "data": {
      "transactions": [
        {
          "id": "6755a3000000000000000010",
          "type": "expense",
          "title": "Swiggy Instamart Groceries",
          "amountPaise": 124000,
          "amount": 1240,
          "category": {
            "id": "6755a2000000000000000006",
            "name": "Food & Dining",
            "slug": "food-and-dining",
            "type": "expense"
          },
          "date": "2026-10-14T00:00:00.000Z",
          "paymentMethod": "Digital / UPI",
          "note": "Weekly groceries",
          "createdAt": "2026-10-14T14:20:00.000Z",
          "updatedAt": "2026-10-14T14:20:00.000Z"
        }
      ],
      "pagination": {
        "page": 1,
        "limit": 10,
        "totalItems": 1,
        "totalPages": 1,
        "hasNextPage": false,
        "hasPrevPage": false
      },
      "summary": {
        "filteredCount": 1,
        "totalInflowPaise": 0,
        "totalInflow": 0,
        "totalOutflowPaise": 124000,
        "totalOutflow": 1240,
        "netPaise": -124000,
        "net": -1240
      }
    }
  }
  ```

#### `GET /api/transactions/:id`
Retrieves full details of a single transaction owned by `req.user.id`.
- **Auth / CSRF:** **Required** / No
- **Path Parameter:** `id` (valid MongoDB `ObjectId`).
- **200 OK:** Returns `{ success: true, data: { transaction: { ... } } }`.
- **Errors:** `400` invalid ObjectId format, `404` transaction not found or belongs to another user.

#### `POST /api/transactions`
Creates a new income or expense transaction bound strictly to `req.user.id`.
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **Validation Rules:**
  - `type`: required `'income'` or `'expense'`.
  - `amount`: required finite number `> 0`, max `2` decimal places, max `1000000000` (₹100 Crore). Converted server-side to `amountPaise`.
  - `categoryId`: required valid `ObjectId`; category must exist and satisfy `category.type === type`.
  - `date`: required valid ISO date string.
  - `title`: **optional** string, trimmed, max `120` chars (defaults to `""`).
  - `paymentMethod`: **optional** `'Cash'` or `'Digital / UPI'` (omitted if `null`/`""`/absent).
  - `note`: **optional** string, trimmed, max `500` chars (defaults to `""`).
- **Request Body Example:**
  ```json
  {
    "type": "expense",
    "title": "Swiggy Dinner Order",
    "amount": 640,
    "categoryId": "6755a2000000000000000006",
    "date": "2026-10-15",
    "paymentMethod": "Digital / UPI",
    "note": "Paid via UPI"
  }
  ```
- **201 Created:**
  ```json
  {
    "success": true,
    "message": "Transaction saved successfully",
    "data": {
      "transaction": {
        "id": "6755a3000000000000000011",
        "type": "expense",
        "title": "Swiggy Dinner Order",
        "amountPaise": 64000,
        "amount": 640,
        "category": {
          "id": "6755a2000000000000000006",
          "name": "Food & Dining",
          "slug": "food-and-dining",
          "type": "expense"
        },
        "date": "2026-10-15T00:00:00.000Z",
        "paymentMethod": "Digital / UPI",
        "note": "Paid via UPI",
        "createdAt": "2026-10-15T19:10:00.000Z",
        "updatedAt": "2026-10-15T19:10:00.000Z"
      }
    }
  }
  ```

#### `PATCH /api/transactions/:id`
Updates an existing transaction owned by `req.user.id` (`findOneAndUpdate({ _id, userId })`).
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **Validation Rules:**
  - At least one updatable field (`type`, `title`, `amount`, `categoryId`, `date`, `paymentMethod`, `note`) must be provided.
  - Same field constraints as `POST /api/transactions`.
  - If `type` or `categoryId` is updated, the backend checks `category.type === effectiveType` (preventing mismatched type/category combinations).
  - Sending `paymentMethod: null` or `""` clears the optional field (`$unset`).
  - `userId` cannot be modified (`immutable` / stripped).
- **200 OK:** Returns `{ success: true, message: "Transaction updated successfully", data: { transaction: { ... } } }`.
- **Errors:** `400` validation/cast error, `404` transaction not found or not owned.

#### `DELETE /api/transactions/:id`
Moves an active owned transaction to Recently Deleted. An optional revision query rejects stale changes with 409.
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **200 OK:**
  ```json
  {
    "success": true,
    "message": "Transaction deleted successfully",
    "data": {
      "deletedId": "6755a3000000000000000011"
    }
  }
  ```
- **Errors:** `400` invalid ObjectId, `404` transaction not found or not owned.

#### `DELETE /api/transactions`
Moves all active owned transactions to Recently Deleted. The demo restriction remains in force. Blocked (`403`) for the shared demo account (`demo@rupeeflow.app`).
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **200 OK:** `{ success: true, message: "All transactions cleared successfully", data: { deletedCount } }`.

---

### 4.7 Payments (`/api/payments` — Post-Core-MVP Razorpay Test Mode)

#### `GET /api/payments/history`
Retrieves Razorpay Test Mode order records owned by `req.user.id`, sorted reverse chronologically (`createdAt: -1`), along with the current `membershipExpiresAt` and `daysRemaining`. `created` records are presented as `pending`. Each payment includes `verifiedAt`, `lastReconciledAt`, `paymentMethod`, `lastAttemptPaymentId`, `receiptAvailable`, and `isDemo`. `receiptAvailable` is true only for paid records with the existing verification/update timestamp. Older paid responses may omit this field; clients may treat an omitted flag as legacy-compatible only when `status === 'paid'`. An explicit `receiptAvailable: false` must deny receipt access. Missing legacy method/date metadata must be shown as not recorded, never inferred from checkout or order creation.
- **Auth / CSRF:** **Required** / No
- **200 OK:** Returns `{ success: true, data: { payments: [{ id, razorpayOrderId, razorpayPaymentId, lastAttemptPaymentId, amount, amountRupees, currency, status, description, createdAt, verifiedAt, lastReconciledAt, paymentMethod, receiptAvailable, isDemo }], membershipExpiresAt, daysRemaining } }`.

#### `POST /api/payments/create-order`
Creates a ₹199 (`19900` paise, `INR`) Razorpay Test Mode order and saves a `Payment` record scoped to `req.user.id` (supports initial upgrade, expired renewal, and active +30-day extension).
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **201 Created:** Returns `{ success: true, message: "Razorpay order created", data: { orderId, amount: 19900, currency: "INR", keyId } }`.
- **Errors:** `503` if Razorpay env keys are not configured.

#### `POST /api/payments/verify`
Verifies `razorpay_order_id + "|" + razorpay_payment_id` against `razorpay_signature` using HMAC-SHA256 (`RAZORPAY_KEY_SECRET`) and fetches current payment state from Razorpay. Captured payments fulfill atomically; authorized/created attempts remain pending and failed attempts are recorded as failed without granting membership.
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **Body:** `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }`
- **200 OK:** Returns `{ success: true, message, data: { status, user, orderId, paymentId } }`. `user` is returned for a captured/paid result; non-paid attempts have `user: null`.
- **Errors:** `400` invalid/tampered signature or unrecognized payment state; `404` order not found or owned by another user. Invalid signatures do not alter payment state.

#### `POST /api/payments/:orderId/reconcile`
Performs server-side reconciliation for a locally stored, owner-scoped Test Mode order by fetching the order and its payments from Razorpay. A captured payment is checked against the order, exact amount/currency and payment ID, then sent through the same atomic idempotent fulfillment as verification. Authorized/created attempts remain `pending`; failed gateway attempts become `failed`. A client checkout-dismissal flag can produce `cancelled` only when Razorpay currently reports a `created` order with no payment attempts; later rechecks can advance a cancelled or failed record if the gateway later reports a captured payment. Provider errors do not change the observed status. This endpoint never creates/captures/refunds an order.
- **Auth / CSRF:** Full authenticated account required / **Yes (`X-CSRF-Token`)**
- **Path:** `orderId` must be an order identifier and must belong to `req.user.id`.
- **Body:** `{ checkoutClosed?: boolean }` (strict; defaults to `false`). This client signal alone never grants paid status or membership.
- **200 OK:** `{ success: true, data: { status, orderId, paymentId, receiptAvailable, user? } }`.
- **Errors:** `400` invalid path/body; `404` missing or unowned order; `503` provider/transaction capability unavailable; `409` ambiguous multiple captured attempts or conflicting fulfillment.

---

### 4.8 Category Budgets (`/api/budgets` — Phase 4D.1)

All routes require an authenticated session and an active Pro membership as computed server-side from membership fields and expiry. Free and expired Pro accounts receive `403`; stored budgets are retained during expiry and become available after a later renewal. Reads return `Cache-Control: no-store`. Mutations require the existing CSRF token and origin checks. Owner ID is taken only from `req.user.id`.

#### `GET /api/budgets?year=2026&month=12`
Lists limits configured for one current or past UTC calendar month. Spending is calculated at request time from active owned expense transactions in that category and month; it is not persisted on the budget. Transactions dated after request time are excluded. The result includes an empty list when no budgets are configured.

```json
{
  "success": true,
  "data": {
    "period": { "year": 2026, "month": 12, "periodStart": "2026-12-01T00:00:00.000Z", "timezone": "UTC" },
    "budgets": [{
      "id": "6755a3000000000000000011",
      "category": { "id": "6755a3000000000000000012", "name": "Food & Dining", "slug": "food-dining" },
      "year": 2026, "month": 12,
      "periodStart": "2026-12-01T00:00:00.000Z",
      "limitPaise": 1000000, "limitAmount": 10000,
      "spentPaise": 800000, "spentAmount": 8000,
      "remainingPaise": 200000, "overBudgetPaise": 0,
      "percentage": 80, "warning": "approaching_limit",
      "createdAt": "2026-12-01T00:00:00.000Z", "updatedAt": "2026-12-01T00:00:00.000Z"
    }]
  }
}
```

`warning` is `on_track` below 80%, `approaching_limit` at/above 80% and below 100%, `limit_reached` at exactly 100%, or `over_budget` above 100%. Paise fields are authoritative; rupee fields are display conveniences. Percentage is rounded to two decimal places; remaining paise may be negative while `overBudgetPaise` is nonnegative.

#### `POST /api/budgets`
Creates one limit for a category/month. Strict body: `{ "categoryId": "<ObjectId>", "year": 2026, "month": 12, "limitAmount": "10000.00" }`. `limitAmount` must be a positive decimal string with at most two fraction digits and within the existing ₹100 Crore transaction cap. The API converts to integer `limitPaise`. Category must be accessible and type `expense`. Returns `201` with current derived spending. Duplicate owner/category/month returns `409` via the unique index.

#### `PATCH /api/budgets/:id`
Updates only the monthly limit; strict body `{ "limitAmount": "12000.00" }`. Returns `200` with current derived spending. Category and period are immutable; delete/create to move a limit. Unowned or missing IDs return `404`.

#### `DELETE /api/budgets/:id`
Deletes only the owned limit, never transactions. Returns `200` with `{ "id": "<budgetId>", "deleted": true }`. Unowned or missing IDs return `404`.

All endpoints reject invalid/future periods, unexpected fields and invalid IDs with `400`. Aggregation has `maxTimeMS: 10000`; database outages use the standard sanitized service error. Spending queries reuse the transaction `{ userId, categoryId, date }` compound index; see `DATABASE.md` Section 5.4. UTC boundaries are retained and can differ from local calendar dates near midnight.

### 4.9 Savings Goals (`/api/savings-goals` — Phase 4E.1)

All routes require authentication and an active server-verified Pro membership. Free/expired users receive `403`; goal and contribution records are retained during expiry and become available again after renewal. Every response is `Cache-Control: no-store`; ownership comes only from `req.user.id`. Mutations require CSRF/origin verification and full accounts; demo accounts cannot mutate goals. Contributions are self-reported progress allocations only. They do not represent a verified bank transfer and never create or change transactions, dashboard totals, Money Left, budgets or spending reports.

- `GET /api/savings-goals?before=<goalId>&limit=20` — owner-scoped list, newest first, with cursor pagination (1–20). Each item includes `targetPaise`, derived `contributedPaise`, signed `remainingPaise`, `overTargetPaise`, capped `progressPercent`, `completed` (derived when total contributions meet/exceed target), and optional UTC date-only `targetDate`.
- `POST /api/savings-goals` — strict body `{ "title": "Emergency fund", "targetAmount": "25000.00", "targetDate": "2027-12-31" }`; `targetDate` may be omitted or null. Amount is a positive decimal string with at most two fraction digits and existing ₹100 Crore cap. Returns `201`; at most 20 goals per user, enforced by unique owner/slot index under concurrency.
- `PATCH /api/savings-goals/:goalId` — strict allow-listed body `{ "title"?, "targetAmount"?, "targetDate"?, "revision": 0 }`; current revision is required and stale edits return `409`. Empty updates are rejected. Target/date changes never alter contribution records. Completion is recalculated on reads.
- `GET /api/savings-goals/:goalId/contributions?before=<contributionId>&limit=20` — owner/goal-scoped history (1–50 per page), newest first.
- `POST /api/savings-goals/:goalId/contributions` — requires a UUID `Idempotency-Key` header and strict body `{ "amount": "250.00", "contributionDate"?: "2026-12-18", "note"?: "Monthly allocation" }`. Omitted date defaults to the current UTC calendar date; valid past dates are accepted and future dates rejected. Maximum 500 distinct contribution submissions per goal, atomically enforced by unique slots, a bounded private key list and a goal revision lock. Removing a contribution does not free its idempotency key or submission allowance. First insert returns `201`; replay with the same key and identical normalized payload returns the existing record with `200`, even if it has since been corrected; reuse with different details or retry after removal returns `409`. The normalized request digest is stored privately and never returned or logged.
- `PATCH /api/savings-goals/:goalId/contributions/:contributionId` — correct only allow-listed amount/date/note fields and include the current integer contribution `revision`; stale changes return `409`. Contribution changes recompute total and completion from the records.
- `DELETE /api/savings-goals/:goalId/contributions/:contributionId` — strict body `{ "revision": 0 }`; owner/goal/revision scoped and recalculates progress.
- `DELETE /api/savings-goals/:goalId` — strict body `{ "revision": 0 }`; permanently deletes the owned goal and all its contribution history in one MongoDB transaction. A stale revision returns `409`; missing or unowned IDs return `404`. If transaction capability is unavailable, return `503` without partial deletion. The goal revision also advances for contribution mutations, protecting deletes against concurrent additions.

All path IDs are validated ObjectIds; unknown body/query fields, malformed dates, future contribution dates, unsafe/over-precision/zero amounts and missing/invalid idempotency keys return `400`. Account and contribution limits return `409` when full. Contributions and goal totals use integer paise; amount strings are exact display conveniences. No client-supplied owner, total, progress or completion state is accepted.

## 5. HTTP Status Code & Error Reference

| Status Code | Meaning | Typical Trigger |
| :--- | :--- | :--- |
| `200 OK` | Success | Login, logout, fetch, update, delete, health check. |
| `201 Created` | Resource created | Registration, transaction creation. |
| `400 Bad Request` | Validation / malformed input | Negative amount, `>2` decimals, invalid ObjectId, `category.type !== type`, `startDate > endDate`. |
| `401 Unauthorized` | Unauthenticated / expired | Missing/expired `token` cookie, invalid login credentials, wrong `currentPassword`. |
| `403 Forbidden` | Authorization / CSRF | Missing or mismatched `X-CSRF-Token`, disallowed `Origin`, or no active Pro membership for budgets or savings goals. |
| `404 Not Found` | Missing or unowned resource | Unknown route, missing transaction ID, or ID owned by another user. |
| `409 Conflict` | Duplicate/limit/concurrency conflict | Duplicate resource, goal/contribution cap, conflicting idempotency-key reuse, or stale contribution revision. |
| `429 Too Many Requests` | Rate limit triggered | Repeated auth attempts within window. |
| `500 Internal Server Error` | Unexpected server failure | Unhandled exception (sanitized response; no stack trace exposed). |
| `503 Service Unavailable` | Database unavailable | MongoDB connection down or timed out. |

### Example `400` Validation Error Response
```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [
    { "field": "amount", "message": "Amount must be greater than 0" },
    { "field": "categoryId", "message": "Selected category does not match transaction type" }
  ]
}
```

---

## 6. Excluded from MVP API (Post-MVP / Phase 2)

The following routes are intentionally **not** part of the MVP API specification:
- `/api/income/*` and `/api/expenses/*` dedicated endpoints (unified under `/api/transactions`).
- `/api/goals/*` (Savings Goals — not implemented by Phase 4D.1).
- `POST/PATCH/DELETE /api/categories` (Custom Categories — Phase 2).
- `/api/transactions/export` (CSV/PDF export — Phase 2).
- `/api/test-checkout/*` (Razorpay Test Mode order creation & HMAC verification — immediate post-core-MVP).
- Any subscription, billing, Google OAuth, or Guest session endpoints.
## V3 profile photo management

All routes require the authenticated session. Mutations also require a full account and the existing CSRF header.

| Method | Route | Behavior |
| --- | --- | --- |
| POST | /api/users/profile-photo | Multipart field photo. Accepts still JPEG, PNG or WebP up to 5 MB and 4096 pixels per dimension. Returns the updated safe user DTO. |
| GET | /api/users/profile-photo | Returns the current user's authenticated WebP avatar with private, no-store caching. |
| DELETE | /api/users/profile-photo | Removes the current user's pointer and queues provider deletion. Returns the updated safe user DTO. |

Uploads are decoded and re-encoded to a metadata-free 256 × 256 image. The DTO exposes hasProfilePhoto and an opaque profilePhotoRevision. Provider identifiers and delivery URLs remain server-side. Conflicting updates return 409, invalid images return 400, and provider failures return 503. Demo accounts cannot mutate photos.

## Transaction safety extension

- Transaction responses include `revision` and `deletedAt`. Existing records without these fields are treated as active at revision zero.
- PATCH /api/transactions/:id accepts an optional integer `revision`. Corrections append timestamped before/after snapshots atomically. A stale revision returns 409.
- DELETE /api/transactions/:id accepts an optional `revision` query parameter. It returns `deletedId`, `deletedAt` and the new revision.
- GET /api/transactions/recently-deleted supports page and limit. Entries expire 30 days after deletion.
- POST /api/transactions/:id/restore accepts an optional integer `revision` in a JSON body and returns the restored transaction.
- GET /api/transactions/:id/history returns the owned correction history, newest first.
- All routes require authentication. Mutations require CSRF protection. Active lists, summaries and exports exclude deleted records.
- Expired entries are permanently removed by the server cleanup task. Restore is rejected after expiry even before cleanup runs.
## Spending Reports

Authenticated read-only endpoints return data for the current user. Both accept period=month with year and month, or period=year with year. Future periods and unknown parameters are rejected.

| Method | Route | Behavior |
| --- | --- | --- |
| GET | /api/reports/spending | Returns UTC period metadata, current and previous totals in paise, category breakdown, trend buckets and comparisons. |
| GET | /api/reports/spending/compare | Pro-only comparison of two monthly, yearly, or custom UTC periods. |
| GET | /api/reports/spending/pdf-data | Pro-only bounded report data for client-side PDF generation; does not return a PDF file. |
| GET | /api/reports/spending/export | Downloads the selected active transactions as CSV with formula-prefix protection. |

Current periods include the current UTC day and compare against the equivalent elapsed days of the previous period. Zero-income savings rates and percentage changes with a zero baseline are null. Responses use no-store caching. CSV exports allow up to 10,000 rows and 10 requests per user per 15 minutes per server process. The report aggregation and transaction export query have a 10-second limit.

## Pro PDF report export data

`GET /api/reports/spending/pdf-data` requires authentication and an active server-verified Pro membership on every request. Free/expired members receive `403`. The endpoint is read-only, uses `Cache-Control: no-store`, and is limited to 10 requests per user per 15 minutes. It returns report data for client-side jsPDF generation; it does not create, upload or store a PDF. Existing report and CSV routes remain available under their existing access rules.

The required report period query is `period=month&year=2026&month=12` or `period=year&year=2026`. `comparison` may be omitted or set to `none`, set to `previous` to compare with the service-defined prior month/year, or set to `custom` with all four inclusive UTC dates: `startDate`, `endDate`, `compareStartDate`, and `compareEndDate`. Custom comparisons reuse the existing comparison validation: valid calendar dates, equal durations, non-overlap, at most 366 days per period and no future dates. Unknown, incomplete, or conflicting parameters return `400`; future report periods return `400`.

The response contains `generatedAtUtc`, `timezone: UTC`, and a bounded `report` object with period metadata/effective cutoff, integer-paise current/previous totals, report comparisons, category names/totals/count/share, and trend buckets. An optional `comparison` contains the existing comparison periods, totals, changes, category changes and deterministic insights. Only active transactions owned by the authenticated user contribute; corrections, soft deletion/restoration, UTC boundaries and fair partial-period cutoffs follow the existing services. No client-supplied owner ID, personal account identifiers, category IDs, raw transactions, transaction titles/notes or payment data are returned. Category labels are control-character-cleaned and capped at 100 characters; exports over 100 categories in either report/comparison return `413`. No collection or schema is added. The PDF renderer must use these server-derived values and must not recalculate financial totals. The endpoint has no effect on Free CSV export behavior or its independent rate limit.

## Advanced Spending Comparisons (Pro)

`GET /api/reports/spending/compare` requires authentication and an active server-verified Pro membership. Free and expired-Pro accounts receive `403`; it is read-only and returns `Cache-Control: no-store`. Strict query forms are `?period=month&year=2026&month=12`, `?period=year&year=2026`, or `?period=custom&startDate=2026-10-01&endDate=2026-10-31&compareStartDate=2026-08-31&compareEndDate=2026-09-30`. Custom dates are inclusive UTC calendar dates; both ranges must be valid, equal in duration, non-overlapping, no longer than 366 days each, and must not extend beyond UTC today. Database windows use half-open UTC boundaries. Month/year periods reuse the basic report's fair elapsed-day cutoff for an incomplete current period. Response periods include start, exclusive end, effective cutoff and incomplete flag; current/comparison totals and category values are integer paise. Percentage changes are `null` for zero baselines; savings-rate change is expressed in percentage points and is `null` if either rate is undefined. Money Left change is absolute paise. Category totals reconcile to expense totals, with unavailable category metadata labeled `Unknown category`. Up to three stable, factual insight codes are returned; they do not infer causes or predict outcomes. Only active, user-owned transactions are aggregated, so corrections appear at their corrected values, soft-deleted rows are excluded and restored rows are included once. Future periods/dates and unexpected parameters return `400`. The aggregation uses the existing transaction owner/date index and has a 10-second server execution limit; no comparison data is persisted.
## AI Money Guide Foundation

The rule-based foundation currently exposes one authenticated, read-only guidance operation. All guidance is scoped to the signed-in user and excludes soft-deleted transactions. No model provider is called and these requests do not consume AI response quota.

| Method | Route | Behavior |
| --- | --- | --- |
| POST | /api/money-guide/guidance | Accepts one of `askAi` (displayed as Ask Money Guide), `spendingInsights`, `budgetPlanner`, `purchaseAssistant`, `savingsPlanner`, or `monthlyReview`. Uses CSRF protection and a per-user request rate limit. |

Budget, purchase and savings amounts are submitted as positive rupee decimal strings with at most two fractional digits; the backend converts them to integer paise. Purchase Assistant may also accept an optional `comparisonAmount`; both prices are evaluated against the same recorded and upcoming totals. Savings months must be 1–120. Ask Money Guide uses the internal `askAi` request value and accepts a question up to 300 characters. Local intent detection routes only clear purchase, spending, money-left, budgeting, savings and monthly-review questions to the existing calculation services. Rupee amounts in questions accept valid Indian comma grouping and at most two decimal places. Ambiguous, unsupported or incomplete questions return a clarification response without querying transaction aggregates. The question is never sent to Gemini or stored. UTC calendar boundaries apply. The response labels recorded facts, estimates and assumptions and uses `Cache-Control: no-store`.

The endpoint returns effective Free/Pro entitlement metadata (planned two/five AI responses per UTC day) but does not report usage or reserve quota. It does not dispatch to a provider.

### Internal fictional conversation prototype (disabled by default)

| Method | Route | Behavior |
| --- | --- | --- |
| POST | `/api/money-guide/chat/session` | Creates a development-only fictional chat for one of four approved scripts; the UI offers `expense-reduction`, `purchase-decisions`, and `savings-planning`. Returns its first developer-authored prompt plus opaque session/turn tokens. |
| POST | `/api/money-guide/chat/turn` | Submits either an approved `scriptedTurnId` (eligible for Gemini subject to existing gates) or a `question` (local rule-based path only), together with the server-issued session and turn token. |
| GET | `/api/money-guide/chat/conversations?limit=20&before=<id>` | Lists the authenticated account's conversations with an owner-scoped cursor page (1–20 items). |
| POST | `/api/money-guide/chat/conversations/:conversationId/resume` | Reopens an owned transcript and issues fresh in-memory continuation tokens. |
| DELETE | `/api/money-guide/chat/conversations/:conversationId` | Permanently deletes one owned conversation. |
| DELETE | `/api/money-guide/chat/conversations` | Permanently deletes all conversations belonging to the authenticated account. |

All chat-history endpoints require authentication and the internal route gate (`NODE_ENV=development`, `MONEY_GUIDE_CHAT_INTERNAL_ENABLED=true`, and loopback socket peer); otherwise they return 404. Mutations require CSRF. Reads, resume, append and deletion always scope by authenticated owner. History uses bounded per-user storage and pagination documented in `DATABASE.md`; demo history expires with the temporary account. The selected topic and fictional scenario are server-owned. A scripted turn accepts only its expected server-defined turn ID; a user-entered `question` is handled locally and cannot dispatch Gemini. Conversations persist in MongoDB; Gemini context remains bounded and canonical. Sessions are held in bounded process memory for at most 15 minutes and resume issues fresh tokens. A follow-up must use the same authenticated account and proceed in order. Gemini dispatch additionally requires the existing verified nonzero application cap and atomic user/provider quota reservation; while that gate is disabled, scripted prompts return deterministic rule-based fallback. No public Gemini dispatch is enabled.
