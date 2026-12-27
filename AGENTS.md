# Project Coding Rules (`AGENTS.md`)

**Product Name:** RupeeFlow *(Workspace Folder: `Expense Tracker`)*  
**Purpose:** Authoritative engineering rules for AI coding agents and developers implementing this project.  
**Source-of-Truth Documents:** `docs/PRD.md` (v1.1), `docs/DESIGN.md`, `docs/ARCHITECTURE.md` (Approved), `docs/DATABASE.md`, `docs/API.md`.

---

## Public clone guidance

Use [docs/README.md](docs/README.md) and the public API, database, architecture and design documents as the baseline. Private historical reports under CODEX_REPORTS are optional local evidence and are not included in GitHub clones. When they are absent, use the public specifications and current code; ask the owner about unresolved scope. Do not create replacement private reports or weaken safety rules. The V3 tokens and UI rules below remain authoritative.

## 1. Document Precedence & Consistency Rules

1. **Follow Approved Docs Strictly:** Never invent unapproved features, endpoints, collections, libraries, or visual themes. Follow the approved Money Guide history, Budgets, and Phase 4E.1/4E.2 Savings Goals scope in `docs/DATABASE.md` and `docs/API.md` (historical Reports 57/58 may be available locally); do not infer approval for adjacent UI/accounting features.
2. **Resolved Overrides:** Where the design or earlier product plans differ from the approved decisions in `docs/ARCHITECTURE.md` (Important choices), `docs/DATABASE.md` (Financial rules and Indexes and constraints), and `docs/API.md`, follow the approved resolutions:
   - **Product Name:** Use **RupeeFlow** in UI copy and titles. Keep the workspace folder name as `Expense Tracker`.
   - **Unified Transactions Flow:** Build `/transactions` with **Add Income** and **Add Expense** modals. Do **not** build separate `/income` or `/expenses` pages.
   - **Auth Scope:** Registration requires `name`, `email`, `password`, and `confirmPassword`. Do **not** implement `Continue with Google` or `Continue as Guest` in the MVP.
   - **Historical MVP Scope (superseded):** The original MVP dashboard included Monthly Cash Flow and Category Expense Breakdown. Later approved phases added Spending Reports, Budgets, Savings Goals, and Money Guide; follow current routes and reports below rather than treating this historical MVP note as a feature prohibition.
   - **No Subscriptions / Post-core-MVP Scope:** Remove recurring pricing tiers and `Recurring` badges, and do not add custom category CRUD or expand CSV/PDF export beyond already approved features. Category-wise monthly budgets are approved only for Phase 4D.1 backend and Phase 4D.2 frontend. **Savings Goals backend and V3 frontend are approved for Phases 4E.1 and 4E.2** as specified by `docs/API.md` and `docs/DATABASE.md`; historical Reports 57/58 may be available locally; do not add transfers, rollover, investment tracking or other accounting behavior. Preserve integer-paise calculations, Pro gates, owner scoping, and the rule that self-reported contributions never modify or imply transactions or bank transfers. Post-core-MVP **Razorpay Standard Checkout (Test Mode)** is implemented as a one-time **RupeeFlow Pro (₹199)** upgrade with manual renewal and no automatic charges.
   - **Limited Gemini exception:** Phases 3F.3A–3F.3D approve only the server-side `gemini-3.5-flash-lite` adapter, persistent quotas, internal orchestration and shared provider-quota protection; Phases 3F.4–3F.5 approve local UI demonstrations, deterministic rule guidance and local question-intent detection only. Review `docs/ARCHITECTURE.md` and `docs/API.md` before changing this path. Consult private reports 22 and 27–31 when available. Keep `GEMINI_API_KEY` server-side. Application provider caps are 12 RPM, 200,000 conservatively estimated input tokens per rolling minute, and 400 RPD (RPD resets at midnight America/Los_Angeles); the independent app-wide dispatch cap must still be explicitly verified and nonzero. Do not enable public provider dispatch, send real user data or free-text questions to Gemini, modify financial records, turn on billing, or add paid fallback. Public use remains prohibited until privacy, age/audience and provider eligibility are formally resolved. Any separately authorized live Gemini verification must append sanitized structured metrics to private report 41 via `scripts/gemini-test-report.cjs` before the test process exits. If the private report is absent, agree on a private reporting location before testing; do not rely only on terminal output. All other AI/LLM or Open Banking work remains prohibited without separate approval.
3. **Stop on New Conflicts:** If you encounter an unspecified requirement or contradiction between documents during implementation, stop and ask for clarification instead of guessing.
4. **Keep Docs & Code Synced:** Do not silently alter API contracts, DB schemas, or design tokens in code without updating the corresponding `.md` specification upon approval.

