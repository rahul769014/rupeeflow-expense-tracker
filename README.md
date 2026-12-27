# RupeeFlow

**Track smarter. Spend wisely. Save better.**

<p align="center">
  <img src="docs/assets/banner.png" alt="RupeeFlow — full-stack personal finance management" width="100%">
</p>

<p align="center">
  <a href="https://rupeeflow-expense-tracker.vercel.app">Live demo</a> ·
  <a href="docs/PROJECT_JOURNEY.md">Engineering case study</a> ·
  <a href="docs/README.md">Technical documentation</a>
</p>

<p align="center">
  <a href="https://github.com/rahul769014/rupeeflow-expense-tracker/actions/workflows/ci.yml"><img src="https://github.com/rahul769014/rupeeflow-expense-tracker/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI on main" height="26"></a>
  <img src="docs/assets/badges/react-frontend.svg" alt="React" height="26">
  <img src="docs/assets/badges/node-js-24-runtime.svg" alt="Node.js 24" height="26">
  <img src="docs/assets/badges/mongodb-atlas-database.svg" alt="MongoDB Atlas" height="26">
  <img src="docs/assets/badges/razorpay-test-mode.svg" alt="Razorpay Test Mode" height="26">
</p>

RupeeFlow is a responsive personal finance application for tracking income and expenses in Indian rupees. It brings a searchable ledger, spending reports and planning tools together so users can understand where their money goes.

When records are scattered across notes and spreadsheets, it can be hard to compare spending or track a savings goal. RupeeFlow gives users one place to review their records and make plans.

## Contents

