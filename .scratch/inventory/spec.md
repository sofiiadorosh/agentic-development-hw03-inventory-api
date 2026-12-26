# Spec: Stock tracking

Status: ready-for-agent

## Problem Statement

The shop's Employees can sign in to the Inventory API, but the API does not know anything about the warehouse yet. Staff have no shared record of which Products the shop keeps, how much of each is in the warehouse right now, or how that amount came about. When goods arrive or leave, nobody can see afterwards who recorded it, and nothing stops someone from taking out more than the warehouse holds, so the numbers can drift into nonsense such as a negative stock.

## Solution

Employees register each Product the warehouse keeps, with a name, a SKU and a Unit. Every change in stock is recorded as a Stock Movement: a Receipt when goods come in, a Write-off when they go out. Each movement remembers which Employee recorded it and when. The API shows the current Stock Level of every Product at once, and the full movement history of any one Product, with the Stock Level after each movement. A Write-off that would take a Product's Stock Level below zero is refused and nothing is recorded. Movements are never edited or deleted: a mistake is corrected with a compensating movement, so the history always explains the current Stock Level.

## User Stories

1. As an Employee, I want to register a Product with a name, a SKU and a Unit, so that the warehouse can start tracking it.
2. As an Employee, I want the SKU to be unique across all Products, so that a SKU always points to exactly one Product.
3. As an Employee, I want SKUs that differ only in letter case or surrounding spaces (`AB-1`, `ab-1`, ` AB-1 `) to count as the same SKU, so that typos in case do not create duplicate Products.
4. As an Employee, I want registering a Product with a SKU that is already in use to fail with a clear conflict error, so that I know the Product already exists.
5. As an Employee, I want to choose the Unit from a fixed list (`pcs`, `kg`, `g`, `l`, `ml`, `m`, `pack`), so that the same unit is never spelled two different ways.
6. As an Employee, I want registering a Product with an unknown Unit to fail with a validation error, so that every Product has a recognised Unit.
7. As an Employee, I want the Product name to be required, non-empty after trimming and at most 200 characters, so that every Product is recognisable in lists.
8. As an Employee, I want two Products with different SKUs to be allowed to share a name, so that different pack sizes of the same goods can be told apart by SKU.
9. As an Employee, I want a newly registered Product to start with a Stock Level of zero, so that every unit in the warehouse is backed by a recorded Receipt.
10. As an Employee, I want to look up one Product with its current Stock Level, so that I can check how much of it is in the warehouse.
11. As an Employee, I want looking up a Product that does not exist to answer 404, so that my client can tell a wrong id from an empty stock.
12. As an Employee, I want to record a Receipt of a quantity of a Product, so that goods arriving at the warehouse are counted.
13. As an Employee, I want to record a Write-off of a quantity of a Product, so that goods leaving the warehouse are counted.
14. As an Employee, I want a Write-off that would take the Stock Level below zero to be refused with a conflict error that tells me how much is available, so that the Stock Level can never be negative and I know what I can still write off.
15. As an Employee, I want a refused Write-off to leave the Stock Level and history unchanged, so that a failed attempt leaves no trace.
16. As an Employee, I want a Write-off of exactly the current Stock Level to succeed and leave zero, so that I can empty a Product's stock.
17. As an Employee, I want two Write-offs recorded at the same moment never to push the Stock Level below zero together, so that the rule holds even when two colleagues work at once.
18. As an Employee, I want to record fractional quantities with up to 3 decimal places (for example 2.5 kg or 0.125 l), so that goods sold by weight, volume or length can be tracked.
19. As an Employee, I want a quantity with more than 3 decimal places to be rejected rather than rounded, so that what is recorded is exactly what I entered.
20. As an Employee, I want a quantity of zero or less to be rejected, so that every movement actually changes the stock and its direction is given by its kind.
21. As an Employee, I want to add an optional note to a movement (for example a delivery note number or "damaged"), so that colleagues can later see why it happened.
22. As an Employee, I want recording a movement for a Product that does not exist to answer 404, so that stock is never recorded against nothing.
23. As an Employee, I want each movement to record the Employee whose Session sent the request, without my client sending it, so that nobody can record a movement in someone else's name.
24. As an Employee, I want each movement to record the time the server received it, so that the history order is trustworthy.
25. As an Employee, I want the response to a recorded movement to show the movement as stored, so that my client can confirm what was saved.
26. As an Employee, I want to see the current Stock Level of every Product in one list, so that I get an overview of the warehouse.
27. As an Employee, I want that list to include Products that have never had a movement, with a Stock Level of zero, so that nothing the shop keeps is missing from the overview.
28. As an Employee, I want that list sorted by SKU, so that I can find a Product quickly.
29. As an Employee, I want to see the movement history of one Product, newest first, so that I can see what happened to it recently.
30. As an Employee, I want each movement in the history to show its kind, quantity, note, time and who recorded it (id and name), so that every change can be traced to a person.
31. As an Employee, I want each movement in the history to show the Stock Level right after it, so that I can follow how the current Stock Level came about.
32. As an Employee, I want the history of a Product with no movements to be an empty list, and the history of a Product that does not exist to answer 404, so that the two cases are distinguishable.
33. As an Employee, I want a mistaken movement to be correctable only by recording a compensating movement, so that the history is never rewritten.
34. As an Employee, I want malformed requests (missing fields, wrong types, invalid JSON) to be rejected with the existing validation error shape, so that my client handles errors the same way everywhere.
35. As the shop owner, I want every stock endpoint to require a signed-in Employee, so that strangers can neither see nor change the warehouse's stock.
36. As the shop owner, I want the Stock Level to always equal the sum of Receipts minus the sum of Write-offs, so that the numbers can always be checked against the history.

