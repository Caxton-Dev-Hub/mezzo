# Payments module

The buyer-funding path. The buyer can only fund an escrow that is `AGREED`,
and money only ever enters the ledger from a **verified provider webhook** —
never from a client-reported "success" callback, which is why no such
endpoint exists anywhere in this module.

## Funding flow

```mermaid
sequenceDiagram
    participant Buyer
    participant API
    participant Paystack
    participant Ledger
    participant Escrow as EscrowStateMachine

    Buyer->>API: POST /payments/escrows/{id}/fund
    API->>API: assert buyer is the BUYER party, escrow is AGREED, KYC cap allows amount
    API->>Paystack: initialize transaction (price, buyer email, a fresh reference)
    Paystack-->>API: authorization_url
    API-->>Buyer: PaymentIntent (PENDING) + authorization_url

    Buyer->>Paystack: completes checkout (out of band)
    Paystack->>API: POST /payments/webhook/paystack (charge.success, signed)
    API->>API: verify HMAC-SHA512 signature over the raw body
    API->>API: dedupe on provider event id
    API->>API: match reference to a PENDING PaymentIntent, compare amount
    alt amount matches
        API->>Ledger: postTransaction (DR provider:clearing, CR escrow:holding)
        API->>Escrow: transition(AGREED -> FUNDED)
        Note over Ledger,Escrow: same DB transaction
    else amount mismatch
        API->>API: mark PaymentIntent QUARANTINED, escrow untouched
    end
```

## The buyer pays the processing fee on top of the price

Two different fees touch an escrow, and each has one payer:

| Fee | Payer | When |
| --- | --- | --- |
| Mezzo's platform fee (0.5%, capped at ₦7,500) | Seller | Deducted at release or resolution |
| The gateway's processing fee | Buyer | Added at checkout |

The holding account must equal the agreed price, because the release, refund and
split postings are all computed from it. If the gateway took its cut out of that
price, Mezzo would have to make up the difference. Flutterwave's Nigerian rate is
2% plus 7.5% VAT with no published cap, which is more than the whole platform
fee on every deal, so absorbing it would lose money on each one.

`PaymentProvider.quoteProcessingFee()` returns the fee to add. It is grossed up
(`grossUpFee()`), since the gateway charges its percentage on the total it
collects and not on the price. `PaymentIntent.amount` stays the price and
`processingFeeAmount` is stored beside it. The webhook must report exactly their
sum, or the payment is quarantined. The ledger posts only the price: the fee
passes through the gateway and is never Mezzo's money. A refund returns the full
price but not the processing fee, which the checkout says before the buyer pays.

`GET /payments/escrows/:id/intent` carries a `quote`, so the buyer sees the total
before starting a payment.

The rates are constants in each provider class. If the gateway changes its
pricing, or a buyer pays a naira escrow with a foreign card (a higher rate that is
unknown until they pay), the settled amount differs from the price and the gap
shows up in the provider float report.

The gateway dashboard must be set so that the merchant bears the fee. If it also
adds its own fee at checkout, the buyer is charged twice.

## Composing the ledger post and the state transition atomically

The prompt requires the ledger post and the `AGREED -> FUNDED` transition to
land in one DB transaction. Both `LedgerService.postTransaction()` and
`EscrowStateMachine.transition()` normally open their own transaction via
`DataSource.transaction()` — so both now accept an optional `EntityManager`
as a trailing parameter. When omitted, each behaves exactly as before
(opens its own transaction). `PaymentsService.handleWebhook()` opens one
`dataSource.transaction()` and threads that single manager through both
calls, so a failure in either one rolls back both — no state where money
moved but the escrow didn't, or vice versa.

## Two independent idempotency layers

- **Provider event id** (`PaymentWebhookEvent`, unique on `(provider,
  providerEventId)`): the first thing checked, before any interpretation of
  the payload. A replayed `charge.success` for an already-processed event id
  is a silent no-op.
- **Ledger idempotency key** (`fund:{paymentIntentId}`): a second,
  independent guarantee at the ledger layer in case the same intent is ever
  funded through two different provider events (shouldn't happen, but the
  ledger doesn't have to trust that it can't).

## A new reference for every funding attempt