---

## 2. Approved Technology Stack & Project Structure

### 2.1 Approved Stack (Do Not Replace Without Approval)
- **Frontend (`client/`):** Vite + React.js + React Router (`createBrowserRouter`) + Redux Toolkit + Tailwind CSS.
- **Backend (`server/`):** Node.js + Express.js + Mongoose (MongoDB ODM).
- **Database:** MongoDB.
- **Security & Validation Packages (Backend):** `bcryptjs`, `jsonwebtoken`, `cookie-parser`, `cors`, `helmet`, `express-rate-limit`, and `zod` (or `express-validator`).
- **Testing Tools (`devDependencies` / External Only):** `Vitest`, `Supertest`, `React Testing Library`, and the guarded Playwright harness. Do not assume external TestSprite tooling is installed.

### 2.2 Folder Structure
Follow the two-root layout described in `docs/ARCHITECTURE.md` under Folder organization:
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
   - Protected routes (wrapped in `<ProtectedRoute>` + `<AppLayout>`): `/dashboard`, `/transactions`, `/reports`, `/budgets`, `/savings-goals`, `/insights`, `/payments`, `/settings`, `/upgrade`, `/upgrade/checkout`. The internal fictional chat route is development-only and remains inaccessible in production.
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
2. **Validation (`docs/API.md` Contract):**
   - Validate all incoming `body`, `params`, and `query` inputs strictly before controller execution.
   - Password rules (`register` and `changePassword`): minimum `8` characters, at least 1 letter and 1 number, and **maximum `72` UTF-8 bytes** (`Buffer.byteLength(password, 'utf8') <= 72`) for bcrypt safety.
   - Transaction rules: `type` (`'income' | 'expense'`), `amount` (`> 0`, max 2 decimals, max `₹100 Crore`), `categoryId` (valid `ObjectId`), `date` (valid ISO date); `title` (`<= 120` chars), `paymentMethod` (`'Cash' | 'Digital / UPI'`), and `note` (`<= 500` chars) are **optional**.
   - Pagination/sort rules: `page >= 1`, `1 <= limit <= 50`, allow-listed `sortBy` (`'date' | 'amountPaise' | 'createdAt'`), `sortOrder` (`'asc' | 'desc'`).
3. **Standard JSON Responses & Errors:**
   - Use `{ success: true, message?, data }` and `{ success: false, message, errors? }` consistently per `docs/API.md`.
   - Map `CastError` → `400`, validation errors → `400`, auth failure → `401`, CSRF/origin failure → `403`, missing/unowned record → `404`, duplicate email (`11000`) → `409`, rate limit → `429`, DB outage → `503`.
   - Never expose stack traces, Mongoose internals, or `.env` values in API responses.

---

## 6. MongoDB & Mongoose Rules (`docs/DATABASE.md`)

1. **Approved Collections:** Models are approved for `users`, `categories`, `transactions`, `payments` (Razorpay Test Mode), `moneyGuideConversations` (internal chat history), `budgets` (Phase 4D.1 category limits), and `savingsGoals` plus `savingsGoalContributions` (Phase 4E.1 backend; Phase 4E.2 frontend). Do not create recurring subscription models. Follow `docs/DATABASE.md` and `docs/API.md`; private Reports 57/58 are historical context when available; do not add transfers, rollover, investment tracking or other accounting behavior without separate approval.
2. **Integer Paise Storage:** Convert validated `amount` to `amountPaise = Math.round(amount * 100)` (`Number.isInteger`, `>= 1`) before writing, and compute all sums/balances in integer paise.
3. **Category Consistency:** Seed the 14 default categories in `server/src/seeds/seedCategories.js` idempotently (`upsert` on `{ slug, type, userId: null }`). Before saving or updating a transaction, verify `category` exists and `category.type === effectiveTransactionType`.
4. **Mandatory Backend Ownership Scoping:**
   - MongoDB does **not** enforce SQL-style row-level security.
   - **Forbidden:** Never call `findById`, `findByIdAndUpdate`, or `findByIdAndDelete` on user-owned documents.
   - **Required:** Always scope reads, updates, deletes, and aggregations with `userId: req.user.id` (`findOne({ _id, userId })`, `findOneAndUpdate({ _id, userId }, ...)`, `findOneAndDelete({ _id, userId })`). Return `404` if unmatched.
   - Mark `transactions.userId` as `immutable: true`.
