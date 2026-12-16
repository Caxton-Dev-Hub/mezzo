# Proposal: Separating Mezzo Escrow and Mezzo Charge in the API

**Status:** Approved 2026-12-15. Phases 0–1 done; phases 2–7 pending
**Date:** 2026-12-15
**Scope:** `apps/api` (plus route changes in `apps/web`, `apps/charge` and `packages/shared-types`)

---

## 1. Why

`apps/api` serves two products from one flat list of 29 modules in `app.module.ts`. Nothing in the code says which module belongs to which product, and the two products have started reaching into each other:

| Coupling today | Where | Problem |
|---|---|---|
| Payments webhook clears **rental** outstanding balances | `payments/payments.service.ts` → `rentalRevenueRef()` | Escrow payment code knows about Charge debts |
| Payments funds **escrows** directly | `payments/payments.service.ts` → `EscrowService`, `EscrowStateMachine` | Shared payment rails are tied to Escrow |
| Wallet balance computes `heldInEscrow` | `payments/wallet.service.ts` → `EscrowService` | A Charge customer's wallet call loads escrow data |
| Ledger knows every product's account refs | `ledger/account-refs.ts` (escrow + rental refs) | Each new product must edit the core ledger |
| Profile stats query escrow state | `users/profile.service.ts` → `EscrowState` | Identity depends on a product |
| Shops/users use evidence storage | `shops`, `users` → `evidence/storage` | Charge depends on an Escrow module for S3 uploads |
| One `admin` module for everything (1,048-line service) | `admin/admin.service.ts` imports from 17 modules | Admin for both products in one class: big blast radius and hard to test |
| Charge routes have no namespace | `/shops`, `/rentals`, `/powerbanks`, `/accessories`, `/admin/charge/*`, `/admin/dashboard/*` | No way to tell a Charge endpoint from an Escrow one, or to rate-limit, monitor or split them separately |
| Charge has no e2e tests | `test/e2e/` (26 specs, none for rentals/shops) | Rental money movement is covered only by unit tests (CLAUDE.md requires coverage of every money movement) |

The goal is a structure where **each product can change without touching the other**, and the parts both genuinely share (identity, money, payments rails) have a single owner.

---

## 2. Target architecture

Three **bounded contexts** inside the existing NestJS modular monolith: one shared **platform** kernel and two **product** contexts.

```
                ┌───────────────────────────┐     ┌───────────────────────────┐
  apps/web ───► │      Escrow context       │     │      Charge context       │ ◄─── apps/charge
                │  /escrow/*                │     │  /charge/*                │
                │  escrow · evidence · chat │     │  shops · rentals          │
                │  disputes · arbitration   │     │  powerbanks · accessories │
                │  receipts · stellar       │     │  pricing · verifications  │
                │  whatsapp bot · waitlist  │     │  charge-admin             │
                │  escrow-admin             │     │                           │
                └─────────────┬─────────────┘     └─────────────┬─────────────┘
                              │   ✗ no imports between products  │
                              ▼                                 ▼
                ┌─────────────────────────────────────────────────────────────┐
                │                      Platform kernel                        │
                │  /auth  /users  /profiles  /wallet  /payments/webhook  /kyc │
                │  identity (auth, users, kyc) · ledger · payments · wallet   │
                │  storage · notifications · settings · audit · platform-admin│
                │  config · database · redis · queue · observability · health │
                └─────────────────────────────────────────────────────────────┘
```

### Dependency rules (enforced in CI, not by convention)

1. `platform/**` **never** imports from `escrow/**` or `charge/**`.
2. `escrow/**` and `charge/**` **never** import from each other.
3. Products import platform code **only through each platform module's `index.ts`** (its public API), never deep paths like `platform/ledger/entities/...`.
4. Where platform needs product behaviour (e.g. "a payment succeeded, now fund the escrow"), the **product registers a handler with platform** (dependency inversion). Platform never calls the product directly.

