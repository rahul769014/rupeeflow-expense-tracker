# System Architecture Document (`ARCHITECTURE.md`)

**Document Status:** Approved (MVP Architecture Locked)  
**Product Name:** RupeeFlow *(Project Workspace Folder: `Expense Tracker`)*  
**Architecture Baseline:** `PRD.md` (v1.1) & `DESIGN.md` (with Approved Stakeholder Decisions)  
**Last Updated:** December 8, 2026  

---

## Executive Summary

This document defines the software architecture for the **RupeeFlow** full-stack web application (workspace folder: `Expense Tracker`) using a clean, modular **MERN (MongoDB, Express.js, React.js, Node.js)** monolith-plus-SPA architecture.

The architecture prioritizes:
- **Simplicity & Reliability:** A single Express.js REST API backend serving a React SPA—no microservices, message brokers, or over-engineered infrastructure.
- **Security by Default:** JWT authentication stored in `HttpOnly` cookies, secure cookie attributes, CSRF protection on state-changing requests, `bcrypt` password hashing, and strict backend-enforced per-user ownership checks on every data operation.
- **Clear MVP Boundaries:** Core MVP covers authentication (Full Name, Email, Password, Confirm Password; no Google OAuth or Guest access), income/expense transaction tracking in INR (`₹`) stored as integer paise with optional Payment Method (`Cash` / `Digital / UPI`), a seeded `categories` collection using the 14 default `PRD.md` categories, a unified `/transactions` ledger with Add Income / Add Expense modals (no separate `/income` or `/expenses` pages), Dashboard summaries with Monthly Cash Flow + Category Expense Breakdown charts (no Budgets on Dashboard), and `/settings`. Razorpay (Test Mode only, Test Checkout Demo page) is isolated for post-core-MVP integration without any subscription/Upgrade-to-Pro features.

---

## 1. Technology Stack

All core technologies are fixed per the approved project decisions in `PRD.md`. Supporting libraries listed below represent the minimal, standard MERN tooling required to fulfill those decisions cleanly.

| Layer | Technology | Why Needed | Primary Responsibility | Communication with Other Layers |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend UI** | **React.js** | Component-driven UI rendering for interactive dashboards, forms, and tables. | Renders views, manages local form UI state, and implements the `DESIGN.md` (`RupeeFlow`) visual tokens and layouts. | Dispatches actions/selectors to **Redux Toolkit**; navigates via **React Router**. |
| **Client Routing** | **React Router (`createBrowserRouter`)** | Declarative client-side routing with data-router structure, layout nesting, and route guards. | Maps URLs (`/`, `/login`, `/register`, `/dashboard`, `/transactions`, etc.) and enforces authenticated/public route wrappers. | Wraps page components; reads auth status from **Redux Toolkit**. |
| **State Management** | **Redux Toolkit** | Predictable centralized state for auth session, transactions, dashboard summaries, and async request status. | Stores authenticated user profile, cached list/summary state, active filters, and loading/error flags; prevents redundant API calls. | Communicates with **Express.js REST API** via async thunks (`createAsyncThunk`) and a centralized HTTP client (`credentials: 'include'`). |
| **Styling** | **Tailwind CSS** *(per `DESIGN.md`)* | All Stitch HTML prototypes use Tailwind utility classes and design tokens (`#FAF9F5`, `#0F766E`, `Plus Jakarta Sans`). | Styles React components consistently with `DESIGN.md` without rewriting custom CSS from scratch. | Configured via Tailwind theme tokens matching `DESIGN.md`. |
| **Backend Runtime** | **Node.js** | Unified JavaScript runtime across frontend and backend. | Executes the Express HTTP server, middleware pipeline, and database driver. | Hosts **Express.js** and communicates with **MongoDB** over TCP/TLS. |
| **Backend Framework** | **Express.js** | Lightweight, well-structured REST API framework. | Routes HTTP requests, runs security/auth/validation/CSRF middleware, executes business logic, and returns consistent JSON responses. | Receives JSON + cookies from **React**; delegates persistence to **MongoDB** models. |
| **Database** | **MongoDB** *(with Mongoose ODM — recommended)* | Flexible document storage well-suited for user accounts, financial transactions, and aggregations. | Persists users, transactions, default categories, and (post-MVP) test payment records; executes aggregation pipelines for Dashboard KPIs and charts. | Accessed exclusively by the **Express.js** backend (never directly from the browser). |
| **Post-MVP Payments** | **Razorpay (Test Mode)** | Demonstrates third-party payment order creation and HMAC verification after core MVP. | Processes Test Mode checkout orders on a dedicated `/test-checkout` demo page only. | **React** loads Checkout UI with public `key_id` + `order_id`; **Express** creates orders and verifies signatures using server-side secret keys. |
| **Testing** | **TestSprite** *(plus recommended unit/API tools in Sec. 13)* | AI-assisted verification of endpoints and end-to-end flows. | Runs automated verification suites outside application runtime dependencies. | Interacts with running **React** UI and **Express** REST endpoints. |

