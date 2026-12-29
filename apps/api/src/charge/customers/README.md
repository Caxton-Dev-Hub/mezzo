# Customers Module

What Mezzo Charge knows about the person holding a powerbank: the record staff take at the counter, and the per-user phone verification waiver.

## Design Decisions

### Why staff capture the record, not the customer

Profile pictures are optional and customers choose them, so they cannot be relied on to identify anyone. The record holds a photo taken by staff and a home address, both required, plus optional details. It is stored apart from the profile, customers have no endpoint to read or change it, and it replaces the approved ID upload as the checkout requirement.

### Why one record per user, keyed by user id

A customer is the same person at every shop. Keying the table by `user_id` makes a second record impossible, and saving locks the user row so two staff members saving at once cannot collide.

### Why any assigned staff member can read a record

A first-time customer does not belong to a shop yet and may return to a different one. Staff must be assigned to at least one shop, the same rule as ID photos. Admins see every record.

### Why photos go through a presigned URL

The browser uploads straight to storage under `customers/<userId>/`. Saving rejects keys outside that prefix, so a photo cannot be attached to the wrong customer, and checks the real file type. The upload URL cannot cap the size, so storage refuses and deletes anything over the limit before the API reads it into memory. Replacing a photo deletes the old one.

### Why the audit log names fields, not values

Audit events are append-only. They record who saved a record and which fields changed, never the address or phone numbers, so erasing a record really removes the personal data.

### Why erasing deletes the photo first

`eraseRecord` runs when an admin deletes a user. If storage fails, the row still points to the photo and the deletion can be retried. The other order could leave a photo nobody can find.

### Why the phone waiver is per user

A waiver lets one customer rent without a verified phone. It is a row rather than a fake `phoneVerifiedAt`, so the app never claims a phone was verified when it was not, and removing the waiver restores the check. Only admins can change it, and the reason goes to the audit log.

## Endpoints

- `GET /customers/:userId` - Identity, phone status and record (ADMIN + assigned STAFF)
- `POST /customers/:userId/photo/presign` - Upload URL for the customer's photo (ADMIN + assigned STAFF)
- `PUT /customers/:userId/record` - Create or replace the record; `photo: null` keeps the current photo (ADMIN + assigned STAFF)
- `PUT /customers/:userId/phone-waiver` - Waive or require phone verification, with a reason (ADMIN only)