Each `POST /payments/escrows/{id}/fund` while the escrow is `AGREED` creates a
new `PENDING` intent with a new `PAY-…` reference and a new checkout link. It
never hands back a previous attempt's link, and never re-initializes a
previous reference.

- **Why not return the stored link:** Flutterwave's hosted `flwlnk-…` pages
  expire. Returning the persisted link meant every retry after expiry showed
  the buyer a dead page with no way to get a working one.
- **Why not re-initialize the same reference:** providers treat the
  reference as the identity of one transaction. Paystack rejects a repeated
  reference outright, and Flutterwave integrations have hit "Transaction
  Reference already exist" when retrying with a fixed reference.

### The reference carries a random suffix, not just the sequence

`PAY-{nextval}` alone is only unique within one database, but a provider
stores references per **account**, and every environment pointing at the same
Flutterwave or Paystack account shares that namespace. A restored or rebuilt
database restarts the sequence and reissues `PAY-000001`, which the provider
has already seen — Flutterwave then serves the checkout page with "This
transaction reference already exists with a different amount or currency" and
refuses the payment. A local dev database funding through the same test key
collides the same way. So the reference is
`PAY-{nextval}-{6 hex chars}`: the sequence keeps it readable in receipts and
support conversations, and the random suffix makes it globally unique.
Payout references are already `randomUUID()` and were never affected.

Earlier attempts are left `PENDING`, not cancelled. A buyer who paid through
an older tab must still fund the escrow, and the webhook matches on the
reference, so that intent has to stay live.

That means an escrow can be paid twice: once through each open checkout. The
webhook handles it by checking the escrow state before posting anything. A
charge whose escrow is no longer `AGREED` (already `FUNDED` by another
attempt, or `CANCELLED`) quarantines its intent, exactly like an amount
mismatch. No ledger posting and no state transition happen, and the refund is
a manual admin decision. Two such webhooks racing on a still-`AGREED` escrow
are settled by the state machine: the loser's transition fails, its
transaction rolls back, the provider retries, and the retry sees `FUNDED` and
quarantines.

A double-click can't open a checkout for money already held: funding moves the
escrow out of `AGREED` in the same transaction, and `initiateFunding` refuses
any escrow that isn't `AGREED`. The admin at-risk list only flags the latest attempt per escrow as
stuck (see the `admin` README).

## Why signature verification needs `rawBody`

Paystack signs the exact bytes it sent; re-serializing the parsed JSON body
and hashing that can disagree with the original bytes (key ordering,
whitespace, number formatting). `main.ts` creates the Nest app with
`{ rawBody: true }` so Express retains the original `Buffer` on
`request.rawBody` alongside the normal parsed `body` — `WebhookSignatureService`
hashes that buffer, never the reconstructed object.

## Provider abstraction

`PaymentProvider` mirrors the `KycProvider` split from Milestone 2. One
implementation is active at a time, chosen at boot by `PAYMENT_PROVIDER`:

| `PAYMENT_PROVIDER` | Implementation | Required config |
| --- | --- | --- |
| `fake` (default) | `FakePaystackProvider` | `PAYSTACK_SECRET_KEY` |
| `paystack` | `PaystackHttpProvider` | `PAYSTACK_SECRET_KEY` |
| `flutterwave` | `FlutterwaveHttpProvider` | `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_SECRET_HASH` |

The env schema fails the boot if the selected provider's credentials are
missing, so a half-configured gateway can never serve a funding request.
`FakePaystackProvider` is an in-memory double for local dev and tests; it
speaks Paystack's shapes, which is why it reports `name: 'paystack'` and why
`fake` needs the Paystack secret (the webhook signature check uses it).
`FakePaystackProvider.seedTransaction()` is test-only surface for
`PaymentsReconciliationService` scenarios — it does not fabricate a
transaction on `initializeTransaction()`, since initializing a checkout
doesn't mean it succeeded.

### The checkout redirect target is per-transaction, not a dashboard default