*Explicit Exclusions:* No AI/LLM services, microservices, GraphQL layers, WebSockets, Redis caches, or Open Banking integrations are part of this architecture.

---

## 2. Frontend Architecture

### 2.1 Application Structure
The React application is organized as a Single-Page Application (SPA) structured around **feature modules** and **shared UI primitives**:
- **Public Views:** Landing page and Authentication views (no sidebar).
- **Protected App Shell (`AppLayout`):** Persistent layout matching `DESIGN.md`—fixed `256px` left sidebar on desktop (`>=1024px`), sticky top header bar (with mobile drawer trigger, page title, `+ Add Expense` / `+ Add Income` triggers, and user avatar), and fluid main content area.

### 2.2 Routing with `createBrowserRouter`
Routes are defined centrally using `createBrowserRouter` in `src/router/router.jsx`:
- **Public Routes:**
  - `/` — Landing Page (branded **RupeeFlow**, without `Upgrade to Pro` / pricing links)
  - `/login` — Login Page (Email, Password)
  - `/register` — Registration Page (Full Name, Email, Password, Confirm Password — sharing the `DESIGN.md` split-screen auth layout without Google OAuth or Guest access)
- **Protected Routes (Wrapped in `<ProtectedRoute>` + `<AppLayout>`):**
  - `/dashboard` — Main Dashboard (KPI cards, Monthly Cash Flow chart, Category Expense Breakdown chart replacing `Latest Budgets`, Recent Transactions)
  - `/transactions` — Unified Transaction History (Search, type/category/method/date filters, sort, pagination, transaction details, and Add Income / Add Expense / Edit modals; no separate `/income` or `/expenses` pages)
  - `/settings` — Profile & Account Settings (View profile, update name/password, logout)
  - *(Post-Core-MVP)* `/test-checkout` — Razorpay Test Checkout Demo Page (Test Mode only).
- **Fallback Route:** `*` — Clean 404 Not Found page with link back to `/dashboard` or `/`.

**Route Guard Behavior (`ProtectedRoute` & `PublicOnlyRoute`):**
- On app mount, the frontend dispatches a silent session hydration check (`GET /api/auth/me`) so Redux knows whether an active HTTP-only cookie session exists.
- While session status is `'checking'`, route guards show a neutral loading state rather than flashing `/login` prematurely.
- Unauthenticated users visiting protected routes are redirected to `/login`; authenticated users visiting `/login` or `/register` are redirected to `/dashboard`.

### 2.3 Redux Toolkit Store & Slice Organization
The global store (`src/store/store.js`) is intentionally lean for the MVP, split into focused slices:

| Slice | State Owned | Primary Actions / Thunks |
| :--- | :--- | :--- |
| **`authSlice`** | `user` (`id`, `name`, `email`), `isAuthenticated`, `authStatus` (`idle`/`checking`/`authenticated`/`unauthenticated`), `loading`, `error` | `fetchCurrentUser`, `registerUser`, `loginUser`, `logoutUser`, `updateProfile`, `changePassword`, `clearAuthError` |
| **`transactionSlice`** | `items` (paginated transactions), `pagination` (`page`, `limit`, `total`, `totalPages`), `filters` (`search`, `type`, `categoryId`, `paymentMethod`, `startDate`, `endDate`, `sortBy`, `sortOrder`), `selectedTransaction`, `loading`, `mutationLoading`, `error` | `fetchTransactions`, `createTransaction`, `updateTransaction`, `deleteTransaction`, `setFilters`, `resetFilters` |
| **`dashboardSlice`** | `summary` (`totalIncome`, `totalExpenses`, `availableBalance`, `monthlySummary`), `monthlyCashFlow`, `categoryBreakdown`, `recentTransactions`, `loading`, `error` | `fetchDashboardData` (invalidated/refetched automatically after transaction create/edit/delete) |
| **`categorySlice`** | `incomeCategories`, `expenseCategories`, `loading`, `error` | `fetchDefaultCategories` (Phase 2 extends this slice with custom category CRUD) |
| **`uiSlice`** | `isTransactionModalOpen`, `transactionModalMode` (`create`/`edit`), `editingTransaction`, `isMobileDrawerOpen`, `toast` (`type`, `message`) | `openTransactionModal`, `closeTransactionModal`, `toggleMobileDrawer`, `showToast`, `clearToast` |

