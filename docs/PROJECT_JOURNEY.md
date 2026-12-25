# RupeeFlow: an engineering case study

RupeeFlow is a personal finance tracker built around Indian rupees. It brings income, expenses, reports and planning tools into one responsive application. This case study explains how the design grew, why important decisions were made and what the recorded verification can and cannot prove.

The public app is a tracker, not a bank. It does not move money. Razorpay checkout remains in **Test Mode**. The public Money Guide uses deterministic rules; Gemini is restricted to fictional development demonstrations.

[Watch the demonstration](assets/demo/rupeeflow-demo.mp4) · [Technical documentation index](README.md)

## 1. The problem and the first plan

Someone tracking a stipend, rent and daily purchases in separate notes can struggle to answer a simple question: how much money is left this month? A spreadsheet can help, but inconsistent categories and corrections make the picture harder to trust.

The original plan was a focused expense tracker. A user would sign in, choose a category, record income or an expense, and review a monthly summary. Search and filters would make the ledger useful after it grew. The first design kept income and expenses in one transaction flow instead of creating two unrelated ledgers.

For a fictional example, suppose a student records ₹12,000 of income and ₹3,000 of expenses in a selected month. Money Left is ₹9,000. That number describes recorded entries, not a verified bank balance. A missing expense would change the result, so the interface labels the period and gives the user a way to correct records.

The project later added planning and reporting features. Each addition had to preserve the same accounting rules and keep one person's data separate from another's.

![RupeeFlow landing page](assets/screenshots/01-landing-desktop.png)

## 2. Choosing the stack

The project uses MERN: MongoDB, Express, React and Node.js. MongoDB stores documents, Express handles HTTP requests, React renders the interface and Node.js runs the server. Mongoose defines document shapes and indexes. Zod checks incoming requests before they reach business logic.

Vite builds the frontend. React Router handles navigation, Redux Toolkit holds shared UI and session state, and Tailwind CSS supplies reusable design tokens. Shared components reduce the chance that one page has a different button, dialog or privacy behavior from another.

The choice of documents made it practical to keep a transaction's correction snapshots with the transaction. Separate documents are still useful for large lists such as contributions. A relational database could also model these relationships and provide strong constraints. With MongoDB, the project uses references, unique indexes and transactions where several writes must succeed together. The trade-off is that the application must check references and ownership explicitly.

## 3. From the first tracker to V3

The first working path connected registration, login, categories, transactions and a dashboard. The design then moved from separate screen ideas toward a shared application shell. Later phases added reports, recoverable deletion, account management, a rule-based Money Guide and paid-feature gates.

V3 brought a consistent purple identity to the interface. The desktop sidebar becomes a bottom navigation bar and More menu on small screens. Cards group related information, while labels and icons explain actions without relying on color alone. Dialogs manage focus and return it to their trigger. Password visibility can be changed independently for each field.

Home puts the greeting and privacy control above permanent month and year lists. Reset is disabled when the current UTC month is already selected. The summary cards show Money Left, Money Received and Money Spent. Reports use an effective cutoff, while Home can include future-dated entries within the selected month. The interface explains this difference instead of presenting the two views as identical.

![Home dashboard with monthly summaries](assets/screenshots/04-home-dashboard-desktop.png)

The mobile layout is more than a narrower desktop. Controls wrap, navigation moves to the bottom and the shell reserves space so fixed controls do not cover content. Earlier reviews found focus and header clearance problems at short viewport heights. Scroll padding and compact navigation helped address the confirmed cases.

![Mobile dashboard](assets/screenshots/15-home-dashboard-mobile.png)

## 4. How the application is organized

The browser and API are separate applications. The frontend lives in `client/` and the backend in `server/`. Public documentation and diagrams live in `docs/`. Shared development and test helpers live in `scripts/`.

![System architecture](assets/diagrams/system-architecture.svg)

In the frontend, route pages compose shared components. API services send requests with cookies, and Redux slices hold state that several screens need. Route modules and PDF tools load on demand. This keeps the first download smaller, although opening a deferred page can require another request.

