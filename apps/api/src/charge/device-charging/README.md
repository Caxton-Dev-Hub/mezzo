# Device charging

Customers bring their own device to a shop and pay for the charge from their wallet.

## Design decisions

### Prices are rows, and the defaults live in the migration

Each device type has one row in `device_charging_prices`. The migration seeds the defaults (phone ₦150, powerbank ₦300, music box ₦150, touch light ₦100), and nothing in the code repeats them, so a missing price is an error instead of a silent charge at an old rate. Price history is the audit log: every change records who made it and the amount before and after.

The device types are a fixed list in `@mezzo/shared-types`, because each one needs a name and an icon in the app. A new type needs an entry there and a row added by a migration.

### The customer sends the price they saw

`unitPrice` in a payment is what the customer was shown, not what they are charged. If it no longer matches the stored price, the payment is refused with `DEVICE_CHARGING_PRICE_CHANGED`. An admin changing a price while someone is on the page can never take more than the customer agreed to.

### Revenue is recognised immediately

A payment posts DR `user:<id>:wallet` / CR `platform:device_charging_revenue`. Rentals hold the base charge until the powerbank is back, but here nothing of ours leaves the shop. Charging has its own revenue account so the finance figures can tell it apart from rentals and accessories.

### The wallet lock comes before the idempotency check

The wallet account is locked first, then the earlier payment is looked up, then the balance is checked. Two copies of one request therefore run in turn: the second finds the first and returns it. Two different payments cannot both spend the same balance.

### No phone check, customer record or debt check

Those protect a powerbank that leaves the shop. Charging is paid up front and the customer's device stays with us, so none of them apply.

### Payments outlive the shop

`shop_id` has no foreign key, like cash top-ups. Deleting a shop keeps the payment, because it explains a movement in a customer's wallet.

## Endpoints

- `GET /device-charging/prices` - Current price of every device type (any signed-in user)
- `PUT /device-charging/prices/:device` - Change a price, effective immediately (ADMIN)
- `POST /device-charging/payments` - Pay from the caller's own wallet (any signed-in user)
- `GET /device-charging/payments/me` - The caller's latest 50 payments
- `GET /device-charging/payments` - The latest 50 payments: every shop for ADMIN, assigned shops for STAFF