Both providers redirect the buyer's browser back to a URL after checkout —
Paystack's `callback_url`, Flutterwave's `redirect_url` — passed on the
`initializeTransaction` request itself, built from `WEB_APP_URL` and
`input.escrowId` (`${WEB_APP_URL}/escrow/{escrowId}/fund`, the page
`useEscrowFunding` polls for the intent to resolve). This is required, not
cosmetic: leaving it unset falls back to whatever static default is
configured in the provider's own dashboard, which has no way to know which
escrow the buyer was funding — pointing that default at the API's webhook
path (an easy mistake, since it's the only Mezzo URL configured there)
sends the buyer's browser to a POST-only backend route and a 404 the moment
they finish paying, even though the webhook itself (a separate, correctly
configured server-to-server call) still lands and funds the escrow.

### Routing Flutterwave calls through a static-IP proxy

Flutterwave's live `/transfers` (and related) endpoints require the
caller's IP to be on an account-level whitelist, and that whitelist only
accepts single fixed addresses — not CIDR ranges. Hosts without a static
outbound IP (e.g. Render's free tier, whose outbound traffic comes from a
shared, unpredictable pool) can never satisfy that from the platform side.
`FlutterwaveHttpProvider` uses `undici`'s own `fetch` (not the Node global
one — the two aren't interchangeable across `dispatcher`, since Node's
global `fetch` is backed by its own internal, differently-versioned copy
of undici) so every request can carry a `dispatcher`. When
`FLUTTERWAVE_PROXY_URL` is set, requests route through an `undici.ProxyAgent`
pointed at that URL — a static-IP proxy service (or a self-hosted one) —
so Flutterwave sees the proxy's fixed IP instead of the host's. Left unset,
`dispatcher` is `undefined` and requests go out directly, unchanged from
before.

### Why both webhook endpoints stay mounted

`/payments/webhook/paystack` and `/payments/webhook/flutterwave` are always
routed, regardless of which provider is active, because switching providers
does not retire the intents already in flight with the old one. Each endpoint
verifies with its own scheme — Paystack an HMAC-SHA512 over the raw body,
Flutterwave a constant-time compare of the `verif-hash` header against
`FLUTTERWAVE_SECRET_HASH` — then normalizes into one
`PaymentWebhookEventInput` (`webhook-event.ts`) that the rest of the pipeline
consumes. The clearing account a funding posts against comes from
`PaymentIntent.provider` (and a payout reversal from `Payout.provider`), never
from whichever provider happens to be active now, so money always settles
against the gateway that actually took it. The currency comes from the same
row for the same reason — clearing and wallet accounts are identified per
currency (`provider:paystack:clearing:NGN`), so a payout can never be drawn
out of a balance denominated in something else. See the `ledger` README for
why the currency is part of the account's identity rather than a property of
it.

Flutterwave quotes amounts in **major** units where Paystack quotes minor
ones. The normalizer converts via `majorToMinorUnits()`, which parses the
decimal string rather than multiplying a float, and yields `null` when it
cannot parse the amount exactly — an unverifiable amount quarantines the
intent instead of funding on a guess.

### A webhook only acts on its own provider's records

Both endpoints being live means either secret could otherwise vouch for the
other gateway's payments. Intents and payouts are therefore looked up by
provider and reference together: a Paystack webhook can never fund a
Flutterwave intent, nor fail a Flutterwave payout and refund the wallet.

- **A provider with no secret rejects every webhook.** An HMAC with an empty
  key is still a valid HMAC that anyone can compute.
- **Production refuses to boot on a template placeholder.** The templates are
  published, so their values are not secrets. Leave the unused provider's keys
  blank.

## Reconciliation

`PaymentsReconciliationService.reconcile({ from, to })` pulls the provider's
transactions for a window and cross-references them against `PaymentIntent`s
by reference: a successful provider transaction with no matching intent is
an `orphanProviderReferences` entry; a `FUNDED` intent with no matching
successful provider transaction is an `unmatchedFundedIntentIds` entry. It
has no HTTP surface yet — like the ledger's own `ReconciliationService`, it's
meant to run as a scheduled (repeatable) BullMQ job; the queue
infrastructure exists as of Milestone 7 (`QueueModule`), but nothing
schedules this one on a cron yet.

## Payouts (Milestone 7)

`PayoutService` is the money-out side, symmetric with funding's money-in:
a verified seller withdraws from `user:{id}:wallet` to a bank account via
a Paystack transfer.

