# Database Design Document (`DATABASE.md`)

**Document Status:** Draft — Pending Stakeholder Review  
**Product Name:** RupeeFlow *(Project Workspace Folder: `Expense Tracker`)*  
**Baseline Documents:** `PRD.md` (v1.1) & `ARCHITECTURE.md` (Approved)  
**Last Updated:** December 8, 2026  

---

## 1. Database Technology

### 1.1 Why MongoDB Fits This Project
- **Natural JSON Alignment:** Express.js REST APIs exchange JSON with React/Redux Toolkit; MongoDB stores BSON documents that map directly to JavaScript objects without complex relational joins.
- **Powerful Financial Aggregations:** MongoDB's Aggregation Pipeline (`$match`, `$group`, `$sort`, `$facet`) computes Dashboard KPIs (`Total Income`, `Total Expenses`, `Available Balance`, `Monthly Summary`), 6-month Cash Flow series, and Category Expense Breakdowns directly inside the database engine.
- **Clean MVP-to-Phase-2 Evolution:** The schema supports core MVP personal tracking cleanly today while leaving clear extension points for Phase 2 features (custom categories, budgets, and post-MVP Razorpay Test Checkout logs) without disruptive table migrations.

### 1.2 Backend Connection & Model Organization
- **Driver / ODM:** **Mongoose** (approved in `ARCHITECTURE.md`) provides schema validation, type casting, middleware hooks, and connection pooling over the official MongoDB driver.
- **Connection Lifecycle (`server/src/config/db.js`):**
  - Connects to `process.env.MONGO_URI` on server startup before the Express HTTP server accepts traffic.
  - Uses Mongoose's default connection pool (`maxPoolSize: 10` typical for a single-instance portfolio API) and exits cleanly on fatal startup connection failure or `SIGINT`/`SIGTERM`.
  - `strictQuery: true` (default in modern Mongoose) prevents unintended filter fields from leaking into queries.
- **Model Organization (`server/src/models/`):**
  - `User.js` → `users` collection
  - `Category.js` → `categories` collection
  - `Transaction.js` → `transactions` collection
- **Access Boundary:** Only the backend **Service layer** (`server/src/services/`) imports and queries Mongoose models. Routes, controllers, and the React frontend never access MongoDB directly.

---

## 2. Collections and Fields (MVP)

Only **3 collections** are required for the MVP. Income and expense records share a unified `transactions` collection distinguished by `type`, eliminating duplicate schemas and enabling single-query history pagination and Dashboard aggregations.

### 2.1 `users` Collection
Stores registered user accounts for authentication, profile display, and per-user data ownership.

| Field Name | MongoDB / Mongoose Type | Required | Default | Validation & Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes (Auto) | Generated | Primary identifier | Unique user ID used as `userId` owner reference across user data. |
| `name` | `String` | Yes | — | `trim: true`, `minlength: 2`, `maxlength: 80` | User's Full Name (collected at registration and editable in `/settings`). |
| `email` | `String` | Yes | — | `trim: true`, `lowercase: true`, `maxlength: 254`, valid email regex, **unique index** | Login identifier and duplicate account prevention. |
| `passwordHash` | `String` | Yes | — | Non-empty bcrypt hash string; `select: false` (never returned by default queries) | Securely hashed password (never stored in plain text). |
| `createdAt` | `Date` | Yes (Auto) | `timestamps: true` | Auto-managed by Mongoose | Audit timestamp for account creation. |
| `updatedAt` | `Date` | Yes (Auto) | `timestamps: true` | Auto-managed by Mongoose | Audit timestamp for last profile/password update. |

---

### 2.2 `categories` Collection
Stores the **14 seeded default categories** from `PRD.md` (`5` Income + `9` Expense) for the MVP, structured cleanly so Phase 2 user-defined custom categories can be added without changing the collection design.

