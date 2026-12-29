# Powerbanks Module

Manages power bank inventory, tracking, and rental lifecycle.

## Key Exports

- `PowerbanksService` - Core business logic for power bank management
- `PowerbanksController` - HTTP endpoints for inventory and rental operations
- `Powerbank` - Entity definition
- `PowerbanksModule` - NestJS module

## Dependencies

- `DatabaseModule` - For entity persistence
- `CommonModule` - Shared utilities
- `ReceiptsModule` - For rental transaction records

## Usage

Provides endpoints for:
- Creating and updating power bank inventory
- Tracking power bank location and status
- Managing rental assignments and returns
- Querying available power banks by location

## Design

Each power bank has a unique identifier and tracks its current location, charge state, and rental status. Rental operations create corresponding receipt records.

### A rented unit only comes back through check-in

Marking a unit available or sending it to maintenance is refused while its status is `RENTED` or `OVERDUE`. Doing so would put a unit that is still in a customer's hands back on the shelf for someone else to rent, while the first rental kept accruing overage. Lost and unreturned stay allowed, because those describe a unit that is not coming back.

### Marking a unit lost or unreturned closes its rental

The open rental becomes `UNRETURNED` in the same transaction, through `RentalsService`. Otherwise the customer keeps being charged late fees for a unit staff already know is gone, and an admin cannot charge a replacement until the overdue job reaches the cap. If the unit turns up, staff check that rental in as usual.

### Charging is a status of its own

Check-in leaves a unit `CHARGING`, and marking it available is how staff say it is full. It is a separate status rather than reusing `MAINTENANCE`, because every return passes through it: staff need to tell a unit that only needs charging from one that is faulty, and the counts on the powerbanks page need to show how many are on charge.