- **The debit happens at request time, not on confirmation.**
  `requestPayout()` posts `DR user:wallet -> CR provider:paystack:clearing`
  immediately (inside the same transaction as creating the `Payout` row),
  removing the balance from the seller's *available* wallet right away so
  two payout requests can't both spend the same money while the transfer
  is in flight. The `transfer.success` webhook only flips `Payout.status`
  to `CONFIRMED` — no further posting, because the money already moved.
  `transfer.failed` (or `.reversed`) posts the exact reverse (`DR clearing
  -> CR wallet`) as a compensating entry and marks the payout `FAILED` —
  never an in-place edit, per the ledger's own append-only rule.
- **The balance check and the debit share one lock, and both precede the
  transfer.** The debit alone cannot stop two requests spending the same
  money: the ledger has no non-negative constraint, so two requests that
  each read the balance before either posts would both pass. The balance is
  therefore read through `LedgerService.getBalanceForUpdate()`, which takes
  a row lock on the seller's wallet account inside the transaction that
  creates the `Payout` and posts the debit; a second request waits for the
  first to commit and then sees the reduced balance. The provider is only
  called after that transaction commits, so money never leaves without a
  `Payout` row and a debit behind it.
- **A refused transfer and an unknown outcome are handled differently.**
  Reversing a transfer that actually went through would pay the seller
  twice, so the providers only throw `TransferRejectedError` when the
  gateway answered with a definite refusal: a 4xx other than 408 or 429, a
  200 carrying an error status, or Paystack parking the transfer for OTP
  confirmation, which nothing here completes. That payout is reversed at
  once. Anything else (a network error, a timeout, a 5xx) leaves the payout
  `PENDING` with the money still held in provider clearing, and the seller
  sees it as pending. It is not looked up straight away, because a request
  that timed out can still reach the gateway a moment later and an early
  "not found" would be wrong.
- **Staff wallets cannot be paid out.** Money in a staff wallet is float an
  admin advanced for cash top-ups, and the staff member still owes it. The
  role is read from the database rather than the token, and the check sits in
  `requestPayout()` so an admin's retry goes through it too.
- **Stale pending payouts are settled by asking the provider.** Every 15
  minutes the `payout-settlement` queue runs `settleStalePendingPayouts()`,
  which looks up each payout still `PENDING` after 30 minutes by its
  reference (`getTransferStatus()`). Sent means `CONFIRMED`; failed, or a
  reference the gateway has never seen, means the same reversal as a
  `transfer.failed` webhook; still processing means wait for the next run.
  This also settles payouts whose webhook never arrived. A lookup that
  fails changes nothing, so a gateway outage only delays settlement.
- **Idempotency is the caller's `idempotencyKey`, not a generated one.**
  Unlike funding (where the API generates the Paystack reference),
  `requestPayout()` takes a client-supplied `idempotencyKey` and looks up
  an existing `Payout` by it before ever calling Paystack again — a
  network retry on the *client* side (button double-click, a timed-out
  request that actually succeeded) replays the same key and gets back the
  original payout instead of a second transfer. The lookup is scoped to
  the requesting seller, so a key can never return another seller's
  payout, and two requests racing on one key resolve to the payout that
  committed first instead of failing on the unique index.
- **A failed payout can be retried once.** The retry's idempotency key is
  `payout-retry:<payoutId>`, so the unique index allows one per payout, even
  for two admins clicking at the same moment. It used to be random, and each
  click paid the seller again out of their own wallet. If the retry fails it
  is a failed payout of its own, and that is the one to retry next.
- **Same webhook endpoint as funding.** Both gateways post `charge.*` and
  `transfer.*` events to one configured URL in real life, so a provider's
  webhook endpoint stays the single entry point for both;
  `PaymentsService.processWebhook()` branches on the normalized event `kind`
  and delegates transfers to `PayoutService.handleTransferWebhook()` after
  the same signature-verification and provider-event-id dedupe every other
  webhook goes through.
