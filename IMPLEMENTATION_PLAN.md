# Implementation Plan (`IMPLEMENTATION_PLAN.md`)

**Document Status:** Draft — Pending Stakeholder Review  
**Product Name:** RupeeFlow *(Workspace Folder: `Expense Tracker`)*  
**Source-of-Truth Documents:** `PRD.md` (v1.1), `DESIGN.md`, `ARCHITECTURE.md` (Approved), `DATABASE.md`, `API.md`, `AGENTS.md`  
**Last Updated:** December 8, 2026  

---

## Overview & Sequencing Strategy

This plan breaks development of the **RupeeFlow** MERN MVP into **9 sequential phases** tailored for a beginner-friendly, step-by-step workflow. Each phase builds cleanly on verified foundations—starting with project scaffolding, then MongoDB models & seed data, backend security & APIs, frontend shell & auth, full dashboard/transaction features, automated testing, and deployment.

```text
Phase 0 (Prereqs)
   └─▶ Phase 1 (Project Scaffold & Tailwind Tokens)
          └─▶ Phase 2 (MongoDB Connection, Models & 14-Category Seed)
                 └─▶ Phase 3 (Express Security, Auth, CSRF & User APIs)
                        └─▶ Phase 4 (Categories, Transactions & Dashboard APIs)
                               ├─▶ Phase 5 (React Router, Redux Auth & App Shell)
                               │      └─▶ Phase 6 (Dashboard Charts, Unified /transactions & Modals)
                               │             └─▶ Phase 7 (Testing, Debugging & Responsive QA)
                               │                    └─▶ Phase 8 (MVP Deployment)
                               │                           └─▶ Phase 9 (Post-MVP Razorpay Demo & Phase 2)
```

> [!IMPORTANT]
> **MVP Scope Guardrail (`AGENTS.md` Sec. 1):** Do **not** build separate `/income` or `/expenses` pages, `Upgrade to Pro` / pricing cards, `Latest Budgets` / `/budgets`, `Recurring` badges, CSV/PDF export, Google OAuth, Guest Mode, or Razorpay checkout during Phases 1–8. Razorpay Test Mode (`/test-checkout`) is strictly Phase 9 (post-core-MVP).

---

## Phase 0: Environment Prerequisites & Asset Check
**Dependencies:** None (starting point)

### Tasks & Subtasks
1. **Verify Local Tools:** Confirm Node.js (LTS), `npm`, Git, and MongoDB (local Community Server or free MongoDB Atlas `M0` cluster) are installed and working.
2. **Prepare Git Hygiene:** Initialize/verify `.gitignore` at the workspace root (`Expense Tracker/`) ignoring `node_modules/`, `.env`, `.env.local`, `dist/`, `coverage/`, and backup dumps.
3. **Stage Stitch Image Asset:** Locate `login_studio_workspace_image/screen.jpeg` from the Google Stitch design archive so it is ready to be copied into `client/src/assets/` in Phase 1 (never link the external `lh3.googleusercontent.com` URL).

### Completion Criteria
- [ ] Node.js, `npm`, Git, and a MongoDB connection URI are ready.
- [ ] `.gitignore` excludes secrets and build artifacts.
- [ ] `screen.jpeg` asset is ready for bundling in `client/src/assets/`.

---

## Phase 1: Project Initialization & Tooling Scaffold
**Dependencies:** Phase 0

### Tasks & Subtasks
1. **Initialize Backend (`server/`):**
   - Create `server/` folder structure per `ARCHITECTURE.md` Section 5 (`src/{config,constants,controllers,middleware,models,routes,services,utils,validators,seeds}`, `tests/`).
   - Initialize `server/package.json` and install runtime dependencies: `express`, `mongoose`, `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, `zod` (or `express-validator`), `dotenv`.
   - Install backend `devDependencies` (kept outside production deps): `vitest`, `supertest`, `nodemon` (optional dev runner).
   - Create `server/.env.example` (`NODE_ENV`, `PORT`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_URL`, `COOKIE_SAME_SITE`) and local `server/.env`.
   - Create minimal `server/src/app.js` + `server/src/server.js` + `GET /api/health` route returning `{ success: true, data: { status: "ok", ... } }`.
