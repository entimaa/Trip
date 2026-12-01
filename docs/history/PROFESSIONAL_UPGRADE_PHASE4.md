# Professional Upgrade — Phase 4

## Added
- Dedicated premium Tour Details page at `/tours/:id`.
- Dedicated public Guide Profile page at `/guides/:id`.
- Public tour-details API endpoint with guide approval and publication checks.
- Tour cards now separate “View experience” from “Check dates”.
- Tour Details includes hero media, verified review summary, core facts, itinerary timeline, guide feature card, reviews, and a sticky booking summary.
- Guide Profile includes cover/avatar identity, verified-guide presentation, expertise stats, languages/specialties, gallery, public tours, and traveler reviews.
- Deep-link booking support from a Tour Details page back into the live calendar.
- Removed native booking alerts from the Tours booking entry path.
- Added responsive premium styling for desktop, tablet, and mobile.

## Preserved
All Phase 1–3 capacity, booking workflow, calendar, tourist-booking, and Guide Dashboard improvements remain included.

## Local verification
Run:
- backend: `npm install` then `npm start` (or the project's existing start command)
- frontend: `npm ci` then `npm run build`

Also run the Phase 1 capacity migration once against an existing database:
`npm run migrate:capacity`
