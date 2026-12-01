# Cancellation, Refund and Email Features

## Tourist cancellation policy
- 72 hours or more: full refund.
- 48–72 hours: 80% refund and 20% cancellation fee.
- 24–48 hours: 50% refund and 50% cancellation fee.
- Less than 24 hours: no refund.

The tourist sees the calculated refund and fee before confirming cancellation.

## Guide cancellation policy
The tourist always receives a full refund. A guide penalty is recorded:
- 72 hours or more: no penalty.
- 24–72 hours: 10%.
- 6–24 hours: 15%.
- Less than 6 hours: 25%.

## Deleting tours
A tour with no booking history may be permanently deleted. A tour with any bookings cannot be deleted; the guide must cancel it. Cancelling a tour cancels active bookings, records refunds and penalties, and notifies affected tourists.

## Emails
Configure BREVO_API_KEY and BREVO_SENDER_EMAIL in backend/.env. Emails are sent:
- Immediately after a booking request to the tourist and guide.
- After guide confirmation to the tourist.
- After tourist or guide cancellation to affected parties.

This project uses demo payments. Refund and penalty values are recorded in the database; they do not transfer real money.
