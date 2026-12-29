# Rentals Module

Manages powerbank rentals, checkout/checkin lifecycle, overdue accrual, and replacement charges for the Mezzo charge powerbank system.

## Design Decisions

### Checkout requires phone verification

Checkout blocks users who have not verified their phone number. The phone verification check occurs before all other checkout prerequisites (customer record, outstanding balances, powerbank availability) to ensure the business can reach customers when rental time elapses and powerbanks need to be returned to physical shops. Without a verified phone number, the business cannot contact customers for follow-up, increasing the risk of unreturned or lost powerbanks.

This check applies to all rentals, not just the first one: if a user's phoneVerifiedAt is null, they cannot rent until they verify their phone via POST /auth/phone/verify. Users receive a 403 response with the message "Phone number must be verified before renting a powerbank" if they attempt checkout while unverified.

### Phone verification can be waived per user

An admin can waive the phone check for one customer, for example when SMS codes are not reaching them. Checkout asks the customers module for the waiver. It never sets `phoneVerifiedAt`, so removing the waiver restores the check.

### Checkout requires a customer record taken by staff

Nobody can rent until staff have saved their photo and address (see the customers module). This applies to staff checkouts and to customers renting in the app, so a first-time customer has to visit a counter once and can rent alone after that. It replaced the approved ID upload, which no longer blocks a rental. The Charge app only tells customers to head to a shop.

### Checkout blocks outstanding balances

Checkout requires users to have zero uncleared outstanding balances before renting a new powerbank. This prevents accumulation of uncollectable debt and ensures customers settle previous charges before creating new rental obligations. The alternative (allowing rentals with outstanding balances) would increase financial risk, particularly for high-volume repeat customers.

### Checkout refuses a customer who already has a late powerbank

A customer whose rental is past its due time, or unreturned, cannot start another one until the unit is checked in. The outstanding balance check does not cover this: late fees are taken from the wallet, so a customer with money in it has no debt and could keep collecting powerbanks. The due time is compared directly, because the overdue job only marks a rental late once an hour.

A rental stops counting once its replacement has been charged, because the customer has then paid for the unit. A reversed replacement counts again. Customers can still hold several powerbanks at once as long as none is late.

### Checkout requires the base rate up front

Checkout refuses to start a rental when the wallet holds less than the base rate. The base charge moves wallet funds into the rental's holding account inside the same transaction that creates the rental, and the ledger does not stop a wallet going negative on its own, so without this check a customer could rent with an empty wallet and the shortfall would never be collected.

### Checkout trusts the token, not the request body

A customer can only start a rental for their own account, and staff can only start rentals at shops they are assigned to. The powerbank must belong to the shop named in the request. The `customerEmail` and `shopId` fields exist for staff-assisted checkout at the counter, so without these checks any signed-in user could charge another person's wallet or book a unit at a shop it is not in.

### Every wallet charge reads a locked balance

Checkout, overdue accrual, replacement charges and debt collection each
check the wallet and then debit it. The ledger lets an account go negative,
so two of these running at once for the same customer could both pass the
check and overdraw the wallet. Each one reads the balance through
`LedgerService.getBalanceForUpdate()` with its own transaction's manager,
which locks the wallet account until that transaction commits. The next
charge waits and then sees the reduced balance. Reading through the manager
also means each check sees postings made earlier in the same transaction.

### Revenue is recognised when a rental closes

The base charge is held in `holding:rental:<id>` while a rental is open, so it can still be reversed if something goes wrong at the counter. Check-in, mark-unreturned and the overdue job reaching the 24-hour cap all move it to `platform:rental_revenue` under the idempotency key `rental-base-recognize:<id>`, which is what the revenue dashboard reads. The shared key means an unreturned rental that is checked in later does not post revenue twice, and a `RETURNED` rental cannot be checked in again, so its return time is never overwritten.

The overdue job used to skip this step, which left the base charge of every rental that hit the cap in holding. `RecognizeStuckRentalBaseCharges` posts the missing revenue for those rentals, dated when the migration runs.

### An unreturned powerbank can still come back

`UNRETURNED` means late, not gone. Staff check the unit in as usual, which closes the rental and stops an admin from charging a replacement for a powerbank that is back on the shelf. A replacement charged before the return stays in place until an admin reverses it, because refunding is a decision for a person.

Check-in only moves the powerbank to `CHARGING` if it is still `UNRETURNED` or `LOST`. Staff may already have put it back in circulation by hand, and it may be out with another customer.

### Staff see only their shops

Listing, reading, checking in and marking a rental unreturned are limited to the shops a staff member is assigned to. Customers only see their own rentals, and admins see everything. Scoping lives in the service rather than a guard because the shop is only known after the rental is loaded.

### A returned powerbank goes on charge, not back up for rent

Check-in sets the powerbank to `CHARGING` rather than `AVAILABLE`. A returned unit is usually flat, and renting it straight out would hand the next customer a powerbank that cannot charge their phone. Staff mark it available (`PATCH /powerbanks/:id/mark-available`) once it is full, so only charged units appear in the available list or can be checked out.

### Unreturned rentals are listed with the customer's referrer