| Field Name | MongoDB / Mongoose Type | Required | Default | Validation & Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes (Auto) | Generated | Primary identifier | Referenced by `transactions.categoryId`. |
| `name` | `String` | Yes | — | `trim: true`, `minlength: 1`, `maxlength: 50` | Human-readable category label (e.g., `"Food & Dining"`, `"Salary"`). |
| `slug` | `String` | Yes | — | `trim: true`, `lowercase: true`, `maxlength: 60`, URL/code-safe pattern (`^[a-z0-9-]+$`) | Stable identifier for idempotent seeding and UI badge/icon mapping. |
| `type` | `String` | Yes | — | `enum: ['income', 'expense']` | Separates income categories from expense categories. |
| `isDefault` | `Boolean` | Yes | `true` | Boolean | Marks system-seeded default categories (`true` for all 14 MVP categories). |
| `userId` | `ObjectId` (`ref: 'User'`) | No | `null` | Must be `null` when `isDefault === true`; `ObjectId` for future Phase 2 custom categories | Enables shared defaults in MVP and user-isolated custom categories in Phase 2. |
| `createdAt` | `Date` | Yes (Auto) | `timestamps: true` | Auto-managed by Mongoose | Creation timestamp. |
| `updatedAt` | `Date` | Yes (Auto) | `timestamps: true` | Auto-managed by Mongoose | Update timestamp. |

#### Seeded MVP Default Categories (14 Total — from `PRD.md` Sec. 5F)

| Type | Name | Slug | Suggested UI Style Mapping (`DESIGN.md`) |
| :--- | :--- | :--- | :--- |
| `income` | `Salary` | `salary` | `cat-salary` (`#ECFDF5` / `#047857`) |
| `income` | `Freelance` | `freelance` | `income-container` / `primary-container` fallback |
| `income` | `Investment` | `investment` | `income-container` / `primary-container` fallback |
| `income` | `Gift` | `gift` | `income-container` / `primary-container` fallback |
| `income` | `Other` | `other` | Neutral `surface-subtle` / `on-surface-variant` fallback |
| `expense` | `Food & Dining` | `food-and-dining` | `cat-food` (`#FFF7ED` / `#C2410C`) |
| `expense` | `Transportation` | `transportation` | `cat-travel` (`#F0FDF4` / `#15803D`) |
| `expense` | `Housing/Rent` | `housing-rent` | `cat-rent` (`#F0FDFA` / `#0F766E`) |
| `expense` | `Utilities` | `utilities` | `cat-bills` (`#FEF2F2` / `#B91C1C`) |
| `expense` | `Shopping` | `shopping` | `cat-shopping` (`#FAF5FF` / `#7E22CE`) |
| `expense` | `Healthcare` | `healthcare` | `expense-container` / neutral fallback |
| `expense` | `Education` | `education` | `primary-container` / neutral fallback |
| `expense` | `Entertainment` | `entertainment` | `cat-shopping` / neutral fallback |
| `expense` | `Other` | `other` | Neutral `surface-subtle` / `on-surface-variant` fallback |

*(Note: `"Other"` appears once with `type: 'income'` and once with `type: 'expense'`, allowed by the compound unique index `{ slug: 1, type: 1, userId: 1 }`.)*

---

### 2.3 `transactions` Collection
Stores all user-recorded income and expense transactions in INR (`₹` stored as integer paise).