2. **Initialize Frontend (`client/`):**
   - Create Vite + React project inside `client/` and structure `src/{assets,components/{common,layout,dashboard,transactions},pages,router,store/slices,services,utils}`.
   - Install frontend runtime dependencies: `react-router-dom`, `@reduxjs/toolkit`, `react-redux`, `tailwindcss` (plus `@tailwindcss/forms` or Tailwind config matching `DESIGN.md`), and a lightweight React charting library if chosen (or clean responsive SVG/CSS charts matching `DESIGN.md`).
   - Install frontend `devDependencies`: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`.
   - Configure `DESIGN.md` tokens verbatim in Tailwind config (`#FAF9F5` surface, `#FFFFFF` card, `#E7E5DE` outline-variant, `#0F766E` primary, `#10B981` income, `#EF4444` expense, 6 category pairs, `Plus Jakarta Sans`, `tabular-nums`, radii, spacing, `150ms`/`200ms` transitions).
   - Add Google Fonts (`Plus Jakarta Sans` + `Material Symbols Outlined`) in `client/index.html`, copy `screen.jpeg` into `client/src/assets/`, configure `VITE_API_BASE_URL` in `client/.env.example`, and set up Vite dev proxy `/api -> http://localhost:5000`.

### Completion Criteria
- [ ] `server/` starts cleanly and `GET /api/health` returns `200 OK`.
- [ ] `client/` Vite dev server starts cleanly with `DESIGN.md` Tailwind tokens and `Plus Jakarta Sans` active.
- [ ] `.env.example` templates exist in both `client/` and `server/` with zero real secrets committed.

---

## Phase 2: Database Layer, Models & Default Category Seeding (`server/`)
**Dependencies:** Phase 1

### Tasks & Subtasks
1. **MongoDB Connection (`server/src/config/db.js`):**
   - Connect Mongoose to `MONGO_URI` before starting the HTTP server; handle connection errors and graceful `SIGINT`/`SIGTERM` shutdown.
   - Update `GET /api/health` to report live Mongoose connection status (`200` when connected, `503` when disconnected).
2. **Create MVP Mongoose Models (`server/src/models/` — strictly 3 models):**
   - `User.js`: `name`, `email` (unique, lowercase, trimmed), `passwordHash` (`select: false`), `timestamps: true`.
   - `Category.js`: `name`, `slug`, `type` (`'income' | 'expense'`), `isDefault`, `userId` (`null` for MVP defaults), `timestamps: true`, compound unique index `{ slug: 1, type: 1, userId: 1 }` and `{ type: 1, isDefault: 1 }`.
   - `Transaction.js`: `userId` (`immutable: true`), `type` (`'income' | 'expense'`), `title` (optional, default `''`, max `120`), `amountPaise` (integer `>= 1`, `<= 100000000000`), `categoryId` (`ref: 'Category'`), `date`, `paymentMethod` (optional `'Cash' | 'Digital / UPI'`), `note` (optional, default `''`, max `500`), `timestamps: true`, and all 5 compound `userId` indexes from `DATABASE.md` Section 5.3.
3. **Money Conversion Helper (`server/src/utils/money.js`):**
   - Accept rupee amounts as decimal strings at the API boundary (e.g., `"640"`, `"1240.50"`).
   - Validate that the amount is strictly positive (`> 0`) and has no more than two decimal places (e.g., `/^\d+(\.\d{1,2})?$/` with value `> 0`).
   - Convert rupees to integer `amountPaise` using **exact decimal-string parsing** (splitting whole rupees and fractional digits, padding to 2 digits, and combining as integer paise)—never floating-point multiplication (`Math.round(amount * 100)`).
   - Verify JavaScript safe-integer limits (`Number.isSafeInteger`) as well as schema bounds (`>= 1`, `<= 100000000000`) before storing or calculating monetary values.
   - Store all monetary values in MongoDB as integer `amountPaise`, perform all financial calculations and aggregations in integer paise, and convert values for currency display only when necessary.
