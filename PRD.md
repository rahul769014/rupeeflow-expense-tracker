# Product Requirements Document (PRD)

**Document Status:** Approved (MVP Scope Locked; Branding/Visual Design Deferred to Design Stage)  
**Working Project Name:** Expense Tracker *(Temporary Working Name Only)*  
**Version:** 1.1  
**Last Updated:** December 8, 2026  

---

## 1. Project Introduction

### 1.1 Working Project Name
**Expense Tracker**

> [!IMPORTANT]
> - **Expense Tracker** is strictly a temporary working name used for planning and documentation.
> - It is **not** the final brand name.
> - A unique and professional brand name, logo, visual identity, and final UI direction will be decided in a later stage.
> - No branding, logo, or visual design decisions are finalized in this document.

### 1.2 Project Type
Full-stack Personal Expense Tracker Web Application (MERN Stack).

### 1.3 Main Objective
The objective of this project is to build a professional, responsive, and user-friendly full-stack Expense Tracker website using the MERN stack. The website will help individuals manage their personal finances by allowing them to record income and expenses, organize financial transactions, monitor spending habits, and understand their financial position through clear summaries and visual reports.

Additionally, this project serves as a practical portfolio piece to demonstrate real-world full-stack engineering skills for entry-level MERN Stack Developer opportunities. Rather than functioning as a minimal CRUD demonstration, the application is designed around practical real-world concepts including backend-enforced authorization, server-side validation, structured global state management, predictable error and loading states, automated testing, and a realistic third-party payment gateway integration in Test Mode.

---

## 2. Planned Technology Stack

The following technology stack is approved for this project. No technology should be replaced without documented technical justification and explicit stakeholder approval.

| Layer | Planned Technology | Purpose and Role |
| :--- | :--- | :--- |
| **Frontend Library** | React.js | Building modular, interactive, and responsive user interface components. |
| **Routing** | React Router (`createBrowserRouter`) | Client-side routing, nested layouts, protected route guards, and structured navigation. |
| **State Management** | Redux Toolkit | Managing global application state (authentication session, transactions, categories, filters, UI loading/error status). |
| **Backend Runtime** | Node.js | Server-side JavaScript runtime environment. |
| **Backend Framework** | Express.js | REST API development, middleware pipeline, validation, and authentication/authorization enforcement. |
| **Database** | MongoDB | Persistent storage for user accounts, financial transactions, categories, and approved auxiliary records. |
| **Payment Gateway** | Razorpay (Test Mode) | Payment gateway integration strictly for learning and integration testing purposes (no real-money transactions; no assumed paid subscription model). |
| **UI/UX Design Reference** | Google Stitch | Existing user-created design file to be provided during the design and implementation stages. Visual design will not be invented or finalized here. |
| **Development Environment** | Google Anti-Gravity IDE | AI-assisted task planning, implementation, and development workflow management. |
| **Testing** | TestSprite | AI-assisted testing of core flows and endpoints (additional unit/integration tools may be recommended during the testing stage). |

---

## 3. Problem Statement

### 3.1 Challenges with Manual and Unorganized Finance Tracking
Many individuals track their personal finances using ad-hoc methods such as paper notebooks, mental estimates, scattered notes apps, or unstructured spreadsheets. These methods create recurring problems:

- **Lack of Consistency and Accessibility:** Paper notes and local files are easy to forget, lose, or leave unupdated when spending happens on the go.
- **Poor Visibility into Spending Patterns:** Raw lists of transactions do not easily answer where money is going each month or which spending categories consume the most income.
- **Manual Calculation Errors:** Computing total income, total expenses, and remaining balance manually leads to miscalculations and outdated numbers.
- **Difficulty Reviewing History:** Finding a past expense by date, category, or keyword in unorganized notes is slow and frustrating.
- **No Structured Separation:** Mixing income and expenses without clear categorization makes monthly or yearly comparisons difficult.

### 3.2 How This Website Solves the Problem
The Expense Tracker website provides a single, organized, and secure web platform where users can:

1. **Record Financial Transactions Quickly:** Log income and expense entries with amount, category, date, and optional description.
2. **Understand Where Money Goes:** View category-wise summaries and clear charts that highlight top spending areas.
3. **Track Income and Expenses Separately and Together:** Maintain distinct income and expense records while viewing a unified transaction timeline.
4. **Organize Financial Records:** Group entries under structured default and custom categories.
5. **Monitor Spending Habits:** Compare income versus expenses across monthly or custom timeframes.
6. **Review Financial History Effortlessly:** Search, filter by category/type/date, and sort historical records.
7. **Understand Financial Position at a Glance:** Access an up-to-date Dashboard displaying total income, total expenses, available balance, and recent activity.

### 3.3 Value Proposition
Unlike complex enterprise accounting software or disconnected spreadsheets, this website offers **clarity, speed, and control over personal finances** in a clean, mobile-friendly web interface—helping everyday users make informed financial decisions without accounting expertise.