- **KYC-gated, not capped.** `requireTier(sellerId, TIER_1)` mirrors
  funding's minimum tier; unlike funding there's no per-tier amount cap
  here (the milestone doesn't specify one for payouts), only the wallet
  balance check (`InsufficientWalletBalanceError`).

## Saved, provider-verified payout accounts

A seller adds a payout account once (`PUT /payouts/account`) instead of
retyping bank details on every withdrawal. `bankCode` must come from
`GET /payouts/banks` (the provider's own bank list) — `SavePayoutAccount`
rejects any code that isn't in that list (`UnknownBankError`) rather than
trusting a client-typed code the gateway would reject later at transfer
time. The account holder name is never taken from client input either: it
is always resolved from the provider (`resolveAccount`, backed by
Flutterwave's `/accounts/resolve` or Paystack's `/bank/resolve`) and that
resolved name is what gets stored as `PayoutAccount.accountName` — so
"verifying the account" means confirming the bank itself recognizes the
number, not just checking the field isn't empty. `POST
/payouts/verify-account` exposes the same resolution as a preview so the
frontend can show the resolved name before the seller commits to saving it.

### The bank list is sorted by the API, not by each caller

`listBanks()` sorts the provider's list by name with `localeCompare` before
returning it. Providers return their bank lists in their own order (roughly
by bank code), which is useless to a seller hunting for their bank among
hundreds of entries, and case-sensitive sorting would strand lowercase
microfinance names after `Zenith`. Sorting here rather than in the web app
keeps one ordering for every caller, so the frontend renders the list as it
arrives and only filters it.

`requestPayout()` re-resolves the saved account against the provider again,
immediately before transferring, and compares the freshly resolved name to
the one stored at save time (whitespace/case-insensitive). A mismatch
throws `PayoutAccountVerificationMismatchError` and blocks the transfer
rather than sending money to an account that no longer resolves to the name
the seller verified — accounts can be reassigned or renamed at the bank
between saving and withdrawing, and re-checking is cheap compared to a
misdirected payout. `PayoutAccountNotConfiguredError` covers the simpler
case: no saved account at all.

## Read surface for the money screens (Frontend Milestone F4)

Three read-only endpoints exist purely so the web client can render the
money surfaces. They compute, never mutate.

- `GET /wallet` — the three balances, each carrying its own currency and
  deliberately never collapsed into one number:
  - `available` — the derived balance of `user:{id}:wallet`.
  - `pending` — the sum of the user's `PENDING` payouts. This is money
    already debited from the wallet and sitting in provider clearing
    until the transfer webhook confirms, so it is genuinely neither
    available nor held.
  - `heldInEscrow` — the summed holding balances of every escrow the user
    is a party to. Settled escrows contribute zero, so no state filter is
    needed.
- `GET /wallet/activity` — recent money movement in human terms. It is a
  union of two sources, because no single one tells the whole story: the
  ledger entries on the user's own wallet account (release, refund,
  dispute settlement, payout, payout reversal — the kind is read off the
  posting's idempotency key prefix) plus the user's `FUNDED` payment
  intents, since funding an escrow debits the provider and credits the
  escrow holding account and so never touches the buyer's wallet account
  at all.
- `GET /payments/escrows/{id}/intent` — the latest payment intent for an
  escrow, party-gated. The funding screen polls this to distinguish
  "checkout not started" from "waiting on the webhook" from "quarantined",
  none of which are visible in the escrow state alone.

`WalletService` lives in this module rather than in `ledger` because two
of the three balances come from `Payout` and `PaymentIntent`, which this
module owns; it reads ledger balances only through `LedgerService`'s
public API. `PLATFORM_CURRENCY` is `NGN`: the wallet reports one currency
at a time, and there is no second-currency product surface yet.

## Products react to settled payments through `PaymentPurposeRegistry`

Once a charge webhook has settled an intent, `PaymentsService` hands it to `PaymentPurposeRegistry.settle`. That call runs every handler registered for the intent's `fundingType`, inside the same transaction as the ledger post. Products register their handlers at module init. Charge's `OutstandingBalanceHandler` uses this to collect unpaid rental debt from a wallet top-up. Platform never imports product code to do this, which keeps it inside the boundary rules (see `docs/architecture/escrow-charge-separation.md`, section 3.2).

- **Handlers run inside the webhook's transaction, not on events.** A crash between the wallet credit and the debt collection must not leave the money half-moved. An event emitter would run the handler after the commit.
- **Debt is collected only on a wallet top-up.** This code used to clear rental debt after an escrow funding too. An escrow payment goes into escrow holding and never touches the wallet, so on that path it was spending wallet money the customer had not just added.

## Wallet top-ups are credited net of the provider's fee

The customer pays the processing fee out of the deposit. Crediting the full
deposit would promise customers money the gateway never handed over, and every
top-up would widen the float shortfall.

- **The amount comes from the provider, not a rate table.** After a top-up
  webhook, `SettledAmountService` verifies the transaction with the gateway
  that took it (Flutterwave's `amount_settled`, Paystack's `amount - fees`).
  Fee rates, caps and taxes change and differ by payment method, so a rate
  kept here would drift. Fractions of a kobo are dropped, never credited.
- **The fee is visible in the ledger.** The posting debits clearing with the
  gross, credits the wallet with the net and credits clearing with the fee.
  Clearing therefore ends at what the gateway actually holds.
  `PaymentIntent.amount` stays the gross, because that is what the customer
  was charged and what the webhook amount is checked against.
- **An unconfirmed settlement is retried, not guessed.** If verification fails
  the webhook returns 503 and records nothing, so a redelivery processes it
  from scratch. Flutterwave only redelivers when webhook retries are enabled
  in its dashboard, so that setting must be on.
- **Escrow funding is confirmed the same way.** The gateway must confirm a
  successful charge for the reference before an escrow moves to `FUNDED`, so
  a leaked webhook secret alone cannot fund one. An unconfirmed charge gets
  the same 503 and retry.
- **Escrow funding is not netted.** The holding account must equal the agreed
  price (see above), so the platform still absorbs the fee on that path.

## Direct wallet top-up is validated by the shared schema

`POST /wallet/fund` validates its body with `fundWalletSchema` from
`@mezzo/shared-types`: an integer kobo amount between ₦100 and ₦100,000.
The charge app's add-funds form imports the same schema. The bounds used to
be checked inside `WalletService` with plain `Error`s, which the exception
filter turned into 500s, and a missing amount slipped through to the
provider. Validating at the boundary gives the client a 400 with field
errors, and the service only ever sees a well-formed amount.

## Provider float reconciliation

`ProviderFloatService` answers one question: does the money Paystack and
Flutterwave say they are holding match what our ledger says they hold?
The ledger already tracks the answer's left-hand side — every verified
funding debits `provider:{name}:clearing` and every payout credits it, so
that account's derived balance *is* our claim on the provider. Nothing
compared it to the provider's own number, which is where a silently
failed transfer or an out-of-band refund would first show up.

It is deliberately separate from `PaymentsReconciliationService`, which
matches individual transactions to intents. That catches a missing row;
this catches a wrong total, and the two fail independently.

The service reaches for `PaystackHttpProvider` and `FlutterwaveHttpProvider`
directly rather than through the injected `PAYMENT_PROVIDER` token. That
token resolves to exactly one provider, but float outlives the switch: a
balance stranded at the provider we migrated away from is precisely the
balance worth watching, and it would be invisible through the token.

A provider is only called when its secret key is set, so switching
`PAYMENT_PROVIDER` never turns the other one's row into an error — it
reports `UNCONFIGURED` and still shows the clearing balance, which is the
number that matters when no live figure is available. Under
`PAYMENT_PROVIDER=fake` no live HTTP call is made at all; the paystack row
reads `FakePaystackProvider`, so local and e2e runs exercise the reporting
path without touching a real API.

Drift is reported as a `SURPLUS`/`SHORTFALL` status plus a non-negative
`Money`, never a signed integer. `Money` refuses negative amounts by
construction, and a bare signed number in a JSON body is exactly the kind
of value that gets read with the wrong sign convention on the other side.

Provider failures degrade rather than propagate: an unreachable provider
yields `UNAVAILABLE` for that row alone, because one provider being down
is not a reason to withhold the other's balance from an admin.

## Staff wallets cannot be funded online

Only an admin may credit a staff wallet, so `WalletService.initiateFunding()`
refuses `STAFF` accounts. A payment started before the person became staff can
still settle afterwards, so the webhook checks the role again and quarantines
the intent. The money has already reached the provider, and quarantine leaves an
admin to refund it or credit it by hand. Escrow releases and refunds are not
blocked, because that would trap money the person is owed.
