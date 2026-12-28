# Staff Cash Module

Lets staff take cash at the counter and move the same amount from their own wallet to a customer's, and tracks the cash each staff member owes until an admin confirms receiving it.

## Design Decisions

### Why top-ups come out of the staff wallet

An admin credits the staff wallet as a float, and each top-up lowers it. The wallet is the only cap on what a staff member can sell. This replaced a separate cash limit, because staff and admins expected the wallet to go down and had to track two unrelated numbers.

A handover does not refill the wallet. An admin credits it again when they want the staff member to keep selling.

### Why a float is an advance and not treasury money

No cash has arrived when an admin credits a staff wallet, so booking it to treasury would count the same money twice once the cash is handed over. The debt sits in the ledger accounts below and is never stored a second time:

| Step | Debit | Credit |
|---|---|---|
| Admin credit | `staff:<id>:advance` | staff wallet |
| Top-up | staff wallet, `staff:<id>:cash` | customer wallet, `staff:<id>:advance` |
| Handover | `treasury:main` | `staff:<id>:cash` |

What a staff member owes is `advance` plus `cash`. If they spend the float on their own rental, the advance stays owed and an admin settles it with a ledger adjustment. Accounts are per person because `shop:<id>:cash` cannot show who holds the money when several people share a shop. Accessory sales still post to the shop's cash account.

### Why only advanced money can be sold

The most a staff member can sell is the smaller of their wallet and their advance. Wallet money that was not advanced, such as a balance from before they became staff, is their own. Selling it would record a debt they do not have.

Staff wallets credited before this rule were booked to treasury. To make that money sellable, post a ledger adjustment that debits `staff:<id>:advance:NGN` and credits `treasury:main:NGN`.

### Why the wallet account is locked

A top-up locks the staff wallet's ledger account before reading the balance, so two top-ups sent together cannot both spend it. A handover locks the cash account for the same reason. Admin credits post to the wallet before the advance so they take locks in the same order as top-ups and cannot deadlock with them.

### Why repeated requests are safe

Each form submission carries an idempotency key that is unique per staff member. Repeating it returns the first result. Reusing it for a different customer, shop or amount is rejected, so a client bug cannot hide a missing top-up.

### Who can receive cash

Only active `USER` accounts. Staff cannot credit themselves, a colleague or an admin. Staff wallets can only be credited by an admin, and payments refuses online top-ups for them (see the payments README).

### Why cash also clears debts

A cash top-up calls the same `OutstandingBalanceHandler.collect()` as an online one, in the same transaction. Otherwise a customer could pay cash and still be blocked at checkout. The amount collected and the resulting balance are saved on the top-up, so the customer's message and a repeated response always match what happened.

### Why handovers cannot be undone here

A wrong entry is corrected with an audited ledger adjustment from the admin console, never by editing or deleting a row.

## Endpoints

- `POST /staff-cash/topups` - Record cash and move the amount from the staff wallet to a customer (STAFF)
- `GET /staff-cash/me` - Own cash held, limit and history (STAFF)
- `GET /staff-cash` - Every staff member's cash, including former staff who have held a float or cash (ADMIN)
- `GET /staff-cash/:staffId` - One staff member with history (ADMIN)
- `POST /staff-cash/:staffId/handovers` - Confirm cash received (ADMIN)