In the backend, routes attach middleware, controllers translate HTTP requests and responses, and services implement business rules. Models define stored fields and indexes. This separation makes it easier to test a calculation without rendering a page, and to review authorization without mixing it into every UI component.

![Project structure](assets/diagrams/project-structure.svg)

The [frontend](assets/diagrams/frontend-structure.svg) and [backend](assets/diagrams/backend-structure.svg) diagrams show the main folders. A folder name is a guide to responsibility, not a security boundary. The server still checks every protected request.

## 5. Following one transaction

When a user saves an expense, the browser sends a request with the session cookie and CSRF header. The API checks the session and input. Validation converts the rupee amount to integer paise. The service checks that the selected category is available to the user and matches the transaction type, then stores the record with the owner's ID.

![Transaction request flow](assets/diagrams/application-data-flow.svg)

The response contains the saved transaction. The interface updates the ledger and refreshes related summaries. If validation fails, the form shows an error rather than treating the entry as saved. Ownership comes from the verified session, not from a user ID supplied by the browser.

The ledger supports search, filtering, sorting and pagination. These controls matter when there are too many records to scan. A new filter returns the view to the first page, and the interface avoids letting an older response replace a newer selection.

![Transaction list](assets/screenshots/05-transactions-desktop.png)

## 6. Money, dates and the database

Rupee input is validated as a decimal string and converted to whole paise. For example, ₹125.50 becomes 12,550 paise. Integer addition and subtraction avoid small floating-point rounding errors. Formatting with Indian number grouping happens after calculation.

The main collections cover users, categories, transactions, payments, budgets, savings goals, goal contributions, conversation history and AI quota records. A transaction refers to a category and a user. A contribution refers to a goal and a user. Default categories can be shared, but user-owned records must be scoped to the current account.

![Database relationships](assets/diagrams/database-relationships.svg)

Indexes help MongoDB find records without scanning everything. Unique indexes also protect business rules, such as one category budget per user and month. Indexes cost storage and add work to writes, so a new index should answer a measured query need.

Reports and budgets derive totals from active transactions. The application does not maintain a second editable spending balance. If a user corrects an expense's amount or category, the next calculation follows the corrected record. The same principle applies to savings progress, which is derived from contributions rather than copied into an independently editable total.

Dates use UTC boundaries. Reports compare incomplete periods using equivalent elapsed intervals and label the effective ranges. A percentage change from zero is undefined, so the application can show the absolute difference without inventing a percentage. A local calendar day may differ from UTC near midnight.

## 7. Corrections, deletion and recovery

An expense is easy to enter incorrectly. Rather than silently replacing its history, a correction records a timestamped before/after snapshot. A revision helps reject a stale update when another request has already changed the record. The user can preview the financial effect before confirming a correction.

Deletion first sets a deletion time. Active lists, reports and exports exclude that record. Undo and Recently Deleted can restore it within 30 days. After the retention window, scheduled cleanup permanently removes it. A restore returns the record to the active set once; it does not create a second expense.

![Transaction lifecycle](assets/diagrams/transaction-lifecycle.svg)

This approach trades some storage and complexity for recovery from mistakes. It also creates a boundary to test: a record can be expired for restoration even before the cleanup job physically removes it. Revisions and ownership checks protect the restore path as well as correction and deletion.

## 8. Sessions, authorization and privacy

Registration hashes passwords with bcrypt. Login compares the supplied password with the stored hash and issues a signed session token in an HttpOnly cookie. The server checks the token and session version. Logout changes the version for a valid session so that a copied older token cannot simply keep working.

Cookies are sent automatically by browsers, which makes cross-site request forgery a concern. The app obtains a CSRF token and sends it with state-changing requests. The backend checks the token and allowed origins. Input validation, rate limits and ownership checks provide additional layers. A protected page in React helps navigation, but it cannot authorize a database operation.

![Authentication flow](assets/diagrams/authentication-flow.svg)

The privacy eye is a display control. Shared state makes amount components show masks and hides charts or details that could reveal values. A chart's bar length can disclose information even if its label is hidden. A fresh page load or ended session resets the display setting. Masking does not encrypt data or remove it from API responses.