### 2.4 API Communication & CSRF / Cookie Handling
- A single configured HTTP client (`src/services/apiClient.js`, using `fetch` or `axios`) sends all requests to `/api/...` with `credentials: 'include'` so HTTP-only cookies travel automatically on every same-origin or configured CORS request.
- For state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`), the client automatically attaches the CSRF header (e.g., `X-CSRF-Token`) read from the non-HTTP-only CSRF token cookie or `/api/auth/csrf-token` endpoint.
- A centralized response interceptor/wrapper handles `401 Unauthorized` responses by resetting `authSlice` state to unauthenticated, surfacing `"Your session has expired. Please log in again."`, and letting the router redirect to `/login`.

### 2.5 Following `DESIGN.md`
- Tailwind configuration in the frontend mirrors the exact color palette (`#FAF9F5` surface, `#FFFFFF` cards, `#E7E5DE` borders, `#0F766E` primary, `#10B981` income, `#EF4444` expense, and the 6 category badge pairs), typography tokens (`Plus Jakarta Sans` + `tabular-nums`), radius tokens, spacing scale (`4px`/`8px` grid), and `150ms`/`200ms` transitions from `DESIGN.md`.
- Reusable UI primitives (`Button`, `Card`, `InputField`, `Modal`, `ConfirmDialog`, `TransactionModal`, `TransactionTable`, `CategoryBadge`, `StatusBanner`, `EmptyState`, `SkeletonCard`) encapsulate these exact tokens so pages stay clean and consistent.
- Currency formatting uses a shared `formatINR(amount)` utility producing Indian numbering commas (`₹45,200`) with explicit `+`/`-` prefixes.

---

## 3. Backend Architecture

### 3.1 Layered Express.js Design
The backend follows a straightforward 5-layer modular monolith pattern:

```text
HTTP Request
   │
   ▼
[1. Global Middleware]   (CORS, Helmet, Cookie Parser, JSON Body Parser, Rate Limiter)
   │
   ▼
[2. Route Layer]         (Maps endpoints -> Auth/CSRF/Validation Middleware -> Controller)
   │
   ▼
[3. Controller Layer]    (Parses req.body/params/query, reads req.user.id, calls Service, sends HTTP JSON)
   │
   ▼
[4. Service Layer]       (Business rules, monetary calculations, MongoDB aggregations, ownership checks)
   │
   ▼
[5. Model Layer]         (Mongoose schemas/models executing scoped MongoDB queries)
   │
   ▼
[Central Error Middleware] (Formats validation, auth, DB, and unexpected errors into standard JSON)
```

### 3.2 Layer Responsibilities
- **Routes (`src/routes/`):** Declare REST endpoints grouped by resource (`/api/auth`, `/api/users`, `/api/transactions`, `/api/dashboard`, `/api/categories`). Attach middleware (`requireAuth`, `verifyCsrf`, `validateRequest`). Contain zero business logic.
- **Middleware (`src/middleware/`):**
  - `authMiddleware`: Extracts and verifies JWT from `req.cookies`, attaches `req.user = { id }` to the request, or passes `401` to the error handler.
  - `csrfMiddleware`: Validates CSRF token on mutating routes (`POST`, `PUT`, `PATCH`, `DELETE`).
  - `validateMiddleware`: Validates request body, params, and query strings against strict schemas before controllers execute.
  - `errorMiddleware`: Single global `(err, req, res, next)` handler returning standardized JSON error payloads.
- **Controllers (`src/controllers/`):** Thin HTTP adapters. Extract `req.user.id` and validated inputs, invoke the corresponding service function, set/clear HTTP-only cookies (for auth endpoints), and return `res.status(...).json(...)`.
- **Services (`src/services/`):** Hold application logic—password hashing/comparison, JWT issuance, transaction filtering/pagination query construction, Dashboard aggregation pipelines, and ownership verification (`{ _id, userId }`).
- **Models (`src/models/`):** Encapsulate MongoDB collection definitions and query interfaces (detailed schemas live in `DATABASE.md`).

---

## 4. Data Flow

### 4.1 High-Level System Architecture Diagram

```mermaid
flowchart LR
    U["User Browser (React + React Router)"] <-->|"Redux Toolkit State"| R["Redux Store & API Client"]
    R <-->|"HTTPS JSON + HttpOnly Cookie + CSRF Header"| E["Express.js REST API (Middleware -> Routes -> Controllers -> Services)"]
    E <-->|"Scoped Queries & Aggregations"| M[("MongoDB Database")]
    R -.->|"Post-MVP Test Mode Only"| RZ["Razorpay Checkout UI"]
    E -.->|"Post-MVP Order Create & HMAC Verify"| RZAPI["Razorpay Test API"]
```

### 4.2 Core End-to-End Flows

#### A. User Registration & Login
1. User submits registration or login form in React (`Login`/`Register` page).
2. `authSlice` dispatches `registerUser` / `loginUser` thunk → `POST /api/auth/register` or `/api/auth/login`.
3. Express validates inputs (`email`, `password`, and `name` on register).
4. **Auth Service** hashes password with `bcrypt` (register) or compares hash (login), generates a signed JWT containing `userId`, and passes it back to the controller.
5. **Auth Controller** sets the JWT inside an `HttpOnly` cookie, sets a readable CSRF token cookie (if using double-submit cookie pattern), and returns safe user info (`id`, `name`, `email`)—never the password hash or raw JWT in JSON.
6. Redux updates `authSlice.user` and `isAuthenticated = true`; `createBrowserRouter` navigates to `/dashboard`.

