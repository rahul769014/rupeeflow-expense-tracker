# V3 interface design

## Design goals

RupeeFlow uses a purple visual identity, clear labels and compact cards. Layouts give financial summaries priority while keeping navigation and actions easy to find.

![Home dashboard](assets/screenshots/04-home-dashboard-desktop.png)

## Design tokens

The shared tokens live in `client/tailwind.config.js`. Prefer these names over new one-off colors.

| Token | Value | Use |
| --- | --- | --- |
| Primary | `#6D28D9` | Main actions and highlights |
| Primary hover | `#5B21B6` | Hover and stronger emphasis |
| Primary container | `#EDE9FE` | Soft selected states |
| On primary container | `#4C1D95` | Text on selected states |
| Surface | `#F8F7FC` | Page background |
| Surface card | `#FFFFFF` | Cards and forms |
| Surface subtle | `#F0EDF8` | Secondary backgrounds |
| On surface | `#211936` | Main text |
| On surface variant | `#514A63` | Secondary text |
| Outline / outline variant | `#CCC5DD` / `#E4E1EE` | Borders |
| Income | `#10B981` | Money received |
| Expense | `#EF4444` | Money spent |

Plus Jakarta Sans is the preferred typeface, with a sans-serif fallback. Use the shared type scale for consistent hierarchy.

| Type token | Size / line height | Use |
| --- | --- | --- |
| display-lg | 36 / 44 px | Large headings |
| display-lg-mobile, headline-lg | 28 / 36 px | Mobile hero and major headings |
| headline-md | 22 / 28 px | Page headings |
| title-lg, title-md | 18 / 24 px, 16 / 22 px | Card and section titles |
| body-md, body-sm | 16 / 24 px, 13 / 18 px | Body and helper text |
| label-lg, label-md, label-sm | 14 / 20 px, 12 / 16 px, 12 / 16 px | Controls and labels |

Use the spacing scale of 4, 8, 16, 24 and 32 px for gaps and padding. Section spacing is 40 px. Shared radii are 4, 8, 12 and 16 px, with full rounding for pills. Cards use a light shadow. Use green and red with text or icons, never color alone.

## Responsive layout

The app shell uses a fixed sidebar from the Tailwind `lg` breakpoint (1024 px). Below it, bottom navigation and More provide access to pages. The `sm` breakpoint (640 px) adjusts padding and some control labels. Cards and forms wrap or stack as space changes. Keep space below content for the fixed mobile navigation and safe-area inset. Test narrow screens and short viewports as well as desktop.

![Mobile Home](assets/screenshots/15-home-dashboard-mobile.png)

## Shared components

- `components/common/` provides buttons, cards, labeled inputs, password visibility, dialogs, status banners, empty states and skeletons. Reuse these before adding new controls.
- `components/layout/` provides the app shell, navigation and route guards.
- `components/dashboard/` and `components/reports/` compose summary cards and charts. `MoneyAmount` and `EyeIcon` live in `components/common/`.
- Transaction components handle forms, details and recovery. Pages coordinate these pieces with API state.

Use loading skeletons while data is pending, an empty state when there are no records, and a clear error message when requests fail. Dialogs move focus inside, keep Tab navigation within the dialog, close on Escape and restore focus to the trigger. Keep visible labels and keyboard focus indicators. Respect reduced-motion preferences.

## Financial privacy

The eye control changes a shared UI visibility flag. Amount components mask values when hidden, and charts or other revealing details are concealed where supported. The flag resets on logout, session expiry or a fresh page load.

This is a screen-sharing aid. It does not encrypt records, remove data from API responses or replace authorization. Exports may contain financial data; users should review the privacy confirmation before downloading.

[Privacy flow](assets/diagrams/financial-privacy-flow.svg) · [Masked dashboard](assets/screenshots/14-home-privacy-masked-desktop.png)
