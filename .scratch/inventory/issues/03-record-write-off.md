# 03: Record a Write-off without going below zero

Status: ready-for-agent

**Blocked by:** 02-record-receipt

**Spec:** `.scratch/inventory/spec.md`

**What to build:** A signed-in Employee can record a Write-off with `POST /products/:id/write-offs { quantity, note? }`, which lowers the Product's Stock Level. A Write-off that would take the Stock Level below zero is refused, records nothing, and tells the Employee how much is available. The check and the insert happen in one transaction, so concurrent Write-offs cannot together go below zero.

- [ ] `POST /products/:id/write-offs` returns `201 { id, type: "write-off", quantity, note, recordedAt, recordedBy: { id, name } }`, with the same rules for `quantity`, `note`, `recordedBy` and `recordedAt` as Receipts
- [ ] After the Write-off, `GET /products/:id` shows the Stock Level lowered by the quantity
- [ ] A Write-off greater than the Stock Level returns `409 { "error": "Insufficient stock", "available": <current Stock Level> }` and leaves the Stock Level unchanged
- [ ] A Write-off on a Product with no movements returns `409` with `available: 0`
- [ ] A Write-off of exactly the Stock Level succeeds and leaves `stockLevel: 0`
- [ ] Two Write-offs sent in parallel that together exceed the Stock Level result in one `201` and one `409`, and the Stock Level is not negative
- [ ] An unknown Product returns `404 { "error": "Product not found" }`; invalid input returns `400` with the validation error shape
- [ ] Without a valid token the endpoint returns `401` and records nothing
- [ ] HTTP tests through `createApp` cover all of the above
- [ ] The README documents the endpoint and the `409` response