4. **Default Categories Constants & Idempotent Seed (`server/src/constants/defaultCategories.js` & `server/src/seeds/seedCategories.js`):**
   - Define the exact **14 `PRD.md` categories** (`5` Income + `9` Expense) with deterministic slugs.
   - Write idempotent `seedCategories` using `updateOne(..., { upsert: true })` keyed on `{ slug, type, userId: null }`.
   - Add an `npm run seed` script and verify re-running creates zero duplicates.

### Completion Criteria
- [ ] Express connects to MongoDB cleanly on startup; `/api/health` reflects real DB connectivity.
- [ ] All 3 Mongoose schemas and all indexes from `DATABASE.md` Section 5 are created and verified in MongoDB.
- [ ] Running `npm run seed` twice leaves exactly `14` documents in `categories`.

---

## Phase 3: Backend Core Infrastructure, Auth, CSRF & User APIs (`server/`)
**Dependencies:** Phase 2

### Tasks & Subtasks
1. **Core Utilities & Global Middleware:**
   - Create `httpStatus.js`, `AppError.js`, `asyncHandler.js`, and `env.js` (fail fast if `MONGO_URI` or `JWT_SECRET` is missing).
   - Implement global `errorMiddleware.js` mapping `CastError` → `400`, validation errors → `400`, auth errors → `401`, CSRF → `403`, missing/unowned → `404`, duplicate key (`11000`) → `409`, rate limit → `429`, DB outage → `503`, unexpected errors → `500` (sanitized JSON only).
   - Configure `helmet()`, `cors({ origin: CLIENT_URL, credentials: true })`, `cookieParser()`, `express.json()`, and `rateLimitMiddleware.js` for auth endpoints.
2. **Cookie, JWT & CSRF Infrastructure:**
   - `cookies.js` & `jwt.js`: Sign JWT (`{ userId }`), set/clear `HttpOnly` `token` cookie (`httpOnly: true`, `sameSite`, `secure` in prod), and issue readable `csrfToken` cookie.
   - `csrfMiddleware.js`: Verify `X-CSRF-Token` header matches `req.cookies.csrfToken` (constant-time compare) and validate `Origin`/`Referer` against `CLIENT_URL` on all `POST`, `PUT`, `PATCH`, `DELETE` routes.
   - `authMiddleware.js` (`requireAuth`): Verify `req.cookies.token`, attach `req.user = { id: decoded.userId }`, or return `401`.
3. **Authentication Endpoints (`authValidator.js`, `authService.js`, `authController.js`, `authRoutes.js`):**
   - `GET /api/auth/csrf-token` (public).
   - `POST /api/auth/register` (CSRF + rate limit + validate `name`, `email`, `password` min 8 chars & max 72 UTF-8 bytes via `Buffer.byteLength`, `confirmPassword === password` -> `bcryptjs` hash -> `201` + `token` cookie + safe user DTO).
   - `POST /api/auth/login` (CSRF + rate limit + constant-time `bcrypt.compare` -> identical `401` `"Invalid email or password"` on bad email or bad password -> `200` + `token` cookie).
   - `POST /api/auth/logout` (`requireAuth` + CSRF -> clear `token` cookie).
   - `GET /api/auth/me` (`requireAuth` -> return safe user DTO without `passwordHash`).
4. **User Profile & Password Endpoints (`userValidator.js`, `userController.js`, `userRoutes.js`):**
   - `PATCH /api/users/profile` (`requireAuth` + CSRF -> update `name`).
   - `PATCH /api/users/password` (`requireAuth` + CSRF -> verify `currentPassword`, validate `newPassword` `>= 8` chars & `<= 72` UTF-8 bytes & differs from current, confirm `confirmNewPassword === newPassword`).

### Completion Criteria
- [ ] Register, login, `/me`, logout, profile update, and password change work end-to-end via REST client/tests.
- [ ] `>72`-byte passwords are rejected (`400`); missing/mismatched `X-CSRF-Token` returns `403`; bad credentials return generic `401`.
- [ ] `passwordHash` and raw JWT never appear in any JSON response.

---

## Phase 4: Backend Categories, Transactions & Dashboard APIs (`server/`)
**Dependencies:** Phase 2, Phase 3

