# Product requirements

## Problem and audience

Students and other individuals often record income and expenses in scattered notes. It is difficult to understand where money goes or whether a planned purchase fits a budget. RupeeFlow brings those records into one place and displays amounts in Indian rupees.

The app is a personal tracking and planning tool. It does not connect to a bank, transfer money, give regulated financial advice or guarantee future savings.

## Current features and access

| Area | Free | Active Pro | Expired Pro |
| --- | --- | --- | --- |
| Account, Home and transactions | Available | Available | Available |
| Monthly/yearly reports and CSV | Available | Available | Available |
| Rule-based Money Guide | Available | Available | Available |
| Category budgets and savings goals | Upgrade required | Available | Renew to access |
| Advanced comparisons and PDF reports | Upgrade required | Available | Renew to access |
| Membership history and renewal | Available | Available | Available |

Pro access is checked on the server using membership validity. Expiry does not delete budgets or goals. They become accessible again after renewal. Demo accounts have additional write restrictions.

## Typical journey

1. Create an account, then log in manually, or use the available demo flow.
2. Add income and expenses with a category and date.
3. Review Home and Spending Reports, or correct an entry in Transactions.
4. Use Money Guide for an explanation or planning estimate.
5. With active Pro, set budgets and goals, compare periods and export a PDF.

For a fictional period with ₹12,000 income and ₹3,000 expenses, Money Left is ₹9,000. Calculations use integer paise and active records.

## Business rules and boundaries

- **Transactions:** Corrections keep before/after history. Deletion moves entries to Recently Deleted for 30 days. Restoring includes an entry once; expired entries are removed by cleanup.
- **Membership:** ₹199 buys 30 days in Razorpay Test Mode. Renewal is manual and adds 30 days to an active membership, or starts from now if expired. No automatic charges are scheduled.
- **Budgets:** A monthly limit applies to an expense category. Warnings start at 80%, show limit reached at exactly 100%, and over budget above 100%. Future-dated expenses are excluded from budget spending.
- **Savings:** Up to 20 goals and 500 distinct contribution submissions per goal. Contributions are self-reported progress, not bank transfers. They never change the ledger, Money Left, budgets or reports. Future contribution dates are rejected. Progress can exceed the target.
- **Money Guide:** Public guidance uses deterministic backend calculations and local intent recognition. It asks for clarification when information is ambiguous. Gemini is restricted to gated fictional development demonstrations; public dispatch is disabled.
- **Dates:** Reports use UTC boundaries. Incomplete periods compare equivalent elapsed days and display the effective cutoff. Home can include future-dated entries in the selected month; reports stop at their displayed cutoff. UTC can differ from a user's local date near midnight.
- **Privacy:** The eye toggle masks financial details on screen. It does not change stored data or make exports private. Review export confirmations before sharing.

Earlier plans for bank connections, automatic transfers and public AI are outside the current scope. See [API contracts](API.md) and [database rules](DATABASE.md) for implementation details.
