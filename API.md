# REST API Specification (`API.md`)

**Document Status:** Draft — Pending Stakeholder Review  
**Product Name:** RupeeFlow *(Project Workspace Folder: `Expense Tracker`)*  
**Baseline Documents:** `PRD.md` (v1.1), `DESIGN.md`, `ARCHITECTURE.md` (Approved), `DATABASE.md`  
**Last Updated:** December 8, 2026  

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
Permanently deletes an existing transaction owned by `req.user.id` (`findOneAndDelete({ _id, userId })`).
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
Permanently deletes all transactions owned by `req.user.id` (`Transaction.deleteMany({ userId })`). Blocked (`403`) for the shared demo account (`demo@rupeeflow.app`).
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **200 OK:** `{ success: true, message: "All transactions cleared successfully", data: { deletedCount } }`.

---

### 4.7 Payments (`/api/payments` — Post-Core-MVP Razorpay Test Mode)

#### `GET /api/payments/history`
Retrieves all Razorpay checkout records owned by `req.user.id` sorted reverse chronologically (`createdAt: -1`), along with `nextBillingDate` (`proExpiresAt` when active, else `null`) and `daysRemaining`.
- **Auth / CSRF:** **Required** / No
- **200 OK:** Returns `{ success: true, data: { payments: [{ id, razorpayOrderId, razorpayPaymentId, amount, amountRupees, currency, status, description, createdAt }], nextBillingDate, daysRemaining } }`.

#### `POST /api/payments/create-order`
Creates a ₹199 (`19900` paise, `INR`) Razorpay Test Mode order and saves a `Payment` record scoped to `req.user.id` (supports initial upgrade, expired renewal, and active +30-day extension).
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **201 Created:** Returns `{ success: true, message: "Razorpay order created", data: { orderId, amount: 19900, currency: "INR", keyId } }`.
- **Errors:** `503` if Razorpay env keys are not configured.

#### `POST /api/payments/verify`
Verifies `razorpay_order_id + "|" + razorpay_payment_id` against `razorpay_signature` using HMAC-SHA256 (`RAZORPAY_KEY_SECRET`), updates `Payment` to `paid`, sets `User.isPro = true`, `proUpgradedAt`, and extends `proExpiresAt` by 30 days from `max(now, currentProExpiresAt)`, returning the updated user DTO (`isPro`, `isProExpired`, `daysRemaining`, `proUpgradedAt`, `proExpiresAt`).
- **Auth / CSRF:** **Required** / **Yes (`X-CSRF-Token`)**
- **Body:** `{ razorpay_order_id, razorpay_payment_id, razorpay_signature }`
- **200 OK:** Returns `{ success: true, message: "Welcome to RupeeFlow Pro!", data: { user: { ..., isPro: true, isProExpired: false, daysRemaining: 30, proUpgradedAt, proExpiresAt }, orderId, paymentId } }`.
- **Errors:** `400` invalid/tampered signature (marks payment `failed`), `404` order not found or owned by another user.

---

## 5. HTTP Status Code & Error Reference

| Status Code | Meaning | Typical Trigger |
| :--- | :--- | :--- |
| `200 OK` | Success | Login, logout, fetch, update, delete, health check. |
| `201 Created` | Resource created | Registration, transaction creation. |
| `400 Bad Request` | Validation / malformed input | Negative amount, `>2` decimals, invalid ObjectId, `category.type !== type`, `startDate > endDate`. |
| `401 Unauthorized` | Unauthenticated / expired | Missing/expired `token` cookie, invalid login credentials, wrong `currentPassword`. |
| `403 Forbidden` | CSRF / origin failure | Missing or mismatched `X-CSRF-Token` header or disallowed `Origin`. |
| `404 Not Found` | Missing or unowned resource | Unknown route, missing transaction ID, or ID owned by another user. |
| `409 Conflict` | Duplicate unique resource | Registering an email that already exists. |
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
- `/api/budgets/*` (Budget Management — Phase 2).
- `POST/PATCH/DELETE /api/categories` (Custom Categories — Phase 2).
- `/api/transactions/export` (CSV/PDF export — Phase 2).
- `/api/test-checkout/*` (Razorpay Test Mode order creation & HMAC verification — immediate post-core-MVP).
- Any subscription, billing, Google OAuth, or Guest session endpoints.
