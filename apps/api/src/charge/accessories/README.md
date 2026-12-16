# Accessories Module

Manages phone accessories inventory and sales for the charge powerbank rental product.

## Design Decisions

### Staff Assignment Enforcement on `recordSale`

The `recordSale` method enforces that the staff member recording the sale is assigned to the accessory's shop. This prevents cross-shop sales where staff from one location could incorrectly record transactions for inventory at a different location. Shop assignment is verified through `ShopsService.getStaffShopIds` before the sale is recorded.

### Atomic Stock Decrement

Stock levels are decremented atomically within a database transaction using pessimistic write locks. This prevents race conditions where concurrent sale requests could oversell inventory beyond available stock. The lock ensures that stock checks and decrements happen as a single atomic operation.

### Sales are posted to the ledger

Accessory sales are paid in cash at the counter, so no customer wallet is involved. Each sale posts DR `shop:<shopId>:cash` / CR `platform:accessory_revenue` in the same transaction that decrements stock, under the idempotency key `accessory-sale:<saleId>`, and the posting id is stored on the sale. Before this, sales only changed stock and an audit row, so accessory revenue never showed up on the finance dashboard and there was no record of how much cash each shop should be holding.

### Audit Logging

Every sale is audit-logged with the staff member's ID, quantity sold, total amount, and the resulting stock level. This provides a complete audit trail for inventory tracking and revenue reconciliation.
