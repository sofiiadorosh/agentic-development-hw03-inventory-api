# 01: Register and look up a Product

Status: ready-for-agent

**Blocked by:** None (can start immediately)

**Spec:** `.scratch/inventory/spec.md`

**What to build:** A signed-in Employee can register a Product with `POST /products { name, sku, unit }` and look it up with `GET /products/:id`. A new Product starts with a Stock Level of zero. SKUs are unique regardless of letter case and surrounding spaces, and the Unit comes from a fixed list.

- [ ] `POST /products` with a valid body returns `201 { id, name, sku, unit }`, with the SKU trimmed and uppercased and the name trimmed
- [ ] A SKU already in use, including one that differs only in case or surrounding spaces, returns `409 { "error": "SKU already in use" }`
- [ ] Two Products with different SKUs may share a name
- [ ] Unit must be one of `pcs`, `kg`, `g`, `l`, `ml`, `m`, `pack`; anything else returns `400 { "error": "Validation failed", "details": ... }`
- [ ] A missing name, a name empty after trimming or longer than 200 characters, a missing SKU and a missing Unit return `400` with the same shape
- [ ] `GET /products/:id` returns `200 { id, name, sku, unit, stockLevel: 0 }` for a newly registered Product
- [ ] `GET /products/:id` for an unknown id, or an id that is not a positive integer, returns `404 { "error": "Product not found" }`
- [ ] Both endpoints return `401` without a valid token, and `POST` creates nothing in that case
- [ ] A generated Drizzle migration adds the `products` table
- [ ] HTTP tests through `createApp` cover all of the above
- [ ] The README documents both endpoints and the Unit list