![Masked dashboard](assets/screenshots/14-home-privacy-masked-desktop.png)

![Financial privacy flow](assets/diagrams/financial-privacy-flow.svg)

Exports need separate care because they contain unmasked values. CSV fields that could be interpreted as spreadsheet formulas are neutralized. PDF report data is bounded and authorized on the server, and the UI asks the user to confirm the privacy implications before downloading.

## 9. Reports and planning

Spending Reports show monthly and yearly summaries, categories and trends. The charts are paired with text or tables so the information is not available only through a visual shape. Free users can export CSV. Active Pro users can request advanced comparisons and PDF report export.

![Spending reports](assets/screenshots/06-spending-reports-desktop.png)

Advanced comparisons support calendar periods and equal-length, non-overlapping custom ranges of up to 366 days. The backend calculates income, expenses, Money Left and savings-rate differences. A change in a rate is expressed in percentage points. Short or incomplete periods are compared using their effective cutoffs rather than pretending all days have elapsed.

Budgets set a monthly limit for an expense category. The server derives spending from active expenses through the cutoff and labels the 80%, 100% and over-limit states. A correction or restore changes the next result without a manual balance adjustment. Expiring Pro access does not delete the budget.

![Category budgets](assets/screenshots/08-category-budgets-desktop.png)

Savings Goals track a target and self-reported contributions. A contribution is not a transaction or a transfer. Keeping it separate avoids counting the same money as an expense. A goal can exceed its target, and correcting a contribution can change completion. Revision checks and idempotency keys protect concurrent edits and repeated submissions.

![Savings goals](assets/screenshots/09-savings-goals-desktop.png)

## 10. Pro membership and payment safety

Pro is a ₹199 one-time **Razorpay Test Mode** payment for 30 days. Renewal is manual; the app does not schedule automatic charges. The checkout uses Razorpay's hosted payment interface instead of collecting card or bank details in RupeeFlow forms.

The server creates an order and verifies the payment against the signed callback or reconciliation result. It checks ownership, order, amount, currency and captured status. A database transaction updates the payment and membership together. A unique payment index and an already-fulfilled check prevent the same payment from extending access twice.

An active membership is checked on the server when a Pro feature is used. Renewal extends an existing active expiry; an expired membership starts a new period after verified payment. Failed, cancelled and pending attempts do not grant access. Payment History shows status, and only eligible verified paid records can produce a demo receipt. Receipts are not GST invoices.

![Payment flow](assets/diagrams/payment-flow.svg)

![Membership page](assets/screenshots/11-pro-membership-desktop.png)

The recorded hosted Test Mode checks included failed and successful payments and receipt review. Duplicate fulfillment was verified with isolated automated tests; that is different from proving a hosted replay. Live payments would require a separate operational and security review.

## 11. The Money Guide and the AI boundary

The public Money Guide uses backend rules for spending insights, budget planning, purchase decisions, savings planning, monthly reviews and supported questions. It calculates from the signed-in user's active records. When a question is ambiguous or a required amount is missing, it asks for clarification instead of guessing.

For example, a fictional purchase comparison can show the remaining recorded money after each proposed purchase and upcoming recorded expenses. The result is an estimate based on available entries. It cannot know about a future bill that was never recorded. Facts, assumptions and recommendations are kept separate so users can see the difference.

![Rule-based Money Guide](assets/screenshots/07-money-guide-rule-based-desktop.png)

Gemini is a separate development-only path. It uses server-owned fictional scenarios and bounded conversation context. Unrestricted user questions and personal financial records must not be sent to the provider. Backend calculations remain authoritative; the adapter validates structured responses and falls back to rules when a response is invalid or unavailable.

![Money Guide flow](assets/diagrams/money-guide-flow.svg)

The internal path requires explicit gates. Free and Pro have limits of two and five provider attempts per UTC day respectively. Shared provider limits and a separately verified global cap are checked before dispatch. Provider windows have their own reset rules. A failed attempt still counts conservatively; rule-based guidance does not consume AI quota. Public dispatch and production Internal Chat remain disabled.

## 12. Account photos and external services

