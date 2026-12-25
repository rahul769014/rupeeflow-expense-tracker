# Database and data integrity

MongoDB stores documents. Mongoose defines their fields and indexes. A document has an `_id` identifier. An ObjectId reference points to another document; the app must still check that the current user owns the record.

![Database relationships](assets/diagrams/database-relationships.svg)

## Collections

| Collection | Important fields and purpose |
| --- | --- |
| `users` | Name, normalized email, password hash, session version, optional photo reference, Pro flags and expiry |
| `categories` | Name, slug, income/expense type, default flag and optional user reference |
| `transactions` | User and category references, type, integer `amountPaise`, date, optional method and note, deletion time and revision |
| `payments` | User reference, order and payment IDs, amount in paise, currency, status, verification time and method |
| `budgets` | User and category references, UTC month start and integer limit in paise |
| `savingsGoals` | User reference, title, target paise, optional target date, slot and revision |
| `savingsGoalContributions` | User and goal references, amount in paise, UTC date, optional note, revision and idempotency key |
| `moneyGuideConversations` | User reference, title, script, bounded messages and context, optional expiry |
| `aiQuotas` | User or global scope, metric, time window, usage and expiry |

The user has many transactions, payments, budgets and goals. A transaction refers to a category. A goal has separate contribution documents. Correction snapshots are embedded in the transaction; conversation messages are embedded in the conversation. Default categories may have no user reference.

## Indexes and constraints

The model files contain the full definitions. MongoDB also creates an identifier index for each collection.

| Collection | Main index keys and options |
| --- | --- |
| users | Unique email |
| categories | Unique slug + type + user; type + default flag |
| transactions | User + date + ID; user + type/date, category/date, payment method/date and deletion time; active user + amount + ID; deletion time for cleanup |
| payments | Unique order ID; user + creation time; unique payment ID when it is a string |
| budgets | Unique user + month start + category |
| savingsGoals | Unique user + slot; user + ID |
| savingsGoalContributions | Unique user + goal + slot and user + goal + idempotency key; user + goal + ID |
| moneyGuideConversations | User + update time + ID; expiry with TTL |
| aiQuotas | Unique user/window or global metric/window by scope; provider-window metric by scope; expiry with TTL |

TTL means time to live. MongoDB removes expired documents asynchronously, not necessarily at the exact expiry instant. Some indexes are partial or sparse, so they apply only to matching documents.

- The active amount index includes the ID as a tie-breaker for stable sorting.
- Unique payment IDs help prevent duplicate fulfillment.
- Goal and contribution slots enforce bounded storage. Contribution idempotency keys are unique per goal and user.

See `server/src/models/` for exact keys, partial filters and TTL options. Indexes cost storage and write work. Apply schema and index changes only after a verified backup and compatibility review.

## Financial rules

₹1 equals 100 paise. For example, the input string `"125.50"` becomes `12550` paise. The server validates amounts and calculates totals with integers. Formatting happens separately.

Active transactions exclude records with a deletion time. Corrections retain before/after snapshots and use revisions to detect conflicts. A deleted transaction can be restored within 30 days; scheduled cleanup removes expired soft deletes. Reports and budgets derive spending from active records rather than storing a second editable total.

Savings contributions never create transactions or transfer money. Goal progress is derived from contributions and can exceed the target. Payment fulfillment uses a database transaction and a unique payment ID to avoid extending membership twice.

## Safety and recovery

Use a replica set for operations that need MongoDB transactions. Verify database identity, take a protected backup and verify an isolated restore before maintenance. Never restore over live data or run test seeds against a hosted database. Local development and automated test storage are separate. The guarded launcher checks the configured local identity before starting.