| Field Name | MongoDB / Mongoose Type | Required | Default | Validation & Constraints | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `_id` | `ObjectId` | Yes (Auto) | Generated | Primary identifier | Unique transaction ID for detail, edit, and delete operations. |
| `userId` | `ObjectId` (`ref: 'User'`) | Yes | — | Valid `ObjectId`, `immutable: true`, **indexed** | Owner reference enforcing strict per-user privacy and isolation. |
| `type` | `String` | Yes | — | `enum: ['income', 'expense']` | Distinguishes inflows (`income`) from outflows (`expense`). |
| `title` | `String` | No | `''` | `trim: true`, `maxlength: 120` | Optional short descriptive label (e.g., `"Swiggy Instamart Groceries"`). |
| `amountPaise` | `Number` (Integer) | Yes | — | Integer (`Number.isInteger`), `min: 1` (₹0.01), `max: 100000000000` (₹100 Crore safety cap) | Exact monetary amount in **integer paise** (`100 paise = ₹1`). |
| `categoryId` | `ObjectId` (`ref: 'Category'`) | Yes | — | Valid `ObjectId`; service verifies category exists and `category.type === transaction.type` | Links transaction to its normalized category. |
| `date` | `Date` | Yes | — | Valid `Date` (reject `NaN`/unparseable dates) | Transaction occurrence date used for sorting, date-range filters, and monthly summaries. |
| `paymentMethod` | `String` | No | `undefined` (omitted if not chosen) | When provided: `enum: ['Cash', 'Digital / UPI']` | Optional payment channel matching `DESIGN.md` (`transactions/code.html`). |
| `note` | `String` | No | `''` | `trim: true`, `maxlength: 500` | Optional user notes/description (e.g., `"Grocery run at local market"`). |
| `createdAt` | `Date` | Yes (Auto) | `timestamps: true` | Auto-managed by Mongoose | Record creation timestamp (used in transaction detail view & tie-break sorting). |
| `updatedAt` | `Date` | Yes (Auto) | `timestamps: true` | Auto-managed by Mongoose | Record last-modified timestamp. |

---

## 3. Relationships

> [!NOTE]
> The diagram below illustrates **MongoDB collections and `ObjectId` references**, **not** SQL tables or foreign-key constraints enforced by a relational engine. Application-level checks in the Express Service layer enforce referential integrity.

```mermaid
flowchart LR
    U["users (_id, name, email, passwordHash)"]
    C["categories (_id, name, slug, type, isDefault, userId)"]
    T["transactions (_id, userId, type, title, amountPaise, categoryId, date, paymentMethod, note)"]

    U -->|"1 : N via transactions.userId (ObjectId)"| T
    C -->|"1 : N via transactions.categoryId (ObjectId)"| T
    U -.->|"1 : N via categories.userId (null for MVP defaults; Phase 2 custom)"| C
```

### Why `ObjectId` References Are Used Instead of Embedded Documents
1. **User ↔ Transactions (`userId` Reference):** Embedding transactions inside a `User` document would cause the user document to grow continuously toward MongoDB's 16 MB BSON limit and make pagination, sorting, and multi-condition filtering (`type`, `categoryId`, `paymentMethod`, `date`) awkward. A separate `transactions` collection with a `userId` index scales cleanly.
2. **Category ↔ Transactions (`categoryId` Reference):** Linking `transactions.categoryId` to `categories._id` prevents duplicated category names across thousands of transactions, ensures valid category selection, and allows Phase 2 custom categories (and safe rename/reassignment) to work without updating historical transaction strings.
   - *Query Read Pattern:* Backend list/dashboard queries populate or `$lookup` `{ name, slug, type }` from `categories` cleanly.

---

## 4. Constraints and Validation

### 4.1 Monetary Representation (Integer Paise)
All INR (`₹`) amounts are stored in MongoDB as **integer paise** (`amountPaise`) rather than floating-point rupee decimals:
- **Why:** Standard JavaScript/IEEE-754 floating-point numbers suffer binary rounding errors (e.g., `0.1 + 0.2 === 0.30000000000000004`), which can corrupt `Available Balance` and monthly totals over many transactions.
- **Storage Rule:** `₹1 = 100 paise` (e.g., `₹640` → `64000`, `₹1,240.50` → `124050`).
- **Conversion at Boundaries:**
  - **Input (Rupees → Paise):** API validates that input `amount` is a finite positive number with at most `2` decimal places, then converts via `Math.round(amount * 100)` before writing `amountPaise`.
  - **Aggregation:** MongoDB `$sum` and `$subtract` operate purely on exact integers (`amountPaise`).
  - **Output (Paise → Rupees):** API/UI converts back via `amountPaise / 100` (or passes both `amountPaise` and formatted/rupee number) and formats in React using `Intl.NumberFormat('en-IN')` (e.g., `₹45,200` or `₹45,200.50`).

### 4.2 Two-Layer Validation Matrix

