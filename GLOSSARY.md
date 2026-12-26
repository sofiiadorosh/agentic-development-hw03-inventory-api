# Inventory

Inventory tracking for a small shop's warehouse, operated by the shop's own staff.

## Access

**Employee**:
A member of the warehouse staff who has an account and can sign in to the API.
_Avoid_: User, worker, staff member, account

**Session**:
One period during which an Employee is signed in, starting at login and ending at logout or when it expires.
_Avoid_: Login (as a noun), token (the token only identifies a Session)
