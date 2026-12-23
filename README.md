# RupeeFlow — Full-Stack Expense Tracker

RupeeFlow is a full-stack personal expense and income tracker built with the MERN stack, featuring integer-paise monetary precision, interactive cash-flow and category analytics, responsive mobile-first layouts, and cross-origin cookie/CSRF authentication.

## Previously configured deployment URLs (not verified for this release)

- **App URL:** https://rupeeflow-expense-tracker.vercel.app
- **Backend health URL:** https://rupeeflow-expense-tracker.onrender.com/api/health

### One-Click Demo Account

Visitors and recruiters can click **Try Demo Account** on the `/login` page (or sign in manually) to explore a pre-populated ledger right away:

- **Email:** `demo@rupeeflow.app`
- **Password:** `Demo@1234`

> **Automatic Demo Reset:** The demo account auto-seeds 14 default categories and 15 sample transactions across the current and previous months if not yet present, and automatically resets its transactions back to the clean 15-item baseline on logout (and on each fresh demo login) without affecting any other user accounts.

---

## Core Features

- **Authentication & Session Security:** Registration, login, logout, and profile/password management powered by JWTs stored in `HttpOnly` cookies, `bcryptjs` password hashing (with 72 UTF-8 byte boundary validation), and rate limiting.
- **Cross-Origin CSRF Protection:** Double-submit `csrfToken` cookie + `X-CSRF-Token` / `X-XSRF-Token` header verification with `Origin`/`Referer` allow-listing and in-memory CSRF token synchronization.
- **Income & Expense CRUD:** Add, view details, edit, and delete transactions through accessible modal workflows with inline field validation.
- **Search, Filtering, Sorting & Pagination:** Filter ledger entries by search keyword, type (`income` / `expense`), category, payment method (`Digital / UPI` / `Cash`), and date range, with server-side sorting and pagination.
- **Home Dashboard:** Exact integer-paise (`amountPaise`) monthly Money Left, Money Received and Money Spent summaries, spending categories and recent transactions, with a financial privacy toggle.
- **RupeeFlow Pro (Razorpay Test Mode):** ₹199 for 30 days, one-time payment with manual renewal and no automatic charges. Checkout uses Razorpay-hosted payment methods. Payment History and eligible paid payments have printable/downloadable demo receipts; these are not GST invoices or tax receipts. Implemented Pro features include Category-wise Budgets, Savings Goals, Advanced Spending Comparisons, and PDF report export.
- **Account Settings Hub (`/settings`):** Profile & password management, current plan & Razorpay payment history table, one-click CSV transaction export, Indian numbering currency display, and a `RESET`-confirmed Danger Zone to clear user transactions.
- **Responsive V3 UI:** Responsive desktop sidebar and mobile bottom navigation, with core layouts verified down to 320px.
- **Service readiness:** The guarded local launcher checks backend health, frontend availability and CSRF readiness before opening the local app. Hosted cold-start behavior is deployment-specific and has not been verified in this release.

---

## Tech Stack

