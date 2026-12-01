# Calendar status visual fix — 2026-08-26

Tourist calendar behavior now uses three explicit states:

- **Available**: green and selectable.
- **Request sent**: orange, disabled for the tourist who already sent the pending request.
- **BOOKED 🔒**: red, disabled for everyone once the guide accepts the departure.

The availability API now compares booking dates by `YYYY-MM-DD` calendar keys so older records saved at different times of day/time zones still map to the correct calendar square. It also keeps requested/booked dates visible even if an opened date was later removed from the guide availability list.

The frontend additionally corrects the square immediately if the booking endpoint reports either an existing active request or an already-booked departure.
