# TripStep Smart Meeting Flow

## Goal
The first meeting must be realistic for both the guide and the tourist, including same-day airport arrivals. Neither side controls the final time alone.

## Guide configuration
For every tour the guide defines:
- open departure dates (next 60 days)
- meeting-start window (`availableFrom` → `availableUntil`)
- slot size (`30` or `60` minutes)
- airport-exit buffer (default `90` minutes)
- approved meeting points, each with an estimated transfer time from the airport

## Tourist request
The tourist chooses an open date and one of two arrival modes:

### Already in the city
The tourist selects any guide-approved meeting point and any slot in the meeting-start window.

### Arriving by flight
The tourist provides:
- flight number (optional)
- arrival airport
- landing date
- landing time

For a same-day flight, TripStep calculates:

`earliest meeting = landing time + airport buffer + selected meeting-point transfer time`

Only guide slots at or after that safe time are offered. If the result passes midnight, TripStep asks the tourist to choose a later departure date.

## Agreement state machine
`Pending / requested` → guide accepts → `Accepted / agreed` → 24-hour payment window

OR

`Pending / requested` → guide proposes a new valid time → `Pending / guide_proposed` → tourist accepts → `Accepted / agreed` → 24-hour payment window

The tourist may decline a guide proposal; the original request then remains pending.

## Server-side protection
The backend independently validates:
- the departure is still open
- the date is not already locked
- the guide has no overlapping accepted trip
- meeting point belongs to the guide's approved list
- requested/proposed time is a real 30/60-minute guide slot
- time is inside the guide's start window
- same-day flight time is not before the safe airport/transfer minimum
- one tourist cannot create duplicate active requests for the same departure

The frontend calculation is for usability; the backend is the source of truth.

## Compatibility
Older tours using only `startTime` and `meetingPoint` still work. They are converted to fallback smart-meeting values at runtime, so existing database records do not need to be deleted.