### Tasks & Subtasks
1. **Categories API (`categoryService.js`, `categoryController.js`, `categoryRoutes.js`):**
   - `GET /api/categories` (`requireAuth`, optional `?type=income|expense` validation): return the 14 seeded defaults cleanly serialized.
2. **Transactions CRUD & Ledger Query API (`transactionValidator.js`, `transactionService.js`, `transactionController.js`, `transactionRoutes.js`):**
   - `POST /api/transactions` (`requireAuth` + CSRF): accept rupee `amount` as a decimal string at the API boundary, validate positive value with `<= 2` decimals, convert to integer `amountPaise` via exact decimal-string parsing in `money.js` (checking `Number.isSafeInteger` limits before storing); validate `type`, `categoryId`, `date`, optional `title`/`paymentMethod`/`note`; verify `category` exists and `category.type === type`; store `amountPaise` with `userId: req.user.id`; return `201` with populated `category`, `amountPaise`, and display-ready values only as needed.
   - `GET /api/transactions` (`requireAuth`): implement server-side filtering (`type`, `categoryId`, `paymentMethod`, `search` on `title`/`note`, `startDate`/`endDate`), allow-listed sorting (`date`, `amountPaise`, `createdAt` + `_id` tie-breaker), pagination (`page`, `limit <= 50`), and filtered `summary` (`filteredCount`, `totalInflowPaise`, `totalOutflowPaise`, `netPaise`) calculated in integer paise (checking `Number.isSafeInteger` limits) and scoped strictly to `userId: req.user.id`.
   - `GET /api/transactions/:id` (`requireAuth`): `Transaction.findOne({ _id: id, userId: req.user.id })` (`404` if unmatched).
   - `PATCH /api/transactions/:id` (`requireAuth` + CSRF): `findOneAndUpdate({ _id: id, userId: req.user.id }, ...)` applying the same decimal-string `amount` validation, exact string-to-paise parsing, and `Number.isSafeInteger` check when `amount` is updated; verifying `category.type === effectiveType` whenever `type` or `categoryId` changes, and handling `paymentMethod: null/""` unset (`404` if unmatched).
   - `DELETE /api/transactions/:id` (`requireAuth` + CSRF): `findOneAndDelete({ _id: id, userId: req.user.id })` (`404` if unmatched).
3. **Dashboard Aggregation API (`dashboardService.js`, `dashboardController.js`, `dashboardRoutes.js`):**
   - `GET /api/dashboard/summary` (`requireAuth`, optional `?month=YYYY-MM` & `recentLimit`): run MongoDB aggregations scoped strictly to `userId: req.user.id` computing all sums/balances in integer paise (validating `Number.isSafeInteger` bounds before returning/deriving display values; converting only when necessary for display):
     - `overall`: `totalIncomePaise`, `totalExpensesPaise`, `availableBalancePaise` (+ rupee values).
     - `monthlySummary`: current month + `previousMonth` + safe `incomeChangePercent` / `expenseChangePercent` (`null` when previous is `0`).
     - `monthlyCashFlow`: 6-month series (`Income` vs. `Expenses`).
     - `categoryExpenseBreakdown`: category totals, percentages, and transaction counts for the Category Expense Breakdown chart.
     - `recentTransactions`: latest `6` (default) transactions sorted `date DESC, createdAt DESC`.

### Completion Criteria
- [ ] All 15 MVP endpoints from `API.md` are implemented and verified.
- [ ] Zero `findById*` calls exist on user-owned records; User A cannot read, edit, or delete User B's transactions (`404`).
- [ ] Dashboard totals, 6-month Cash Flow, and Category Breakdown match stored `amountPaise` values exactly.

---

## Phase 5: Frontend Core Shell, Routing & Auth Integration (`client/`)
**Dependencies:** Phase 3 (for auth endpoints), Phase 1