`GET /rentals/unreturned` (admin only) lists every `UNRETURNED` rental, oldest due date first, with the powerbank number, the customer and the user who referred them (see the referrals section of the users README). Recovering a unit usually starts with someone who knows the customer, and the referrer is the one link to them that the system records. The lookups are batched: one query each for powerbanks, customers and referrer emails, whatever the number of rentals.

### Overdue accrual runs hourly vs real-time

The overdue accrual job runs every hour via BullMQ repeatable job (`0 * * * *`) rather than computing charges in real-time on every request. This balances responsiveness with database and ledger load: hourly granularity provides acceptable latency for customers (fees are transparent and capped) while avoiding the overhead of per-request accrual checks across all active rentals. Real-time accrual would require either expensive queries on every rental read or complex event-driven triggers.

### A rental keeps the late fee it started with

Checkout copies the hourly fee and its cap onto the rental, and accrual reads them from there. Accrual compares what should have been charged so far with what was charged, so reading the current price would bill a price rise for hours already paid, and charge customers a fee they never agreed to. The app shows a rental's own fees for the same reason.

### One failing rental does not stop the others

The overdue job charges each rental in its own transaction and logs a failure instead of throwing. Before this, one bad row stopped the run and every rental after it went uncharged, every hour. The next run retries the failed one, and catches up on the hours it missed.

### Accrual uses idempotency keys with hoursOverdue

Each overage charge posts to the ledger with an idempotency key of `rental-overage:{rentalId}:{hoursOverdue}`. This ensures exactly-once semantics even if the accrual job runs multiple times for the same hour milestone (e.g., due to worker restart, job retry, or scheduler drift). The key includes `hoursOverdue` so that each hourly increment is a distinct transaction: hour 1 posts 2500 kobo, hour 2 posts another 2500 kobo, and so on. Without the hour component, re-running the job at hour 12 would incorrectly skip all charges after the first one.

The accrual logic computes the total charge that should have been posted (`hoursOverdue` times the rental's hourly fee, capped at its maximum) and subtracts the sum of existing overage charges to derive the delta. This ensures late or skipped job runs catch up correctly: if the job doesn't run at hour 3 but runs at hour 4, it posts 10000 kobo (4 * 2500) minus any previously posted charges.

### Replacement charges take what the wallet holds and record the rest as debt

When a powerbank is marked lost or stolen, the replacement charge is recorded immediately whatever the wallet balance. Whatever the wallet holds, up to the replacement price, is debited straight away under `rental-replacement:<rentalId>`. Only the remaining deficit becomes an `OutstandingBalance`, which is collected on the customer's next wallet top-up. Recording the full price as debt even when the customer had part of it would have left money sitting in their wallet while checkout stayed blocked for a debt larger than they actually owed.

A replacement can only be charged on an `UNRETURNED` rental, and only once: a second attempt is rejected with a conflict, because each attempt would otherwise add another debt for the same unit.

### Debts are collected by a handler registered with payments

`OutstandingBalanceHandler` registers with platform's `PaymentPurposeRegistry` for `WALLET` intents. When a top-up settles, it collects open debts in the top-up's currency, oldest first, from the wallet. It reads the balance inside the top-up's transaction, so the new credit counts. It stops at the first debt the wallet cannot cover in full rather than skipping ahead, so debts are always cleared in the order they were incurred. Each collection posts wallet → `platform:rental_revenue` under `clear-balance:<debtId>`, so a replayed webhook cannot collect the same debt twice. Staff cash top-ups call the same `collect()` directly (see the staff-cash module). Escrow payments do not trigger collection, because they never pass through the customer's wallet.

### Reversal refunds exactly what was paid

A reversal refunds what was paid upfront from the wallet, plus the deficit if a later deposit has already collected it. A deficit that is still unpaid is simply cleared, because the customer never paid it. The charge is stamped with `reversedAt`, and a second reversal is rejected. Without that stamp, a repeat reversal would see the debt as already cleared, treat it as collected, and refund it a second time.

## Pricing

- Base rate: 600 NGN (60000 kobo) for 24 hours, charged at checkout
- Overdue rate: 25 NGN per hour (2500 kobo), starting when the 24-hour period expires
- Maximum overage: 600 NGN (60000 kobo) over 24 overage hours
- Maximum total per rental: 1200 NGN (120000 kobo)

At the 48-hour mark (24 hours rental + 24 hours overage), the rental transitions to `UNRETURNED` and no further charges accrue. The rental then appears in the follow-up queue for admin and staff to contact the customer.

## State Transitions

- `ACTIVE`: Rental created at checkout, base charge posted
- `OVERDUE`: First overage charge posted (rental past due date, under 24 overage hours)
- `UNRETURNED`: 24 overage hours elapsed, capped at maximum charge
- `RETURNED`: Customer returned powerbank, checked in by staff, from any of the states above

Powerbank status mirrors rental status: `AVAILABLE` → `RENTED` → `OVERDUE` → `UNRETURNED` (or `RETURNED`).

## Audit Trail

All staff and admin actions (checkin, mark unreturned, charge replacement, reverse replacement) are logged via `AuditService` with actor ID, entity type, entity ID, reason, and before/after state snapshots.