---

## 4. Target Users

This application is designed strictly for **individual personal finance management**. Business accounting features (such as multi-user organizations, invoicing, payroll, or tax compliance) are excluded unless explicitly justified and approved later.

### 4.1 Primary User Segments

| User Segment | Who They Are | Key Problems They Face | Features That Help Most | Why They Would Choose This Website |
| :--- | :--- | :--- | :--- | :--- |
| **Students** | College or university students managing allowances, part-time earnings, and daily living costs. | Limited monthly funds; money runs out unexpectedly due to small unmonitored daily expenses. | Fast expense entry, available balance indicator, category breakdown (e.g., Food, Transport, Study), mobile responsiveness. | Simple to use on phone or laptop without confusing financial jargon. |
| **Working Professionals** | Salaried employees or freelancers managing monthly paychecks, recurring bills, and discretionary spending. | Difficulty tracking how much of monthly salary is saved versus spent across lifestyle categories. | Income vs. expense comparison, monthly summaries, search and date filters, transaction editing. | Provides clear monthly visibility and organized history in one secure account. |
| **Everyday Individuals** | Anyone looking to build better personal budgeting and saving habits. | Relying on memory or bank SMS alerts that lack context and categorization. | Custom categories, descriptions on expenses, visual spending charts, clean dashboard. | Replaces scattered notes with a structured, private, easy-to-review personal ledger. |

---

## 5. Core Features and Functional Requirements

Each feature area below distinguishes between **Approved/Core MVP Requirements** and **Proposed / Future Features** requiring evaluation or approval.

### A. User Authentication
**Priority:** MVP (Mandatory)  
**Status:** Core Requirement

**Functional Requirements:**
- **User Registration:** Users can create a personal account using required details (e.g., full name, email address, and password). Duplicate email registrations must be rejected with a clear message.
- **User Login:** Registered users can sign in using their email and password.
- **User Logout:** Users can explicitly log out, clearing the HTTP-only authentication cookie on the server and resetting Redux authentication state on the client.
- **Session & Cookie Security (Approved):** Authentication uses JWT stored in HTTP-only cookies with secure cookie attributes (`HttpOnly`, `SameSite`, and `Secure` in production) and appropriate CSRF protection on state-changing endpoints.
- **Secure Password Handling:** Passwords must never be stored or logged in plain text; they must be securely hashed on the backend before storage.
- **Protected Pages:** Unauthenticated users attempting to access protected routes (Dashboard, Income, Expenses, Transactions, Settings) must be redirected to the Login page.
- **Individual User Accounts:** Each registered user operates within an isolated account space containing only their own financial data.

**Expected Authentication Behavior:**
- On successful registration or login, the user receives a valid session/token and is directed to the Dashboard.
- Invalid credentials return a generic, non-revealing error message (e.g., *"Invalid email or password"*) so account existence is not leaked.
- When a session expires or is missing/invalid during an API request, the backend returns an unauthorized status (`401`), and the frontend clears stale state and prompts the user to log in again.

---

### B. Dashboard
**Priority:** MVP (Mandatory)  
**Status:** Core Requirement

**Purpose:** Provide an immediate overview of the user's financial status upon login.

**Required Elements:**
- **Total Income:** Sum of all recorded income amounts for the user (and/or filtered period, clearly labeled).
- **Total Expenses:** Sum of all recorded expense amounts for the user (and/or filtered period, clearly labeled).
- **Available Balance:** Net remaining amount calculated from recorded income and expenses.
- **Recent Transactions:** A concise list of the most recent income and expense entries (e.g., latest 5–10 records) sorted by transaction date descending.
- **Monthly Financial Summary:** Summary metrics for the current calendar month (current month income, current month expenses, and current month net balance/savings).
- **Visual Summaries / Charts:** Clean, informative charts (e.g., category-wise expense breakdown and monthly income vs. expense comparison).

**Calculation Logic:**
- `Total Income = Sum of amount for all user transactions where type == "income"`
- `Total Expenses = Sum of amount for all user transactions where type == "expense"`
- `Available Balance = Total Income - Total Expenses`
- `Monthly Income = Sum of income transactions where transactionDate falls within the selected/current calendar month`
- `Monthly Expenses = Sum of expense transactions where transactionDate falls within the selected/current calendar month`
- `Monthly Net Balance = Monthly Income - Monthly Expenses`

*Note: All monetary calculations must avoid floating-point display inaccuracies (e.g., consistent rounding/currency formatting or integer/decimal precision handling documented in ARCHITECTURE.md and DATABASE.md).*

---

### C. Income Management
**Priority:** MVP (Mandatory)  
**Status:** Core Requirement

