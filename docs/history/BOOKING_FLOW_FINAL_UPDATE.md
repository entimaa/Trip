# Final booking-flow update

- Tourist calendar now shows one clean month at a time with previous/next navigation (maximum two months).
- Pending requests do NOT block a date.
- The moment the guide accepts one request, that tour/date is locked exclusively for that tourist.
- Other pending requests for the exact same tour/date are rejected automatically.
- Availability shows an accepted/confirmed locked date as Booked and it cannot be selected by another tourist.
- Accepted tourist receives an in-app notification and, when Brevo is configured, an email with a direct payment link.
- Payment is moved to a dedicated `/payment/:id` Secure Payment page instead of putting card fields inside My Bookings.
- The accepted reservation is held for 24 hours. If unpaid, it changes to `payment_expired`, the lock is released, and the date becomes available again on the next availability/accept/payment check.
- Demo checkout validates cardholder/card/expiry/CVV in the UI, but the backend receives only the card number and stores only its last 4 digits. CVV and full card number are never stored.
- A unique MongoDB partial index on tour + startDate + dateLocked protects against two guides/actions accepting the same departure date concurrently.
