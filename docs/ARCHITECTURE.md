# System architecture

![System architecture](assets/diagrams/system-architecture.svg)

RupeeFlow has a React browser app and an Express API on Node.js. The frontend is hosted on Vercel and the API on Render. Hosted data uses MongoDB Atlas. Cloudinary stores profile photos with authenticated delivery. Razorpay provides hosted Test Mode checkout. Public Gemini dispatch is disabled.

## Components and responsibilities

| Part | Responsibility |
| --- | --- |
| React and Vite | Render pages, build the browser app and load routes on demand |
| React Router | Map URLs to pages and show public or protected layouts |
| Redux Toolkit | Share session, ledger, dashboard, category and UI state |
| API client | Send credentials and CSRF headers, parse responses and handle session expiry |
| Express routes | Map methods and paths to middleware and controllers |
| Middleware | Check authentication, CSRF, input, limits and access as required |
| Controllers | Read validated input and return HTTP responses |
| Services | Apply ownership, financial rules, membership checks and database operations |
| Mongoose models | Define document fields, validation and indexes |
| Error middleware | Map known errors to safe responses and hide unexpected details |

## Browser state and session

The store combines these slices in `client/src/store/store.js`.

- `authSlice` owns the safe user profile, session status and account request errors. Login sets authenticated state; registration does not.
- `transactionSlice` owns list filters, pagination, results and mutation state. It refreshes the ledger and dashboard after changes.
- `dashboardSlice` owns the selected period and summary request state.
- `categorySlice` holds available categories for forms and filters.
- `uiSlice` owns navigation, dialogs, toasts and the shared amount-visibility flag.

On app mount, `App.jsx` requests the current user and initializes CSRF state. Protected routes wait while the session is being checked, then redirect signed-out users to Login. Public-only routes redirect signed-in users to the dashboard, with an exception for the demo registration flow. These guards guide navigation. The API still checks every protected request.

The API client sends `credentials: 'include'`. It obtains the CSRF token from the readable cookie or the CSRF endpoint and adds `X-CSRF-Token` to mutations. The HttpOnly session cookie is not read by React. A protected request returning 401 can clear the local auth state and show a session-expired message.

## Request flow

![Transaction request flow](assets/diagrams/application-data-flow.svg)

For a transaction creation, the form sends a decimal rupee string through the API client. The route checks the session, CSRF and Zod input. The controller passes the session user ID and validated fields to the service. The service checks the category and type, stores integer paise and returns the saved entry. Redux refreshes affected views after success.

The error handler maps validation to 400, authentication to 401, denied requests to 403, missing owned resources to 404 and conflicts to 409. Database or provider failures can return 503. Unexpected errors return a generic 500 response; private details are not sent to the browser.

## Folder organization

- [Project structure](assets/diagrams/project-structure.svg)
- [Frontend structure](assets/diagrams/frontend-structure.svg)
- [Backend structure](assets/diagrams/backend-structure.svg)

Pages compose shared components and call frontend services or Redux thunks. Backend routes, middleware, controllers, services and models are separate so validation and financial rules can be reviewed independently. Feature services share money and date helpers.

## Important choices

**Rules before AI.** The public guide works without an external model. The development path checks membership and reserves quota before dispatch. Free and Pro limits are 2 and 5 requests per UTC day, with separate provider safeguards. Failed or invalid responses fall back to rules. Personal records and unrestricted questions must never be sent to Gemini.

**References versus embedding.** Transactions and goals are separate documents so lists can be paginated and updated independently. Correction snapshots and chat messages are embedded with their parent. The app bounds these arrays and checks ownership.

**Cookies and CSRF.** The signed session token is in an HttpOnly cookie. CSRF checks help prevent another site from submitting mutations with the browser's cookies. See [API security](API.md#authentication-and-requests).

**Integer money.** The API converts decimal rupee strings to whole paise. Formatting is separate from calculation.

**Derived reports.** Reports and budgets calculate spending from active transactions. A second editable balance would make corrections and restores harder to keep consistent.

**Code splitting.** Routes and PDF tools load when needed. The first bundle is smaller, though opening a deferred page needs another request. See the [bundle graph](assets/diagrams/frontend-bundle-optimization.svg).

## Local safety

The guarded Windows launcher checks the configured local replica identity and storage before starting the app. It refuses an unexpected database. Private local configuration and data are not part of a clone. Do not bypass the guard or point test tools at Atlas. See [local setup](SETUP.md) and [database safety](DATABASE.md).
