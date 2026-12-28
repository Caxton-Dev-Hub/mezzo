# Staff Cash Module

Lets staff take cash at the counter and add it to a customer's wallet, and tracks the cash each staff member owes until an admin confirms receiving it.

## Design Decisions

### Why a limit instead of a prepaid float

Funding staff in advance would create money in the ledger before any cash arrived, and someone would have to reconcile both the float and the cash. Instead, cash taken is recorded as money the staff member holds, and an admin sets the most they can hold. Top-ups stop at the limit, which also caps what can be lost to missing cash or invented top-ups.

A staff member without a limit row has a limit of zero, so nobody can take cash until an admin allows it. Lowering a limit below the cash already held blocks new top-ups and leaves the debt alone.

### Why the ledger account is per staff member

`shop:<id>:cash` cannot show who holds the money when several people share a shop. A top-up posts DR `staff:<id>:cash` / CR the customer's wallet. A handover posts DR `treasury:main` / CR `staff:<id>:cash`. What a staff member owes is always the ledger balance and is never stored a second time. Accessory sales still post to the shop's cash account and do not count towards this limit.

### Why the limit row is locked

Every top-up, handover and limit change locks the staff member's `staff_cash_limits` row first. Two top-ups sent together therefore cannot both pass the limit check. The row always exists by the time cash can move, unlike the ledger account, which is created on first use.

### Why repeated requests are safe

Each form submission carries an idempotency key that is unique per staff member. Repeating it returns the first result. Reusing it for a different customer, shop or amount is rejected, so a client bug cannot hide a missing top-up.

### Who can receive cash

Only active `USER` accounts. Staff cannot credit themselves, a colleague or an admin. Staff wallets can only be credited by an admin, and payments refuses online top-ups for them (see the payments README).

### Why cash also clears debts

A cash top-up calls the same `OutstandingBalanceHandler.collect()` as an online one, in the same transaction. Otherwise a customer could pay cash and still be blocked at checkout. The amount collected and the resulting balance are saved on the top-up, so the customer's message and a repeated response always match what happened.

### Why handovers cannot be undone here

A wrong entry is corrected with an audited ledger adjustment from the admin console, never by editing or deleting a row.

## Endpoints

- `POST /staff-cash/topups` - Record cash and credit a customer (STAFF)
- `GET /staff-cash/me` - Own cash held, limit and history (STAFF)
- `GET /staff-cash` - Every staff member's cash, including former staff who had a limit (ADMIN)
- `GET /staff-cash/:staffId` - One staff member with history (ADMIN)
- `PUT /staff-cash/:staffId/limit` - Set the limit, with a reason (ADMIN)
- `POST /staff-cash/:staffId/handovers` - Confirm cash received (ADMIN)
