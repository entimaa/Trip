# Changelog — v3 features (November 2026)

No existing data was removed. New collections: `discounts`, `settings`, `comments`, `faqs`. New optional booking fields: `pricing` (price breakdown) and `paidAt`.

- **Group discounts** by number of travelers (default 4+ → 5 %, 6+ → 10 %, 10+ → 15 %), editable by the admin.
- **Admin discount campaigns**: percentage, all tours or selected tours, start/end dates, a note shown to travelers, pause/activate, audit log.
- Price engine on the server (`utils/pricing.js`): group discount first, then campaign, combined cap 60 %; the breakdown is frozen inside the booking when the request is sent.
- Live price breakdown in the booking form, "add N travelers to get X %" hint, strike-through prices and "-X %" badges on tour cards, promo banner.
- **Social proof**: "N travelers booked this tour last month", share of all bookings, trend vs. the month before, Top 3 badge.
- **Tour comments with reply threads** (conversation under each comment), Tour-guide / TripStep-team badges, edit/delete, notifications to the guide and participants, admin moderation page.
- **FAQ page** with categories, search, live discount table; questions editable by the admin (built-in defaults can be imported).
- **Paid bookings**: "Paid" tab for travelers with totals and savings, printable **receipt** page; "Paid Bookings" section in Guide Studio with earnings and CSV export; admin Payments shows paid bookings only with discounts given.
- **Monthly campaigns**: the admin can repeat a campaign every month between two days (for example 1 → 7), inside a validity period; short months are handled automatically.
- **Premium sale banner** on the home page and the tours page: big percentage, date range, live countdown (days / hours / minutes / seconds), note, three styles (crimson, midnight gold, sunset). A "coming soon" teaser with countdown appears before the next sale starts.
- Red corner ribbon "-X%" on every discounted tour card; live preview of the banner in the admin form.
- Unit tests for the pricing engine and the campaign windows.

# Changelog — professional upgrade (October 2026)

The database was **not** modified destructively: no collection, document or field was deleted. Three optional fields were added to `User` (`resetPasswordAttempts`, `resetPasswordRequestedAt`, `passwordChangedAt`).

## Security
- Removed the real `backend/.env` from the delivered project; `.env.example` documents every variable.
- Startup check for `JWT_SECRET` length (warning in development, error in production) + `npm run gen:secret`.
- Public guide endpoints no longer expose the guide's email.
- Password policy for new passwords: 8+ characters with letters and numbers (existing passwords still work).
- Login rate limit (20 / 15 min), reset rate limits, generic "wrong email or password" answer.
- Sessions are revoked after a password reset or change (`passwordChangedAt`).
- Frontend signs the user out automatically when the token expires.
- Dependencies pinned to exact versions (no more `latest`); removed `multer` from the frontend.

## Password recovery (rebuilt)
- 3 steps: email → 6-digit code → new password, with a progress indicator.
- Code valid 10 minutes, single use, cancelled after 5 wrong attempts, timing-safe comparison.
- 60-second resend cooldown, countdown timer, paste support, show/hide password, strength meter.
- Same answer for existing and non-existing emails.
- Demo mode for development when no email provider is configured.
- "Your password was changed" security email; email link opens the code step directly.
- Change password from the profile page.

## New pages and features
- Home page: statistics, how it works, featured tours, roles, call to action.
- Footer, 404 page, Contact page (+ admin "Messages" inbox).
- Favorites (heart button + page), notification bell with unread counter.
- Profile page with photo/cover upload for all roles; guides edit their public profile.
- Tours: destination / language / price filters, sorting, result count, loading skeletons, empty state.
- Tour details: video section, meeting-area map, favorite button.
- "Verified guide" badge only for approved guides.
- Toast messages and in-app confirmation dialogs instead of browser `alert/confirm/prompt`.
- Mobile hamburger menu; lazy-loaded dashboards; favicon and SEO meta tags.
- Notifications to guides when their profile or tours are approved/rejected.

## Code quality
- `backend/app.js` (Express app) separated from `server.js` (startup) so it can be tested.
- Shared helpers: `backend/utils/validators.js`, `frontend/src/utils/assets.js`.
- Removed dead code (`errorHandler.js`, empty `middleware/uploads`, unused `addTour`, unused imports).
- Fixed a CSS reference to a missing image; hero image compressed from 2.4 MB to 0.3 MB.
- Code formatted with Prettier (`.prettierrc.json`, `.editorconfig`).
- Tests with the built-in Node test runner (`npm test`).
- Documentation: README with diagrams, API reference, this changelog; old notes moved to `docs/history/`.