5. **Sensitive Field Protection:** Keep `users.passwordHash` as `select: false` and explicitly strip `passwordHash` and `__v` from all returned user DTOs.
6. **Indexes:** Define all indexes specified in `docs/DATABASE.md` under Indexes and constraints (including unique `{ email: 1 }` on `users`, unique `{ slug: 1, type: 1, userId: 1 }` on `categories`, and compound `userId` indexes on `transactions`).

---

## 7. Authentication, Cookies, CSRF & Security

- **Password Hashing:** Use `bcryptjs` (`10–12` salt rounds). Return identical `"Invalid email or password"` (`401`) for unknown emails and wrong passwords.
- **JWT in `HttpOnly` Cookies:** Issue JWT (`{ userId }`) strictly in an `HttpOnly` `token` cookie (`sameSite: 'lax'` or `'none'` with `secure: true` in production). Never return raw JWTs in JSON.
- **CSRF Defense:** Enforce double-submit `csrfToken` cookie + `X-CSRF-Token` header verification (constant-time compare) + `Origin`/`Referer` allow-list check against `CLIENT_URL` on all state-changing routes.
- **Transport & Headers:** Use `helmet()`, explicit `cors({ origin: CLIENT_URL, credentials: true })` (never `*`), and `express-rate-limit` on auth endpoints.
- **Trust Boundary:** Always derive `userId` from `req.user.id` (verified JWT); ignore or reject client-supplied `userId`.

---

## 8. UI Consistency with `docs/DESIGN.md`

- **Current V3 Design:** Follow `docs/DESIGN.md` and shared Tailwind tokens. The private archived design report is optional historical context. The principal purple is `#6D28D9`, hover `#5B21B6`, soft lavender `#EDE9FE`, canvas `#F8F7FC`, white cards, and light neutral borders. Income remains green and expenses red. Use readable dark text, consistent spacing, recognizable icons with labels, and the existing type scale.
- **Responsive Shell:** Keep the desktop sidebar and mobile bottom navigation responsive. Ensure page content clears the mobile navigation, dropdown text does not collide with its indicator, and layouts work at narrow 320px widths through desktop sizes.
- **Accessibility:** Use semantic labels, keyboard-operable controls, visible focus, accessible names, appropriate dialog focus management and Escape behavior, and non-color-only status cues. Preserve reduced-motion and contrast behavior where already implemented.
- **Assets and categories:** Reuse bundled local assets and existing category styles. Avoid external image downloads and do not introduce a parallel design system.
- **Required Missing UI States (Build Using `docs/DESIGN.md` Tokens):**
  - `/settings` page (view profile, edit `name`, change password, logout).
  - Dashboard **Category Expense Breakdown** chart in the right column (replacing `Latest Budgets`).
  - Loading skeletons/spinners, Empty states (zero transactions & zero filter matches), inline field validation errors, API/network/session-expired error banners, success toasts, Transaction Detail view, pagination controls, and Delete Confirmation dialog.
- **Accessibility:** Semantic landmarks, `<label>` associations, `aria-label` on icon-only buttons, `aria-current="page"` on active nav links, keyboard focus rings (`focus-visible:ring-2`), and Escape/focus handling on modals.

---

## 9. Testing & Environment Rules

- **Runtime Separation:** Keep Vitest, Supertest, React Testing Library, and Playwright test artifacts outside production runtime dependencies and `src/`.
- **Verification:** Use focused tests for changed behavior first. At major checkpoints, run the guarded backend suite (`npm.cmd run test:server:local` from the root), frontend suite (`npm.cmd test` from `client/`), isolated E2E (`npm.cmd run test:e2e:local` from the root), and production build (`npm.cmd run build` from `client/`). Never point automated tests at hosted or persistent user databases. Preserve assertions; do not skip or weaken failures. Review available reports before repeating already verified suites.
- **Verification workflow preference:** Prefer focused terminal tests first. Use the Codex built-in browser for interactive checks and headless browser automation for repeatable desktop/mobile verification. Full desktop/native GUI control requires explicit user permission and is reserved for final testing after implementation and automated checks are complete; do not use it for routine inspection.
- **Environment Safety:** Never run destructive database resets or seed-wipe scripts when `NODE_ENV === 'production'`.

## 10. Permanent Development Workflow and Local Data Safety