### Tasks & Subtasks
1. **API Client & Redux Base (`src/services/apiClient.js`, `src/store/store.js`):**
   - Configure `apiClient` with `credentials: 'include'`, CSRF token bootstrap (`GET /api/auth/csrf-token`) + `X-CSRF-Token` injection on mutating requests, and global `401` handling (clear `authSlice`, show session-expired banner/toast, redirect to `/login`).
   - Create `authSlice.js` (`fetchCurrentUser`, `registerUser`, `loginUser`, `logoutUser`, `updateProfile`, `changePassword`) and `uiSlice.js` (modal state, mobile drawer, toast notifications).
2. **Common UI Primitives (`src/components/common/`):**
   - Build `Button`, `Card`, `InputField`, `Modal` (`Escape` close + focus management), `ConfirmDialog`, `Toast`, `EmptyState`, `Skeleton`, and `ErrorBoundary` strictly using `DESIGN.md` tokens.
3. **Router & Protected App Shell (`src/router/router.jsx`, `src/components/layout/`):**
   - Configure `createBrowserRouter` with public (`/`, `/login`, `/register`), protected (`/dashboard`, `/transactions`, `/settings`), and fallback (`*`) routes.
   - Build `ProtectedRoute` and `PublicOnlyRoute` waiting cleanly while `authStatus === 'checking'` (`GET /api/auth/me` on `App` mount).
   - Build `AppLayout` matching `DESIGN.md`: `256px` fixed desktop sidebar (`Dashboard`, `Transactions`, `Settings`, bottom `Logout` — **no** `Budgets` or `Upgrade to Pro` links), sticky top header (`+ Add Income`, `+ Add Expense`, `AM`/initials avatar), and consistent mobile slide-out drawer + fixed mobile bottom nav across all authenticated pages.
4. **Public, Auth & Settings Pages (`src/pages/`):**
   - `LandingPage.jsx`: RupeeFlow header, hero section, static dashboard preview (adapted without `Upgrade to Pro` / `Budgets` copy), 3-card value props (adapted for MVP), and footer (`Log In` / `Get Started`).
   - `LoginPage.jsx` & `RegisterPage.jsx`: `DESIGN.md` split-screen layout with bundled `screen.jpeg` on left and auth card on right. Register includes `Full Name`, `Email`, `Password` (with show/hide toggle), and `Confirm Password` (no Google OAuth or Guest Mode). Inline validation & API error alerts.
   - `SettingsPage.jsx`: Profile info display, Edit Name form, Change Password form (`currentPassword`, `newPassword`, `confirmNewPassword`), and Logout button using `DESIGN.md` tokens.

### Completion Criteria
- [ ] Users can register, stay logged in across page refresh (`GET /api/auth/me`), log out, update their name/password on `/settings`, and see `401` session expiration handled gracefully.
- [ ] Unauthenticated access to `/dashboard`, `/transactions`, or `/settings` redirects to `/login`.
- [ ] Sidebar, header, and mobile navigation match `DESIGN.md` with zero `Upgrade to Pro` or `Budgets` UI leakage.

---

## Phase 6: Frontend Dashboard, Unified Transactions & Charts (`client/`)
**Dependencies:** Phase 4, Phase 5

### Tasks & Subtasks
1. **Formatting Utilities & Remaining Redux Slices:**
   - `utils/formatCurrency.js`: `Intl.NumberFormat('en-IN')` formatting (`₹45,200`, `+₹65,000`, `-₹1,240`), `tabular-nums` helper.
   - `utils/formatDate.js`: `DD MMM YYYY` display and `YYYY-MM-DD` input helpers.
   - `utils/categoryStyles.js`: Map the 6 `DESIGN.md` pill pairs (`Salary`, `Food & Dining`, `Housing/Rent`, `Transportation`, `Utilities`, `Shopping`) + clean `DESIGN.md`-token fallback styles for the remaining 8 `PRD.md` categories.
   - Implement `categorySlice.js`, `transactionSlice.js`, and `dashboardSlice.js` (+ corresponding `services/*.js`). Ensure transaction create/update/delete automatically dispatches `fetchDashboardData` so KPIs and charts stay in sync.