#### B. Creating an Income or Expense Transaction
1. User opens the Add Transaction modal (or form), selects `Income` or `Expense`, enters `title`, `amount` (INR), `category`, `date`, and optional `note`, and clicks `Save Transaction`.
2. `transactionSlice` dispatches `createTransaction` → `POST /api/transactions` with `credentials: 'include'` and CSRF header.
3. Express runs `authMiddleware` (sets `req.user.id`), `csrfMiddleware`, and input validation (`amount > 0`, valid `type` `'income' | 'expense'`, valid default category, valid date).
4. **Transaction Service** inserts the document in MongoDB bound strictly to `userId: req.user.id` (ignoring any `userId` if sent in body).
5. Express returns `201 Created` with the saved transaction.
6. Frontend updates `transactionSlice`, triggers `dashboardSlice` refresh (`fetchDashboardData`) so KPIs and charts stay accurate, closes the modal, and shows a success toast.

#### C. Updating & Deleting a Transaction
1. User clicks **Edit** (or **Delete** → confirms in confirmation dialog) on a transaction row.
2. Frontend dispatches `updateTransaction` (`PUT/PATCH /api/transactions/:id`) or `deleteTransaction` (`DELETE /api/transactions/:id`).
3. Express verifies JWT (`req.user.id`), CSRF token, and MongoDB ObjectId format.
4. **Transaction Service** queries MongoDB using **both** `_id` and `userId: req.user.id` (`findOneAndUpdate` / `findOneAndDelete`). If no matching owned document exists, returns `404 Not Found` (preventing cross-user modification or ID probing).
5. On success, frontend updates `transactionSlice`, refreshes `dashboardSlice` totals/charts, and displays a confirmation toast.

#### D. Loading Dashboard Information
1. Authenticated user lands on `/dashboard`; `dashboardSlice` dispatches `fetchDashboardData` → `GET /api/dashboard/summary`.
2. Express verifies JWT (`req.user.id`).
3. **Dashboard Service** runs MongoDB aggregation queries scoped strictly to `userId: req.user.id` to compute:
   - Overall `Total Income`, `Total Expenses`, and `Available Balance`
   - Current calendar month `Monthly Income`, `Monthly Expenses`, and `Monthly Net`
   - Last 6 months grouped `Income` vs. `Expense` series (for Monthly Cash Flow chart)
   - Current-period category-wise expense totals (for Category Breakdown chart)
   - Latest 5–10 transactions sorted by `date DESC`
4. Backend returns aggregated JSON; Redux stores it and renders KPI cards, charts, and Recent Transactions (replacing loading skeletons).

#### E. Retrieving Transaction History (Search, Filter, Sort, Pagination)
1. User opens `/transactions` or updates search/category/type/date/sort/page controls.
2. `transactionSlice` updates `filters` and dispatches `fetchTransactions` → `GET /api/transactions?type=...&category=...&search=...&startDate=...&endDate=...&sortBy=date&sortOrder=desc&page=1&limit=10`.
3. Express validates query parameters, enforces `userId: req.user.id` in the MongoDB filter, executes paginated query + total count + filtered totals, and returns `{ transactions, pagination, summary }`.
4. Frontend renders the matching rows, pagination controls, or the Empty State if zero results match.

---

## 5. Project Folder Structure

A clean monorepo-style two-folder layout (`client/` and `server/`) keeps frontend and backend dependencies, builds, and environment configs cleanly separated without adding complex tooling like Turborepo/Nx.