## Implementation Decisions

- **Vocabulary** follows `GLOSSARY.md`, section Stock: Product, SKU, Unit, Stock Movement, Receipt, Write-off, Stock Level. Avoid "item", "transaction", "balance".
- **Stock Level is derived, not stored**, per ADR-0002: it is computed on each read as the sum of a Product's Receipts minus the sum of its Write-offs. Stock Movements are append-only: there is no endpoint, and no code path, that updates or deletes one.
- **Quantities** are stored as integers in thousandths of the Product's Unit (2.5 kg is stored as 2500), so sums are exact. The API accepts and returns plain JSON numbers. Input must be a finite number greater than zero with at most 3 decimal places; anything else is a validation error, never rounded. The conversion between API numbers and stored thousandths happens in one place.
- **No negative Stock Level**: recording a Write-off reads the current Stock Level and inserts the movement inside one database transaction. The database driver is synchronous, so the transaction body must not await anything; that makes concurrent Write-offs serialise and the check reliable.
- **Who and when**: the movement's Employee is taken from the authenticated request (the current Employee attached by the authentication middleware), and its time from the app's injected `now` clock. Neither is accepted from the request body.
- **Schema changes**, through one generated Drizzle migration:
  - `products`: id, name, SKU (unique, stored trimmed and uppercased, so that the uniqueness is case-insensitive), Unit, created at.
  - `stock_movements`: id, product id (foreign key to products), type (`receipt` or `write-off`), quantity in thousandths (positive integer), note (nullable), recorded by (foreign key to employees), recorded at. An index on product id serves the history and the sums.
  - Employees referenced by movements must not be deleted along with their history: the movement's foreign key to employees does not cascade. (Deleting Employees is not possible today anyway.)