Enforced by `scripts/check-boundaries.mjs`, which needs no dependencies and runs in the pre-commit hook and the CI lint job. Imports that broke the rules before it existed are listed in `apps/api/boundary-baseline.json`. A *new* violation fails the check, and so does a baseline entry that has been fixed but not removed, so the baseline only shrinks. Regenerate it with `node scripts/check-boundaries.mjs --update` after removing violations, never to admit new ones.

### Folder layout

```
apps/api/src/
  main.ts
  app.module.ts                    composes PlatformModule + EscrowModule + ChargeModule

  platform/
    config/                        base env schema
    database/                      DataSource, migrations (single history), json-store
      entities/                    platform-owned entities only
    redis/  queue/  observability/  health/  audit/
    common/                        Money, filters, guards, decorators (product-agnostic only)
    identity/
      auth/  users/  kyc/          KycTier lives on User, so KYC is platform
    ledger/                        double-entry core + AccountRefRegistry
    payments/                      providers (Paystack, Flutterwave, fake), PaymentIntent,
                                   webhook ingest, PaymentPurposeHandler registry, payouts
    wallet/                        balances, top-up, WalletBalanceContributor registry
    storage/                       moved out of evidence/
    notifications/                 incl. WhatsApp *transport* client
    settings/
    admin/                         users, ledger, payment intents, payouts, KYC queue, audit, settings

  escrow/
    escrow.module.ts               mounts everything under /escrow via RouterModule
    escrow/  evidence/  chat/  disputes/  arbitration/
    receipts/  stellar/  whatsapp/ (bot + inbound)  waitlist/
    admin/                         escrows, at-risk, force release/refund, disputes, chat moderation
    ledger-refs.ts                 escrow:<id>:holding, platform:fee_revenue
    funding.handler.ts             PaymentPurposeHandler for ESCROW_FUNDING
    escrow-wallet.contributor.ts   contributes heldInEscrow to /wallet
    database/entities/             escrow-owned entities

  charge/
    charge.module.ts               mounts everything under /charge via RouterModule
    shops/  rentals/  powerbanks/  accessories/  pricing/
    admin/                         overdue/unreturned, shop revenue, dashboards, pricing, verifications
    guards/shop-access.guard.ts    STAFF scoping is a Charge concept
    ledger-refs.ts                 holding:rental:<id>, platform:rental_revenue
    outstanding-balance.handler.ts PaymentPurposeHandler for WALLET_TOPUP debt clearing
    database/entities/             charge-owned entities

  test/e2e/
    platform/  escrow/  charge/
```

---

## 3. Key design decisions

### 3.1 One shared account and one wallet across products
A person is one `User` with one NGN wallet (`user:<id>:wallet:NGN`), whether they rent a powerbank or fund an escrow. Identity, wallet and ledger are platform. Products **post to** the shared ledger using their own account refs.
*Alternative rejected:* separate user tables per product. This duplicates auth and KYC, and splits a customer's money across two wallets.

### 3.2 Payment webhooks use a synchronous handler registry, not events
Today the webhook credits the wallet and funds the escrow **in one DB transaction**. That atomicity must survive the split. Platform `payments` defines:

```ts
interface PaymentPurposeHandler {
  readonly purpose: PaymentPurpose;
  onSettled(intent: PaymentIntent, manager: EntityManager): Promise<void>;
}
```

Escrow registers `ESCROW_FUNDING`. Charge registers a `WALLET_TOPUP` follow-up that clears outstanding rental balances. Both run inside the webhook's transaction.
*Alternative rejected:* `EventEmitter` events. They run outside the transaction, so a crash between the wallet credit and the escrow funding leaves inconsistent money state.

### 3.3 Ledger account refs are registered by products
`ledger/account-refs.ts` keeps only platform refs (wallet, provider clearing, treasury). Each product registers its patterns and builders at module init through an `AccountRefRegistry`. The `LedgerAccountType` Postgres enum stays centrally defined, because it is a DB column type. A new product adds enum values in a migration, which is an explicit, reviewable step.

