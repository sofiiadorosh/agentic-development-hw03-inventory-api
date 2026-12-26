# Inventory

Inventory tracking for a small shop's warehouse, operated by the shop's own staff.

## Access

**Employee**:
A member of the warehouse staff who has an account and can sign in to the API.
_Avoid_: User, worker, staff member, account

**Session**:
One period during which an Employee is signed in, starting at login and ending at logout or when it expires.
_Avoid_: Login (as a noun), token (the token only identifies a Session)

## Stock

**Product**:
A kind of goods the warehouse keeps, identified by its SKU and counted in one Unit.
_Avoid_: Item, goods, article

**SKU**:
The code that uniquely identifies a Product, assigned by the shop's staff.
_Avoid_: Article number, code

**Unit**:
The unit of measure a Product's quantities are counted in, such as pieces or kilograms.
_Avoid_: UoM, measure

**Stock Movement**:
One recorded change in how much of a Product is in the warehouse, always either a Receipt or a Write-off, and recorded by an Employee.
_Avoid_: Transaction, operation

**Receipt**:
A Stock Movement that brings a quantity of a Product into the warehouse.
_Avoid_: Incoming, arrival, delivery

**Write-off**:
A Stock Movement that takes a quantity of a Product out of the warehouse.
_Avoid_: Outgoing, issue, removal

**Stock Level**:
How much of a Product is in the warehouse right now: all its Receipts minus all its Write-offs. It is never negative.
_Avoid_: Balance, remainder, quantity on hand
