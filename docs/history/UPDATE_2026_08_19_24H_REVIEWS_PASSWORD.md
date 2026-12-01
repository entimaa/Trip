# TripStep update — 2026-08-19

Implemented in this release:

- Home page is now a single-screen hero with no informational sections below it.
- Refreshed TripStep SVG logo/wordmark.
- Guide acceptance reserves the requested seats for 24 hours using the new 24-hour payment window.
- Tourist receives an acceptance/payment email when the guide accepts.
- If payment is not completed in 24 hours, the reservation changes to `payment_expired`, seats are released, an in-app notification is created, and an expiry email is sent.
- Email sending now uses Resend when configured and can fall back to Brevo.
- Booking request emails are sent to the tourist and guide.
- Tourist payment countdown now displays HH:MM:SS.
- Guide overview displays up to 4 of the guide's tours.
- Public guide profile displays up to 4 tours in the featured tour section.
- Fixed guide review author names (`author` is now displayed instead of the incorrect `tourist` field).
- Tourist reviews remain visible on tour/guide public pages with 1–5 star ratings.
- Tourist booking history now knows whether a review was already submitted; after submission it shows the saved verified review instead of another review form.
- Forgot Password / Reset Password flow is available from Login and now uses the same email provider service.