| Constraint | Application / Validator Layer (`zod` / Service) | Database / Mongoose Layer |
| :--- | :--- | :--- |
| **Required Fields** | Rejects missing `name`, `email`, `password` (auth) or `type`, `amount`, `categoryId`, `date` (transaction) with `400`. (`title`, `paymentMethod`, and `note` are optional.) | Mongoose `required: true` prevents incomplete writes if called internally. |
| **Valid Transaction Type** | Validates `type` is `'income'` or `'expense'`. | Mongoose `enum: ['income', 'expense']`. |
| **Valid & Positive Amount** | Rejects `<= 0`, `NaN`, `Infinity`, strings, or `> 2` decimal places; converts to integer paise `>= 1`. | Custom Mongoose validator `Number.isInteger(v) && v >= 1`. |
| **Valid Dates** | Validates ISO/date string parses to a valid calendar `Date` within reasonable bounds. | Mongoose `type: Date`, rejects invalid `CastError`. |
| **Valid Category & Type Match** | Verifies `categoryId` is a valid `ObjectId`, exists in `categories`, is accessible (`userId === null` for MVP), and **`category.type === transaction.type`** (prevents assigning `"Salary"` to an `"expense"`). | Mongoose `ObjectId` type check on `categoryId`. |
| **Valid Payment Method** | When provided (and non-empty), validates `'Cash'` or `'Digital / UPI'`. | Mongoose `enum: ['Cash', 'Digital / UPI']`. |
| **Valid User Reference** | Extracted strictly from `req.user.id` (verified JWT), never `req.body.userId`. | `userId` `required: true`, `immutable: true`. |
| **Duplicate Account Prevention** | Checks existing normalized `email` before hashing/saving and returns `409 Conflict`. | Unique index `{ email: 1 }` on `users` prevents race-condition duplicates. |

---

## 5. Indexes

Every index below maps directly to a concrete MVP query or uniqueness rule.

### 5.1 `users` Indexes

| Index | Type | Options | Query / Purpose Improved |
| :--- | :--- | :--- | :--- |
| `{ email: 1 }` | Single-field | `unique: true` | Fast login lookup (`findOne({ email })`) and race-safe duplicate email prevention during registration. |

### 5.2 `categories` Indexes

| Index | Type | Options | Query / Purpose Improved |
| :--- | :--- | :--- | :--- |
| `{ slug: 1, type: 1, userId: 1 }` | Compound | `unique: true` | Guarantees idempotent seeding of defaults (`userId: null`) and prevents duplicate category slugs per type/user (while permitting `other` for both `income` and `expense`). |
| `{ type: 1, isDefault: 1 }` | Compound | — | Fast retrieval of MVP default income and expense category lists for dropdowns. |

### 5.3 `transactions` Indexes

| Index | Type | Options | Query / Purpose Improved |
| :--- | :--- | :--- | :--- |
| `{ userId: 1, date: -1, _id: -1 }` | Compound | — | Primary Transaction History pagination sorted newest-first, Dashboard Recent Transactions (`limit 5–10`), date-range queries, and overall/monthly KPI aggregations (`$match: { userId }`). |
| `{ userId: 1, type: 1, date: -1 }` | Compound | — | Filtering `/transactions` by `income` or `expense` sorted by date, and Dashboard 6-month Cash Flow aggregation grouped by `(type, month)`. |
| `{ userId: 1, categoryId: 1, date: -1 }` | Compound | — | Filtering `/transactions` by specific category sorted by date, and Dashboard Category Expense Breakdown `$group` pipeline. |
| `{ userId: 1, paymentMethod: 1, date: -1 }` | Compound | `partialFilterExpression: { paymentMethod: { $exists: true } }` | Optimizes filtering by `Cash` or `Digital / UPI` on `/transactions` while keeping index size minimal for entries without a payment method. |
| `{ userId: 1, amountPaise: -1 }` | Compound | — | Supports sorting Transaction History by amount (highest/lowest) scoped to the authenticated user. |

*(Keyword Search Note: Searching `title`/`note` uses a case-insensitive regex scoped after `userId`—efficient for personal finance volumes per user without requiring an extra Atlas/text index in MVP.)*

---

## 6. Ownership and Authorization

