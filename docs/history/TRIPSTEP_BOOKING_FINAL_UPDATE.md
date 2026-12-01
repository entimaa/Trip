# TripStep Booking Flow – Final Update

This version includes the final booking-flow corrections requested for the tourist and guide experience.

## Implemented
- 60-day booking horizon in backend and guide date editor.
- Full tourist calendar shows all days in the 60-day window, including closed, available, few seats and sold-out states.
- My Bookings now refreshes expired payment locks before returning data.
- Accepted bookings reserve seats for 24 hours and show a live countdown.
- Expired payments become `payment_expired`, release seats, create an in-app notification and send an expiry email when Brevo is configured.
- Payment-expired bookings cannot be cancelled again and offer Book Again instead.
- My Bookings includes practical status tabs.
- Guide overlap protection prevents a guide from accepting conflicting departures while still allowing multiple groups on the same departure up to capacity.
- Guide contact phone can be saved privately from the guide dashboard.
- Guide phone/email are not returned to the tourist before payment.
- After successful payment, guide contact details unlock in My Bookings with Call and WhatsApp actions.
- The confirmation email includes guide contact details after payment.
- Acceptance email is sent after guide approval with the secure payment link and payment deadline.

## Email configuration
Brevo email sending uses the existing backend `.env` values:
- `BREVO_API_KEY`
- `BREVO_SENDER_EMAIL`
- `BREVO_SENDER_NAME`
- `CLIENT_URL`

Never commit real `.env` secrets to a public repository.
