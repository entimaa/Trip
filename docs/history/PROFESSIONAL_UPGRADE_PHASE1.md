# Professional Upgrade — Phase 1

## Completed
- Reworked booking availability to be capacity-aware instead of locking an entire departure after the first accepted group.
- Calendar API now returns booked seats, remaining seats, capacity, and availability status.
- Tourist booking requests validate the requested traveler count against the tour capacity and currently reserved seats.
- Guide acceptance validates remaining capacity before reserving seats.
- Pending requests are no longer automatically rejected when another group is accepted.
- Replaced unrestricted guide status changes with ordered booking workflow transitions.
- Updated the booking calendar UI with Available / Few seats / Sold out states and remaining-seat labels.
- Traveler input now respects each tour's configured capacity.
- Added a migration script for the legacy unique departure-lock database index.

## Important one-time database step
From the backend folder, run:

npm run migrate:capacity

Run this once against the existing MongoDB database before testing the new capacity model.

## Verification
Backend JavaScript syntax checks passed for the modified booking route, Booking model, and migration script.
