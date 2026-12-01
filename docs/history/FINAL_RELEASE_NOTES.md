# Final Release

## Homepage
- Uses the exact image supplied by the user as the homepage hero background.
- Removed the previous decorative/floating card from the hero.
- Kept the background visually dominant and placed only premium headline, short supporting copy, actions, and a compact trust line over it.
- Added responsive treatment so the text remains readable on smaller screens without replacing the supplied image.

## Tourist calendar / booking UX
- Removed the dense traditional month-grid calendar from the tourist booking flow.
- The tourist now sees only genuinely bookable departure dates.
- Dates are grouped by month and displayed as clear date cards.
- Each date shows weekday, day number, and remaining seats.
- Low-capacity departures are visually highlighted.
- A selected departure receives a dedicated confirmation summary.
- Traveler selection now uses a simple +/- stepper.
- A live price summary shows price × travelers and total.
- The payment explanation is explicit: the tourist sends a request first and pays only after guide acceptance.
- The booking CTA stays disabled until a departure is selected.

## Included
This release includes the previous professional phases: capacity-aware booking, booking workflow improvements, tourist bookings UX, Guide Dashboard improvements, Tour Details, public Guide Profile, Admin/security work, reviews, payment simulation, and cancellation logic.

## Existing database
Run the capacity migration once from backend if it has not already been run:
npm run migrate:capacity

## Final local verification
Frontend:
npm ci
npm run build

Backend:
npm install
npm start
