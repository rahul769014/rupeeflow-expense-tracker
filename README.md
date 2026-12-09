# RupeeFlow — Full-Stack Expense Tracker

RupeeFlow is a full-stack personal expense and income tracker built with the MERN stack, featuring integer-paise monetary precision, interactive cash-flow and category analytics, responsive mobile-first layouts, and cross-origin cookie/CSRF authentication.

## Live Deployment

- **Live App (Vercel):** https://rupeeflow-expense-tracker.vercel.app
- **Backend Health API (Render):** https://rupeeflow-expense-tracker.onrender.com/api/health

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
- **Dashboard Analytics:** Exact integer-paise (`amountPaise`) aggregations powering KPI cards (`Total Balance`, `Total Income`, `Total Expenses`), a 6-month `Monthly Cash Flow` grouped bar chart, a `Category Breakdown` SVG donut chart, and `Recent Transactions`.
- **Responsive Mobile-First UI:** Cleanly stacked mobile transaction cards (`< 640px`), responsive header and drawer navigation, and zero horizontal overflow down to `375px` viewports.
- **Cold-Start Awareness:** Built-in 3-second request tracker displays a `"Waking up server, please wait..."` status indicator during Render free-tier cold starts.

---

## Tech Stack

- **Frontend:** React 19, Vite, Redux Toolkit, React Router (`createBrowserRouter`), Tailwind CSS
- **Backend:** Node.js, Express.js, Mongoose (MongoDB ODM), Zod, `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`
- **Database:** MongoDB Atlas
- **Testing:** Vitest, Supertest, React Testing Library
- **Hosting:** Vercel (`client/`) + Render (`server/`)

---

## Architecture & Security Highlights

- **Cross-Origin Vercel ↔ Render Cookies:** Express trusts the Render reverse proxy (`app.set('trust proxy', 1)`), and production cookies (`token` and `csrfToken`) enforce `SameSite=None; Secure` (while local development defaults to `SameSite=Lax; Secure=false`).
- **In-Memory CSRF Synchronization:** Because cross-origin frontends on `.vercel.app` cannot read `.onrender.com` cookies via `document.cookie`, `/api/auth/csrf-token`, `/api/auth/csrf`, `/api/auth/me`, `/api/auth/login`, and `/api/auth/register` return `csrfToken` in JSON; `apiClient.js` caches it in memory and attaches `X-CSRF-Token` on all mutating requests (`POST`, `PUT`, `PATCH`, `DELETE`) with `credentials: 'include'`.
- **Strict Ownership Isolation:** Every transaction read, update, deletion, and aggregation is strictly scoped to `userId: req.user.id` derived from the verified `HttpOnly` JWT cookie.
- **Integer Paise Accounting:** Monetary values are validated as decimal strings (max 2 decimal places) and stored as integer `amountPaise` to eliminate floating-point drift.

---

## Local Development Setup

### Prerequisites

- Node.js 18+
- MongoDB Atlas connection string (or local MongoDB instance)

### 1. Backend (`server/`)

```bash
cd server
npm install
cp .env.example .env
```

Configure `server/.env` (for local HTTP development):

```env
NODE_ENV=development
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster-url>/rupeeflow_dev?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_strong_random_secret_at_least_32_characters
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
COOKIE_SAME_SITE=lax
```

Seed categories + demo user and start the backend:

```bash
npm run seed
npm run dev
```

### 2. Frontend (`client/`)

```bash
cd client
npm install
cp .env.example .env
```

Configure `client/.env` (for local Vite proxy):

```env
VITE_API_BASE_URL=/api
```

Start the frontend dev server:

```bash
npm run dev
```

Open http://localhost:5173 in your browser.

---

## Verification Commands

```bash
# Backend unit & integration tests (uses isolated rupeeflow_test DB)
cd server
npm test

# Frontend unit & component tests + production build
cd client
npm test
npm run build
```
