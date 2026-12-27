# Database and data integrity

MongoDB stores documents. Mongoose defines their fields and indexes. Each document has an `_id`. An ObjectId reference points to another document but is not a database-enforced foreign key. The backend checks ownership and related records.

![Database relationships](assets/diagrams/database-relationships.svg)

## Collections and fields

All collections have an `_id`. The models also use creation and update timestamps. The tables list important fields; the model files in `server/src/models/` define the complete schemas.

| Collection | Fields and constraints |
| --- | --- |
| `users` | Required string `name` (2–80), normalized unique string `email` (max 254), required string `passwordHash` (not selected by default). Number `sessionVersion` defaults to 0. `isDemoSession` and `isPro` default to false; `demoExpiresAt`, `proUpgradedAt` and `proExpiresAt` default to null. |
| `categories` | Required strings `name` (1–50), `slug` (lowercase letters, digits and hyphens, max 60), `type` (income or expense). Boolean `isDefault` defaults to true; `userId` is a User reference or null. Default categories must have null owner. |
| `transactions` | Required immutable User reference `userId`, `type` (income or expense), `categoryId` reference, `date` and integer `amountPaise` (1–100000000000). Optional `title` (max 120, default empty), `note` (max 500, default empty), `paymentMethod` (Cash or Digital / UPI). `deletedAt` defaults to null and `revision` to 0. |
| `payments` | Immutable User reference `userId`; required strings `razorpayOrderId` and `receipt`, positive number `amount` in paise, `currency` default INR, `status` default created. Status can be created, pending, paid, failed or cancelled. Optional payment ID, signature, verification and reconciliation dates, method and attempt metadata. The signature is not selected by default. |
| `budgets` | Immutable User reference `userId`, required Category reference `categoryId`, `periodStart` at UTC month start and positive safe integer `limitPaise` up to 100000000000. Spending is derived, not stored. |
| `savingsGoals` | Immutable User reference `userId` and slot 0–19; required `title` (1–80), positive safe integer `targetPaise` up to 100000000000. `targetDate` defaults to null; `revision` defaults to 0. Private `idempotencyKeys` retains up to 500 keys. |
| `savingsGoalContributions` | Immutable User and goal references and slot 0–499. Required positive safe integer `amountPaise` up to 100000000000, UTC date `contributionDate`, `idempotencyKey` and SHA-256 `idempotencyPayloadHash`. Optional `note` max 160. `revision` defaults to 0. |
| `moneyGuideConversations` | Immutable User reference, required script ID and title (max 60), embedded messages and context, counters and optional expiry. The model bounds message count at 40 and logical size at 32768 bytes; the service bounds per-user storage. |
| `aiQuotas` | Required scope (user, global or providerWindow), window start/end and expiry dates. Optional User reference and metric; usage defaults to 0. Private reservation hashes and samples support atomic quota accounting. |

Transactions reference categories rather than copying category labels. Users own transactions, payments, budgets and goals. Contributions reference both the user and goal. Correction snapshots are embedded in a transaction as `at`, `before` and `after`. Chat messages are embedded in their conversation. References keep growing lists separate for pagination and updates.

## Integrity-critical indexes

These are the model definitions. Index key order matters. `1` means ascending and `-1` descending. Every collection also has the default unique `_id` index.

| Collection | Keys and options |
| --- | --- |
| users | `{ email: 1 }` unique |
| categories | `{ slug: 1, type: 1, userId: 1 }` unique; `{ type: 1, isDefault: 1 }` |
| transactions | `{ userId: 1, date: -1, _id: -1 }`; `{ userId: 1, type: 1, date: -1 }`; `{ userId: 1, categoryId: 1, date: -1 }` |
| transactions | `{ userId: 1, paymentMethod: 1, date: -1 }` partial filter `{ paymentMethod: { $exists: true } }`; `{ userId: 1, amountPaise: -1, _id: -1 }` partial filter `{ deletedAt: null }` |
| transactions | `{ userId: 1, deletedAt: -1 }`; `{ deletedAt: 1 }` sparse |
| payments | `{ razorpayOrderId: 1 }` unique; `{ userId: 1, createdAt: -1 }`; `{ razorpayPaymentId: 1 }` unique, partial filter `{ razorpayPaymentId: { $type: 'string' } }` |
| budgets | `{ userId: 1, periodStart: 1, categoryId: 1 }` unique |
| savingsGoals | `{ userId: 1, slot: 1 }` unique; `{ userId: 1, _id: -1 }` |
| savingsGoalContributions | `{ userId: 1, goalId: 1, slot: 1 }` unique; `{ userId: 1, goalId: 1, idempotencyKey: 1 }` unique; `{ userId: 1, goalId: 1, _id: -1 }` |
| moneyGuideConversations | `{ userId: 1, updatedAt: -1, _id: -1 }`; `{ expiresAt: 1 }` sparse, TTL 0 |
| aiQuotas | `{ scope: 1, userId: 1, windowStart: 1 }` unique where `scope: 'user'`; `{ scope: 1, metric: 1, windowStart: 1 }` unique where `scope: 'global'` |
| aiQuotas | `{ scope: 1, metric: 1 }` unique where `scope: 'providerWindow'`; `{ expiresAt: 1 }` TTL 0 |

A partial index includes only documents matching its filter. The payment ID index allows missing or null IDs without treating them as duplicate paid IDs. A sparse index skips documents missing the indexed field. TTL means time to live. Expiry cleanup is asynchronous. The transaction deletion index is not a TTL index. The application cleanup task removes expired soft deletes.

## Financial rules and ownership

₹1 equals 100 paise. The API accepts positive decimal strings with at most two fractional digits and converts them to integer paise. For example, `"125.50"` becomes `12550`. Calculations use paise, and display formatting happens at the boundary.

Active transactions have no deletion time. Corrections retain before/after snapshots and increment the revision. A transaction can hold up to 1,000 correction-history entries. The service rejects further changes with HTTP 409 when the limit is reached. A deleted transaction can be restored for 30 days; expired entries are removed by cleanup. Reports and budgets derive totals from active owned transactions. Budget spending also excludes dates after the current time. No second spending balance is stored.

Use the verified session owner in every query for user-owned records. Check category access and type before saving a transaction. ObjectId validity alone does not establish ownership. Do not return password hashes, photo provider identifiers, payment signatures or private idempotency hashes in public DTOs.

## Atomic changes and recovery

- A transaction correction checks the current revision and updates the record and its history together. A stale revision returns 409.
- Payment fulfillment verifies the unique payment index and uses a MongoDB transaction to update the payment and membership together. Repeated fulfillment must not extend membership twice.
- Goal and contribution changes use revisions and MongoDB transactions. Unique slots enforce limits under concurrent creation. The private key list prevents a removed contribution from being recreated by a delayed retry. Goal deletion removes its contributions in the same transaction.
- Quota reservation uses atomic operations and scoped unique indexes. Do not replace them with a read-then-write counter.

Use a replica set or supported sharded deployment for multi-document transactions. Fail closed if transaction support is unavailable. Verify database identity, take a protected backup and verify an isolated restore before schema or index maintenance. Never restore over live data or run test seeds against a hosted database. The guarded local launcher and disposable tests use separate storage.

See [API contracts](API.md) and [model definitions](../server/src/models/).