- **Modules**: one stock feature folder, following the README convention of one folder per feature. A stock module owns Product registration, recording movements, the no-negative rule, Stock Level computation and history with running Stock Level. Thin routers translate its results to HTTP. Its results use the same "ok or reason" shape as Employee creation (`sku-in-use`, `product-not-found`, `insufficient-stock` with the available quantity, `invalid`).
- **Running Stock Level in history** (`stockLevelAfter`) is computed from the movements in recording order (by id), then the list is returned newest first.
- **API contracts** (all authenticated, all bodies JSON; errors use the existing `{ "error": "..." }` shape; a Product is `{ "id", "name", "sku", "unit" }`):
  - `POST /products`, body `{ name, sku, unit }`:
    - `201` the Product (SKU as stored: trimmed, uppercased).
    - `409 { "error": "SKU already in use" }`
    - `400 { "error": "Validation failed", "details": ... }`
  - `GET /products/:id`:
    - `200` the Product plus `"stockLevel": number`.
    - `404 { "error": "Product not found" }`, also for an id that is not a positive integer.
  - `GET /stock-levels`:
    - `200 [{ "product": Product, "stockLevel": number }]`, every Product, sorted by SKU.
  - `POST /products/:id/receipts` and `POST /products/:id/write-offs`, body `{ quantity, note? }` (`note`: string, trimmed, at most 500 characters; empty after trimming is stored as no note):
    - `201` the movement: `{ "id", "type": "receipt" | "write-off", "quantity", "note": string | null, "recordedAt": ISO-8601 string, "recordedBy": { "id", "name" } }`
    - `404 { "error": "Product not found" }`
    - `409 { "error": "Insufficient stock", "available": number }` (Write-off only)
    - `400 { "error": "Validation failed", "details": ... }`
  - `GET /products/:id/movements`:
    - `200` an array of movements, newest first, each as above plus `"stockLevelAfter": number`.
    - `404 { "error": "Product not found" }`
- Without a valid token every one of these answers `401 { "error": "Unauthorized" }`, which the existing default-deny routing already provides when the routers are mounted after the authentication middleware.
- **README** gets the new endpoints and the Unit list.

## Testing Decisions

- Tests check external behaviour only: HTTP status codes and bodies. They do not inspect table rows, the thousandths storage format or internal function calls.
- **One seam: HTTP via `createApp`.** Supertest against an app on an in-memory database, using the existing helpers (`createTestApp`, `createTestEmployee`, `signIn`). Products and movements are set up through the API, not by inserting rows. Tests that check who recorded a movement sign in as two different Employees.
- Covered through that seam:
  - Product registration: success, SKU normalisation, duplicate SKU in another case, unknown Unit, empty or too-long name, same name with different SKU.
  - Product lookup: Stock Level zero after registration and after movements; 404 for unknown and non-numeric ids.
  - Receipts and Write-offs: Stock Level changes, fractional quantities sum exactly (for example 0.1 + 0.2 gives 0.3), more than 3 decimals rejected, zero and negative rejected, optional note, unknown Product 404.
  - No negative Stock Level: Write-off above the Stock Level gives 409 with `available` and changes nothing; Write-off of exactly the Stock Level leaves zero; two Write-offs sent in parallel that together exceed the Stock Level result in one success and one 409.
  - Who and when: `recordedBy` is the signed-in Employee even if the body tries to set it; `recordedAt` comes from the test clock.
  - Stock levels list: includes Products with no movements at zero, sorted by SKU.
  - History: newest first, `stockLevelAfter` correct for each movement, empty for a Product without movements, 404 for an unknown Product.
  - Every endpoint answers 401 without a token.
- No unit tests for the stock module on its own: the HTTP tests cover it.
- Prior art: `src/employees/employees.router.test.ts`, `src/auth/auth.test.ts`, `src/test/helpers.ts`.

## Out of Scope

- Editing, deleting or archiving Products (including renaming).
- Editing or deleting Stock Movements; corrections are compensating movements.
- Several warehouses, locations, bins or transfers.
- Documents with several lines (delivery notes, invoices), suppliers, customers, prices or stock value.
- Movements dated in the past or future; the recording time is always the server's.
- Stock counts and adjustments as a separate movement kind.
- Custom Units or adding Units without a code change.
- Pagination, filtering and search on the stock levels list and the history.
- Roles and permissions: every Employee has the same access.
- Low-stock alerts or reorder levels.

## Further Notes

- Architectural decisions: `docs/adr/0002-stock-level-derived-from-append-only-movements.md`, and `docs/adr/0001-server-side-sessions-with-opaque-bearer-tokens.md` for how the current Employee is known.
- The auth spec (`.scratch/auth/spec.md`) listed inventory endpoints as out of scope and anticipated this feature; its default-deny routing means the new routers need no authentication code of their own.
