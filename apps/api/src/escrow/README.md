# Mezzo Escrow

The escrow product: escrow lifecycle and terms, evidence capture, in-transaction chat, disputes, AI-assisted arbitration, receipts, the Stellar funding rail, the WhatsApp bot, and the launch waitlist. It serves `apps/web`.

## Boundary

Escrow builds on `platform/` (identity, ledger, payments, storage, notifications) and never imports from `charge/`. The two products share users and the wallet through platform only, so either can change without touching the other. `EscrowProductModule` is the single entry point `AppModule` loads for this product.