2. **Add / Edit Transaction Modal & Delete Confirmation (`src/components/transactions/`):**
   - `TransactionFormModal.jsx`: Matches `add_edit_transaction_modal/code.html` (`Expense`/`Income` segmented radio toggle pre-selected based on `+ Add Expense` or `+ Add Income` trigger, optional `Title`, required `Amount` with `₹` prefix, type-filtered `Category` `<select>`, required `Date`, optional `Payment Method` `<select>` [`Cash`, `Digital / UPI`], optional `Note`), inline validation, loading state on submit, and `Cancel`/`Save Transaction` footer.
   - `ConfirmDialog.jsx`: Confirmation prompt before deleting any transaction (preventing accidental one-click deletion).
   - `TransactionDetailModal.jsx`: Displays full transaction details (`type`, `title`, `amount`, `category`, `paymentMethod`, `date`, `note`, `createdAt`, `updatedAt`) with quick Edit/Delete actions.
3. **Dashboard Page (`src/pages/DashboardPage.jsx` & `src/components/dashboard/`):**
   - Greeting (`Hi, <FirstName>`) + 3 KPI cards (`Total Balance`, `Total Income`, `Total Expenses` with optional month-over-month delta pills when previous-month data exists).
   - Left column (`xl:col-span-2`): **Monthly Cash Flow** 6-month grouped bar chart + **Recent Transactions** table (with Edit/Delete/Detail actions and link to `/transactions`).
   - Right column (`xl:col-span-1`): **Category Expense Breakdown** chart + legend/category percentages (replacing `Latest Budgets`).
   - Loading skeletons, zero-transaction empty state (`Add Your First Transaction`), and API error retry banner.
4. **Unified Transactions Page (`src/pages/TransactionsPage.jsx`):**
   - Summary strip (`Filtered Entries`, `Total Inflow`, `Total Outflow` from API `summary`).
   - Toolbar: Search input (debounced), Type filter (`All`, `Income`, `Expense`), Category filter (14 defaults), Payment Method filter (`All`, `Cash`, `Digital / UPI`), Date Range inputs (`startDate` – `endDate` + clear/reset), and Sort controls (`date`, `amountPaise`, `asc`/`desc`).
   - Interactive transaction table (`Title`, `Category` pill, `Method`, `Date`, `Amount`, `Actions`), server-side pagination controls, zero-results empty state (`Reset Filters`), and responsive card/scroll behavior on mobile.

### Completion Criteria
- [ ] All Dashboard KPIs, Monthly Cash Flow chart, Category Expense Breakdown chart, and Recent Transactions render live data and update immediately after adding, editing, or deleting a transaction.
- [ ] `/transactions` search, filters (`type`, `categoryId`, `paymentMethod`, `startDate`/`endDate`), sort, pagination, detail view, edit modal, and confirmed delete all work cleanly.
- [ ] Loading, empty, inline validation, API error, and success toast states are implemented across every interactive flow.

---

## Phase 7: Automated Testing, Debugging & Responsive/A11y QA
**Dependencies:** Phase 4, Phase 6

### Tasks & Subtasks
1. **Backend Automated Tests (`server/tests/` — Vitest + Supertest):**
   - Auth flow tests: registration validation (`confirmPassword` mismatch, `>72`-byte UTF-8 password rejection), duplicate email `409`, login `401` non-revealing error, `/me`, logout, CSRF missing/mismatch `403`, rate limiting `429`.
   - Cross-user isolation tests: `User A` attempting `GET`, `PATCH`, `DELETE` on `User B`'s transaction ID returns `404`.
   - Transaction & aggregation tests: `amount <= 0` / `>2` decimals rejection, `category.type !== type` rejection, optional `title`/`paymentMethod`/`note` creation, exact integer `amountPaise` Dashboard sums, and `/transactions` filter/sort/pagination accuracy.
2. **Frontend Unit & Component Tests (`client/src/**/__tests__/` — Vitest + React Testing Library):**
   - `formatCurrency.js` INR formatting (`en-IN`, `+`/`-` signs), Redux slice reducers/thunks (`authSlice`, `transactionSlice`, `dashboardSlice`), and `TransactionFormModal` / `LoginPage` validation rendering.
3. **End-to-End Verification with TestSprite:**
   - Run **TestSprite** against the running local full-stack app to verify critical user journeys (register → login → add income → add expense → edit → filter/search → delete → dashboard totals → logout).
