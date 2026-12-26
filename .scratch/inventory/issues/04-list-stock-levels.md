# 04: List Stock Levels of all Products

Status: ready-for-agent

**Blocked by:** 02-record-receipt

**Spec:** `.scratch/inventory/spec.md`

**What to build:** A signed-in Employee can see the current Stock Level of every Product at once with `GET /stock-levels`, including Products that have never had a movement.

- [ ] `GET /stock-levels` returns `200 [{ product: { id, name, sku, unit }, stockLevel }]` with one entry per Product
- [ ] A Product with no movements appears with `stockLevel: 0`
- [ ] Stock Levels reflect all recorded movements, including fractional quantities
- [ ] Entries are sorted by SKU
- [ ] With no Products the response is an empty array
- [ ] Without a valid token the endpoint returns `401`
- [ ] HTTP tests through `createApp` cover all of the above
- [ ] The README documents the endpoint