```text
Expense Tracker/
├── PRD.md
├── DESIGN.md
├── ARCHITECTURE.md
├── DATABASE.md                  # Future (Task 4)
├── API.md                       # Future (Task 5)
├── client/                      # React SPA (Vite + React + Tailwind + RTK)
│   ├── public/                  # Static public assets
│   ├── src/
│   │   ├── assets/              # Local images (e.g., workspace login photo)
│   │   ├── components/
│   │   │   ├── common/          # Button, Card, Input, Select, Modal, ConfirmDialog, Toast, EmptyState, Skeleton
│   │   │   ├── layout/          # AppLayout, Sidebar, TopHeader, MobileDrawer, ProtectedRoute, PublicOnlyRoute
│   │   │   ├── dashboard/       # KpiCard, CashFlowChart, CategoryBreakdownChart, RecentTransactionsTable
│   │   │   └── transactions/    # TransactionFormModal, TransactionFilters, TransactionTable, TransactionDetailModal
│   │   ├── pages/               # LandingPage, LoginPage, RegisterPage, DashboardPage, TransactionsPage, SettingsPage, NotFoundPage
│   │   ├── router/              # router.jsx (createBrowserRouter definition)
│   │   ├── store/
│   │   │   ├── store.js         # Redux Toolkit configureStore
│   │   │   └── slices/          # authSlice.js, transactionSlice.js, dashboardSlice.js, categorySlice.js, uiSlice.js
│   │   ├── services/            # apiClient.js, authService.js, transactionService.js, dashboardService.js, categoryService.js
│   │   ├── utils/               # formatCurrency.js (INR ₹), formatDate.js, categoryStyles.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
└── server/                      # Node.js + Express REST API
    ├── src/
    │   ├── config/              # env.js (validated env config), db.js (MongoDB connection), cors.js, cookies.js
    │   ├── constants/           # defaultCategories.js, httpStatus.js
    │   ├── controllers/         # authController.js, userController.js, transactionController.js, dashboardController.js, categoryController.js
    │   ├── middleware/          # authMiddleware.js, csrfMiddleware.js, validateMiddleware.js, rateLimitMiddleware.js, errorMiddleware.js
    │   ├── models/              # User.js, Transaction.js, Category.js (schemas detailed in DATABASE.md)
    │   ├── routes/              # authRoutes.js, userRoutes.js, transactionRoutes.js, dashboardRoutes.js, categoryRoutes.js, index.js
    │   ├── services/            # authService.js, transactionService.js, dashboardService.js, categoryService.js
    │   ├── utils/               # AppError.js, asyncHandler.js, jwt.js, money.js
    │   ├── validators/          # authValidator.js, transactionValidator.js, userValidator.js
    │   ├── app.js               # Express app setup (middleware + routes + error handler)
    │   └── server.js            # Entry point: connects MongoDB and starts HTTP server
    ├── tests/                   # Backend unit & API integration tests (separate from runtime src/)
    ├── .env.example
    └── package.json
```

### Why This Separation Is Useful
- **Independent Deployability:** `client/` builds into static HTML/JS/CSS for static/CDN hosting, while `server/` deploys cleanly as a Node web service.
- **Clear Layer Boundaries:** Routes never touch MongoDB directly; controllers never embed complex aggregations; React pages stay focused on layout while Redux slices and services handle state and HTTP.
- **Phase-2 Readiness:** Adding `budgets` or `test-checkout` (Razorpay) later only requires adding a slice/page in `client/` and a model/route/controller/service module in `server/` without refactoring existing code.

---

## 6. Database Interaction

> [!NOTE]
> Exact MongoDB collections, field types, validation rules, and indexes will be defined in `DATABASE.md`. This section covers architectural interaction only.

- **Connection Lifecycle:** `server/src/config/db.js` establishes a single pooled MongoDB connection via Mongoose on startup before `server.js` begins listening on the HTTP port, and handles connection errors/shutdowns cleanly.
- **Model Interaction:** Services interact with MongoDB strictly through Mongoose models (`User`, `Transaction`, `Category`), never building raw unvalidated queries from user request bodies.
- **Monetary Precision Handling:** All INR (`₹`) amounts are stored in MongoDB as **integer paise** (`100 paise = ₹1`, e.g., `₹450.50` stored as `45050`), preventing floating-point rounding drift during additions, subtractions, and Dashboard aggregations. API/UI layers convert cleanly between rupees and integer paise (detailed in `DATABASE.md`).
- **Strict User Record Isolation:** Every read, update, delete, and aggregation on `Transaction` (and future user-owned records) includes `{ userId: req.user.id }` as a mandatory filter predicate. Default system categories are read-only shared definitions for the MVP.
- **Database Error Handling:**
  - Duplicate key errors (e.g., duplicate email registration, Mongo error code `11000`) map cleanly to `409 Conflict` with a user-friendly message.
  - Malformed resource IDs (`CastError`) map to `400 Bad Request` (`"Invalid resource identifier"`).
  - Mongoose schema `ValidationError` maps to `400 Bad Request` with structured field errors.
  - Connection drops or timeouts return `503 Service Unavailable` without exposing MongoDB URIs or stack traces.

---

## 7. Authentication and Authorization

### 7.1 Registration & Login Flow
- **Registration:** Validates `name`, `email`, `password` → normalizes email (`lowercase`, `trim`) → checks uniqueness → hashes password using `bcrypt` (cost factor `10`–`12`) → saves user → issues JWT in `HttpOnly` cookie and returns safe user DTO.
- **Login:** Validates `email` and `password` → looks up user → verifies password via constant-time `bcrypt.compare` → if email missing or password wrong, returns identical `401 Unauthorized` (`"Invalid email or password"`) to prevent user enumeration.

### 7.2 JWT & HTTP-Only Cookie Strategy
- **JWT Payload:** Minimal claims only (`sub` / `userId`), signed with `JWT_SECRET` (HS256) and bounded expiration (e.g., `7d` or `1d`, configurable via env).
- **Cookie Attributes:**
  - `httpOnly: true` — Prevents JavaScript (`document.cookie`) from reading the JWT, mitigating XSS token theft.
  - `secure: true` in production (`NODE_ENV === 'production'`), `false` on local HTTP `localhost` during development.
  - `sameSite`: `'lax'` when frontend and backend share the same top-level site/proxy, or `'none'` (with `secure: true`) if frontend and backend are deployed on separate HTTPS domains.
  - `path: '/'` and `maxAge` matching JWT expiry.

