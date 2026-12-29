# Mezzo Charge

The powerbank rental and accessories product for physical shops: shops and staff, rentals with overage billing, powerbank inventory, accessory sales, paid charging of customers' own devices, and shop identity verifications. It serves `apps/charge`.

## Boundary

Charge builds on `platform/` (identity, ledger, wallet, payments, storage) and never imports from `escrow/`. Rentals and device charging are paid from the same user wallet Escrow uses, posting to Charge's own ledger accounts (`holding:rental:<id>`, `platform:rental_revenue`, `platform:device_charging_revenue`). Per-shop staff scoping (`guards/shop-access.guard.ts`) belongs here because `STAFF` is a Charge role. `ChargeProductModule` is the single entry point `AppModule` loads for this product.
