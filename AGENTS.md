# Project Coding Rules (`AGENTS.md`)

**Product Name:** RupeeFlow *(Workspace Folder: `Expense Tracker`)*  
**Purpose:** Authoritative engineering rules for AI coding agents and developers implementing this project.  
**Source-of-Truth Documents:** `PRD.md` (v1.1), `DESIGN.md`, `ARCHITECTURE.md` (Approved), `DATABASE.md`, `API.md`.

---

## 1. Document Precedence & Consistency Rules

1. **Follow Approved Docs Strictly:** Never invent unapproved features, endpoints, collections, libraries, or visual themes.
2. **Resolved Overrides:** Where `DESIGN.md` (raw Google Stitch export) or early `PRD.md` drafts differ from the approved decisions in `ARCHITECTURE.md` (Sec. 15.2), `DATABASE.md` (Sec. 11), and `API.md`, follow the approved resolutions:
   - **Product Name:** Use **RupeeFlow** in UI copy and titles. Keep the workspace folder name as `Expense Tracker`.
   - **Unified Transactions Flow:** Build `/transactions` with **Add Income** and **Add Expense** modals. Do **not** build separate `/income` or `/expenses` pages.
   - **Auth Scope:** Registration requires `name`, `email`, `password`, and `confirmPassword`. Do **not** implement `Continue with Google` or `Continue as Guest` in the MVP.
   - **Dashboard Scope:** Render **Monthly Cash Flow** and **Category Expense Breakdown** charts on `/dashboard`. Do **not** render `Latest Budgets` or a separate `/reports` page in the MVP.
   - **No Subscriptions / Post-Core-MVP Scope:** Remove recurring pricing tiers, `My Budgets`, `Recurring` badges, custom category CRUD, and CSV/PDF export. Post-core-MVP **Razorpay Standard Checkout (Test Mode)** is implemented as a one-time **RupeeFlow Pro (₹199)** upgrade via `/upgrade` (`UpgradePage.jsx`), `/upgrade/checkout` (`UpgradeCheckoutPage.jsx`), and `/payments` (`PaymentHistoryPage.jsx`), backed by `POST /api/payments/create-order`, `POST /api/payments/verify`, and `GET /api/payments/history`.
   - **No AI Services:** Never add AI/LLM features or Open Banking integrations.
3. **Stop on New Conflicts:** If you encounter an unspecified requirement or contradiction between documents during implementation, stop and ask for clarification instead of guessing.
4. **Keep Docs & Code Synced:** Do not silently alter API contracts, DB schemas, or design tokens in code without updating the corresponding `.md` specification upon approval.

---

## 2. Approved Technology Stack & Project Structure