### 7.3 CSRF Protection
Because browsers automatically attach cookies on cross-site requests, cookie-based auth requires explicit CSRF defense:
1. **SameSite Cookie Attribute:** Limits casual cross-site cookie transmission.
2. **Double-Submit CSRF Token Pattern (Recommended for Cross-Origin/SPA Simplicity):**
   - Server issues a cryptographically random CSRF token in a non-`HttpOnly` readable cookie (`csrfToken`) on auth/init (`GET /api/auth/csrf-token` or on login/register).
   - Frontend reads `csrfToken` and sends it in a custom request header (`X-CSRF-Token`) on all state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`).
   - Backend `csrfMiddleware` verifies the header matches the signed/expected cookie value (and validates `Origin`/`Referer` against `CLIENT_URL`), rejecting mismatches with `403 Forbidden`.
   - *(Note: Using `csurf` is avoided because it is deprecated; a lightweight double-submit token + Origin check is clean, modern, and dependency-light.)*

### 7.4 Authentication & Ownership Middleware
- **`requireAuth`:** Reads `req.cookies.token`, verifies signature and expiry with `JWT_SECRET`, sets `req.user = { id: decoded.userId }`. Missing/invalid/expired tokens return `401`.
- **Backend Ownership Checks:** Frontend route guards only control UI navigation. Every protected backend endpoint enforces ownership in the database query itself (`userId: req.user.id`), guaranteeing User A can never access, edit, or delete User B's financial data even via crafted `curl`/Postman requests.

### 7.5 Logout & Session Expiration
- **Logout (`POST /api/auth/logout`):** Clears the `token` cookie (`res.clearCookie('token', cookieOptions)`) using matching `httpOnly`/`sameSite`/`secure` options and resets Redux `authSlice`.
- **Expiration:** When JWT expires, `requireAuth` returns `401`; the frontend interceptor clears stale auth state and prompts re-login cleanly.

---

## 8. API Architecture

> [!NOTE]
> Complete endpoint URLs, request payloads, and response schemas will be specified in `API.md`.

- **REST Resource Grouping:**
  - `/api/health` — Public health check (`GET`)
  - `/api/auth` — Register, login, logout, current user hydration (`/me`), CSRF token fetch
  - `/api/users` — Authenticated user profile update & password update
  - `/api/transactions` — Authenticated CRUD + unified search, filter, sort, and pagination
  - `/api/dashboard` — Authenticated aggregated KPIs, monthly cash flow, category breakdown, and recent transactions
  - `/api/categories` — Authenticated read of default income/expense categories (MVP)
- **JSON Contract Convention:**
  - Success responses use consistent JSON envelopes (e.g., `{ success: true, data: ..., meta?: ... }`).
  - Error responses use `{ success: false, message: "...", errors?: [...] }` with standard HTTP status codes (`400`, `401`, `403`, `404`, `409`, `429`, `500`, `503`).
- **Pagination, Filtering & Sorting Approach:**
  - Handled **server-side** via query parameters (`page`, `limit`, `type`, `categoryId`, `paymentMethod`, `search`, `startDate`, `endDate`, `sortBy`, `sortOrder`) with safe defaults (`page=1`, `limit=10`, max cap e.g. `limit<=50`) and allow-listed sort fields (`date`, `amountPaise`, `createdAt`) to prevent arbitrary query injection.

---

## 9. External Services

### 9.1 Razorpay (Post-Core-MVP — Test Mode Only)
- **Isolation from MVP:** Core Expense Tracker functionality (auth, transactions, categories, dashboard, settings) has **zero dependency** on Razorpay.
- **Timing & Scope:** Implemented only **after** the core MVP is built, tested, and stable, as a dedicated **Test Checkout Demo** page (`/test-checkout`), strictly using Razorpay **Test Mode** credentials (`rzp_test_...`).
- **Architectural Boundary:**
  - Backend stores `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` exclusively in server `.env`.
  - Backend exposes protected endpoints to create a Test Mode order, verify `razorpay_order_id` + `razorpay_payment_id` + `razorpay_signature` via HMAC-SHA256, and enforce idempotency (ignoring duplicate completion calls for already-`paid` orders).
  - Frontend only receives public `key_id` and `order_id` to launch the Razorpay Test Checkout modal.
  - No real-money payments, live keys, or paid SaaS subscription gating are permitted.

### 9.2 Excluded External Services
- **AI Services:** Explicitly **not** part of the MVP or planned architecture.
- **Email / SMTP Services:** Omitted in MVP per `PRD.md` Assumption 15.1.2 (accounts activate immediately on registration).

---

## 10. Environment Configuration

Sensitive values are stored strictly in `.env` files (gitignored) and provided as `.env.example` templates with placeholder keys only.

### 10.1 Backend Environment Variables (`server/.env`)
- `NODE_ENV` (`development` | `production` | `test`)
- `PORT` (e.g., `5000`)
- `MONGO_URI` (local MongoDB or MongoDB Atlas connection string)
- `JWT_SECRET` (high-entropy secret string)
- `JWT_EXPIRES_IN` (e.g., `7d`)
- `CLIENT_URL` (allowed frontend origin for CORS & CSRF Origin checks)
- `COOKIE_SAME_SITE` (`lax` in dev/same-site; `none` if cross-site HTTPS prod)
- `RAZORPAY_KEY_ID` & `RAZORPAY_KEY_SECRET` *(Post-MVP Test Mode only)*

### 10.2 Frontend Environment Variables (`client/.env`)
- `VITE_API_BASE_URL` (e.g., `http://localhost:5000/api` or `/api` via Vite dev proxy in development; production API URL in production).
- **Rule:** Never place `JWT_SECRET`, `MONGO_URI`, or `RAZORPAY_KEY_SECRET` in `client/.env` (anything prefixed with `VITE_` is bundled into public browser JavaScript).