> [!IMPORTANT]
> **MongoDB Does Not Provide Automatic Row-Level Security:** Unlike relational databases with built-in Row-Level Security (RLS) policies, MongoDB executes whatever query filter the application sends. Therefore, **the Express backend must enforce user ownership on every single database read, update, delete, and aggregation.**

### Ownership Enforcement Rules
1. **Trusted Owner Source:** `userId` is always taken from `req.user.id` populated by `requireAuth` after verifying the `HttpOnly` JWT cookie. Any `userId` supplied in `req.body`, `req.query`, or `req.params` is ignored or rejected.
2. **Create Operations:** `transactionService.create(req.user.id, payload)` explicitly sets `userId: req.user.id` on the new document; `userId` is marked `immutable: true` in Mongoose so updates can never reassign ownership.
3. **List & Dashboard Aggregations:** Every `find()`, `countDocuments()`, and `aggregate()` `$match` stage begins with `{ userId: new ObjectId(req.user.id), ... }`.
4. **Single-Record Read, Update & Delete:**
   - Never call `findById(id)`, `findByIdAndUpdate(id, ...)`, or `findByIdAndDelete(id)`!
   - Always query with **both** the transaction ID and owner ID:
     - `Transaction.findOne({ _id: txId, userId: req.user.id })`
     - `Transaction.findOneAndUpdate({ _id: txId, userId: req.user.id }, safeUpdates, { new: true, runValidators: true })`
     - `Transaction.findOneAndDelete({ _id: txId, userId: req.user.id })`
   - If the query returns `null` (either the ID does not exist or belongs to another user), return `404 Not Found`—preventing unauthorized access and avoiding leaking whether another user's record ID exists.
5. **Frontend Guards Are UX Only:** React Router (`ProtectedRoute`) only redirects unauthenticated browsers; actual data protection lives exclusively in the Express middleware and scoped MongoDB queries above.

---

## 7. Sensitive Data Handling

- **Password Storage:** Passwords are never stored in plain text or reversible encryption. Registration and password updates hash passwords with `bcryptjs` (`saltRounds: 10`–`12`) and store only `passwordHash`.
- **Fields Excluded from API Responses:**
  - `users.passwordHash` has `select: false` in the Mongoose schema and is explicitly stripped from all JSON DTOs (`{ id, name, email, createdAt }`).
  - Internal `__v` version keys are omitted or stripped in serialization.
- **No Secrets in Database:** JWT signing secrets, CSRF tokens, and Razorpay API keys are **never** stored in MongoDB collections; they live solely in `server/.env` (or hosting environment config).
- **JWT & Cookie Rules (`ARCHITECTURE.md`):** JWTs are issued into `HttpOnly`, `SameSite`, and (in production) `Secure` cookies—never persisted in MongoDB for MVP stateless JWT sessions.
- **Safe Database Error Handling:**
  - Mongo duplicate key (`code === 11000`) → `409 Conflict` (`"An account with this email already exists"`).
  - Mongoose `CastError` → `400 Bad Request` (`"Invalid ID format"`).
  - Mongoose `ValidationError` → `400 Bad Request` with safe field validation messages.
  - Connection/timeout errors → `503 Service Unavailable` (`"Service temporarily unavailable"`), logging technical details only on the server.

---

## 8. Migration and Seed Strategy

### 8.1 Default Categories Seeding (`server/src/seeds/seedCategories.js`)
- A dedicated, standalone seed script (and/or startup check) seeds the **14 default categories** from Section 2.2.
- **Idempotency (No Duplicates):** Uses `Category.updateOne({ slug, type, userId: null }, { $set: { name, slug, type, isDefault: true, userId: null } }, { upsert: true })` (or `bulkWrite`). Running the seed script multiple times safely updates/skips existing defaults without creating duplicate rows.

### 8.2 Schema Evolution & Migrations
- Additive fields (e.g., future `budgets` or optional fields) will include safe defaults or `null`-tolerant queries so older documents continue working without downtime.
- Breaking schema updates (if ever needed) will be written as versioned one-off Node migration scripts (`server/src/migrations/`) tested against a local copy of data before running against production.