### 2.1 Approved Stack (Do Not Replace Without Approval)
- **Frontend (`client/`):** Vite + React.js + React Router (`createBrowserRouter`) + Redux Toolkit + Tailwind CSS.
- **Backend (`server/`):** Node.js + Express.js + Mongoose (MongoDB ODM).
- **Database:** MongoDB.
- **Security & Validation Packages (Backend):** `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, and `zod` (or `express-validator`).
- **Testing Tools (`devDependencies` / External Only):** `TestSprite`, `Vitest`, `Supertest`, `React Testing Library`.

### 2.2 Folder Structure
Follow the exact two-root layout defined in `ARCHITECTURE.md` Section 5:
- `client/src/`: `assets/`, `components/{common,layout,dashboard,transactions}/`, `pages/`, `router/router.jsx`, `store/{store.js,slices/}`, `services/`, `utils/`.
- `server/src/`: `config/`, `constants/`, `controllers/`, `middleware/`, `models/`, `routes/`, `services/`, `utils/`, `validators/`, `seeds/`, `app.js`, `server.js`.
- `server/tests/`: Backend unit and API integration tests (kept strictly outside runtime `src/`).

---

## 3. Naming Conventions & Coding Style

- **Files & Components:**
  - React components & Mongoose models: `PascalCase` (`DashboardPage.jsx`, `TransactionFormModal.jsx`, `User.js`, `Transaction.js`, `Category.js`).
  - Utilities, services, slices, middleware, validators, controllers, routes: `camelCase` (`apiClient.js`, `authSlice.js`, `transactionService.js`, `authMiddleware.js`).
- **Identifiers & API Payloads:** `camelCase` for JavaScript variables, JSON keys, and MongoDB fields (`amountPaise`, `categoryId`, `paymentMethod`, `createdAt`).
- **Code Quality:**
  - Keep functions focused and small with shallow nesting and early returns.
  - Reuse shared helpers (`formatCurrency.js`, `AppError.js`, `asyncHandler.js`, `money.js`) instead of duplicating formatting, error, or validation logic.
  - Never commit `.env` files, API secrets, database URIs, or hardcoded environment URLs; always maintain `.env.example` templates.
  - Do not mix unrelated refactors into task changes.

---

## 4. Frontend Rules (React, Router, Redux Toolkit, API Client)

1. **Routing (`createBrowserRouter`):**
   - Public routes: `/`, `/login`, `/register`.
   - Protected routes (wrapped in `<ProtectedRoute>` + `<AppLayout>`): `/dashboard`, `/transactions`, `/payments`, `/settings`, `/upgrade`, `/upgrade/checkout`.
   - Fallback: `*` (404 page).
   - Hydrate auth session on app startup via `GET /api/auth/me` before rendering protected redirects (`authStatus === 'checking'` shows a neutral loader).
2. **Redux Toolkit State:**
   - Use the 5 approved slices: `authSlice`, `transactionSlice`, `dashboardSlice`, `categorySlice`, `uiSlice`.
   - Never store JWTs in `localStorage`, `sessionStorage`, or Redux state.
   - After any transaction create, update, or delete, refresh `dashboardSlice` (`fetchDashboardData`) so KPIs and charts remain synchronized.
3. **API Communication (`src/services/apiClient.js`):**
   - Always send `credentials: 'include'` so `HttpOnly` cookies accompany requests.
   - Fetch/ensure CSRF token via `GET /api/auth/csrf-token` on startup and attach `X-CSRF-Token` header on all `POST`, `PUT`, `PATCH`, and `DELETE` requests.
   - Handle `401 Unauthorized` globally by clearing `authSlice`, displaying a session-expired notice, and redirecting to `/login`.
4. **INR Currency & Input Rules:**
   - Format all displayed amounts in Indian Rupees (`₹`) with `Intl.NumberFormat('en-IN')`, explicit `+`/`-` prefixes, and `tabular-nums`.
   - Send positive `amount` in rupees (max 2 decimal places) to the API; never perform floating-point balance math in components—rely on backend `amountPaise` / derived values.

---

## 5. Backend Architecture, Validation & Error Handling

1. **5-Layer Separation:**
   - `Middleware` → `Routes` → `Controllers` → `Services` → `Models` (+ global `errorMiddleware`).
   - **Routes** only map endpoints and attach middleware (`requireAuth`, `verifyCsrf`, `validateRequest`, rate limiters).
   - **Controllers** are thin HTTP adapters: read `req.user.id`, validated params/query/body, call services, set/clear cookies, and send JSON.
   - **Services** own all business rules, aggregations, money conversions, and ownership enforcement.
2. **Validation (`API.md` Contract):**
   - Validate all incoming `body`, `params`, and `query` inputs strictly before controller execution.
   - Password rules (`register` and `changePassword`): minimum `8` characters, at least 1 letter and 1 number, and **maximum `72` UTF-8 bytes** (`Buffer.byteLength(password, 'utf8') <= 72`) for bcrypt safety.
   - Transaction rules: `type` (`'income' | 'expense'`), `amount` (`> 0`, max 2 decimals, max `₹100 Crore`), `categoryId` (valid `ObjectId`), `date` (valid ISO date); `title` (`<= 120` chars), `paymentMethod` (`'Cash' | 'Digital / UPI'`), and `note` (`<= 500` chars) are **optional**.
   - Pagination/sort rules: `page >= 1`, `1 <= limit <= 50`, allow-listed `sortBy` (`'date' | 'amountPaise' | 'createdAt'`), `sortOrder` (`'asc' | 'desc'`).
3. **Standard JSON Responses & Errors:**
   - Use `{ success: true, message?, data }` and `{ success: false, message, errors? }` consistently per `API.md`.
   - Map `CastError` → `400`, validation errors → `400`, auth failure → `401`, CSRF/origin failure → `403`, missing/unowned record → `404`, duplicate email (`11000`) → `409`, rate limit → `429`, DB outage → `503`.
   - Never expose stack traces, Mongoose internals, or `.env` values in API responses.

---

## 6. MongoDB & Mongoose Rules (`DATABASE.md`)

1. **Approved Collections:** Create models only for `users`, `categories`, `transactions`, and `payments` (post-core-MVP Razorpay Test Mode). Do not create `budgets` or recurring subscription models.
2. **Integer Paise Storage:** Convert validated `amount` to `amountPaise = Math.round(amount * 100)` (`Number.isInteger`, `>= 1`) before writing, and compute all sums/balances in integer paise.
3. **Category Consistency:** Seed the 14 default `PRD.md` categories idempotently (`upsert` on `{ slug, type, userId: null }`). Before saving or updating a transaction, verify `category` exists and `category.type === effectiveTransactionType`.
4. **Mandatory Backend Ownership Scoping:**
   - MongoDB does **not** enforce SQL-style row-level security.
   - **Forbidden:** Never call `findById`, `findByIdAndUpdate`, or `findByIdAndDelete` on user-owned documents.
   - **Required:** Always scope reads, updates, deletes, and aggregations with `userId: req.user.id` (`findOne({ _id, userId })`, `findOneAndUpdate({ _id, userId }, ...)`, `findOneAndDelete({ _id, userId })`). Return `404` if unmatched.
   - Mark `transactions.userId` as `immutable: true`.
5. **Sensitive Field Protection:** Keep `users.passwordHash` as `select: false` and explicitly strip `passwordHash` and `__v` from all returned user DTOs.
6. **Indexes:** Define all indexes specified in `DATABASE.md` Section 5 (including unique `{ email: 1 }` on `users`, unique `{ slug: 1, type: 1, userId: 1 }` on `categories`, and compound `userId` indexes on `transactions`).

---

## 7. Authentication, Cookies, CSRF & Security

- **Password Hashing:** Use `bcryptjs` (`10–12` salt rounds). Return identical `"Invalid email or password"` (`401`) for unknown emails and wrong passwords.
- **JWT in `HttpOnly` Cookies:** Issue JWT (`{ userId }`) strictly in an `HttpOnly` `token` cookie (`sameSite: 'lax'` or `'none'` with `secure: true` in production). Never return raw JWTs in JSON.
- **CSRF Defense:** Enforce double-submit `csrfToken` cookie + `X-CSRF-Token` header verification (constant-time compare) + `Origin`/`Referer` allow-list check against `CLIENT_URL` on all state-changing routes.
- **Transport & Headers:** Use `helmet()`, explicit `cors({ origin: CLIENT_URL, credentials: true })` (never `*`), and `express-rate-limit` on auth endpoints.
- **Trust Boundary:** Always derive `userId` from `req.user.id` (verified JWT); ignore or reject client-supplied `userId`.

---

## 8. UI Consistency with `DESIGN.md`

- **Design Tokens:** Preserve `DESIGN.md`'s exact palette (`#FAF9F5` canvas, `#FFFFFF` cards, `#E7E5DE` `1px` borders, `#0F766E` primary, `#10B981` income, `#EF4444` expense), `Plus Jakarta Sans` font scale, `tabular-nums`, `4px`/`8px` spacing grid, radii (`8px` controls, `12px` cards/modals, `9999px` pills), `150ms`/`200ms` transitions, and `Material Symbols Outlined` icons.
- **Layout Shell:** Maintain the `256px` fixed desktop sidebar (`Dashboard`, `Transactions`, `Settings` or avatar link, bottom `Logout`), sticky header (`+ Add Expense` / `+ Add Income` triggers + avatar), and mobile slide-out drawer + mobile navigation consistently across all authenticated pages.
- **Local Assets:** Bundle `login_studio_workspace_image/screen.jpeg` locally inside `client/src/assets/` instead of linking external Google URLs.
- **Category Badges:** Map the 6 `DESIGN.md` category pill color pairs (`Salary`, `Food & Dining`, `Housing/Rent`, `Transportation`, `Utilities`, `Shopping`) and use clean semantic/neutral fallback pill styles from `DESIGN.md` tokens (`income-container`, `expense-container`, `primary-container`, `surface-subtle`) for the remaining 8 `PRD.md` categories.
- **Required Missing UI States (Build Using `DESIGN.md` Tokens):**
  - `/settings` page (view profile, edit `name`, change password, logout).
  - Dashboard **Category Expense Breakdown** chart in the right column (replacing `Latest Budgets`).
  - Loading skeletons/spinners, Empty states (zero transactions & zero filter matches), inline field validation errors, API/network/session-expired error banners, success toasts, Transaction Detail view, pagination controls, and Delete Confirmation dialog.
- **Accessibility:** Semantic landmarks, `<label>` associations, `aria-label` on icon-only buttons, `aria-current="page"` on active nav links, keyboard focus rings (`focus-visible:ring-2`), and Escape/focus handling on modals.

---

## 9. Testing & Environment Rules

- **Runtime Separation:** Keep `Vitest`, `Supertest`, `React Testing Library`, and `TestSprite` artifacts outside production dependencies and runtime `src/`.
- **Required MVP Test Coverage:**
  1. Auth flows (register with `confirmPassword`, `>72`-byte password rejection, login, logout, session hydration, CSRF rejection `403`, rate limit).
  2. Cross-user authorization isolation (`User A` cannot read, update, or delete `User B`'s transactions—returns `404`).
  3. Transaction validation (`amount <= 0`, `>2` decimals, `category.type !== type`, optional `title`/`paymentMethod`/`note`) and exact `amountPaise` Dashboard aggregations.
  4. Unified `/transactions` search, filter (`type`, `categoryId`, `paymentMethod`, date range), sort, and pagination.
  5. Responsive layout & UI states verified with **TestSprite** and browser checks across desktop, tablet, and mobile.
- **Environment Safety:** Never run destructive database resets or seed-wipe scripts when `NODE_ENV === 'production'`.
