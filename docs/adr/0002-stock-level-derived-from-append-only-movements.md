# Stock Level is derived from append-only Stock Movements

A Product's Stock Level is not stored anywhere: it is computed on every read as the sum of its Receipts minus the sum of its Write-offs. Stock Movements are append-only (never edited or deleted; mistakes are corrected with a compensating movement), so the movement history is the single source of truth and the Stock Level can never drift from it. We chose this over a `stock_level` column updated alongside each movement because a small shop's data on a local SQLite file makes the sum cheap, while a stored total adds a second copy of the truth that a bug or a manual fix could put out of step.

## Consequences

- A Write-off checks the current Stock Level and inserts the movement inside one transaction, so two concurrent Write-offs cannot together push the Stock Level below zero.
- Quantities are stored as integer thousandths of the Product's Unit (2.5 kg is stored as 2500), so sums are exact. The API accepts and returns plain numbers with at most 3 decimal places.
- If the number of movements ever makes the sum slow, a cached total can be added later without changing the model: the movements stay the source of truth.