My Account groups profile, password and membership controls. A profile photo is optional; initials provide a fallback. The server validates image size and actual content, processes the image into a 256 × 256 avatar and strips metadata. Cloudinary uses authenticated delivery, and the app retrieves the current user's image through the protected API.

Replacement needs careful cleanup. The new asset must be saved before the old reference is removed, and a failed operation must not delete the active photo. Deletion and cleanup are scoped to the owner's assets. A limited provider key is preferable to a broad administrator key because an application compromise should have the smallest possible impact.

The local key rotation and synthetic lifecycle were verified historically. Hosted credential scope and old-key revocation need owner confirmation. The app's own access checks cannot prove that a provider dashboard is configured correctly.

## 13. Problems that changed the design

Several problems became clearer only after testing a complete workflow:

| Problem | Finding and response |
| --- | --- |
| Duplicate payment fulfillment | Separate writes could disagree or extend Pro twice. Atomic fulfillment and a unique payment key made repeat verification safe. |
| A login failed only on the first attempt | Proxy diagnostics showed some failures occurred before Express. Stable backend mode removed the watcher restart path. The exact old filesystem trigger was not captured. |
| A healthy database had the wrong records | A database name alone did not identify the intended local store. The launcher now checks the configured storage and replica identity before starting the app. |
| A savings question failed with no history | Formatting a null value happened before choosing the empty-data response. The service now handles that state before formatting. |
| A mobile control disappeared behind navigation | Fixed navigation occupied space over the page. The shell reserves space and uses scroll padding for focused controls. |

The lesson was to separate evidence from assumptions. A 500 or 503 in the browser is not enough to identify the failing layer. A successful health check does not prove the process is using the expected database. A screenshot can show a layout issue but cannot establish every keyboard or screen-reader behavior.

## 14. Performance: measured changes

The frontend initially loaded a large JavaScript entry. Route splitting deferred pages, and PDF code moved to a separate chunk loaded on demand. Session hydration shared an in-flight request while keeping React StrictMode. The login image was limited to desktop use.

![Frontend bundle size comparison](assets/diagrams/frontend-bundle-optimization.svg)

| Recorded measurement | Before | After | Reduction |
| --- | ---: | ---: | ---: |
| Minified JavaScript entry | 1,026.11 KB | 416.91 KB | 59.4% |
| Gzip entry | 307.55 KB | 130.89 KB | 57.4% |
| Transaction query service median | 166.81 ms | 25.05 ms | 85.0% |

The first two rows measure **bundle size**, not a percentage improvement in page-loading speed. Local browser samples showed lower initial transfer, but loading metrics varied and LCP did not consistently improve. A few local runs cannot establish real-user performance across devices and networks.

![Gzip size comparison](assets/diagrams/gzip-bundle-optimization.svg)

The database result came from a local synthetic benchmark with 10,000 transactions. An active-transaction index supported the measured descending amount sort with an ID tie-breaker. The plan went from roughly 9,500 examined keys/documents and a blocking sort to 100 keys and 50 documents without that sort. Other sort shapes can still need a sort.

![Synthetic database benchmark](assets/diagrams/database-query-optimization.svg)

This change was justified by the query plan and service measurements together. It does not mean every API became 85% faster. The extra index also adds storage and write cost.

## 15. Testing and debugging

The project uses Vitest for logic and components, Supertest for API behavior and Playwright for browser journeys. The guarded test harness creates a disposable local MongoDB replica. It refuses to use the persistent development database. Synthetic data and mocked provider responses let tests cover failure paths without charging a payment or calling Gemini.

![Recorded testing summary](assets/diagrams/testing-summary.svg)

The Milestone 19.9A full local run passed 195 backend tests, 130 frontend tests and 3 isolated E2E tests, with a successful production build. A subsequent test-only email fixture correction passed 4 focused model tests. The full suites were not rerun after that correction. An earlier focused checkpoint passed 69 frontend and 12 guarded backend tests.

Useful checks went beyond the happy path. Tests covered cross-account access, expired Pro membership, duplicate payment verification, stale revisions, exact budget thresholds, deleted and restored transactions, zero income and invalid dates. Responsive checks used several viewport widths. Owner-reported zoom and sampled Narrator checks added evidence, but did not constitute a complete accessibility certification.

