# Product requirements

## Problem and audience

Students and other individuals often record income and expenses in scattered notes. It is difficult to understand where money goes or whether a planned purchase fits a budget. RupeeFlow brings those records into one place and displays amounts in Indian rupees.

The app is a personal tracking and planning tool. It does not connect to a bank, transfer money, give regulated financial advice or guarantee future savings.

## Current features

| Area | Requirement | Access |
| --- | --- | --- |
| Account | Register, sign in, manage profile and password | Signed-in account |
| Home | Show monthly income, expenses, Money Left and recent activity | Free and Pro |
| Transactions | Add and correct entries, inspect correction history, delete and restore within 30 days | Free and Pro |
| Reports | Review monthly or yearly totals, categories and trends; export CSV | Free and Pro |
| Money Guide | Explain recorded spending and provide rule-based planning guidance | Free and Pro |
| Budgets | Set monthly category limits and see warning levels | Active Pro |
| Savings Goals | Track targets and self-reported contributions | Active Pro |
| Comparisons | Compare spending across periods | Active Pro |
| PDF export | Download a report using server-calculated data | Active Pro |
| Membership | Review Test Mode payment history and eligible demo receipts | Signed-in account |

## Typical journey

1. Create an account or use the available demo flow.
2. Add an income and an expense with a category and date.
3. Review Home and Spending Reports, or correct an entry in Transactions.
4. Use the Money Guide for an explanation or planning estimate.
5. With active Pro, set budgets and goals, compare periods and export a PDF.

For example, a fictional user might record ₹12,000 income and ₹3,000 expenses. Money Left for those entries is ₹9,000. The result depends on the selected period and active records.

## Scope and boundaries

- Money values are stored in integer paise. Reports use UTC period boundaries. Home can include future-dated entries within the selected month; Reports use the effective cutoff shown in the UI.
- Savings contributions are self-reported. They do not change transactions, budgets or Money Left.
- A user can keep up to 20 goals and 500 contributions per goal. Contribution dates cannot be in the future.
- Pro costs ₹199 for 30 days in Razorpay Test Mode. Renewal is manual and does not schedule charges.
- Public Money Guide responses use backend rules. Gemini is restricted to fictional development demonstrations and is disabled for public use.
- Earlier plans for bank connections, automatic transfers and public AI are outside the current scope.