### 10.3 Development vs. Production Differences
| Setting | Development | Production |
| :--- | :--- | :--- |
| **API & Origin** | `localhost:5173` (Vite proxy to `localhost:5000`) | HTTPS frontend domain + HTTPS backend domain (or reverse proxy) |
| **Cookie `secure` Flag** | `false` (HTTP localhost) | `true` (HTTPS required) |
| **Cookie `sameSite`** | `lax` | `lax` (same-site) or `none` (cross-site HTTPS) |
| **Error Detail** | Detailed server logs in terminal | Minimal sanitized JSON messages; full stack logged server-side only |
| **CORS Origin** | Exact local dev URL | Exact production frontend origin (never `*` with `credentials: true`) |

---

## 11. Error Handling

| Error Category | Backend Handling | Frontend Handling |
| :--- | :--- | :--- |
| **Validation Errors (`400`)** | Schema validator rejects invalid inputs (negative amount, bad email, future/invalid date format) and returns field-level messages. | Displays inline field error messages under affected inputs without clearing user-typed data. |
| **Authentication Errors (`401`)** | Returns generic `"Invalid email or password"` on login failure or `"Authentication required"` on missing/expired cookie. | Shows inline form error on login; on `401` during active use, clears Redux auth state, notifies user of session expiry, and redirects to `/login`. |
| **Authorization / Ownership Errors (`403` / `404`)** | CSRF failure returns `403`; accessing another user's transaction ID returns `404` (avoiding existence leaks). | Shows safe alert banner (`"Transaction not found or unavailable"`). |
| **Database Errors (`409` / `503`)** | Duplicate email returns `409`; DB outage returns `503` (`"Database temporarily unavailable"`). Raw Mongoose/Mongo stack traces are never sent to client. | Displays friendly error banner with a **Retry** action where appropriate. |
| **Unexpected Server Errors (`500`)** | Global `errorMiddleware` logs full error server-side and returns generic `"Something went wrong. Please try again."` | Stops loading spinners/skeletons and shows non-crashing fallback alert; React Error Boundary catches unexpected render crashes. |

---

## 12. Security Boundaries

1. **Untrusted Client Boundary:** Everything arriving from the browser (`req.body`, `req.query`, `req.params`, headers) is treated as untrusted and validated on the server.
2. **Server-Side Identity & Ownership:** User identity comes strictly from the verified JWT inside the `HttpOnly` cookie—never from client-supplied `userId`.
3. **XSS & Token Protection:** Storing JWT in `HttpOnly` cookies prevents JavaScript access; React's default JSX escaping prevents reflected DOM XSS; `helmet` sets secure HTTP headers (`X-Content-Type-Options`, `X-Frame-Options`, etc.).
4. **CSRF Mitigation:** Double-submit `X-CSRF-Token` validation + `SameSite` cookie policy + strict `Origin` verification on state-changing routes.
5. **CORS Policy:** Configured with explicit allow-listed `CLIENT_URL` and `credentials: true` (wildcard `*` is prohibited when credentials are enabled).
6. **Rate Limiting:** Apply `express-rate-limit` on `/api/auth/login` and `/api/auth/register` (plus general API throttling) to mitigate brute-force password guessing.
7. **Secret Hygiene:** `.env` files excluded in `.gitignore`; startup fails fast if `MONGO_URI` or `JWT_SECRET` is missing.

---

## 13. Testing Approach

All testing tools are kept strictly in `devDependencies` or external runners—separate from runtime application dependencies.