- Inspect only files relevant to the current task. Avoid repeating full-project analysis when existing reports or prior verified findings answer the question.
- Minimize unnecessary tool calls and token use. Keep handover reports concise while retaining decisions, verification and unresolved risks.
- Run targeted tests first; run full suites at major implementation checkpoints.
- Preserve authentication and authorization, integer-paise financial accuracy, and all existing user data.
- Never silently switch databases. A local app must refuse startup if the configured original database path, replica set identity, replica member, or database name is unavailable or does not match the checked-in guard.
- For manual UI testing sessions, open the running local site in the Codex built-in visible browser tab when requested; use headless automation only for automated checks. Keep the requested visible site tab open at the end so the user can inspect and interact with it.
- Start the local app only through the guarded launcher from the repository root; never launch backend/Vite directly or use a guessed database URI. Use `Start-RupeeFlow.cmd` for a persistent Command Prompt window, or run `npm.cmd run dev:local` in a user-owned persistent PowerShell after process-scoped Node selection below. Keep that window open. The CMD file verifies and prepends the ignored `work/tools/node-v24.24.0-win-x64` runtime with `setlocal`; it never changes global PATH and refuses startup if the exact version is absent. In PowerShell, select it with `$rfNode = Join-Path (Get-Location) 'work\tools\node-v24.24.0-win-x64'; if (!(Test-Path (Join-Path $rfNode 'node.exe'))) { throw 'Portable Node 24.24.0 missing' }; $env:PATH = "$rfNode;$env:PATH"; if ((node --version) -ne 'v24.24.0') { throw 'Wrong Node runtime' }`. The root guarded launcher also checks `process.version` before any database or service action. `Start-RupeeFlow.cmd` must call `npm.cmd run dev:local` in the foreground in that same window; do not wrap it in a nested `Start-Process`/`cmd /c` tree that can outlive Ctrl+C. Automatic browser opening is handled by the guarded launcher only after readiness succeeds. The guard validates the original persistent MongoDB path, replica identity/member and database before starting anything.
- Normal `npm.cmd run dev:local` keeps the backend process stable (no automatic backend watcher) and Vite HMR enabled. During active backend editing, use the separately guarded `npm.cmd run dev:local:watch` to enable Node `--watch`; stop it and return to stable `npm.cmd run dev:local` if proxy errors or repeated restarts occur. Both commands preserve the same database guard, ports and readiness checks. Vite uses `--configLoader native` to avoid config temp-file permission issues. Readiness verifies `GET http://127.0.0.1:5199/api/auth/csrf-token` through Vite and validates response shape without recording the token. Check backend health at `http://127.0.0.1:5102/api/health` and frontend at `http://127.0.0.1:5199/` after startup.
- Stop only in the owning RupeeFlow terminal with `Ctrl+C`; allow the backend and Vite to exit and the launcher to request a graceful shutdown for MongoDB it started. Confirm the launcher records its stop request/exits and ports `5102`/`5199` are released before starting another instance. If those listeners remain, identify the full process ancestry and stop from the actual owning terminal; a closed/returned wrapper window is not proof the launcher stopped. If MongoDB was already running, the launcher leaves it running. If graceful shutdown is not confirmed, preserve the MongoDB process rather than force-killing it. Do not kill processes by PID, delete cache folders, or manually stop MongoDB as a recovery shortcut.
- If a page becomes unreachable, inspect the persistent PowerShell output and sanitized proxy log, then check the health and frontend URLs. In stable mode, restart the full guarded launcher only after diagnosing the backend. In watch mode, save changes and wait for Node watch mode to reload; if it repeats restarts, stop with `Ctrl+C` and use stable `npm.cmd run dev:local`. The guard must reject occupied app ports or a mismatched/unavailable database; diagnose the owning service rather than bypassing the guard.
- **Codex loopback limitation:** a restricted Codex command/browser context can time out to `127.0.0.1` while guarded listeners are live. Do not infer backend failure or repeatedly restart from that timeout alone. Check the owning process ancestry, launcher output and sanitized logs first. When local HTTP/browser access is blocked by the Codex sandbox, request network permission and run the existing `Start-RupeeFlow.cmd` guarded workflow in an authorized unsandboxed user-owned terminal context; do not change firewall, proxy, TLS or Windows security settings. Then verify backend health on 5102 and frontend plus CSRF through Vite on 5199. Keep that owning terminal open. Stop only with Ctrl+C in that terminal.
- **Cross-workspace local storage:** `.env.local-dev.json` is machine-local and can point the checkout to MongoDB binaries, storage or backups outside the repository (including another checkout). Inspect only its non-secret path fields when diagnosing. Preserve the configured database identity and path; never rewrite it, copy/move data, or create a replacement store merely to make a checkout self-contained. If a second checkout owns the app ports, identify its full launcher ancestry and ask the user to stop it in its owning terminal. Recommend a canonical machine-local storage plan separately; do not migrate without approval.
- **Backend freshness after every backend change:** Do not treat updated source files or isolated tests as proof that the live backend loaded the change. Inspect the process listening on port `5102` (`Get-NetTCPConnection` plus `Get-CimInstance Win32_Process`) and record its PID, entry command, parent launcher and start time. Compare its start time with `LastWriteTimeUtc` for the changed backend files. Verify the behavior through the actual Vite proxy on `5199` with a feature-specific, authenticated synthetic request; for payment reconciliation, use a unique nonexistent synthetic order and require the service-level `Payment order not found` response, never the generic `Route not found`. This check must not initiate a payment or use an existing order. If a safe authenticated test session is unavailable, report live route freshness as unverified. When the backend process predates the changed files or the live probe returns the generic 404, stop only from its owning launcher window with `Ctrl+C`, then restart using `npm.cmd run dev:local` and repeat health, Vite/CSRF readiness and feature-specific checks. Never kill by PID, bypass port/database guards, or enable watch mode to work around stale code.
- Development diagnostics are development-only and write sanitized JSONL events to ignored `work/dev-logs/rupeeflow-dev.jsonl` (512 KiB per file, three rotated backups, 14-day backup retention). Logs contain no request bodies, query strings, cookie values, tokens, secrets or raw error messages; inspect only relevant log entries and never paste credentials. Failed Express requests include a generated `X-Request-ID`; Vite upstream failures log an allowlisted network error code and return a correlated JSON 503 because the request did not reach Express. Never add automatic retries for login requests.
- Keep the machine-specific `.env.local-dev.json`, MongoDB binaries, database files, logs and backups outside Git tracking. Never commit local credentials or database contents.
- In Windows PowerShell, invoke npm as `npm.cmd` (for example, `npm.cmd run dev:local`) because execution policy may block `npm.ps1`. Never change Windows execution policy to work around this.
- All project test and build package scripts must run through `scripts/run-node24.cjs`. On Windows it verifies and launches the exact ignored portable Node.js 24.24.0 executable and fails clearly if it is missing or wrong. On Linux/macOS it requires native Node.js 24 and uses `process.execPath`; it must not inspect or require ignored `work/` runtime files there. Neither path may silently fall back to Node 26. `Start-RupeeFlow.cmd` and guarded Windows local development remain unchanged and continue setting only their process PATH; no system PATH edits are allowed.
- Automated backend tests must use the isolated temporary replica started by `npm.cmd run test:server:local` (or native `npm run test:server:local` on Linux/macOS). Windows uses its guarded MongoDB binary configuration. Linux/macOS may use `RUPEEFLOW_TEST_MONGOD` pointing to an installed MongoDB executable or `mongod` on PATH; the harness must create its database only under a generated OS temporary directory and never require/copy local development data. Do not point tests at the development database, production, or a developer-selected URI. Test setup must verify the disposable replica name, member and exact temporary dbpath.
- Standard Linux/macOS frontend builds/tests use `npm run build` and `npm test` from `client/` with native Node 24. Isolated Playwright tests additionally require the browser binary installed by the developer/CI and use only the disposable MongoDB harness. Guarded local application startup remains Windows-specific and must continue using `Start-RupeeFlow.cmd` or the documented process-scoped portable Node workflow.
- Before recovery work, preserve the original storage directory. Never remove, rename, repair, reinitialize, seed-wipe, or replace it as a startup workaround. Diagnose identity and connectivity first.
- Create backups only with `npm.cmd run backup:local`. Verify recovery with `npm.cmd run restore:verify -- <backup-directory-name>`; restore verification runs against a separate temporary data copy and must not replace the development database.
- Do not stop long-running local development services after an individual task unless the user asks. Do not access production data or deploy unless explicitly requested.
- **Production security configuration (before any deployment):** Use the project-pinned Node.js `24.24.0` LTS runtime (the server and client manifests constrain this to the `24.x` patch line) and a MongoDB Server release supported by both Mongoose 9 and its resolved Node driver. Configure `JWT_SECRET` with a cryptographically random value of at least 32 bytes; set `CLIENT_URL` explicitly to one or more HTTPS origins; set `TRUST_PROXY` to the actual trusted proxy hop count or explicit trusted proxy ranges (never an unbounded range); keep `MONEY_GUIDE_CHAT_INTERNAL_ENABLED` disabled. The current express-rate-limit store is process-local: for multiple backend instances, enforce equivalent limits at the trusted ingress or separately approve a shared store. Do not infer or change hosted settings during local work.
