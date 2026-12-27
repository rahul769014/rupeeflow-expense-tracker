# Implementation history and current checkpoint

This document separates earlier plans from the current application. Milestones describe the order of work, not a promise that every early idea was built.

## Development journey

| Stage | Outcome |
| --- | --- |
| Core MVP | Built account sessions, categories, a transaction ledger and the monthly dashboard. |
| V3 | Added responsive navigation, financial masking, transaction correction history and recoverable deletion. |
| Reporting | Added monthly and yearly reports, CSV export and Pro-only comparisons and PDF export. |
| Money Guide | Added deterministic financial tools and local intent handling. A separate Gemini adapter supports restricted fictional development demonstrations. |
| Pro | Added Razorpay Test Mode checkout, server-side verification, reconciliation and demo receipts. Added category budgets and self-reported savings goals. |
| Hardening | Added ownership checks, CSRF protection, input validation, quota controls and guarded isolated testing. |
| Release | Prepared Vercel and Render hosting with Atlas, then verified hosted smoke checks and owner-reported Test Mode payments. |
| Documentation | Organized public technical guides, screenshots and diagrams separately from private development history. |

## Decisions and trade-offs

- **One transaction ledger.** Reports and budgets derive totals from active entries. This avoids maintaining duplicate balances, but reports must aggregate records.
- **Integer paise.** Whole numbers avoid rounding drift. The API converts decimal input and the UI formats rupees for display.
- **Manual Pro renewal.** A verified Test Mode payment adds 30 days. There is no recurring charge. Database transactions and unique payment indexes protect against duplicate fulfillment.
- **Separate savings records.** Contributions show progress without changing financial transactions. They do not move money.
- **Rules before AI.** Public guidance is deterministic and can explain its calculations. Development-only Gemini uses fictional scenarios and quota gates. Public dispatch remains disabled.
- **Lazy loading.** Routes and PDF code load on demand to reduce the initial bundle. Later navigation may require an extra request.

## Recorded verification

The Milestone 19.9A full local run passed 195 backend tests, 130 frontend tests and 3 isolated E2E tests, with a successful production build. A subsequent test-only email fixture correction passed 4 focused model tests. The full suites were not rerun after that correction. An earlier focused checkpoint passed 69 frontend and 12 guarded backend tests.

The recorded production entry size fell from 1,026.11 KB to 416.91 KB, and gzip from 307.55 KB to 130.89 KB. These are bundle sizes, not page-loading speed improvements. A local synthetic 10,000-transaction benchmark recorded a query service median of 166.81 ms before and 25.05 ms after an index change. Results vary by environment.

![Bundle size comparison](assets/diagrams/frontend-bundle-optimization.svg)

[Gzip measurement](assets/diagrams/gzip-bundle-optimization.svg) · [Synthetic query benchmark](assets/diagrams/database-query-optimization.svg) · [Testing summary](assets/diagrams/testing-summary.svg)

## Current limits

- Razorpay remains in Test Mode. Live payment operations require separate review and verification.
- Public Gemini and production Internal Chat are disabled. Provider eligibility and privacy requirements must be resolved before any public AI use.
- UTC periods can differ from a user's local date near midnight.
- Hosting security depends on current origin, proxy, database, credential and backup configuration. Verify these in the hosting dashboards.
- A fresh clone does not include private local database storage, credentials or the Windows portable runtime. Follow the guarded setup in the root README.