**Functional Requirements:**
- **Add Income:** Users can record an income entry with amount (positive number), category (e.g., Salary, Freelance, Allowance, Gift, Other), date, and optional title/description.
- **Edit Income Records:** Users can update any field of an existing income record they own.
- **Delete Income Records:** Users can delete an income record they own (with a confirmation step to prevent accidental deletion).
- **View Income History:** Users can view a list of their recorded income entries with totals and category labels.
- **Organize by Category:** Filter or group income entries by income category.

---

### D. Expense Management
**Priority:** MVP (Mandatory)  
**Status:** Core Requirement

**Functional Requirements:**
- **Add Expense:** Users can record an expense entry with amount (positive number), category (e.g., Food, Rent, Transport, Utilities, Shopping, Entertainment, Health, Education, Other), date, and optional description/notes.
- **Edit Expense Records:** Users can modify an existing expense record they own.
- **Delete Expense Records:** Users can delete an expense record they own (with confirmation).
- **View Expense History:** Users can browse their recorded expenses chronologically.
- **Assign Categories & Descriptions:** Every expense must belong to a category; descriptions allow users to capture meaningful context (e.g., *"Grocery run at local market"*).

---

### E. Transaction Management
**Priority:** MVP (Mandatory)  
**Status:** Core Requirement

**Functional Requirements:**
- **Complete Transaction History:** Unified view displaying both income and expense records in one place.
- **Clear Type Identification:** Visual and textual distinction between income (inflow) and expense (outflow) transactions.
- **Search Functionality:** Search transactions by keyword matching title/description (or category name).
- **Category & Type Filtering:** Filter by transaction type (`All`, `Income`, `Expense`) and by specific category.
- **Date Filtering:** Filter transactions by date range (Start Date – End Date) or quick presets (e.g., This Month, Last Month).
- **Sorting:** Sort records by date (newest/oldest) and amount (highest/lowest).
- **Transaction Details:** View full details of any transaction (type, amount, category, date, description, created/updated timestamps) and trigger edit/delete actions.
- **Pagination (Recommended for MVP):** Server-side pagination (or structured paging) on transaction lists to maintain performance as transaction counts grow.

---

### F. Categories
**Priority:** MVP for Default Categories; Phase 2 for User-Defined Custom Categories  
**Status:** Default Categories = Approved MVP Requirement; User-Defined Custom Categories = Deferred to Phase 2

**How Categories Help:**
Categories bring structure to raw financial entries. Instead of seeing 50 unlabeled transactions, users can immediately see how much was spent on *Food* versus *Transport*, filter transactions cleanly, and generate accurate spending reports.

**Approved Approach:**
- **Default System Categories (MVP):** Provide sensible, ready-to-use categories on registration/startup so new users can record transactions immediately without setup friction:
  - *Income Defaults:* Salary, Freelance, Investment, Gift, Other
  - *Expense Defaults:* Food & Dining, Transportation, Housing/Rent, Utilities, Shopping, Healthcare, Education, Entertainment, Other
- **User-Defined Categories (Phase 2 — Future Improvement):** In a post-MVP release, allow users to create, rename, or delete their own custom income/expense categories while preventing silent data corruption on linked transactions (either block deletion with a clear warning or require reassignment to *"Other"*).

---

### G. Financial Reports and Analytics
**Priority:** Dashboard Charts Only in MVP; Dedicated Reports Page & Advanced Analytics in Phase 2  
**Status:** Approved Scope

**Evaluation of Visualizations:**
- **Included in MVP (Dashboard Charts Only — No Separate Reports Page Initially):**
  1. **Category-Wise Expense Breakdown (Donut/Pie Chart or Horizontal Bar Chart):** Immediately answers *"Where is my money going?"*
  2. **Monthly Income vs. Expense Comparison (Bar Chart):** Shows whether the user earned more than they spent over recent months (e.g., last 6 months).
- **Postponed to Phase 2 (Future Improvements):**
  1. **Dedicated Reports & Analytics Page (`/reports`)** with multi-year trend comparisons and forecasting.
  2. **Daily Spending Heatmaps / Granular Rolling Averages:** Adds UI and calculation complexity without essential MVP value.
  3. **Exportable PDF/CSV Financial Statements:** Valuable enhancement, but not strictly required for the first working version.

---

### H. Budget Management
**Priority:** Future Improvement (Phase 2)  
**Status:** Approved for Phase 2 (Deferred from MVP)

**Evaluation:**
- Allowing users to set overall monthly budgets, category-wise budgets, track progress bars against limits, and see budget warnings (e.g., 80% used / 100% exceeded) is a strong personal finance feature.
- **Approved Decision:** Budget Management is placed in **Phase 2 (Future Improvements)** so the MVP stays focused on reliable authentication, core transaction tracking, and Dashboard reporting.

---

### I. Additional Features (Evaluated Recommendations)
Only features that genuinely improve an entry-level portfolio Expense Tracker without adding unnecessary complexity are listed below:

| Proposed Feature | Purpose | Priority | Implementation Value |
| :--- | :--- | :--- | :--- |
| **Razorpay Test Mode Integration (Test Checkout Demo Page)** | Demonstrates real-world third-party payment gateway integration (server-side order creation, signature verification, status tracking) using the user's Test Mode account. | Post-Core-MVP Module (Approved Option C) | High portfolio value for MERN roles, implemented after the core MVP as a separate, optional Test Checkout Demo page (see Section 10). |
| **Profile & Default Currency Formatting (INR ₹)** | Allows users to update their name/password and displays consistent **INR (`₹`)** currency formatting across the app. | MVP (Basic Profile & INR ₹) / Phase 2 (Multi-currency) | High usability; keeps user account management complete. |
| **CSV Export of Filtered Transactions** | Lets users download their transaction history for backup or external review. | Future Improvement | Practical utility with moderate implementation effort. |
| **Recurring Transactions (e.g., Monthly Rent/Salary)** | Reduces repetitive manual entry for fixed monthly items. | Future Improvement | Good convenience feature once core CRUD is stable. |

*Explicitly Excluded:* AI financial advisors, automated bank account scraping/Open Banking APIs, cryptocurrency tracking, and receipt OCR scanning—these introduce high complexity, external compliance/API risks, and distract from core MERN reliability.

---

## 6. User Journeys

### 6.1 Primary End-to-End User Journey

1. **New User Visits the Website:** The user lands on the public Landing Page, understands what the Expense Tracker does, and clicks **Get Started** or **Register**.
2. **User Creates an Account:** On the Registration page, the user enters their name, email, and password, passes validation, and submits the form. The backend hashes the password, creates the account, and authenticates the user (or redirects to Login per auth flow).
3. **User Logs In:** On the Login page (or immediately after registration), the user submits valid credentials and receives an authenticated session.
4. **User Reaches the Dashboard:** The user lands on the Dashboard. Initially, totals show zero and an encouraging empty state guides them to add their first income or expense.
5. **User Adds Income:** The user navigates to Income Management (or uses an Add Income action), enters an amount (e.g., Salary), selects a category and date, and saves. Totals and Available Balance update immediately.
6. **User Records Expenses:** The user adds several expense entries (e.g., Rent, Groceries, Transport) with categories and short descriptions. Available Balance decreases accurately and dashboard charts reflect the spending distribution.
7. **User Manages Transaction Records:** The user visits Transaction History, inspects an entry, edits an incorrect amount or category, and verifies the dashboard metrics recalculate automatically.
8. **User Views Financial Summaries:** The user opens Reports/Dashboard summaries to compare total income vs. total expenses for the month and inspect category-wise expense breakdowns.
9. **User Searches and Filters Transactions:** On the Transaction History page, the user searches by keyword (e.g., *"Groceries"*), filters by expense category and a date range, and sorts by amount or date.
10. **User Logs Out:** The user clicks **Logout**, clearing authentication state and redirecting safely to the public Landing or Login page. Subsequent attempts to open protected routes require logging in again.

### 6.2 Alternative and Edge-Case Journeys

- **Invalid Login Details:** User submits an incorrect email or password → Backend returns `401 Unauthorized` → UI displays a clear inline error message without clearing helpful context or crashing, and does not reveal whether the email exists.
- **Empty Transaction History:** A newly registered user (or a user applying filters with no matches) sees an informative empty state (*"No transactions found"* with a quick action to *"Add Transaction"* or *"Clear Filters"*) rather than a blank screen or broken chart.
- **Editing an Existing Transaction:** User opens edit mode on a transaction → Form pre-fills existing values → User modifies amount/category/date and saves → UI updates the list and recalculates Dashboard totals cleanly.
- **Deleting a Transaction:** User clicks Delete → A confirmation prompt asks the user to confirm → Upon confirmation, backend verifies ownership and deletes the record → UI removes the item, shows a success confirmation, and recalculates totals.
- **Session Expiration:** User's token/session expires while viewing the app → Next protected API call returns `401` → App clears local auth state via Redux Toolkit, notifies the user (*"Your session has expired. Please log in again."*), and redirects to the Login page.

---

## 7. Pages and Screens

Visual styling, colors, typography, and exact layouts are intentionally excluded here and will be governed by `DESIGN.md` and the Google Stitch design reference.