- **Frontend:** React 19, Vite, Redux Toolkit, React Router (`createBrowserRouter`), Tailwind CSS
- **Backend:** Node.js, Express.js, Mongoose (MongoDB ODM), Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`
- **Database:** MongoDB (guarded persistent local replica set for development; MongoDB Atlas is a production deployment target that requires separate verification)
- **Testing:** Vitest, Supertest, React Testing Library
- **Hosting:** Vercel (`client/`) + Render (`server/`)

---

## Architecture & Security Highlights

- **Proxy and cookies:** Configure a bounded `TRUST_PROXY` value that matches the actual trusted deployment ingress; never assume a fixed proxy hop. Production cookies require HTTPS and secure cookie settings; local development uses the guarded local configuration.
- **CSRF Protection:** The frontend obtains CSRF state through the app API and attaches the CSRF header to state-changing requests while sending cookies. Keep explicit origin allow-lists and verify actual cookie behavior in each hosted preview.
- **Strict Ownership Isolation:** Every transaction read, update, deletion, and aggregation is strictly scoped to `userId: req.user.id` derived from the verified `HttpOnly` JWT cookie.
- **Integer Paise Accounting:** Monetary values are validated as decimal strings (max 2 decimal places) and stored as integer `amountPaise` to eliminate floating-point drift.

---

## Local Development Setup

### Prerequisites

- Node.js **24.x**. The root, client and server pin Node 24.24.0 in `.nvmrc`; package manifests require Node 24.x. Build/test wrappers enforce the verified portable 24.24.0 runtime on Windows and the native Node 24 runtime on Linux/macOS/hosting platforms.
- Windows PowerShell users must invoke npm as `npm.cmd` (PowerShell may block `npm.ps1`). Linux/macOS users use native `npm`.
- Local guarded development is Windows-specific. Standard dependency installation, frontend tests and production builds use native npm/Node 24 on supported platforms; the guarded Windows launcher remains a separate local-data workflow.
- The portable runtime lives under ignored `work/tools/node-v24.24.0-win-x64`; no global PATH change is made. `Start-RupeeFlow.cmd` selects it automatically. For installs or direct development commands in PowerShell, run from the project root:
  ```powershell
  $rfNode = Join-Path (Get-Location) 'work\tools\node-v24.24.0-win-x64'
  if (!(Test-Path (Join-Path $rfNode 'node.exe'))) { throw 'Portable Node 24.24.0 missing' }
  $env:PATH = "$rfNode;$env:PATH"
  if ((node --version) -ne 'v24.24.0') { throw 'Wrong Node runtime' }
  ```
- On Windows, test/build scripts verify and invoke this exact portable runtime automatically; they fail rather than falling back to system Node 26. On Linux/macOS, the same scripts require the invoking native Node major version to be 24 and use that executable without reading `work/`.
- The machine-specific guarded local MongoDB configuration, original MongoDB binary/storage, and required environment files must already be provisioned. Do not substitute Atlas, initialize a replacement database, run seed/reset commands, or start the backend/Vite directly.
- The portable Node archive and `.env.local-dev.json` are intentionally Git-ignored. A fresh clone does not include the MongoDB binary, private storage/backup paths or local environment files; provision a separate local setup using the guarded configuration process. Never copy this machine's config or database into GitHub. Standard frontend builds/tests do not use these files.
- **Backend test prerequisites:** `npm run test:server:local` starts a disposable replica in a generated temporary directory. Windows uses its existing guarded local MongoDB binary configuration. Linux/macOS use `RUPEEFLOW_TEST_MONGOD=/absolute/path/to/mongod` or a `mongod` executable on `PATH`; the suite does not connect to a persistent/developer database. E2E tests use the same isolated binary and need Playwright Chromium on Linux/macOS (`npx playwright install chromium`). Windows keeps its existing Microsoft Edge workflow.

### Install project dependencies

On Windows, first select the portable runtime as above. Then install only from the existing lockfiles (use `npm ci` instead of `npm.cmd ci` on Linux/macOS):

    cd client
    npm.cmd ci
    cd ../server
    npm.cmd ci
    cd ..

Do not copy machine credentials into documentation or Git. Use the `.env.example` files only to understand variable names and safe placeholders. They are not runnable production configurations: replace every placeholder privately, set a topology-correct `TRUST_PROXY`, and keep dispatch/payment credentials in the appropriate private service environment. The actual local guard/config and `.env` files remain private and Git-ignored.

### Start the guarded local stack

Use the persistent launcher in the repository root:

    .\Start-RupeeFlow.cmd

It runs the existing guarded npm.cmd run dev:local workflow, validates the original database identity and protected ports, and opens the site after health, frontend and CSRF readiness succeed. Keep its Command Prompt window open. For a foreground PowerShell session, use npm.cmd run dev:local from the root. Do not run the retired server dev command, direct backend/Vite commands, or seed scripts.

The local site is normally http://127.0.0.1:5199/; the API is proxied through port 5102 and the guarded local MongoDB replica uses port 27029. Follow AGENTS.md for ownership-aware stop and recovery steps.

---

## Razorpay Test Mode

RupeeFlow checkout is restricted to Razorpay **Test Mode** in local testing. The product is ₹199 for 30 days with manual renewal; it does not charge automatically. The hosted checkout collects payment details. Do not enter real card, bank, UPI, wallet, EMI or Pay Later credentials, and do not switch to Live Mode. Use only the current official Razorpay Test Mode details when explicitly testing checkout.

A payment becomes Pro only after server-side verification. Pending payments can be rechecked; only verified paid payments can produce a demo receipt. Receipts are not GST invoices and do not assert tax calculations. No live payment configuration or public Gemini dispatch is enabled by this local guide.

---

## Verification Commands

```powershell
# Guarded backend suite against its isolated disposable replica (all platforms)
npm.cmd run test:server:local

# Frontend suite and production build (all platforms, native Node 24 outside Windows)
cd client
npm.cmd test
npm.cmd run build
cd ..

# Isolated Playwright end-to-end tests with disposable synthetic data
npm.cmd run test:e2e:local
```

On Linux/macOS, replace `npm.cmd` with `npm`. For a clean Vercel frontend project rooted at `client/`, use Node.js `24.x`, install from `client/package-lock.json`, and run `npm run build`. Render should select Node.js `24.x` and install/run the backend from `server/`; production service settings and secrets must be configured separately. These commands do not configure or deploy either host.
