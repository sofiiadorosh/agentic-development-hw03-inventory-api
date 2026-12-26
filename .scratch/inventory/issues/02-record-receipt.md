# 02: Record a Receipt

Status: ready-for-agent

**Blocked by:** 01-register-product

**Spec:** `.scratch/inventory/spec.md`

**What to build:** A signed-in Employee can record a Receipt of a quantity of a Product with `POST /products/:id/receipts { quantity, note? }`. The movement records which Employee sent it and when, and the Product's Stock Level, as shown by `GET /products/:id`, grows by that quantity. Quantities may be fractional up to 3 decimal places and add up exactly. The Stock Level is derived from the movements, per ADR-0002.

- [ ] `POST /products/:id/receipts` returns `201 { id, type: "receipt", quantity, note, recordedAt, recordedBy: { id, name } }`
- [ ] `recordedBy` is the Employee whose Session sent the request, even if the body tries to set it; checked with two different Employees
- [ ] `recordedAt` is the time from the app's clock, as an ISO-8601 string
- [ ] `GET /products/:id` shows `stockLevel` as the sum of the Product's Receipts
- [ ] Fractional quantities add up exactly: Receipts of 0.1 and 0.2 give a Stock Level of 0.3
- [ ] A quantity that is zero, negative, not a number or has more than 3 decimal places returns `400 { "error": "Validation failed", "details": ... }` and records nothing; it is never rounded
- [ ] `note` is optional, trimmed, at most 500 characters; when missing or empty after trimming it is returned as `null`
- [ ] An unknown Product returns `404 { "error": "Product not found" }`
- [ ] Without a valid token the endpoint returns `401` and records nothing
- [ ] A generated Drizzle migration adds the `stock_movements` table, with quantities stored as integer thousandths and no cascade from Employees
- [ ] HTTP tests through `createApp` cover all of the above
- [ ] The README documents the endpoint
