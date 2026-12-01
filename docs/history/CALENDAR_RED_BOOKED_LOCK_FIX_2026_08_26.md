# Calendar red booked lock fix — 2026-08-26

- Accepted/confirmed departure dates now render in strong red with `BOOKED 🔒`.
- Booked dates are disabled and cannot be selected.
- Open tourist calendars refresh availability every 4 seconds, so a guide acceptance is reflected without a manual page reload.
- If a selected day becomes unavailable, it is automatically deselected.
- The backend still blocks stale booking attempts for already-booked dates.