| Page / Screen | Purpose | Main Content | Important Actions | MVP Required? |
| :--- | :--- | :--- | :--- | :--- |
| **Landing Page** (`/`) | Introduce the application to visitors and direct them to sign up or log in. | Value proposition summary, key feature highlights, navigation links to Login/Register. | Navigate to Register; navigate to Login; (if already logged in, redirect or link to Dashboard). | **Yes (MVP)** |
| **Registration Page** (`/register`) | Allow new users to create a personal account. | Registration form (Name, Email, Password, Confirm Password), validation feedback, link to Login. | Submit registration; switch to Login page. | **Yes (MVP)** |
| **Login Page** (`/login`) | Authenticate existing users. | Login form (Email, Password), error feedback, link to Register. | Submit login credentials; switch to Register page. | **Yes (MVP)** |
| **Dashboard** (`/dashboard`) | Central financial overview after login. | KPI cards (Total Income, Total Expenses, Available Balance, Monthly Summary), Recent Transactions list, summary charts. | Quick add income/expense; view recent items; navigate to detailed pages. | **Yes (MVP)** |
| **Income Management** (`/income`) | Dedicated workspace to record and review income entries. | Income summary, Add/Edit income form or modal, list of income transactions, category filter. | Add income; edit income; delete income; filter by income category. | **Yes (MVP)** |
| **Expense Management** (`/expenses`) | Dedicated workspace to record and review expense entries. | Expense summary, Add/Edit expense form or modal, list of expense transactions, category filter. | Add expense; edit expense; delete expense; filter by expense category. | **Yes (MVP)** |
| **Transaction History** (`/transactions`) | Unified ledger of all income and expense activity with full search/filter controls. | Search bar, filter controls (type, category, date range), sort controls, paginated transaction table/list, detail view. | Search; filter; sort; inspect details; edit or delete any owned transaction. | **Yes (MVP)** |
| **Reports & Analytics** (`/reports`) | Deeper visual breakdown of spending habits and multi-period trends. | Monthly/yearly selectors, extended comparison charts, period totals. | Switch timeframe; inspect extended category totals. | **No (Phase 2)** *(MVP uses Dashboard charts only)* |
| **Budget Management** (`/budgets`) | Set and monitor monthly and category spending limits. | Monthly overall budget, category budget cards, progress indicators, over-budget warnings. | Create/edit/delete budget targets; monitor remaining allowance. | **No (Phase 2)** |
| **Profile / Account Settings** (`/settings` or `/profile`) | Manage user account details and security actions. | User profile info (Name, Email), password update form, default currency display (INR `₹`). | Update profile details; change password; logout. | **Yes (MVP)** *(Custom category manager added in Phase 2)* |
| **Test Checkout Demo** (`/test-checkout`) | Demonstrate Razorpay Test Mode order creation and payment verification. | Test Mode disclaimer, sample test payment amount(s) in INR (`₹`), checkout trigger, verification status receipt. | Create Test Mode order; complete Razorpay Test Checkout; view verified payment status. | **Post-Core-MVP** *(Implemented after core MVP)* |

---

## 8. Roles and Permissions

### 8.1 Defined Roles
- **Registered User (Standard User):** The sole primary role in the application. Every registered individual has full control over their own personal financial workspace.
- *Note:* Administrative, moderator, or multi-tenant organization roles are intentionally excluded because this is a personal finance application and admin dashboards are unnecessary for the product goal.

### 8.2 Access Control and Authorization Rules