| Test Level | Scope Covered | Tooling |
| :--- | :--- | :--- |
| **API & E2E Flow Verification** | Registration, login, HTTP-only cookie persistence, transaction CRUD, dashboard calculations, search/filter, and cross-user isolation. | **TestSprite** *(Approved)* |
| **Backend Unit & API Integration Tests** | Auth middleware, password hashing, CSRF checks, validation errors, `User A` vs. `User B` authorization isolation, and Dashboard aggregation accuracy. | **Vitest + Supertest** *(Recommended for Approval — see Sec. 15.2)* |
| **Frontend Component & State Tests** | Redux slices (`authSlice`, `transactionSlice`, `dashboardSlice`), currency formatting, and form validation rendering. | **Vitest + React Testing Library** *(Recommended for Approval — see Sec. 15.2)* |
| **Manual / Responsive QA** | Desktop (`1280px+`), Tablet (`768px`), and Mobile (`375px`) layout checks against `DESIGN.md`. | Browser DevTools |

---

## 14. Deployment Approach

### 14.1 MVP Deployment Topology (Practical & Cost-Conscious)
- **Frontend (`client/`):** Build static production bundle (`npm run build`) and deploy to a free/low-cost static SPA host (e.g., **Vercel**, **Netlify**, or **Cloudflare Pages**) with SPA rewrite fallback to `index.html`.
- **Backend (`server/`):** Deploy Express API (`npm start`) to a practical Node.js host (e.g., **Render**, **Railway**, or similar PaaS) over **HTTPS**.
- **Database:** **MongoDB Atlas** (free `M0` tier for portfolio/MVP) with IP/network access configured and TLS enabled.
- **Health Check:** Public `GET /api/health` endpoint verifying server liveness and MongoDB connection readiness.

### 14.2 Cross-Origin HTTPS & Cookie Considerations
- **Preferred Topology:** If frontend and backend are hosted on different domains (e.g., `app.vercel.app` and `api.onrender.com`), HTTPS is mandatory on both, `CORS` must allow the exact frontend origin with `credentials: true`, and auth cookies must use `sameSite: 'none'; secure: true` (or proxy `/api` from the frontend host to keep cookies first-party `sameSite: 'lax'`).
- **Build & Start Process:**
  - Frontend: `npm ci` → `npm run build` → serve `dist/`.
  - Backend: `npm ci --omit=dev` → `node src/server.js` (with env vars injected via hosting dashboard).

### 14.3 MVP vs. Future Deployment Improvements
- **MVP:** Single backend instance, MongoDB Atlas `M0`, platform-managed HTTPS, basic `/api/health` check.
- **Future Improvements:** Automated CI/CD test gates (GitHub Actions running tests before deploy), custom domain with first-party API subdomain (`api.domain.com` + `sameSite: 'lax'`), structured log aggregation, and database backup policies.

---

## 15. Assumptions and Approved Decisions

### 15.1 Architectural Assumptions
1. **Vite as React Build Tool:** Approved `client/` uses Vite with React and Tailwind CSS (matching `DESIGN.md`'s Tailwind config).
2. **Mongoose ODM:** Approved **Mongoose** on the Node/Express backend for schema enforcement, validation hooks, and clean MongoDB connection pooling.
3. **CSRF Pattern:** Uses the modern **Double-Submit Cookie (`X-CSRF-Token`) + Origin check** approach instead of the deprecated `csurf` package.
4. **No Email Service in MVP:** Registration activates immediately without SMTP verification emails.

### 15.2 Approved Technical & Product Decisions (Locked for Implementation)
1. **Architecture & Tooling Approved:** Approved `ARCHITECTURE.md`, MERN stack, Vite + React + Tailwind CSS, Mongoose ODM, standard security middleware (`bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `zod`/`express-validator`), and **Vitest + Supertest + React Testing Library** (`devDependencies` only) alongside **TestSprite**.
2. **Monetary Storage:** All INR (`₹`) amounts stored in MongoDB as **integer paise** (`100 paise = ₹1`).
3. **Payment Method Field:** Included as an optional field on transactions with values `Cash` and `Digital / UPI`.
4. **Categories:** Seeded MongoDB `categories` collection containing the **14 default categories from `PRD.md`** (`5` Income + `9` Expense); custom categories deferred to **Phase 2**. *(UI note: the 6 `DESIGN.md` category pill colors map to matching categories, with clean default/semantic badge styling for the remaining 8 categories.)*
5. **Authentication Scope:** Follows `PRD.md` (**Full Name**, **Email**, **Password**, **Confirm Password**; JWT in `HttpOnly` cookies + CSRF protection); **no Google login or Guest access** in MVP.
6. **Unified Transactions Flow:** Uses one unified `/transactions` page with **Add Income** and **Add Expense** modals; separate `/income` and `/expenses` pages from `PRD.md` Section 7 are **not** created.
7. **Dashboard & Razorpay Scope:** Replaces `Latest Budgets` on Dashboard with the **Category Expense Breakdown** chart; keeps Budgets in **Phase 2**; removes all `Upgrade to Pro` and subscription UI/features; Razorpay remains a separate post-core-MVP **Test Checkout Demo** in Test Mode only.
8. **Product & Folder Naming:** Product name is **RupeeFlow**; project workspace folder remains **`Expense Tracker`**.
