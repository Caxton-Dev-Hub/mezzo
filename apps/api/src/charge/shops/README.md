# Shops Module

The Shops module manages physical powerbank rental locations, staff assignments, and identity verification for staff members.

## Design Decisions

### Why verification is shop-scoped

Verification submissions are tied to staff users who work at physical shop locations. Staff members need to verify customer identity before allowing powerbank checkouts. By making verification photo-accessible to all staff members (regardless of shop assignment), we enable any staff to validate identity at the point of checkout. This design acknowledges that customers may visit different shop locations, and verification should not be tied to a single shop.

Only admins can list and read submissions, because each one carries a customer's name and phone number and the list covers every customer. Staff identify someone at the counter through the customer record instead (see the customers module), one person at a time.

### Why StaffScopeGuard attaches allowedShopIds

The StaffScopeGuard enforces shop-level data isolation for staff users while granting admins unrestricted access. When a staff member authenticates, the guard queries their assigned shops and attaches `allowedShopIds` to the request. This array can be used by downstream services to filter data (e.g., rentals, powerbanks) to only those belonging to the staff member's assigned shops.

For admin users, `allowedShopIds` is set to `null` to signal unrestricted access to all shops. This pattern allows authorization logic to be centralized in the guard while keeping business logic in services simple.

### Why photo access is restricted

Verification photos contain personally identifiable information (PII) including facial images and potentially identity documents. Access is restricted to:

- **ADMIN users**: Full access to all verification photos for review and approval workflows.
- **STAFF users assigned to any shop**: Access to all verification photos to validate customer identity at checkout.

This restriction protects user privacy while enabling staff to perform their verification duties. The presigned URL pattern (following the KYC module's approach) ensures photos are served directly from S3 without passing through the API, improving performance and reducing server load.

### Why verification photos are uploaded through a presigned URL

The client asks `POST /shops/verifications/presign` for an upload URL and puts the file straight into storage. The key is always `verifications/<userId>/<uuid>`, and submitting a verification rejects any key outside the caller's own prefix, so a user cannot attach someone else's uploaded document to their application. ID documents never pass through the API process.

### Why there is a public shop directory

Customers need shop names and locations to browse and scan powerbanks, but `GET /shops` carries staff assignments and is limited to admin and staff. `GET /shops/directory` exposes only id, name and location, and needs no sign-in, so the landing and scan pages work before login.

### Why staff assignment checks the role

Only users with the STAFF role and a verified email can be assigned to a shop. Assigning a plain customer would give them nothing, because staff routes check the role, and it would make them look like staff in the admin UI.

### Why deleting a shop removes its history but not its money

`DELETE /shops/:id` removes the shop with its powerbanks, rentals and their charges, accessories, accessory sales and staff assignments, in one transaction. The foreign keys are `RESTRICT`, so the service deletes children in order and nothing can be left pointing at a missing shop.

Ledger postings and audit events stay because both are append-only, and total revenue is read from the ledger, so it does not change. The per-shop revenue breakdown does lose the shop. Customer debts stay with their rental reference cleared: the customer still owes the money. Staff keep their accounts and role. Verifications belong to customers, not shops, so they stay too.

A shop with an `ACTIVE` or `OVERDUE` rental cannot be deleted. The customer holds a unit and the base charge is still in the rental's holding account, where no one could recognise it once the rental is gone. `UNRETURNED` rentals do not block, because that status is final and would make the shop impossible to delete. The admin screen says to charge replacements first.

Powerbanks and accessories are locked before the shop row, the same order checkout and accessory sales use, so a deletion and a sale at the same moment wait for each other instead of deadlocking.

## Endpoints

- `POST /shops` - Create a new shop (ADMIN only)
- `GET /shops` - List shops: every shop for ADMIN, assigned shops only for STAFF
- `GET /shops/directory` - Public id, name and location of every shop
- `GET /shops/:id` - Get shop details (ADMIN + STAFF)
- `DELETE /shops/:id` - Delete a shop and its data, with a reason (ADMIN only)
- `POST /shops/:id/staff` - Assign staff to shop (ADMIN only)
- `DELETE /shops/:shopId/staff/:userId` - Remove staff from shop (ADMIN only)
- `POST /verifications/presign` - Presigned upload URL for the caller's ID photo (authenticated users)
- `POST /verifications` - Submit identity verification (authenticated users)
- `GET /verifications/me` - The caller's latest verification, or null
- `GET /verifications` - List verification submissions (ADMIN + STAFF)
- `GET /verifications/:id` - Get verification details (ADMIN + STAFF)
- `POST /verifications/:id/approve` - Approve verification (ADMIN only)
- `POST /verifications/:id/reject` - Reject verification (ADMIN only)
- `GET /verifications/:id/photo` - `{ url }` with a presigned download URL for the photo, returned as JSON so the browser can load it without cross-origin redirects (ADMIN + STAFF)

## State Transitions

Verification submissions follow a simple state machine:

```
PENDING → APPROVED (via admin approval)
PENDING → REJECTED (via admin rejection)
```

Once a verification is approved or rejected, it cannot be modified. Users can only have one PENDING or APPROVED verification at a time, enforced by `submitVerification`.