4. **Debugging, Responsive & Accessibility Audit:**
   - Verify Desktop (`1280px+`), Tablet (`768px`), and Mobile (`375px`) viewports in browser DevTools with zero horizontal page overflow.
   - Verify keyboard navigation (`Tab`, `Enter`, `Escape` on modals), `<label>` associations, `aria-label` on icon buttons, `aria-current="page"`, and color + sign pairing on amounts.

### Completion Criteria
- [ ] All backend and frontend unit/integration tests pass with zero skipped assertions.
- [ ] TestSprite E2E checks pass across core user flows.
- [ ] Responsive layout and accessibility checks pass across desktop, tablet, and mobile.

---

## Phase 8: MVP Deployment & Production Verification
**Dependencies:** Phase 7

### Tasks & Subtasks
1. **Production Database Setup:**
   - Configure MongoDB Atlas `M0` cluster with dedicated database (`rupeeflow_prod`), strong database user credentials, and network access rules.
   - Run `seedCategories` against production `MONGO_URI` once to populate the 14 default categories (verify `NODE_ENV=production` safety guards prevent any destructive reset).
2. **Deploy Backend (`server/`):**
   - Host Express API on a Node PaaS (e.g., Render or Railway) over HTTPS.
   - Configure production env vars: `NODE_ENV=production`, `MONGO_URI`, high-entropy `JWT_SECRET`, `CLIENT_URL` (exact deployed frontend URL), `COOKIE_SAME_SITE` (`none` for cross-origin HTTPS or `lax` if same-site proxy).
3. **Deploy Frontend (`client/`):**
   - Set `VITE_API_BASE_URL` to the production HTTPS API URL.
   - Build (`npm run build`) and deploy `dist/` to Vercel / Netlify / Cloudflare Pages with SPA fallback routing to `index.html`.
4. **Production Smoke Testing:**
   - Verify `GET /api/health` returns `{ status: "ok", database: "connected" }`.
   - Test register, login (`HttpOnly` + `Secure` cookie), CSRF header on transaction creation, page reload persistence, dashboard charts, and logout on the live HTTPS URLs (desktop & mobile).

### Completion Criteria
- [ ] Live production frontend and backend communicate cleanly over HTTPS with working `HttpOnly` cookies, CSRF protection, and CORS.
- [ ] All core MVP journeys succeed on the deployed production environment with zero console or 5xx server errors.

---

## Phase 9: Post-Core-MVP & Phase 2 Roadmap (Out of Initial MVP Scope)
**Dependencies:** Phase 8 complete and verified

1. **Razorpay Test Checkout Demo (Immediate Post-Core-MVP):**
   - Add `test_payments` model (`DATABASE.md` Sec. 10), `/api/test-checkout` order creation + HMAC-SHA256 verification + idempotency endpoints, and standalone `/test-checkout` page (`Test Mode` only, zero subscriptions).
2. **Phase 2 Features (Future Iterations):**
   - User-defined custom categories (leveraging `categories.userId`) with safe transaction reassignment.
   - Budget Management (`budgets` collection, `My Budgets` page, Dashboard budget progress).
   - Dedicated `/reports` page, CSV/PDF exports, recurring transactions, and multi-currency preferences.

---

## Consistency & Risk Check Notes
- **No Unresolved Conflicts Found:** All 6 baseline documents (`PRD.md`, `DESIGN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `AGENTS.md`) align under the resolved rules in `ARCHITECTURE.md` Section 15.2 and `AGENTS.md` Section 1.
- **Key Beginner Pitfalls Explicitly Mitigated in Plan:**
  - *Cross-origin cookies in dev vs. prod:* Solved via Vite `/api` proxy in dev (`sameSite: 'lax'`) and explicit `CLIENT_URL` + HTTPS + `sameSite: 'none'; secure: true` in prod.
  - *Floating-point rupee drift:* Solved in Phase 2 (`money.js` + integer `amountPaise`) before any transaction or aggregation code is written.
  - *Forgotten CSRF or ownership checks:* Built into Phase 3 middleware and Phase 4 service templates from day one.
