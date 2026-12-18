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
