# System architecture

![System architecture](assets/diagrams/system-architecture.svg)

## Components

| Part | Responsibility |
| --- | --- |
| React and Vite | Render pages and build the browser app |
| Redux Toolkit | Share session, transaction, dashboard and UI state |
| React Router | Load routes and protect signed-in pages |
| Express on Node.js | Receive HTTP requests and run middleware |
| Controllers | Read validated inputs and send HTTP responses |
| Services | Apply ownership, financial rules and membership checks |
| Mongoose and MongoDB | Define models and store records |

The frontend is hosted on Vercel and the API on Render. Hosted data uses MongoDB Atlas. Cloudinary stores profile photos with authenticated delivery. Razorpay provides hosted Test Mode checkout. Public Gemini dispatch is disabled.

## Request flow

![Transaction request flow](assets/diagrams/application-data-flow.svg)

The browser sends cookies with API requests. For state-changing requests it also sends the CSRF token. Middleware checks the session, CSRF and input as required. A controller calls a service with the authenticated user ID. The service validates business rules and uses Mongoose. The response updates the interface and refreshes affected summaries.

Protected routes in the browser improve navigation. They do not replace server authorization. The API checks ownership even when a caller bypasses the UI.

## Folder organization

- [Project structure](assets/diagrams/project-structure.svg)
- [Frontend structure](assets/diagrams/frontend-structure.svg)
- [Backend structure](assets/diagrams/backend-structure.svg)

Frontend pages use shared components and API services. Backend routes, middleware, controllers, services and models are separate so that validation and financial logic can be reviewed independently. Feature services share money and date helpers.

## Important choices

**Rules before AI.** The public guide works without an external model. The separate development path checks membership and reserves quota before dispatch. Free and Pro limits are 2 and 5 requests per UTC day, with separate provider safeguards. Failed or invalid provider responses fall back to rules. Personal records and unrestricted questions must never be sent to Gemini.

**References versus embedding.** Transactions and goals are separate documents so lists can be paginated and updated independently. Correction snapshots and chat messages are embedded with their parent. The app bounds these arrays and checks ownership.

**Cookies and CSRF.** An HttpOnly cookie keeps the signed session token out of JavaScript storage. CSRF checks help prevent another site from submitting a state-changing request with the browser's cookies. A bearer token in browser storage would change the threat model and expose the token to scripts.

**Integer money.** The API converts decimal rupee strings to whole paise. This avoids rounding errors from repeated floating-point arithmetic. Formatting is separate from calculation.

**Derived reports.** Reports and budgets calculate spending from active transactions. Keeping a second editable balance would make corrections and restores harder to keep consistent.

**Code splitting.** Routes and PDF tools load when needed. The first bundle is smaller, though opening a deferred page needs another request. See the [bundle graph](assets/diagrams/frontend-bundle-optimization.svg).

## Local safety

The guarded Windows launcher checks the configured local replica identity and storage before starting the app. It refuses an unexpected database. Private local configuration and data are not part of a clone. Do not bypass the guard or point test tools at Atlas. See the root README for setup.

The internal Gemini adapter uses approved fictional scenarios, bounded context and quotas. The public guide remains rule-based. See the [Money Guide flow](assets/diagrams/money-guide-flow.svg).