### 3.4 Wallet balance is composed, not hard-coded
`GET /wallet` returns `available` and `pending` from platform, plus a section added by each registered `WalletBalanceContributor` (Escrow contributes `heldInEscrow`). The response shape `apps/web` relies on is unchanged.

### 3.5 Routes are namespaced per product
Nest `RouterModule` mounts product modules under a prefix:

| Today | Proposed |
|---|---|
| `/shops`, `/rentals`, `/powerbanks`, `/accessories` | `/charge/shops`, `/charge/rentals`, ... |
| `/admin/charge/*`, `/admin/dashboard/*` | `/charge/admin/*` |
| `/escrows`, `/invites`, `/evidence`, `/disputes/*`, `/stellar`, `/whatsapp`, `/payments/escrows/:id/fund` | `/escrow/escrows`, `/escrow/invites`, ... |
| `/admin/escrows`, `/admin/disputes`, `/admin/chat/*` | `/escrow/admin/*` |
| `/auth`, `/users`, `/profiles`, `/wallet`, `/kyc`, `/notifications`, `/admin/users`, `/admin/ledger` | **unchanged** (platform) |
| `/payments/webhook/paystack`, `/payments/webhook/flutterwave` | **unchanged**. These URLs are registered in the Paystack/Flutterwave dashboards and must not move |

This lets us later apply per-product rate limits, metrics labels, CORS origins and, if needed, a reverse-proxy split, with no code changes.

### 3.6 Roles stay global for now
`UserRole` keeps `USER`, `ADMIN`, `ARBITER` (Escrow), `STAFF` (Charge). Per-shop staff scoping already lives in `ShopAccessGuard`, which moves into `charge/`. Product-scoped memberships are not needed yet and are out of scope.

### 3.7 One database, one migration history, entities owned per context
Entities move next to their owning context, and `data-source.ts` globs all three folders. Migrations stay as **one ordered history** in `platform/database/migrations`, because splitting an existing history is risky and gains nothing while there is one database. Separate Postgres schemas (`escrow.*`, `charge.*`) are a possible later step, not part of this change.

### 3.8 One deployable, product toggles
Same Docker image, same `api` service. A new env var `ENABLED_PRODUCTS=escrow,charge` (validated by Zod at boot) controls which product modules `AppModule` loads. Each product contributes its own env schema slice, validated only when that product is enabled. This makes a later split into `api-escrow` / `api-charge` containers a deployment change rather than a refactor. It also lets Charge e2e tests boot without Stellar/Anthropic/WhatsApp config.

### 3.9 Shared types mirror the contexts
`packages/shared-types` exposes subpath exports `@mezzo/shared-types/platform`, `/escrow` and `/charge` (a `charge/` folder already exists). The same boundary rules apply: `apps/charge` may import `platform` and `charge` only.

---

## 4. Migration plan

Each phase is its own PR: it keeps every test green, ships independently and changes no money behaviour unless stated.

| Phase | Change | Risk | Notes |
|---|---|---|---|
| **0. Guardrails** ✅ | `scripts/check-boundaries.mjs` with a baseline of today's violations (28, all platform → product). Blocking for new violations | None | Shows the violation count dropping phase by phase |
| **1. Move folders** ✅ | `git mv` modules into `platform/`, `escrow/` and `charge/`, and fix import paths. No logic changes | Low | Mechanical. Entity files move too, and `data-source.ts` globs are updated. Migrations untouched |
| **2. Storage + profile** | Move `evidence/storage` → `platform/storage`. Move escrow stats out of `profile.service` into an escrow-provided contributor | Low | Removes `users → escrow` and `shops → evidence` |
| **3. Ledger refs** | Introduce `AccountRefRegistry` and move escrow/rental refs into their products | Medium | Ledger unit tests plus existing ledger/settlement e2e must stay green |
| **4. Payments + wallet** | Introduce `PaymentPurposeHandler` and `WalletBalanceContributor`. Move escrow funding and rental debt clearing into product handlers | **High** (money path) | Write the **Charge e2e suite first** (top-up → rental checkout → overdue accrual → debt cleared on top-up) so behaviour is pinned before refactoring |
| **5. Split admin** | `admin/` → `platform/admin`, `escrow/admin`, `charge/admin` | Medium | Splits the 1,048-line service and its 1,103-line spec |
| **6. Route prefixes** | `RouterModule` prefixes, and update `apps/charge` + `apps/web` API clients in the same PR | Medium (breaking for clients) | Webhook URLs unchanged. Both frontends deploy alongside the API |
| **7. Config + toggles** | Per-product env schemas, `ENABLED_PRODUCTS`, shared-types subpath exports. Boundary lint switches to **error** | Low | After this, a cross-product import fails CI |
| *Later (not approved by this doc)* | Separate containers per product, Postgres schemas per context | — | Only if scaling or isolation needs justify it |

