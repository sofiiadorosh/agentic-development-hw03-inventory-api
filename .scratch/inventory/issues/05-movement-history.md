# 05: Movement history of a Product

Status: ready-for-agent

**Blocked by:** 03-record-write-off

**Spec:** `.scratch/inventory/spec.md`

**What to build:** A signed-in Employee can see every Stock Movement of one Product with `GET /products/:id/movements`, newest first. Each entry shows who recorded it and the Stock Level right after it, so the history explains the current Stock Level.

- [ ] `GET /products/:id/movements` returns `200` with an array of `{ id, type, quantity, note, recordedAt, recordedBy: { id, name }, stockLevelAfter }`
- [ ] Movements are ordered newest first
- [ ] `stockLevelAfter` is the Stock Level right after each movement, computed in recording order; for the newest movement it equals the Product's current Stock Level
- [ ] Receipts and Write-offs both appear, with `recordedBy` showing the Employee who recorded each; checked with two different Employees
- [ ] A refused Write-off does not appear in the history
- [ ] A Product with no movements returns an empty array
- [ ] An unknown Product returns `404 { "error": "Product not found" }`
- [ ] Without a valid token the endpoint returns `401`
- [ ] HTTP tests through `createApp` cover all of the above
- [ ] The README documents the endpoint
