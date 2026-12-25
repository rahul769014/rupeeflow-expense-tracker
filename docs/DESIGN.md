# V3 interface design

## Design goals

RupeeFlow uses a purple visual identity, clear labels and compact cards. The layout gives financial summaries priority while keeping navigation and actions easy to find.

![Home dashboard](assets/screenshots/04-home-dashboard-desktop.png)

## Design tokens

| Token | Value | Use |
| --- | --- | --- |
| Primary | `#6D28D9` | Main actions and key highlights |
| Primary hover | `#5B21B6` | Hover and stronger emphasis |
| Primary container | `#EDE9FE` | Soft selected states |
| Surface | `#F8F7FC` | Page background |
| Surface card | `#FFFFFF` | Cards and forms |
| Income | `#10B981` | Money received |
| Expense | `#EF4444` | Money spent and warnings |

Tailwind defines the shared tokens. Plus Jakarta Sans is the preferred typeface, with a sans-serif fallback. Cards use rounded corners and light shadows. Labels and icons work together so color is not the only signal.

## Responsive layout

Desktop uses a sidebar and a content area. Smaller screens use bottom navigation and a More menu. Cards and form controls wrap or stack as space changes. The shell reserves room for fixed navigation and uses scroll padding to help keep focused controls visible.

![Mobile Home](assets/screenshots/15-home-dashboard-mobile.png)

## Accessible interaction

- Use visible labels for inputs and meaningful names for icon buttons.
- Keyboard focus has a visible outline. Dialogs manage focus and support Escape where appropriate.
- Loading, empty and error states explain what happened and what the user can do next.
- Reduced-motion preferences limit animation. Check contrast and keyboard navigation when changing colors or layouts.

## Financial privacy

The eye control changes a shared UI visibility flag. Amount components show a hidden label and masked values when the flag is off. Charts and other revealing details are concealed where supported. The flag resets on session end or a fresh page load.

This is a screen-sharing aid. It does not encrypt records, remove data from API responses or replace authorization. Exports may contain financial data; users should review the privacy confirmation before downloading.

[Privacy flow](assets/diagrams/financial-privacy-flow.svg) · [Masked dashboard](assets/screenshots/14-home-privacy-masked-desktop.png)