CLAUDE.md and the root README's architecture/repo-structure sections are updated in phases 1 and 7. Each moved module keeps its `README.md`, and the new contexts each get one explaining the boundary.

---

## 5. What does not change

- Money handling: `Money` value object, kobo integer amounts, double-entry ledger invariants.
- Database: same Postgres, same tables, same migration history. No data migration.
- Auth: same JWT/refresh flow, same user accounts. A user logged into one product is the same user in the other.
- Payment provider configuration and webhook URLs.
- Deployment topology (one `api` service in `docker-compose.prod.yml` / Coolify).

---

## 6. Decisions (approved 2026-12-15)

1. **Shared wallet across products** (3.1): yes. One account and one NGN wallet per user, shared by Escrow and Charge.
2. **Escrow route prefix** (3.5): yes. Both products are prefixed (`/escrow/*`, `/charge/*`), with `apps/web` and `apps/charge` updated in the same PR.
3. **Deployment** (3.8): one deployable, with `ENABLED_PRODUCTS` added in phase 7.
4. **KYC placement**: platform identity. Charge's shop verifications stay a separate Charge concept for now.
5. **Waitlist**: `escrow/`. It is the Escrow launch waitlist on the `apps/web` landing page.

## 7. Known issues found during phase 1 (pre-existing on `main`, not caused by the move)

- **14 unit tests in 3 suites fail on `main`**: `platform/payments/payments.service.spec.ts`, `platform/payments/wallet.service.spec.ts`, `charge/rentals/rentals.controller.spec.ts`. All are on the money path and must be green before phase 4 changes it.
- **The e2e suite cannot migrate a fresh database.** `AddChargeProductSchema1787600000000` adds the `STAFF` value to `users_role_enum`, and `SeedChargingSystemDevelopment1788200000000` inserts a `STAFF` user. TypeORM runs all pending migrations in one transaction by default, and Postgres forbids using a new enum value in the transaction that added it. Production was migrated incrementally, so it never hit this.
- *Fixed:* `minio/minio:latest` is no longer pullable, which broke `test/setup/global-setup.ts`. Both e2e setups (API and web) now start `cgr.dev/chainguard/minio`, the image production and `docker-compose.yml` already use.
- *Fixed:* the dev seed broke the ledger invariant. `SeedChargingSystemDevelopment1788200000000` credits three test wallets with single-sided `CREDIT` entries (no balancing `DEBIT`), and `RevertDevelopmentSeeds1796400000000` never removed them. Rewriting the seed would leave every database that already ran it unbalanced, so `RemoveDevSeedWalletFunding1796700000000` deletes the `dev-seed-funding-*` postings and recomputes the affected wallets' cached balances instead. It runs in every environment, so a database seeded by mistake is cleaned too.
- **JSON-store mode cannot boot** (7 tests in `json-store.e2e-spec.ts`). `UsersService` injects `STORAGE_PROVIDER` unconditionally, but `UsersModule` imports `StorageModule` only when a database is configured.
- *Fixed in phase 1:* `notifications.e2e-spec.ts` "marks all notifications as read" raced the BullMQ delivery worker. It waited for two notifications, but the `AGREED` notification could arrive after "mark all read". It now waits for the `AGREED` deliveries. The test failed on `main` too when run on its own.
