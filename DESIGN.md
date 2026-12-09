# UI/UX Design Specification (`DESIGN.md`)

**Document Status:** Extracted & Analyzed from Provided Google Stitch Design Assets — Pending Stakeholder Review  
**Working Project Name (PRD):** Expense Tracker *(Design Asset Brand Name: **RupeeFlow**)*  
**Last Updated:** December 8, 2026  

---

## 1. Design Overview

The supplied Google Stitch design defines a light-mode personal finance web application titled **RupeeFlow**, built around a **"Compact Warm-Light"** visual aesthetic tailored for Indian Rupee (`₹`) currency tracking.

- **Aesthetic Direction:** Warm paper-ivory workspace canvas (`#FAF9F5`), pure white elevated cards (`#FFFFFF`), crisp `1px` warm-stone borders (`#E7E5DE`), and deep teal-cyan primary accents (`#0F766E`).
- **Styling Framework in Exports:** All exported HTML screens use **Tailwind CSS** (loaded via CDN in the Stitch prototypes with an inline `tailwind.config` theme object), **Google Fonts (`Plus Jakarta Sans`)**, and **Google Material Symbols Outlined** icons.
- **Core Layout Pattern:**
  - **Public / Auth Screens:** Full-height centered or split-screen layouts without the dashboard sidebar.
  - **Authenticated App Shell:** Persistent `256px` (`lg:w-64`) fixed left sidebar on desktop (`>=1024px`), sticky top header bar, and a fluid main content container (`max-w-7xl` or `max-w-5xl` on Upgrade to Pro) on the `#FAF9F5` canvas.
- **Preservation Note:** Every color, font token, spacing value, layout structure, and component behavior documented below reflects what was directly observed in the supplied Stitch design files. Where states, pages, or responsive patterns are absent from the exports, they are explicitly marked as **Unspecified** or **Missing**.

---

## 2. Design Reference Folder and Available Assets

