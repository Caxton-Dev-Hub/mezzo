# Platform

The shared kernel both products run on: identity (auth, users, KYC), the double-entry ledger, payment providers and the wallet, object storage, notifications, settings, audit, and infrastructure (config, database, Redis, queues, observability, health).

## Why it exists

Mezzo Escrow and Mezzo Charge serve the same people with the same money. A customer has one account and one NGN wallet (`user:<id>:wallet:NGN`), whether they fund an escrow or rent a powerbank. Anything both products need, and that must have a single owner to stay correct, lives here. Money is the main example: there is one ledger, one set of provider webhooks, and one idempotency scheme.

## The rule

`platform/` never imports from `escrow/` or `charge/`. When platform needs product behaviour (for example, "this payment settled, now fund the escrow"), the product registers a handler or contributor with platform. Platform never calls the product directly. `scripts/check-boundaries.mjs` enforces this. Imports that predate the rule are listed in `apps/api/boundary-baseline.json` and are being removed phase by phase. See `docs/architecture/escrow-charge-separation.md`.

## Database

`platform/database/` owns the TypeORM connection and the single migration history for every context. Each context owns its own entities under `<context>/database/entities/`. The connection discovers them with the glob `**/database/entities/*.entity`. There is one migration history because there is one database: splitting an existing history adds ordering risk and buys nothing.