| Resource / Action | Unauthenticated Visitor | Authenticated User (Own Data) | Authenticated User (Another User's Data) |
| :--- | :--- | :--- | :--- |
| Public Landing, Login, Register pages | Allowed | Allowed (or redirected to Dashboard) | N/A |
| View Dashboard & Financial Summaries | Denied (`401`) | Allowed | Denied (`403` / Never queried) |
| Create Income / Expense / Category | Denied (`401`) | Allowed | Denied |
| View Transaction / Category / Budget | Denied (`401`) | Allowed | Denied (`403` / `404`) |
| Edit / Delete Transaction / Category | Denied (`401`) | Allowed | Denied (`403` / `404`) |
| View / Update Profile Settings | Denied (`401`) | Allowed | Denied (`403`) |
| Initiate / Verify Razorpay Test Payment | Denied (`401`) | Allowed | Denied (`403`) |

### 8.3 Security Enforcement Principles
- **Backend-Enforced Ownership:** Every protected API endpoint must extract the authenticated user ID from the verified server-side session/token—never trusting a `userId` sent in the request body or URL parameters alone.
- **Database Query Scoping:** All read, update, and delete operations must scope queries by both the resource ID and the authenticated user's ID so users can never view, modify, or infer another user's records.
- **Defense in Depth:** Frontend route guards improve UX by redirecting unauthenticated users, while backend authentication and ownership middleware serve as the actual security boundary.

---

## 9. Data Requirements

> [!NOTE]
> This section identifies **what data** the application must store and why. Detailed MongoDB collections, field types, relationships, indexes, and schema validation rules will be defined separately in `DATABASE.md`.

### 9.1 Core Data Entities

1. **User Information**
   - **Required Information:** Unique identifier, display name, unique email address, securely hashed password, account creation/update timestamps.
   - **Why Needed:** Enables personal account registration, authentication, profile display, and strict data ownership isolation.
   - **Relationship:** Root entity; owns all transactions, custom categories, and optional budget/test-payment records.

2. **Income Records & Expense Records (Transactions)**
   - **Required Information:** Reference to owning user, transaction type (`income` or `expense`), monetary amount, category reference/name, transaction date, optional title/description, timestamps.
   - **Why Needed:** Core financial ledger powering history lists, search/filtering, Dashboard KPIs, and visual reports.
   - **Relationship:** Belongs strictly to one User and references a Category.

3. **Transaction Categories**
   - **Required Information:** Category name, applicable type (`income` or `expense`), ownership indicator (system default vs. user-created), optional user reference for custom categories.
   - **Why Needed:** Organizes transactions consistently and powers category-level filtering and spending breakdowns.
   - **Relationship:** Default categories are available to all users; custom categories belong to a specific User.

4. **Budget Information *(If Approved / Phase 2)***
   - **Required Information:** Reference to owning user, budget scope (overall monthly or category-specific), target limit amount, target month/year, timestamps.
   - **Why Needed:** Enables comparison between planned spending limits and actual recorded expenses.
   - **Relationship:** Belongs to one User and optionally links to an expense Category.

5. **Payment Testing Records *(If Razorpay Use Case Approved)***
   - **Required Information:** Reference to owning user, Razorpay order ID, payment ID (once completed), signature verification status, test amount, currency, status (`created`, `paid`, `failed`), timestamps.
   - **Why Needed:** Tracks Test Mode payment lifecycle, verifies authenticity server-side, and prevents duplicate payment processing.
   - **Relationship:** Belongs strictly to one User.

---

## 10. External Integrations

### 10.1 Razorpay Payment Gateway (Test Mode)

> [!IMPORTANT]
> - Razorpay will be integrated **strictly in Test Mode** using test API credentials for learning and portfolio demonstration.
> - **No real-money transactions** will ever be processed.
> - Do **not** lock core expense tracking behind a paywall or assume a paid SaaS subscription business model.
> - Basic expense-tracking functionality must work completely independently of Razorpay.
> - **Approved Use Case (Option C):** Razorpay will be implemented **after the core MVP is complete**, as a separate **Test Checkout Demo** page operating strictly in Test Mode.

#### Required Integration Architecture (When Approved)
1. **Server-Side Order Creation:**
   - The frontend requests an order from a protected backend endpoint.
   - The backend uses Razorpay's official server SDK with `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` (stored in environment variables) to create an order and saves a pending payment record in MongoDB.
2. **Checkout Execution (Frontend):**
   - Frontend receives only the public `key_id` and `order_id` to launch the Razorpay Test Mode Checkout interface.
   - **Secret keys (`RAZORPAY_KEY_SECRET`, webhook secrets) must never appear in frontend code or repository commits.**
3. **Server-Side Payment Verification:**
   - Upon checkout completion, the frontend sends `razorpay_order_id`, `razorpay_payment_id`, and `razorpay_signature` to a backend verification endpoint.
   - The backend computes and compares the HMAC-SHA256 signature using `RAZORPAY_KEY_SECRET` before marking any payment record as successful.
4. **Webhook Verification *(Recommended if asynchronous confirmation is enabled)*:**
   - A dedicated webhook endpoint verifies Razorpay's `X-Razorpay-Signature` header using a server-side webhook secret to handle delayed/dropped client callbacks reliably.
5. **Success and Failure Handling:**
   - Clear UI feedback for checkout cancellation, payment failure, or verified success.
6. **Duplicate Payment Prevention (Idempotency):**
   - Before marking a payment as completed or applying any side effect, the backend must verify that the `razorpay_order_id` / `razorpay_payment_id` has not already been processed as `paid`, preventing double processing from retries or simultaneous client + webhook callbacks.

---

## 11. Non-Functional Requirements

### 11.1 Security
- Passwords hashed using a strong one-way adaptive hashing algorithm (e.g., bcrypt).
- Authentication implemented with JWT stored in HTTP-only cookies using secure cookie configuration (`HttpOnly`, `SameSite`, and `Secure` in production) alongside appropriate CSRF protection for state-changing requests.
- Strict backend authorization checking resource ownership on every read/write/delete endpoint.
- Server-side input validation and sanitization on all API payloads (reject negative/zero amounts, malformed dates, invalid types, and oversized strings).
- Secrets (`MONGO_URI`, `JWT_SECRET`, `RAZORPAY_KEY_SECRET`) stored exclusively in `.env` files excluded from version control.
- Protection of personal financial records against unauthorized exposure or cross-user access.

### 11.2 Performance
- Paginated transaction queries so large histories do not overload API responses or browser memory.
- Aggregated dashboard totals and chart summaries calculated efficiently via backend database queries rather than fetching all raw records to compute in the browser when data grows.
- Avoid redundant API calls by leveraging Redux Toolkit state caching and targeted invalidation/refetching.

### 11.3 Responsiveness
- Full usability across **Desktop** (1280px+), **Tablet** (768px–1024px), and **Mobile** (320px–767px) viewports.
- Forms, navigation, tables/lists, and charts must adapt cleanly without horizontal page overflow or clipped controls.

### 11.4 Usability
- Intuitive navigation between Dashboard, Income, Expenses, Transactions, and Account Settings.
- Fast transaction entry with minimal required fields and helpful defaults (e.g., today's date pre-selected).
- Clear, human-readable monetary formatting, date formatting, and plain-language error messages.

### 11.5 Maintainability
- Modular folder structure separating routes, controllers, services/helpers, models, and middleware on the backend, and pages, reusable components, Redux slices, and API services on the frontend.
- Reusable UI components (e.g., transaction form, confirmation dialog, status banners, empty states) to avoid duplicated logic.

### 11.6 Reliability
- Accurate arithmetic for totals, balances, and monthly/category aggregations.
- Consistent state synchronization: adding, editing, or deleting a transaction reliably updates lists and Dashboard summaries.
- Graceful error handling across network failures, invalid inputs, and unexpected server errors without crashing the UI.

### 11.7 Accessibility
- Readable font sizes and sufficient color contrast across text, buttons, and income/expense indicators (do not rely solely on color to distinguish income vs. expense; pair with labels/signs/icons).
- Proper `<label>` associations on all form inputs, semantic HTML landmarks, and descriptive button text/ARIA labels.
- Full keyboard navigation support (Tab order, Enter to submit forms, Escape to close modals).

---

## 12. Loading, Empty, Success, and Error States

Every asynchronous interaction and boundary condition must communicate clearly with the user:

| Scenario | Expected System Behavior & User Feedback |
| :--- | :--- |
| **Dashboard Data Is Loading** | Display skeleton placeholders or loading spinners in KPI cards, charts, and recent transactions area; prevent premature "0" flashes that look like empty data. |
| **No Transactions Exist (Empty State)** | Display a friendly message explaining no records exist yet (or no records match current filters) alongside a clear primary action button (e.g., *"Add Your First Transaction"* or *"Reset Filters"*). |
| **User Enters Invalid Information** | Highlight invalid fields inline with specific guidance (e.g., *"Amount must be greater than 0"*, *"Please enter a valid email address"*) and disable/prevent invalid submission. |
| **Transaction Is Saved Successfully** | Show a brief non-intrusive success notification (toast/banner), close the form/modal (if applicable), and update the visible list and totals immediately. |
| **Transaction Deletion Fails** | Keep the transaction visible in the list (or restore it cleanly), show a clear error alert explaining deletion failed, and allow retrying. |
| **Database Connection Is Unavailable** | Backend returns a clean `500` / `503` JSON error without leaking stack traces or credentials; frontend displays a friendly *"Service temporarily unavailable. Please try again shortly."* message with a retry option. |
| **API Request Fails (Network/Server Error)** | Stop loading indicators, preserve user-entered form data so work is not lost, and display an actionable error message with a retry option. |
| **User Session Expires** | Backend responds with `401 Unauthorized`; frontend clears Redux auth state, shows a clear notice (*"Session expired. Please sign in again."*), and redirects to the Login page. |
| **Razorpay Test Payment Succeeds or Fails** | **Success:** Verify signature on backend, record test transaction status, and show a clear confirmation receipt noting *Test Mode*. **Failure/Cancelled:** Do not falsely mark as paid; inform the user why the test payment did not complete and offer to retry. |

---

## 13. MVP Scope

To ensure a complete, reliable, and portfolio-ready product rather than an unfinished feature-heavy prototype, scope is divided strictly into three tiers:

### A. MVP — First Working Version
1. **Authentication & Security:** User registration, login, logout, password hashing, JWT in HTTP-only cookies with secure cookie flags and CSRF protection, protected routes, and strict backend user-ownership enforcement.
2. **Dashboard:** Total Income, Total Expenses, Available Balance (in INR `₹`), Current Month Summary, Recent Transactions (latest items), Category-wise Expense chart, and Monthly Income vs. Expense chart (Dashboard charts only—no separate Reports page in MVP).
3. **Income Management:** Add, edit, delete, view, and categorize income entries.
4. **Expense Management:** Add, edit, delete, view, categorize, and add descriptions to expense entries.
5. **Unified Transaction History:** Combined income/expense list with keyword search, type filter, category filter, date-range filter, sorting, pagination, and detail/edit/delete actions.
6. **Default Categories:** Pre-populated default income and expense categories available to every user (user-defined custom categories deferred to Phase 2).
7. **Basic Profile / Account Settings:** View profile details, update basic profile/password, and logout.
8. **Core Polish & Reliability:** Responsive layout (desktop, tablet, mobile), loading/empty/success/error states, backend validation, and automated tests for critical flows.

### B. Post-MVP & Future Improvements (Phase 2)
1. **Razorpay Test Checkout Demo Page (Immediate Post-Core-MVP):** Separate Test Mode-only checkout demo page demonstrating server-side order creation, HMAC signature verification, and idempotency without affecting core expense tracking.
2. **Budget Management:** Monthly overall budgets, category-wise budgets, progress tracking, and overspending warnings.
3. **User-Defined Custom Categories:** Full CRUD for custom categories with safe transaction reassignment.
4. **Dedicated Reports & Analytics Page:** Multi-month/yearly comparative reports and trend insights.
5. **Data Export:** Export filtered transactions to CSV/PDF.
6. **Recurring Transactions:** Automated or reminder-based monthly entries (salary, rent, subscriptions).
7. **Multi-Currency Display Preferences:** Allow users to select preferred currency symbol/formatting beyond default INR (`₹`).

### C. Out of Scope
1. **Real-Money Payment Processing or Paid Subscriptions:** No live Razorpay keys, no paid tiers, no billing plans.
2. **Automated Bank Syncing / Open Banking APIs:** No linking live bank accounts or reading SMS/emails.
3. **AI Financial Coaching / Predictive ML Models:** Unnecessary complexity for core personal tracking.
4. **Business Accounting Features:** No multi-user teams, invoicing, GST/tax filing, payroll, or inventory.
5. **Admin Panel / Superuser Roles:** Not required for a personal single-user workspace model.
6. **Native Mobile Apps (iOS/Android):** Web responsiveness covers mobile usage.

---

## 14. Success Criteria

The project will be considered successful when every criterion below is met and verified:

| Success Criterion | How It Will Be Verified |
| :--- | :--- |
| **Secure Registration & Login** | Automated API/E2E tests and manual checks confirm users can register, log in, log out, passwords are stored hashed in MongoDB, and invalid logins return `401` safely. |
| **Full Income & Expense Management** | Users can create, read, update, and delete both income and expense records, with invalid inputs (e.g., negative amounts) rejected by both frontend and backend validation. |
| **Accurate Financial Calculations** | Automated and manual verification confirms `Total Income`, `Total Expenses`, `Available Balance`, and monthly/category totals match the exact sum of stored transactions after every add, edit, and delete. |
| **Strict Private Data Isolation** | Security/API tests confirm User A cannot read, edit, or delete User B's transactions or categories even when forging resource IDs directly against backend endpoints. |
| **Working Search, Filter, and Sort** | Functional tests confirm keyword search, category/type filtering, date-range filtering, and sorting return accurate subsets and handle empty matches gracefully. |
| **Reliable Dashboard & Visual Summaries** | Dashboard loads without errors, shows loading states during fetch, handles zero-transaction states cleanly, and charts match underlying transaction data. |
| **Responsive Across Devices** | Cross-viewport testing confirms all pages are usable without layout breakage on desktop, tablet, and mobile screen sizes. |
| **Razorpay Test Mode Verification *(if included)*** | Test Mode integration tests confirm server-side order creation, HMAC signature verification, rejection of tampered signatures, and idempotent handling of duplicate callbacks without exposing secret keys. |
| **Automated Test Coverage** | TestSprite and backend/frontend tests pass for core authentication, transaction CRUD, authorization isolation, and calculation scenarios. |
| **Successful Deployment** | Full-stack application builds cleanly, connects to hosted MongoDB, runs with production environment variables, and serves all core user journeys without console or server errors. |

---

## 15. Assumptions, Approved Decisions, and Future Decisions

### 15.1 Assumptions
1. **Single-User Personal Currency:** Each user tracks finances in **INR (`₹`)** for the MVP (multi-currency support deferred to Phase 2).
2. **No Email Verification / Password Reset Email in MVP:** To avoid external SMTP/email-provider setup complexity in v1, registration activates accounts directly; email verification and "Forgot Password" email links can be added later if desired.
3. **Google Stitch Design Availability:** A Google Stitch UI design file already exists and will be provided before `DESIGN.md` and frontend UI implementation begin.
4. **Razorpay Is Non-Blocking:** Core expense tracking functionality operates 100% independently of Razorpay.
5. **Test Mode Only:** Razorpay keys used during development and portfolio deployment will strictly remain Test Mode keys.

### 15.2 Approved Product Decisions (Locked for Initial MVP & Post-MVP Plan)
1. **Temporary Project Name:** `Expense Tracker` (final brand name, logo, and visual direction deferred to the design stage).
2. **Razorpay Integration:** **Option C** — Implement **after the core MVP** as a separate **Test Checkout Demo** page, strictly in **Test Mode**.
3. **Custom Categories:** Deferred to **Phase 2**; MVP uses **default categories only**.
4. **Reports:** **Dashboard charts only** for MVP (Category-wise Expense breakdown & Monthly Income vs. Expense comparison); no separate `/reports` page initially.
5. **Budget Management:** Deferred to **Phase 2**.
6. **Default Currency:** **INR (`₹`)**.
7. **Authentication Strategy:** **JWT stored in HTTP-only cookies**, with secure cookie configuration and appropriate CSRF protection.

### 15.3 Remaining Future Decisions (Deferred to Later Stages)
1. **Final Brand Name, Logo, and Visual Identity:** To be finalized alongside `DESIGN.md` and the Google Stitch design reference.