### 2.1 Asset Location Observed
- **Workspace Root (`d:\Sigma web development course\Project\Expense Tracker\`):** Currently contains only `PRD.md`. No extracted Stitch design folder is stored inside the project workspace directory yet.
- **Provided Design Archive:** Uploaded as `stitch_personal_expense_tracker_saas_ui.zip` (`345,912` bytes), inspected read-only without modifying or deleting the original archive.

### 2.2 Complete Inventory of Inspected Files

| File Path inside Archive | Size | Type | Purpose / Content |
| :--- | :--- | :--- | :--- |
| `rupeeflow_expense_tracker_design_system.md` | 7,698 bytes | Markdown Spec | Design system documentation: color tokens, typography scale, spacing, shapes, motion, voice/content rules, and component references. |
| `landing_page/code.html` | 21,426 bytes | HTML + Tailwind | Public Landing Page with top nav, hero section, embedded static Dashboard preview, 3-column value propositions, and footer. |
| `login_sign_up/code.html` | 16,227 bytes | HTML + Tailwind + JS | Split-screen Login / Sign Up page with workspace photo panel, Google sign-in button, email/password form, password toggle, Guest Access option, and JS mode toggle. |
| `login_studio_workspace_image/screen.jpeg` | 148,723 bytes | JPEG Image | Sunlit minimalist wooden desk photo with laptop, teal notebook, pen, ceramic coffee mug, and potted plant (matches the left panel description in `login_sign_up/code.html`). |
| `main_dashboard/code.html` | 46,507 bytes | HTML + Tailwind + JS | Authenticated Dashboard with fixed sidebar, top header, greeting, 3 KPI cards, Monthly Cash Flow bar chart, Recent Transactions table (with search/category/date filters), and Latest Budgets column. |
| `transactions/code.html` | 48,514 bytes | HTML + Tailwind + JS | Full Transaction History ledger with mobile slide-out drawer, mobile bottom nav bar, guest banner, 3-card summary strip, search/category/method/date filters, Export CSV button + toast, interactive table, and JS filtering/row delete. |
| `add_edit_transaction_modal/code.html` | 17,162 bytes | HTML + Tailwind + JS | Centered `<dialog open>` overlay over a dimmed Dashboard shell for adding/editing a transaction with `Expense`/`Income` radio toggle, Title, Amount (`₹`), Category, Date, and Note. |
| `my_budgets/code.html` | 20,756 bytes | HTML + Tailwind | Monthly Category Budgets page with dashed "Create New Budget" interactive card and 5 category budget progress cards. |
| `upgrade_to_pro/code.html` | 17,687 bytes | HTML + Tailwind | SaaS pricing comparison page (`Free Plan ₹0/month` vs. `Pro Plan ₹199/month`) with a `Pay with Razorpay` primary CTA. |

### 2.3 Missing / Unresolved References Found in the Archive
- `rupeeflow_expense_tracker_design_system.md` references `@components/button.html`, `@components/card.html`, `@components/input-field.html`, `@components/modal.html`, and `@components/table.html` in a `components/` directory. **These files are not present in the archive**; instead, canonical components appear inline inside the screen HTML files tagged with `data-component-id` and `<!-- COMPONENT: ... -->` markers.
- No rendered `.png` screen mockups were included for the HTML screens (only `login_studio_workspace_image/screen.jpeg` was included).
- Internal `<a href>` links reference paths such as `../dashboard/MainDashboard.html`, `../login-signup/LoginSignUp.html`, `../budgets/MyBudgets.html`, and `../upgrade-pro/UpgradeToPro.html`, which correspond to the HTML screens inside the archive (`main_dashboard/code.html`, `login_sign_up/code.html`, etc.).

---

## 3. Design Principles

Observed directly from `rupeeflow_expense_tracker_design_system.md` and the exported HTML screens:

1. **Compact Warm-Light Clarity:** High-readability light mode using a warm ivory background (`#FAF9F5`) and crisp white surfaces (`#FFFFFF`) separated by `1px` warm-stone borders (`#E7E5DE`) rather than heavy drop shadows or glassmorphism.
2. **Strict Financial Directionality:** Emerald green (`#10B981` / `#047857` on `#ECFDF5`) is reserved strictly for income/inflows (`+₹`) and positive trends; coral red (`#EF4444` / `#B91C1C` on `#FEF2F2`) is reserved for expenses/outflows (`-₹`) and destructive hover states.
3. **Tabular Numerical Alignment:** All Indian Rupee (`₹`) amounts, percentages, dates in tables, and chart figures use `tabular-nums` so numbers align cleanly vertically.
4. **Scannable Category Coding:** Six pastel background + saturated text pairs visually separate transaction categories (`Food`, `Rent`, `Travel`, `Shopping`, `Bills`, `Salary`) at a glance.
5. **Functional Micro-Interactions:** Fast, subtle state transitions (`150ms ease-out` for hover/focus/toggle; `200ms cubic-bezier(0.2, 0, 0, 1)` for surface entry) with no decorative looping animations.

---

## 4. Color Palette

All color tokens below are extracted verbatim from `rupeeflow_expense_tracker_design_system.md` and the inline `tailwind.config` blocks in all 7 HTML files.

### 4.1 Surface, Text & Border Tokens

| Token Name | HEX Value | Usage Observed |
| :--- | :--- | :--- |
| `surface` | `#FAF9F5` | Main page canvas (`bg-surface`), table header background, hover row tint, modal footer background. |
| `surface-card` | `#FFFFFF` | Elevated cards, sidebar, top header bar, form inputs, secondary buttons, modal dialog body. |
| `surface-subtle` | `#F3F1EA` | Progress bar tracks, segmented control track, hover backgrounds on secondary/ghost buttons, disabled button fill, `"Recurring"` badge fill. |
| `on-surface` | `#1C1917` | Primary headings, body text, monetary KPI figures, dark overlay base (`bg-on-surface/50`). |
| `on-surface-variant` | `#57534E` | Subtitles, secondary labels, table column headers, dates, inactive sidebar nav items, input placeholders. |
| `outline` | `#D6D3CD` | Dashed border on `"Create New Budget"` card (`border-outline`), mock browser dots. |
| `outline-variant` | `#E7E5DE` | Standard `1px` card, sidebar, header, table, divider, and input borders (`border-outline-variant`). |

### 4.2 Brand & Interactive Tokens

| Token Name | HEX Value | Usage Observed |
| :--- | :--- | :--- |
| `primary` | `#0F766E` | Primary CTA buttons (`Get Started`, `Add Expense`, `Save Transaction`, `Pay with Razorpay`), brand logo tile, progress bar fills, text links, focus rings, Pro Plan border (`border-2 border-primary`). |
| `on-primary` | `#FFFFFF` | Text and icons on `primary` backgrounds. |
| `primary-hover` | `#115E59` | Hover state for `primary` buttons and hover text for primary links. |
| `primary-container` | `#CCFBF1` | Active sidebar navigation highlight, user avatar (`AM`) background, icon circle backgrounds, `"Recommended"` badge background. |
| `on-primary-container` | `#115E59` | Text/icons inside `primary-container`. |

### 4.3 Financial Directionality Tokens

| Token Name | HEX Value | Usage Observed |
| :--- | :--- | :--- |
| `income` | `#10B981` | Monthly Cash Flow chart Income bar series & legend swatch. |
| `income-container` | `#ECFDF5` | Income trend badge (`+12.4%`), active Income toggle fill, Total Inflow icon badge, CSV export feedback toast background. |
| `on-income-container` | `#047857` | `+₹` table amounts, `+₹73,500` inflow figure, income badge text, Free Plan check icons, CSV toast text. |
| `expense` | `#EF4444` | Monthly Cash Flow chart Expense bar series & legend swatch. |
| `expense-container` | `#FEF2F2` | Expense trend badge (`-4.2%`), active Expense toggle fill, Total Outflow icon badge, Logout/Delete hover background. |
| `on-expense-container` | `-₹` table amounts, `-₹23,800` outflow figure, expense badge text, Logout/Delete hover text (`#B91C1C`). |

### 4.4 Category Pill & Icon Badge Tokens

| Category | Background Token (`HEX`) | Text/Icon Token (`HEX`) |
| :--- | :--- | :--- |
| **Food** | `cat-food-bg` (`#FFF7ED`) | `cat-food-text` (`#C2410C`) |
| **Rent** | `cat-rent-bg` (`#F0FDFA`) | `cat-rent-text` (`#0F766E`) |
| **Travel** | `cat-travel-bg` (`#F0FDF4`) | `cat-travel-text` (`#15803D`) |
| **Shopping** | `cat-shopping-bg` (`#FAF5FF`) | `cat-shopping-text` (`#7E22CE`) |
| **Bills** | `cat-bills-bg` (`#FEF2F2`) | `cat-bills-text` (`#B91C1C`) |
| **Salary** | `cat-salary-bg` (`#ECFDF5`) | `cat-salary-text` (`#047857`) |

> [!NOTE]
> **Documentation Discrepancy Observed:** Lines 128 and 145 of `rupeeflow_expense_tracker_design_system.md` mention `#F8FAFC` as the canvas color in prose, whereas the YAML palette (`#FAF9F5`) and all 7 HTML screens (`'surface': '#FAF9F5'`) consistently use `#FAF9F5`.

---

## 5. Typography

### 5.1 Font Families
- **Primary Font Family (Observed in all HTML files & tokens):** `"Plus Jakarta Sans", sans-serif` (loaded from Google Fonts at weights `400`, `500`, `600`, `700`).
- **Secondary Monospace Font (Mentioned in design system prose only):** `Source Code Pro` is mentioned in `rupeeflow_expense_tracker_design_system.md` line 54, but **no HTML file loads or applies `Source Code Pro`**; all tabular numbers use `Plus Jakarta Sans` with Tailwind's `tabular-nums` utility (`font-variant-numeric: tabular-nums`).

### 5.2 Type Scale Tokens

| Token | Font Size | Line Height | Weight | Letter Spacing | Primary Usage Observed |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `display-lg` | `36px` | `44px` | `700` | `-0.75px` | Landing Hero H1, Upgrade page H2, Pricing amounts (`₹0`, `₹199`). |
| `display-lg-mobile` | `28px` | `36px` | `700` | `-0.5px` | Mobile variant of `display-lg` below `sm`/`lg` breakpoints. |
| `headline-lg` | `28px` | `36px` | `700` | `-0.5px` | Auth card title (`Welcome Back`), Dashboard KPI values (`₹45,200`), Budgets heading. |
| `headline-md` | `22px` | `28px` | `700` | `-0.25px` | Sticky header page titles (`Dashboard`, `Transactions`, `My Budgets`, `Upgrade to Pro`), Greeting (`Hi, Arjun`), Transactions summary numbers. |
| `title-lg` | `18px` | `24px` | `600` | `-0.15px` | Brand wordmark (`RupeeFlow`), section/card headers (`Monthly Cash Flow`, `Transaction History`, `Latest Budgets`, modal title), Budget target amounts. |
| `title-md` | `16px` | `22px` | `600` | `0px` | Individual budget card titles (`Housing & Rent`), mobile `My Budgets` header title. |
| `body-md` | `14px` | `20px` | `400` | `0px` | Standard paragraph copy, form inputs/selects, table row titles/dates/amounts, feature lists. |
| `body-sm` | `13px` | `18px` | `400` | `0px` | Subtitles, KPI comparison captions, budget spent/remaining text, table `Method` column, footer links, helper text. |
| `label-lg` | `14px` | `20px` | `600` | `0px` | Primary/secondary buttons, sidebar navigation links, segmented toggle options, avatar initials. |
| `label-md` | `12px` | `16px` | `600` | `0.2px` | Form field labels, uppercase table column headers, category pills, trend pills (`+12.4%`, `-4.2%`), chart axis/month labels, inline action links. |
| `label-sm` | `11px` | `14px` | `600` | `0.3px` | `"Recurring"` badge in `transactions/code.html`, mobile bottom navigation bar labels. |

---

## 6. Spacing, Sizing, Borders, Shadows, and Radius

### 6.1 Spacing Scale Tokens
Defined on a `4px`/`8px` grid in `tailwind.config`:
- `gutter-xs`: `4px`
- `gutter-sm`: `8px`
- `gutter-md`: `16px`
- `gutter-lg`: `24px`
- `gutter-xl`: `32px`
- `section`: `40px`
- `page-margin`: `32px`

### 6.2 Observed Layout & Component Dimensions
- **Sidebar Width (Desktop):** `w-64` (`256px`), fixed (`lg:fixed lg:inset-y-0`), `p-6` (`24px`) internal padding, `gap-6` (`24px`) between logo and nav, `gap-1.5` (`6px`) between nav items.
- **Top Header Bar:** Sticky (`sticky top-0`), padding `px-4 sm:px-6 lg:px-8 py-4` (approx. `72px` height as documented in the design system).
- **Main Container Widths:**
  - Landing page: `max-w-6xl` (`1152px`), preview card `max-w-5xl` (`1024px`).
  - App pages (`Dashboard`, `Transactions`, `My Budgets`): `max-w-7xl` (`1280px`).
  - `Upgrade to Pro`: `max-w-5xl` (`1024px`).
  - Auth card: `max-w-md` (`448px`), `p-8` (`32px`).
  - Add/Edit Transaction Modal: `max-w-lg` (`512px`), header/footer `px-6 py-4`, body `p-6` with `gap-4` (`16px`) between fields.
- **Card Padding:** `p-4` (`16px`) on compact Dashboard KPI & Transactions summary cards; `p-5` (`20px`) on Dashboard Budget cards; `p-6` (`24px`) on Chart, Budgets page cards, and Modal body; `p-8` (`32px`) on Auth and Pricing cards.

### 6.3 Border Radius Tokens
- `sm`: `4px` — chart bar top corners (`rounded-t-sm`), legend swatches (`rounded-sm`).
- `DEFAULT`: `8px` (`rounded`) — buttons, inputs, selects, sidebar links, logo icon tile, icon buttons, alerts/toasts.
- `md`: `12px` (`rounded-md`) — cards, modals, data table containers, browser preview frame, guest banner.
- `lg`: `16px` (`rounded-lg`) — defined in token config (not directly observed in screen HTML).
- `full`: `9999px` (`rounded-full`) — category pill badges, trend badges, `"Recurring"` badges, `"Recommended"` badge, circular icon containers, user avatar (`AM`), progress bar tracks & fills.

### 6.4 Borders & Elevation (Shadows)
- **Standard Card / Container Border:** `1px solid #E7E5DE` (`border border-outline-variant`).
- **Featured Card Border (`Pro Plan`):** `2px solid #0F766E` (`border-2 border-primary`) with `shadow-md`.
- **Interactive Dashed Card (`Create New Budget`):** `2px dashed #D6D3CD` (`border-2 border-dashed border-outline`), shifting to `border-primary` and `bg-primary-container/30` on hover.
- **Shadows:** Cards and primary buttons use Tailwind `shadow-sm`; the Landing Page preview frame uses `shadow-xl`; the Add/Edit modal uses `shadow-2xl` over `bg-on-surface/50` (`50%` dimmed `#1C1917` backdrop, no blur). (The design system markdown also lists explicit CSS shadow strings: `0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.02)` for elevated cards and `0 20px 25px -5px rgba(15, 23, 42, 0.1), 0 8px 10px -6px rgba(15, 23, 42, 0.05)` for modals.)

### 6.5 Motion Tokens
- `state-change`: `150ms`, `0ms` delay, `ease-out` (button/row/link hover and toggle transitions).
- `surface-enter`: `200ms`, `0ms` delay, `cubic-bezier(0.2, 0, 0, 1)`.
- `surface-exit`: `150ms`, `0ms` delay, `cubic-bezier(0.3, 0, 1, 1)`.

---

## 7. Navigation and Page Structure

### 7.1 Public Navigation (`landing_page/code.html`)
- **Sticky Top Header:** Left brand logo (`RupeeFlow` + wallet icon); right nav with `Dashboard` secondary button (hidden on `<640px`) and `Get Started` primary CTA.
- **Footer:** Copyright notice on left; `Pricing` and `Log In` text links on right.

### 7.2 Authenticated App Shell (`main_dashboard`, `transactions`, `my_budgets`, `upgrade_to_pro`)
- **Desktop Fixed Left Sidebar (`lg:w-64`, visible `>=1024px`):**
  - Top: Brand logo (`RupeeFlow` + `account_balance_wallet` icon).
  - Primary Nav Links (`<nav aria-label="Main navigation">`):
    1. `Dashboard` (`dashboard` icon)
    2. `Budgets` (`savings` icon)
    3. `Transactions` (`receipt_long` icon)
    4. `Upgrade to Pro` (`workspace_premium` icon)
  - Active Link Styling: `bg-primary-container text-on-primary-container`.
  - Inactive Link Styling: `text-on-surface-variant hover:bg-surface-subtle hover:text-on-surface`.
  - Bottom Pinned Footer: `Logout` (`logout` icon), hover turns `bg-expense-container text-on-expense-container`.
- **Top Header Bar (All App Screens):**
  - Left: Mobile hamburger menu button (`lg:hidden`, `menu` icon) + Page Title (`<h1>`).
  - Right: Primary `+ Add Expense` CTA (`button-with-icon`) + Circular user avatar (`AM`, `bg-primary-container text-on-primary-container`). On `transactions/code.html`, a secondary `+ Add Income` button (visible `>=640px`) also appears to the left of `+ Add Expense`.
- **Mobile Navigation (Implemented in `transactions/code.html` only):**
  - **Slide-Out Drawer (`#mobile-drawer`):** Triggered by the header hamburger button; overlays `bg-on-surface/50` backdrop with a `w-64 max-w-xs` left drawer mirroring the 4 sidebar links + Logout + Close (`X`) button.
  - **Fixed Bottom Navigation Bar (`lg:hidden`):** 4-column grid pinned to bottom (`Home`, `Budgets`, `Ledger`, `Pro`) with icon stacked over `label-sm` text (`11px`).

---

## 8. Individual Page Design Specifications

### 8.1 Landing Page (`landing_page/code.html`)
- **Layout:** Single-column vertical flow (`min-h-[1024px] flex flex-col`).
- **Sections & Hierarchy:**
  1. **Sticky Header:** Brand mark on left; `Dashboard` + `Get Started` buttons on right.
  2. **Hero Section (`max-w-6xl`):** Centered `<h1>` (`"Manage Your Expenses, Control Your Money"`, with `"Control Your Money"` in `text-primary`), subtitle copy (`max-w-xl`), and two centered CTAs (`Get Started →` primary + `View Live Demo` secondary).
  3. **Framed Dashboard Preview Showcase (`max-w-5xl`):** Mock browser window bar (`3` dots + `app.rupeeflow.in/dashboard` URL bar) framing a mini non-interactive replica of the app shell (mini sidebar with `Dashboard`, `Transactions`, `Upgrade to Pro`, `Arjun M.`, greeting, 3 KPI cards, 6-month Cash Flow bar chart, and a `Housing & Rent` budget card).
  4. **Value Props Strip (`bg-surface-card border-t`):** 3-column grid (`grid-cols-1 md:grid-cols-3`):
     - *Instant Expense Logging* (`bolt` icon, `primary-container`)
     - *Visual Cash Flow* (`donut_large` icon, `income-container`)
     - *PDF & CSV Reports* (`file_download` icon, `cat-shopping-bg` — copy mentions `"RupeeFlow Pro via Razorpay"`)
  5. **Footer:** `© 2026 RupeeFlow. Built for personal financial clarity.` + `Pricing` & `Log In` links.
- **Responsive Behavior:** Header `Dashboard` link hides on `<640px`; mini sidebar inside preview hides below `md`; KPI grid stacks 1→3 cols at `sm`; chart/budget split stacks 1→3 cols at `lg`; value props stack 1→3 cols at `md`.

### 8.2 Login & Sign Up Page (`login_sign_up/code.html`)
- **Layout:** Two-column `50/50` split screen on desktop (`lg:flex-row`).
- **Left Visual Panel (`hidden lg:flex lg:w-1/2`):**
  - Full-bleed background workspace photo (`login_studio_workspace_image/screen.jpeg` locally; external Google URL in `code.html`) with dark bottom gradient overlay (`bg-gradient-to-t from-on-surface via-on-surface/60 to-transparent`).
  - Bottom-left overlay text: RupeeFlow logo + `"Every rupee accounted for, effortlessly."` + supporting subtitle.
- **Right Auth Panel (`flex-1 flex items-center justify-center p-4 sm:p-8`):**
  - Centered `card-action` (`max-w-md p-8`):
    1. Header: Logo mark + dynamic heading (`Welcome Back` / `Create Your Account`) + subtitle.
    2. Social button: Full-width `Continue with Google` (`passkey` icon, secondary card styling).
    3. Horizontal divider with centered `"or"`.
    4. Form (`gap-4`): `Email` input (`arjun.mehta@gmail.com` placeholder), `Password` input with inline show/hide `visibility`/`visibility_off` toggle button, and full-width primary submit button (`Log In` / `Create Account`).
    5. Guest Access block: Full-width secondary `Continue as Guest` button (`person_outline` icon) + helper caption (`"Preview the dashboard with sample data — register anytime to save yours."`) + hidden-by-default `#guest-banner` (`"Guest preview ready. Want to save your data?"` + `Register now`).
    6. Footer switcher: `"Don't have an account? Create one"` / `"Already have an account? Log in"`.
- **Interactions Indicated:** Inline JS toggles password masking, switches copy between Login and Sign Up modes (without adding/removing form fields), and reveals the guest banner on clicking `Continue as Guest`.
- **Responsive Behavior:** Left photo panel hides below `lg` (`<1024px`), leaving the centered auth card full-width over `#FAF9F5`.

### 8.3 Main Dashboard (`main_dashboard/code.html`)
- **Layout:** App Shell (fixed `256px` sidebar + sticky header + `max-w-7xl` main area).
- **Sections & Hierarchy:**
  1. **Greeting:** `Hi, Arjun` + `"Here's what's happening with your money — let's manage your expenses."`
  2. **Financial Summary Row (`grid-cols-1 md:grid-cols-3 gap-4`):**
     - *Total Balance:* `₹45,200`, `account_balance` circular icon badge (`primary-container`), caption `"Net savings for October 2026"`.
     - *Total Income:* `₹65,000`, `trending_up` `+12.4%` pill (`income-container`), caption `"Up from ₹57,800 last month"`.
     - *Total Expenses:* `₹19,800`, `trending_down` `-4.2%` pill (`expense-container`), caption `"Down from ₹20,670 last month"`.
  3. **Asymmetric 2-Column Workspace (`grid-cols-1 xl:grid-cols-3 gap-4`):**
     - **Left 2 Columns (`xl:col-span-2`):**
       - *Monthly Cash Flow Card:* Title, subtitle (`Income vs. Expenses across the last 6 months (₹)`), legend (`Income` emerald, `Expenses` coral), Y-axis (`₹0`–`₹80k`, hidden below `sm`), and 6-month (`May`–`Oct`) grouped CSS-height bar pairs.
       - *Recent Transactions Card (`#recent-transactions`):* Search input (`Search transactions...`), Category `<select>`, Date `<select>` (`October 2026`, `September 2026`, `All Dates`), and 5-column interactive table (`Title`, `Category`, `Date`, `Amount`, `Actions` with Edit/Delete icon buttons). Includes 6 sample rows (`Food`, `Travel`, `Bills`, `Shopping`, `Rent`, `Salary`).
     - **Right 1 Column (`xl:col-span-1`):**
       - *Latest Budgets:* Section header (`Latest Budgets` + `October 2026`) + 4 stacked category budget cards (`Housing & Rent`, `Food & Dining`, `Shopping`, `Travel & Commute`) showing category icon circle, transaction count, budget limit, `Spent` / `Remaining` labels, and a `h-2` progress bar.
- **Interactions Indicated:** Inline JS live-filters `#transactions-tbody` rows by search query and category dropdown. (Header `+ Add Expense`, row `Edit`/`Delete`, `AM` avatar, and mobile menu button are static triggers in the prototype.)

### 8.4 Transactions Page (`transactions/code.html`)
- **Layout:** App Shell + Mobile Slide-Out Drawer + Fixed Mobile Bottom Navigation (`pb-24 lg:pb-8`).
- **Header:** Title `Transactions`, plus `+ Add Income` (secondary, `hidden sm:inline-flex`), `+ Add Expense` (primary), and `AM` avatar.
- **Sections & Hierarchy:**
  1. **Guest Mode Session Banner:** White bordered bar with `explore` icon, `"Guest Mode — you can add, edit, and test transactions temporarily. Register to save your ledger permanently."`, and `Register to Save` link.
  2. **Ledger Summary Strip (`grid-cols-1 sm:grid-cols-3 gap-4`):**
     - *Filtered Entries:* `8 transactions` (updates dynamically via JS).
     - *Total Inflow:* `+₹73,500` (emerald text + `south_west` icon).
     - *Total Outflow:* `-₹23,800` (coral red text + `north_east` icon).
  3. **Full Transactions Ledger Card:**
     - Toolbar header: `Transaction History`, subtitle (`Search, filter by Digital/UPI or Cash, and export your ledger.`), and `Export CSV` secondary button (`download` icon).
     - 4-column filter grid (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`): Search input, Category `<select>`, Payment Method `<select>` (`All Methods`, `Digital / UPI`, `Cash`), and Date Range `<select>` (`October 2026`, `September 2026`, `Last 3 Months`).
     - Hidden-by-default `#export-feedback` green toast bar (`"CSV export prepared for your current filtered transactions."` + `Dismiss`).
     - 6-column table: `Title` (with optional `"Recurring"` pill badge), `Category` pill, `Method`, `Date`, `Amount`, `Actions` (`edit` & `delete` icon buttons). Contains 8 sample rows.
- **Interactions Indicated:** Inline JS opens/closes mobile drawer, live-filters table by search + category + method while updating `#summary-count`, deletes rows immediately on click, and toggles the CSV export banner.

### 8.5 Add / Edit Transaction Modal (`add_edit_transaction_modal/code.html`)
- **Layout:** Native `<dialog open>` centered inside `fixed inset-0 z-40 bg-on-surface/50 flex items-center justify-center p-4 sm:p-6`, `w-full max-w-lg rounded-md`.
- **Structure:**
  1. **Header (`px-6 py-4 border-b`):** Title `Add Transaction` + top-right `close` (`X`) icon button.
  2. **Form Body (`p-6 flex flex-col gap-4`):**
     - Segmented Radio Toggle (`role="radiogroup"`): `Expense` (selected: `bg-expense-container text-on-expense-container border-expense/30`) vs. `Income` (when selected via JS: `bg-income-container text-on-income-container border-income/30`).
     - `Title` text input (sample value `Swiggy Dinner Order`, placeholder `e.g., Grocery run, Monthly rent`).
     - 2-column row (`sm:grid-cols-2`): `Amount` number input (`inputmode="decimal"`, left `₹` prefix) + `Category` `<select>` (`Food`, `Rent`, `Travel`, `Shopping`, `Bills`, `Salary`).
     - `Date` input (`type="date"`, sample `2026-10-15`).
     - `Note (Optional)` text input (placeholder `Add a short note or payment method...`).
  3. **Footer (`px-6 py-4 bg-surface border-t justify-end gap-3`):** `Cancel` (secondary) + `Save Transaction` (primary).

### 8.6 My Budgets Page (`my_budgets/code.html`)
- **Layout:** App Shell with header title `My Budgets`.
- **Sections & Hierarchy:**
  1. **Overview Header:** `Monthly Category Budgets`, subtitle (`Set monthly spending limits in ₹ and track remaining balances in real time.`), and right-aligned `Total Allocated: ₹33,500`.
  2. **Budgets Grid (`grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6`):**
     - First tile: Dashed interactive button card `Create New Budget` (`+` circle, `"Add a custom category limit"`).
     - Five budget cards (`Rent ₹15,000`, `Food ₹6,000`, `Shopping ₹5,000`, `Travel ₹4,000`, `Bills ₹3,500`), each showing category icon circle, category name, transaction count, allocated amount, spent/remaining figures, and `h-2.5` progress bar.

### 8.7 Upgrade to Pro Page (`upgrade_to_pro/code.html`)
- **Layout:** App Shell (`max-w-5xl`, `justify-center`) with header title `Upgrade to Pro`.
- **Sections & Hierarchy:**
  1. **Centered Header:** `"Upgrade Your Financial Tracking"` + subtitle mentioning automated reports, insights, and instant Razorpay checkout.
  2. **2-Column Pricing Grid (`grid-cols-1 md:grid-cols-2 gap-6`):**
     - *Free Plan (`₹0/month`):* 3 features with emerald `check_circle` icons + disabled `Current Plan` button (`cursor-not-allowed`).
     - *Pro Plan (`₹199/month`):* Highlighted with `border-2 border-primary shadow-md`, `Recommended` pill (`primary-container`), 4 features with primary `check_circle` icons, full-width `Pay with Razorpay` primary button (`bolt` icon), and caption `"Secured by Razorpay · UPI, Cards & NetBanking"`.

---

## 9. Reusable UI Components

Component IDs observed in HTML `data-component-id` attributes:

| Component ID | Variant | Observed Structure & Usage |
| :--- | :--- | :--- |
| `button-primary` | `primary` | Solid `#0F766E` fill, white `label-lg` text, `rounded` (`8px`), `hover:bg-primary-hover`, `shadow-sm`, `focus-visible:ring-2`. |
| `button-with-icon` | `with-icon` | Same as `button-primary` with leading `16px` Material Symbol icon (`+ Add Expense`). |
| `button-secondary` | `secondary` | White `#FFFFFF` fill, `#1C1917` text, `1px` `#E7E5DE` border, `hover:bg-surface-subtle`, `rounded` (`8px`). |
| `button-primary-disabled` | `secondary` (attribute) | `bg-surface-subtle`, `border-outline-variant`, `cursor-not-allowed`, `disabled` (`Current Plan`). |
| `card-elevated` | `elevated` | `bg-surface-card rounded-md border border-outline-variant shadow-sm` (KPI cards, Summary Strip cards). |
| `card-action` | `action` | Larger `p-8` card container used for Auth card and Free/Pro Pricing cards. |
| `card-interactive-2` | `interactive` | `border-2 border-dashed border-outline`, hover shifts to `bg-primary-container/30 border-primary` (`Create New Budget`). |
| `input-field-text` | `text` | Vertical `<label>` stack (`gap-1.5`), `label-md` caption above full-width `rounded border border-outline-variant bg-surface-card px-3.5 py-2.5`. |
| `modal-standard` | `standard` | `<dialog>` card (`max-w-lg rounded-md shadow-2xl`) with bordered header (`close` button), `p-6` body, and `bg-surface` bordered footer. |
| `table-interactive` | `interactive` | `overflow-x-auto` wrapper containing `w-full border-collapse` table with `#FAF9F5` uppercase header, `divide-y divide-outline-variant` rows, and hover row highlight (`hover:bg-surface`). |
| **Category & Status Pills** *(Unmarked)* | — | `rounded-full px-2.5 py-0.5 font-label text-label-md` pills for categories, trend percentages, and `Recurring` tags (`label-sm`). |

---

## 10. Forms and Input Design

Observed across `login_sign_up`, `add_edit_transaction_modal`, `main_dashboard`, and `transactions`:

- **Label Placement:** Top-aligned above every input/select (`flex flex-col gap-1.5`), using `label-md` (`12px` SemiBold `#1C1917`), with `(Optional)` suffix styled in `#57534E` normal weight.
- **Standard Input Styling:** `rounded` (`8px`), `1px` `#E7E5DE` border, `#FFFFFF` background (Search input on Dashboard uses `bg-surface` switching to `bg-surface-card` on focus), `body-md` (`14px`) text, `#57534E` placeholders.
- **Focus State:** `focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20`.
- **Input Adornments Observed:**
  - Left `search` icon (`pl-9`) in Search bars.
  - Left `₹` symbol (`pl-8`) in Amount number input (`inputmode="decimal"`).
  - Right eye toggle button (`pr-11`) in Password input.
- **Segmented Radio Toggle (`Add Transaction`):** 2-column grid inside `bg-surface-subtle border border-outline-variant p-1 rounded` track switching `aria-checked` and semantic container colors (`expense-container` vs. `income-container`).
- **Missing Form Specifications:** Validation error borders/messages, helper/error text placement, disabled input styling, and multi-line `<textarea>` styling are **not shown** in the Stitch exports (only browser-native `required` / `type="email"` attributes appear in `login_sign_up`).

---

## 11. Buttons and Interactive Elements

- **Primary Button:** `bg-primary text-on-primary hover:bg-primary-hover rounded shadow-sm` (`px-4 py-2.5` or `px-5 py-3`).
- **Secondary Button:** `bg-surface-card text-on-surface border border-outline-variant hover:bg-surface-subtle rounded`.
- **Icon Action Buttons (Table Row Edit/Delete, Modal Close, Password Toggle):** `w-8 h-8 rounded` centered icon (`text-on-surface-variant`).
  - *Edit / Neutral hover:* `hover:text-on-surface hover:bg-surface-subtle`.
  - *Delete hover:* `hover:text-on-expense-container hover:bg-expense-container`.
- **Disabled Button:** `bg-surface-subtle text-on-surface border-outline-variant cursor-not-allowed`.
- **Text Links:** `font-label text-label-md text-primary hover:text-primary-hover` (Auth switcher, `Register now`, `Register to Save`).

---

## 12. Dashboard Cards, Tables, and Charts

### 12.1 KPI & Summary Cards
- **Dashboard KPI Cards (3-up):** Top label (`body-sm`, `#57534E`) + bold value (`headline-lg`, `28px`, `tabular-nums`) on left; either a `w-9 h-9` circular icon badge (`Total Balance`) or a pill trend badge (`+12.4%`, `-4.2%`) on right; comparison subtext at bottom.
- **Transactions Summary Cards (3-up):** Compact horizontal layout (`p-4 flex items-center justify-between`) showing label + `headline-md` (`22px`) value on left and `w-9 h-9` circular directional icon (`receipt_long`, `south_west`, `north_east`) on right.

### 12.2 Monthly Cash Flow Grouped Bar Chart (`main_dashboard/code.html`)
- **Structure:** Card header with title/subtitle on left and 2-item square-swatch legend (`Income` `#10B981`, `Expenses` `#EF4444`) on right.
- **Axes & Bars:** Left Y-axis column (`₹80k`, `₹60k`, `₹40k`, `₹20k`, `₹0`, hidden below `sm`) + 6-column month grid (`May`–`Oct`) with bottom hairline border (`border-b border-outline-variant`). Each month renders 2 side-by-side vertical bars (`w-3.5 sm:w-5 rounded-t-sm`) with native `title` tooltips (e.g., `Oct Income: ₹65,000`).
- **Missing Chart Specifications:** Custom hover tooltip popover, empty chart state, responsive horizontal scrolling for >6 months, and a **Category-wise Expense Breakdown chart** (none is designed in the Stitch export).

### 12.3 Transactions Tables (`main_dashboard` & `transactions`)
- **Dashboard Table Columns:** `Title`, `Category` (pill), `Date` (`DD MMM YYYY`), `Amount` (`-₹1,240` / `+₹65,000` right-aligned), `Actions` (Edit & Delete icon buttons).
- **Transactions Page Table Columns:** Adds `Method` (`Digital / UPI` or `Cash`) between `Category` and `Date`, and optional `"Recurring"` pill badges next to certain transaction titles.
- **Missing Table Specifications:** Interactive column sort UI indicators (note: `main_dashboard` includes static `aria-sort` attributes on `<th>`, `transactions` does not), pagination bar, row click / detail drawer, and bulk selection checkboxes.

### 12.4 Budget Progress Cards (`main_dashboard` & `my_budgets`)
- Category icon circle (`w-10 h-10` or `w-11 h-11`) + Category title + transaction count on left; target limit (`₹15,000`) in `text-primary` on right; `Spent` & `Remaining` labels above a rounded-full progress bar (`bg-surface-subtle` track, `bg-primary` fill).
- *Note:* Even at `96%` spent (`Housing & Rent`), the bar remains `bg-primary` (`#0F766E`); no amber/red over-budget warning state is shown.

---

## 13. Responsive Design Behavior

Evidence observed across Tailwind breakpoint classes in the HTML exports:

| Breakpoint | Behavior Observed |
| :--- | :--- |
| **Mobile (`<640px`)** | Sidebar hidden; top bar shows hamburger menu button + smaller padding/buttons; KPI & Summary cards stack 1 column; Chart Y-axis hidden (`hidden sm:flex`); `+ Add Income` hidden on header (`hidden sm:inline-flex`); Landing `Dashboard` header button hidden; Typography scales down (`display-lg-mobile` `28px`, `My Budgets` `title-md`). On `transactions/code.html`, a fixed 4-tab bottom nav (`Home`, `Budgets`, `Ledger`, `Pro`) and slide-out drawer appear. |
| **Tablet (`640px`–`1023px`, `sm` / `md`)** | `sm`: Filter toolbars switch to multi-column; Summary strip becomes 3 columns; `+ Add Income` appears in Transactions header; Modal inputs (`Amount`/`Category`) become 2-column. `md`: Dashboard KPIs become 3 columns; Budgets grid becomes 2 columns; Upgrade pricing cards become 2 columns; Landing value props become 3 columns. |
| **Desktop (`>=1024px`, `lg` / `xl`)** | `lg`: Fixed `256px` left sidebar appears; mobile hamburger, drawer, and bottom nav hide (`lg:hidden`); Login/Sign Up switches to 50/50 split screen. `xl` (`1280px+`): Dashboard switches to 2:1 asymmetric grid (Cash Flow + Table on left, Latest Budgets on right); Budgets grid expands to 3 columns. |
| **Inconsistencies Observed** | Only `transactions/code.html` implements the actual `#mobile-drawer` HTML/JS and fixed mobile bottom nav bar; `main_dashboard`, `my_budgets`, and `upgrade_to_pro` include the mobile `menu` button in the header without the drawer markup or bottom nav bar. |

---

## 14. Icons and Image Assets

- **Icon Library:** **Google Material Symbols Outlined** (`wght,FILL@100..700,0..1`, `display=block`), aligned via `.material-symbols-outlined` inline styles (`1em x 1em`, `vertical-align: middle`).
- **Observed Icon Names:** `account_balance_wallet`, `dashboard`, `savings`, `receipt_long`, `workspace_premium`, `logout`, `menu`, `close`, `add`, `edit`, `delete`, `search`, `account_balance`, `trending_up`, `trending_down`, `home`, `restaurant`, `shopping_bag`, `flight_takeoff`, `receipt`, `south_west`, `north_east`, `download`, `explore`, `passkey`, `visibility`, `visibility_off`, `person_outline`, `bolt`, `donut_large`, `file_download`, `arrow_forward`, `check_circle`.
- **Image Assets:**
  - `login_studio_workspace_image/screen.jpeg` (`148,723` bytes): Warm sunlit wooden desk photograph matching the `alt` text in `login_sign_up/code.html`. Currently `login_sign_up/code.html` points to an external `lh3.googleusercontent.com` URL; during implementation it should reference the local asset `screen.jpeg` (or bundled copy) so there is no external link breakage.

---

## 15. Loading, Empty, Success, and Error States

Documented strictly from what exists in the Stitch exports:

| State Category | Observed in Design | Missing / Unspecified in Design |
| :--- | :--- | :--- |
| **Loading States** | None shown in any HTML file. | Skeleton loaders for Dashboard KPI cards/charts/table, button loading spinners (`Log In`, `Save Transaction`, `Pay with Razorpay`), and page transition states are **Unspecified**. |
| **Empty States** | None shown in any HTML file (all screens contain populated sample data). | Zero-transaction Dashboard/Ledger empty state, zero-search-results empty state (`Clear Filters`), and zero-budgets state are **Unspecified**. |
| **Success States** | `transactions/code.html` contains `#export-feedback` (`bg-income-container text-on-income-container` banner with `Dismiss` button). `login_sign_up/code.html` contains `#guest-banner`. | Toast/banner feedback for saved, edited, or deleted transactions, registration success, and Razorpay verification success are **Unspecified**. |
| **Error States** | Native HTML `required` / `type="email"` attributes on Login email/password inputs. | Inline field error messages, invalid login (`401`) banner, failed transaction save/delete error alerts, session expiration notice, database/API failure states, and Razorpay payment failure feedback are **Unspecified**. |
| **Confirmation Dialogs** | None shown in any HTML file (`transactions/code.html` deletes rows immediately on click). | Delete transaction confirmation modal is **Unspecified**. |

---

## 16. Accessibility Observations

### Positive Accessibility Patterns Already Present
- Semantic landmarks used consistently (`<header>`, `<nav aria-label="...">`, `<main>`, `<aside>`, `<section aria-label="...">`, `<article>`, `<footer>`).
- Modal uses native `<dialog open>` with `aria-labelledby` and `aria-describedby`.
- Segmented Expense/Income toggle uses `role="radiogroup"`, `role="radio"`, and `aria-checked`.
- Icon-only buttons (`edit`, `delete`, `close`, `menu`, `toggle-password`, `AM` avatar) include descriptive `aria-label` attributes, and decorative Material icons use `aria-hidden="true"`.
- Keyboard focus rings (`focus-visible:ring-2 focus-visible:ring-primary`) are present on primary CTAs, nav logo, and close buttons.
- Active navigation link on `transactions/code.html` uses `aria-current="page"`.
- Financial amounts pair color with `+`/`-` signs (`+₹65,000`, `-₹1,240`) so directionality is not conveyed by color alone.

### Accessibility Gaps Observed
- **Placeholder Contrast & Label Contrast:** `#57534E` on `#FFFFFF` / `#FAF9F5` meets WCAG AA for normal text, while some icon-only secondary buttons and table `<select>` controls omit explicit `focus-visible` ring offsets, and `main_dashboard` / `my_budgets` / `upgrade_to_pro` omit `aria-current="page"` on their active sidebar link (only `transactions/code.html` includes it).
- **Modal Focus & Escape Handling:** `add_edit_transaction_modal/code.html` has static HTML markup without focus trapping or `Escape` key close logic.
- **Screen-Reader Chart Alternative:** The CSS bar chart in `main_dashboard/code.html` uses `title` attributes on `<div>` bars rather than accessible text/table alternatives or `aria-label` summaries for screen readers.
- **Heading Hierarchy:** `main_dashboard` uses `<h1>` (`Dashboard`) in the top bar and `<h2>` (`Hi, Arjun`, `Monthly Cash Flow`, `Recent Transactions`, `Latest Budgets`), which is clean; however, `add_edit_transaction_modal` uses `<h1>` inside `<dialog>` while the background header uses `<span>`.

---

## 17. PRD and Design Differences

Comparison against the approved MVP baseline in `PRD.md` (v1.1):

| Area | `PRD.md` (Approved Scope) | Google Stitch Design | Difference / Conflict Type |
| :--- | :--- | :--- | :--- |
| **Brand Name** | Temporary name **Expense Tracker**; final name deferred. | Branded as **RupeeFlow** (`app.rupeeflow.in`). | **Branding Difference** — Confirm whether to keep `RupeeFlow` or swap to working name `Expense Tracker` temporarily. |
| **Auth Fields & Flow** | Separate Registration (`/register`) & Login (`/login`) with Name, Email, Password, Confirm Password; JWT in HTTP-only cookies; registered accounts only. | Single split-screen page toggling Login/Sign Up with **Email & Password only** (no Full Name or Confirm Password inputs), plus **Continue with Google** and **Continue as Guest**. | **Missing Inputs & Extra Auth Options** — Sign Up lacks Name/Confirm Password; Google OAuth & Guest Mode are not in PRD. |
| **Income & Expense Pages** | Dedicated `/income` and `/expenses` management pages listed in PRD Section 7. | **No separate Income or Expense pages.** Both are handled via the `Add Transaction` modal (`Expense`/`Income` toggle) and filtered inside `Transactions` / `Dashboard`. | **Navigation / Page Architecture Difference** — Modal + unified ledger vs. dedicated pages. |
| **Dashboard Charts** | MVP requires **2 charts**: Category-wise Expense Breakdown + Monthly Income vs. Expense Comparison. | Shows **Monthly Cash Flow** (6-month bar chart) + **Latest Budgets** column; **missing Category-wise Expense Breakdown chart**. | **Missing MVP Chart & Phase 2 Leak** — Needs Category chart added and Budgets removed/deferred for MVP. |
| **Budget Management** | Deferred to **Phase 2**. | Designed in both `main_dashboard/code.html` (`Latest Budgets` sidebar column) and `my_budgets/code.html`. | **Out-of-MVP Screen/Section** — Designed ahead of Phase 2. |
| **Razorpay Use Case** | Deferred to **after core MVP** as a separate **Test Checkout Demo** page (Test Mode only; **no SaaS subscription model**). | `upgrade_to_pro/code.html` presents a **SaaS subscription paywall** (`Free ₹0/mo` vs. `Pro ₹199/mo`) locking custom budgets, PDF/CSV export, and analytics behind `Pay with Razorpay`; also promoted in Landing Page and Sidebar (`Upgrade to Pro`). | **Direct Scope Conflict** — Contradicts PRD's non-subscription Test Checkout Demo decision. |
| **Transactions Table & Filters** | Search, Type filter (`All`/`Income`/`Expense`), Category filter, Start–End Date range filter, Sort controls, Pagination, Transaction Details view, Delete confirmation. | Has Search, Category filter, **Method filter (`Digital / UPI` / `Cash`)**, single Date preset dropdown, **Export CSV** button, and **Recurring** badges; **lacks Type filter, custom date range, Sort UI, Pagination, Detail view, and Delete confirmation**. | **Extra Phase-2 Elements & Missing MVP Controls**. |
| **Profile / Settings Page** | MVP-lite `/settings` or `/profile` page to view profile, update name/password, and logout. | Only a top-right `"AM"` avatar button is visible; **no Profile/Settings screen or dropdown is designed**. | **Missing MVP Screen**. |
| **KPI Month-over-Month Trends** | Total Income, Total Expenses, Available Balance, Monthly Summary. | Adds percentage trend badges (`+12.4%`, `-4.2%`) and `"Up/Down from last month"` copy. | **Additional Calculation Requirement** if kept. |

---

## 18. Unclear Items and Questions

Please clarify the following items before `ARCHITECTURE.md` / `API.md` / implementation begins:

1. **Brand Name (`RupeeFlow` vs. `Expense Tracker`):** The Stitch design uses **RupeeFlow** everywhere. Should implementation keep `RupeeFlow`, or use the temporary `Expense Tracker` placeholder until final branding?
2. **Auth Mode & Fields (`login_sign_up/code.html`):**
   - Should Sign Up include a **Full Name** (and **Confirm Password**) field as specified in `PRD.md`, keeping the same card layout?
   - Should **Continue with Google** and **Continue as Guest** buttons be removed for the MVP (since PRD specifies email/password + HTTP-only cookie JWT), or kept as future/optional features?
3. **Income & Expense Navigation (`PRD.md` vs. Stitch Modal):** The Stitch design replaces separate `/income` and `/expenses` pages with the `+ Add Expense` / `+ Add Income` modal + unified `Transactions` ledger. Do you prefer keeping this cleaner **Dashboard + Transactions + Modal** flow, or should separate `/income` and `/expenses` pages still be created?
4. **Dashboard Right Column in MVP:** Since `Budgets` is deferred to Phase 2, what should occupy the right column on `MainDashboard` in MVP (e.g., replacing `Latest Budgets` with the PRD-required **Category-Wise Expense Breakdown chart**)?
5. **Transaction Fields (`Method` & `Recurring`):** Should `Payment Method` (`Digital / UPI` vs. `Cash`) be added as a field in the Add/Edit Transaction modal and database model to match `transactions/code.html`, and should `Recurring` badges and `Export CSV` be hidden until Phase 2?
6. **Upgrade to Pro vs. Test Checkout Demo:** `upgrade_to_pro/code.html` models a paid SaaS plan (`₹199/mo`), whereas `PRD.md` specifies a non-subscription **Test Checkout Demo** page after core MVP. Should `Upgrade to Pro` be removed from the MVP sidebar/landing copy and later adapted into the Test Checkout Demo layout?
7. **Profile / Settings & Missing States:** Since the Stitch pack did not export a Profile/Settings screen, Delete Confirmation modal, or Loading/Empty/Error states, should those be designed using the exact `RupeeFlow` tokens (`#FAF9F5`, `#FFFFFF`, `#E7E5DE`, `#0F766E`) when we create `DESIGN.md` updates or component specs?