[Preview](#preview) · [Features](#features) · [Free and Pro](#free-and-pro) · [Architecture](#architecture) · [Security](#security) · [Performance](#performance) · [Testing](#testing) · [Setup](#setup) · [Deployment](#deployment) · [Documentation](#documentation)

## Preview

<a href="docs/assets/screenshots/04-home-dashboard-desktop.png"><img src="docs/assets/screenshots/04-home-dashboard-desktop.png" alt="Home dashboard with monthly summaries and spending categories" width="100%"></a>

The dashboard brings Money Left, Money Received, Money Spent and recent activity into one view. Screenshots use fictional demo data. Select any screenshot to open the original image.

### Desktop previews

**Transactions**

<a href="docs/assets/screenshots/05-transactions-desktop.png"><img src="docs/assets/screenshots/05-transactions-desktop.png" alt="Desktop transaction list" width="100%"></a>

**Spending Reports**

<a href="docs/assets/screenshots/06-spending-reports-desktop.png"><img src="docs/assets/screenshots/06-spending-reports-desktop.png" alt="Desktop spending reports and charts" width="100%"></a>

### Mobile previews

<p align="center">
  <a href="docs/assets/screenshots/17-home-dashboard-summary-mobile.png"><img src="docs/assets/screenshots/17-home-dashboard-summary-mobile-cropped.png" alt="Mobile Home financial summary and categories" width="360"></a>
  <a href="docs/assets/screenshots/16-transactions-mobile.png"><img src="docs/assets/screenshots/16-transactions-mobile-cropped.png" alt="Mobile transaction list and filters" width="360"></a>
</p>

### Demonstration video

Watch the silent walkthrough of the dashboard, transactions, reports and planning tools.

https://github.com/user-attachments/assets/2cda2d9f-3c0d-41f6-b116-e730aded52d4

## Features

- **Home and privacy** — Review monthly income, spending and money left. The eye control masks financial values and charts in the interface. [Privacy view](docs/assets/screenshots/14-home-privacy-masked-desktop.png)
- **Transactions** — Add income or expenses, search and filter entries, correct them with a history, and restore soft-deleted entries during the 30-day recovery period. [Lifecycle](docs/assets/diagrams/transaction-lifecycle.svg)
- **Spending Reports** — Explore monthly and yearly trends and category breakdowns. Export CSV data after confirming the privacy notice. Active Pro members can also [compare periods](docs/assets/screenshots/10-advanced-comparison-desktop.png).
- **Money Guide** — Ask about affordability, spending, budgets or savings. The public guide uses deterministic backend rules and asks for missing information. Gemini is restricted to development-only fictional demonstrations. [Guide preview](docs/assets/screenshots/07-money-guide-rule-based-desktop.png)
- **Planning** — Active Pro members can set [category budgets](docs/assets/screenshots/08-category-budgets-desktop.png) and record [savings contributions](docs/assets/screenshots/09-savings-goals-desktop.png). Contributions track progress and do not transfer money.
- **Membership and account** — Review membership expiry and payment history, download eligible demo receipts, and manage profile information and photos. [Membership](docs/assets/screenshots/11-pro-membership-desktop.png) · [Account](docs/assets/screenshots/13-profile-settings-desktop.png)

## Free and Pro

| Feature | Free | Pro |
| --- | --- | --- |
| Dashboard, transactions and recovery | Yes | Yes |
| Monthly and yearly reports, CSV export | Yes | Yes |
| Rule-based Money Guide | Yes | Yes |
| Category budgets and savings goals | — | Yes |
| Advanced spending comparisons | — | Yes |
| PDF reports | — | Yes |

Pro is a ₹199 **Razorpay Test Mode** one-time payment for 30 days with manual renewal. No automatic charges are scheduled. Real payments are outside the verified scope.

## Architecture

![RupeeFlow system architecture](docs/assets/diagrams/system-architecture.svg)

The React client uses Redux Toolkit for shared state and calls the Express REST API. Middleware checks requests and sessions, controllers call services, and Mongoose reads or writes MongoDB documents. Amounts are stored as integer paise. The API owns financial calculations and checks record ownership and active Pro access.

| Technology | Purpose |
| --- | --- |
| React, Vite, Tailwind CSS | Responsive pages and build tooling |
| Redux Toolkit, React Router | Shared state and navigation |
| Node.js 24, Express | REST API and request middleware |
| MongoDB, Mongoose, Zod | Document storage, models and validation |
| Cloudinary, Razorpay | Authenticated profile photos and Test Mode checkout |
| jsPDF | Downloadable reports and receipts |
| Vitest, Supertest, Playwright | Logic, API and isolated browser tests |
| Vercel, Render, Atlas | Hosted frontend, backend and database |

The [architecture guide](docs/ARCHITECTURE.md) and [database guide](docs/DATABASE.md) explain the request flow, models and relationships. See the [API reference](docs/API.md) for endpoints and examples.

### Repository layout

```text
RupeeFlow/
├── client/             React application and browser tests
├── server/             Express API, models and tests
├── scripts/            Guarded local startup and test tools
├── docs/               Public guides and visual assets
├── .github/workflows/  Continuous integration
└── Start-RupeeFlow.cmd Windows local launcher
```

Detailed [frontend](docs/assets/diagrams/frontend-structure.svg), [backend](docs/assets/diagrams/backend-structure.svg) and [project](docs/assets/diagrams/project-structure.svg) diagrams show each folder's role.

## Security

Passwords are hashed with bcrypt. Sessions use signed tokens in HttpOnly cookies, and state-changing requests require CSRF protection. The server validates input, checks ownership and enforces active Pro access. Payment verification protects against duplicate fulfillment. Profile uploads validate image content and size, and CSV exports protect against formula injection.

The privacy toggle hides values on screen. It does not encrypt stored data or replace authorization. Review [authentication](docs/assets/diagrams/authentication-flow.svg), [payment](docs/assets/diagrams/payment-flow.svg) and [privacy](docs/assets/diagrams/financial-privacy-flow.svg) flows for details.

## Performance

Recorded local production builds reduced the initial JavaScript entry through route splitting and deferred PDF loading. The graph shows the minified entry size in KB. Select it for the original SVG.

<a href="docs/assets/diagrams/frontend-bundle-optimization.svg"><img src="docs/assets/diagrams/frontend-bundle-optimization.svg" alt="Minified frontend entry reduced from 1,026.11 KB to 416.91 KB" width="900"></a>

| Measurement | Before | After | Reduction |
| --- | ---: | ---: | ---: |
| Minified entry | 1,026.11 KB | 416.91 KB | 59.4% |
| Gzip entry | 307.55 KB | 130.89 KB | 57.4% |
| Transaction query service median | 166.81 ms | 25.05 ms | 85.0% |

The query measurement used 10,000 synthetic transactions. Bundle reductions measure size, not page-loading speed. These are recorded local measurements, not production traffic statistics. [Bundle graph](docs/assets/diagrams/frontend-bundle-optimization.svg) · [Gzip graph](docs/assets/diagrams/gzip-bundle-optimization.svg) · [Query graph](docs/assets/diagrams/database-query-optimization.svg)

## Testing

The [latest CI run](https://github.com/rahul769014/rupeeflow-expense-tracker/actions/runs/52084378035) passed **132 frontend tests across 21 files**, **195 backend tests across 32 files**, and the production build. The [CI workflow](.github/workflows/ci.yml) runs the frontend and guarded backend suites and builds the client.

A separate local verification passed **3 isolated E2E tests**. E2E tests were not part of that CI run. Earlier focused results and historical full-suite counts are shown in the [testing summary](docs/assets/diagrams/testing-summary.svg).

## Setup

Use Node.js 24 and install dependencies from the client and server lockfiles. The [local setup guide](docs/SETUP.md) covers commands, Windows startup, isolated tests and the database identity guard.

The guarded launcher requires a privately provisioned local MongoDB replica and identity configuration. Do not point it at Atlas or bypass its checks to start a fresh clone.

## Deployment

The client is hosted on Vercel, the API on Render and the database on MongoDB Atlas. Configure private environment values in the hosting dashboards. Keep Razorpay in Test Mode and public Gemini disabled. Review the [architecture guide](docs/ARCHITECTURE.md) before changing hosting settings.

## Documentation

Start with the [engineering case study](docs/PROJECT_JOURNEY.md) for the project journey, decisions and lessons. The [documentation index](docs/README.md) links to the [product requirements](docs/PRD.md), [design](docs/DESIGN.md), [API](docs/API.md), [database](docs/DATABASE.md) and [implementation history](docs/IMPLEMENTATION_PLAN.md).

Known limits include UTC reporting boundaries, Test Mode payments and development-only Gemini. The privacy toggle protects the display, and a fresh clone does not include private local storage or credentials.