### 8.3 Environment Separation
- **Development / Test:** Local MongoDB or a dedicated Atlas development database (`rupeeflow_dev` / `rupeeflow_test`). Test suites may wipe and re-seed test databases cleanly.
- **Production:** Separate MongoDB Atlas database (`rupeeflow_prod`) with its own `MONGO_URI`. Destructive reset/test-fixture scripts must explicitly check `NODE_ENV !== 'production'` and refuse to run in production.

---

## 9. Backup and Recovery

Practical, zero-cost-friendly considerations for a portfolio MERN project:
- **Backup Approach:**
  - **Local / Self-Managed Exports:** Use `mongodump --uri="$MONGO_URI" --out=./backups/YYYY-MM-DD` (stored outside the git repository) before major schema updates or demos.
  - **MongoDB Atlas (`M0` Free Tier):** Note that Atlas `M0` free clusters do not include automated continuous cloud backups like paid `M10+` tiers; periodic manual `mongodump` exports provide a reliable free backup safety net.
- **Frequency:** Before any schema change/seed update, and weekly (or after major demo data setup) in active use.
- **Recovery Process:** Restore cleanly via `mongorestore --uri="$MONGO_URI" --drop ./backups/YYYY-MM-DD` into a local verification database first to validate document counts and indexes before restoring production.
- **Protection of Backup Files:** Backup archives contain user emails and personal financial records—never commit backup files to Git, encrypt archives if stored off-machine, and restrict filesystem access.

---

## 10. MVP and Future Scope

| Scope Tier | Collections Included | Notes |
| :--- | :--- | :--- |
| **Core MVP** | `users`, `categories` (14 seeded defaults), `transactions` (unified income + expense, integer `amountPaise`, optional `paymentMethod`) | Directly supports Auth, Dashboard KPIs + 2 charts, unified `/transactions` CRUD + search/filter/sort/pagination, and `/settings`. |
| **Post-Core-MVP (Implemented)** | • **Razorpay Test Mode (`payments` + `users.isPro` / `proUpgradedAt` / `proExpiresAt`):** `payments` (`userId`, `razorpayOrderId`, `razorpayPaymentId`, `razorpaySignature` (`select: false`), `amount`, `currency`, `receipt`, `status`) | Supports renewable 30-day ₹199 RupeeFlow Pro subscription with HMAC-SHA256 verification. |
| **Phase 2 (Deferred)** | • **Phase 2 Budgets:** `budgets` (`userId`, `categoryId`, limitPaise, month, year)<br>• **Phase 2 Custom Categories:** Uses existing `categories.userId` field (no new collection needed) | Excluded from current codebase; no recurring subscription billing collections exist. |

---

## 11. Assumptions and Verified Decisions

All prior database ambiguities from `ARCHITECTURE.md` have been resolved by stakeholder approval:
1. **Product & Folder Naming:** Product is **RupeeFlow**; workspace folder remains `Expense Tracker`.
2. **Monetary Format:** `amountPaise` stored as positive integer paise (`100 paise = ₹1`).
3. **Payment Method:** Optional `paymentMethod` (`'Cash'` | `'Digital / UPI'`) on `transactions`.
4. **Categories:** Seeded `categories` collection with the **14 `PRD.md` default categories**; custom categories deferred to Phase 2.
5. **Auth Model:** `users` stores `name`, `email`, `passwordHash`, `isPro`, and `proUpgradedAt` (no Google OAuth or Guest accounts).
6. **Unified Ledger:** Single `transactions` collection and unified `/transactions` UI (no separate `/income` or `/expenses` pages/collections).
7. **Post-Core-MVP Razorpay Test Mode:** Added `payments` collection and `users.isPro` / `users.proUpgradedAt` for the one-time ₹199 Test Mode upgrade; recurring subscriptions and `budgets` remain excluded.
8. **Soft Assumption (Ready for Implementation):** Maximum transaction safety cap set at `100000000000` paise (`₹100 Crore`) and `note` capped at `500` characters to guard against oversized payloads; adjustable if needed in `API.md`.
