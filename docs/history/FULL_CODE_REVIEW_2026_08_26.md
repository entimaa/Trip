# TripStep Full Code Review — 2026-08-26

This release consolidates the previous calendar fixes and a broader frontend/backend consistency review.

## Corrected areas

- Tourist calendar status mapping: Available / Request sent / BOOKED / Closed.
- Accepted departures are locked and visually red; they cannot be selected again.
- Pending requests are shown to their owner and cannot be submitted twice.
- Calendar month navigation works across the live 60-day window.
- 24-hour payment expiry releases the departure lock.
- Same-day booking comparisons are normalized by calendar day for legacy timestamps.
- A database partial unique index protects newly locked tour/departure pairs from concurrent double acceptance.
- Guide overlap checks remain in the acceptance workflow.
- Booking rejection is restricted to pending requests.
- Tourist cancellation preview now reflects paid vs unpaid bookings correctly.
- Guide/tour cancellation no longer claims a refund when no payment was made.
- Admin revenue uses net retained revenue after partial refunds.
- Review deletion recalculates guide rating/review count.
- Booking review lookup is restricted to the booking tourist, guide or admin.
- Public tours/guides hide suspended/banned or unapproved guides.
- Approved tour public-content edits return the tour to admin moderation.
- Favorite and contact API routes are mounted; the User model now supports favorites.
- Password/reset fields are excluded from normal User queries.
- Password reset codes use cryptographically secure random generation and hashed storage.
- Uploaded filenames use cryptographic random values.
- Booking/payment email HTML escapes user-controlled text.
- Demo Visa validation is aligned between frontend and backend and only the last four digits are stored.
- API CORS, validation error handling and route status responses were tightened.
- README and environment examples now match the actual 24-hour flow.

## Validation performed

- Every backend `.js` file is checked with `node --check`.
- Every frontend `.jsx` entry/page/component is parsed with the installed TypeScript compiler in JSX mode.
- The main CSS file is parsed with PostCSS when available in the environment.
- Route names used by the frontend were compared with the mounted backend routers.

A full Vite production build still requires the frontend npm dependencies to be installed locally (`npm install` then `npm run build`).