When a test failed, the first question was whether the product, the test or the environment was wrong. An accessible-name assertion needed to match the actual name of a mobile link. A timing-sensitive check needed to wait for content readiness. A null-value formatting failure was a real application defect. Keeping these cases separate helped avoid weakening useful assertions.

## 16. Deployment and safe operations

The recorded hosted setup uses Vercel for the frontend, Render for the API and MongoDB Atlas for the hosted database. Cloudinary stores profile photos and Razorpay provides Test Mode checkout. The build uses Node.js 24 and lockfile-based dependency installation. CI checks the frontend, guarded backend suite and production build.

Local development is deliberately different from hosting. The Windows launcher selects a portable Node runtime and checks the local replica's identity and storage before starting services. It must not silently create a replacement database. A fresh clone does not include private storage, credentials or the portable runtime. The [root setup guide](SETUP.md) explains these prerequisites.

Before changing a hosted database, identify the target, pause writers where a consistent snapshot is needed, verify a protected backup and restore it into an isolated destination. Compare index definitions and check for duplicate groups before creating unique indexes. Never restore over live data as a shortcut.

The recorded release included hosted smoke checks and owner-reported Test Mode payment results. A dashboard observation supplied the Render deployment confirmation. These records describe the release at that time; they do not prove that hosting settings are unchanged today.

## 17. Decisions, alternatives and trade-offs

| Decision | Why | Trade-off |
| --- | --- | --- |
| Integer paise | Exact money arithmetic | Convert and format at the boundaries. |
| Derive totals from active records | Corrections and restores stay consistent | Reports must aggregate records. |
| HttpOnly cookies plus CSRF | Keep tokens out of JavaScript storage and protect writes | Cross-origin cookie and origin settings need care. |
| Revisions and unique keys | Reject stale edits and duplicate submissions | Clients must handle conflicts and refresh. |
| Database transactions | Keep payment fulfillment and related writes consistent | The database must support transactions. |
| Rules before AI | Explainable calculations work without a provider | Language coverage is narrower than a general model. |
| Lazy routes and PDF imports | Smaller initial bundle | Later navigation can load another chunk. |
| Scoped local guards | Protect persistent data during development | A fresh machine needs explicit provisioning. |

The alternatives were not simply rejected because they were unfamiliar. For example, a second stored budget balance could make a read faster, but every correction and restore would need to update it correctly. The current derived approach keeps the source of truth in the ledger until measurements justify a different design.

## 18. Lessons and future work

The most important lesson was to make the boundaries visible. The UI needs to distinguish a recorded fact from an estimate, a hidden amount from missing data, and a test payment from a real charge. The backend needs to distinguish a signed-in user from an authorized owner, and a successful provider callback from verified fulfillment.

Another lesson was to measure the actual bottleneck. A smaller bundle is useful, but it is not a speed guarantee. A query plan can explain why a particular sort improved, while HTTP measurements show how much of that improvement reaches the user.

Further work should focus on operational verification. Confirm hosted credential scope and revoke superseded keys only after the replacement is verified. Review database access and network restrictions, trusted proxy settings and encrypted off-device backup recovery. Live payments and public Gemini would each need separate security, privacy and provider approval. More device, screen-reader and production performance measurements would strengthen the evidence.

## Further reading

- [Product requirements](PRD.md) and [design system](DESIGN.md)
- [Architecture](ARCHITECTURE.md), [database guide](DATABASE.md) and [API reference](API.md)
- [Implementation history](IMPLEMENTATION_PLAN.md) and [visual guides](README.md#visual-guides)
- [Frontend routes](../client/src/router/router.jsx) and [backend routes](../server/src/routes/index.js)
- [Financial transaction service](../server/src/services/transactionService.js), [reporting service](../server/src/services/spendingReportService.js) and [payment service](../server/src/services/paymentService.js)
- [Money Guide rules](../server/src/services/moneyGuideRules.js) and [internal conversation service](../server/src/services/aiConversationService.js)
