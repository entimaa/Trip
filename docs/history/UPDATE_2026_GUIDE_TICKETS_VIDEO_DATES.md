# 2026 Guide / Tickets / Dates update

## What changed

- Guide no longer needs to paste a public video URL. The Create/Edit Tour form now lets the guide choose a video directly from the computer/gallery.
- Accepted tour video formats: MP4, WEBM and MOV, up to 60 MB. The backend stores the uploaded file under `/uploads` and the public Tours page plays it.
- Guide Bookings was rebuilt for large volumes. It now supports server-side pagination (20 tickets per page), search by ticket number / tourist / tour, status tabs with counts, and sorting by upcoming, newest, oldest, highest total and lowest total.
- Tourist date handling now uses one canonical `YYYY-MM-DD` date-only format on the backend to avoid UTC/local-time shifts. The selected calendar day gets a strong selected state and a visible confirmation below the calendar.
- Empty calendars now clearly state that the guide has not opened dates rather than silently showing a non-working calendar.
- A clean demo-data reset script was added. It removes OLD trip-related records (Tours, Bookings, Reviews, Notifications), preserves account records, creates 4 new realistic tours and 128 new booking tickets so the pagination/filtering UI can be tested under a >100-ticket workload.

## Apply the clean demo data

From the `backend` folder run:

```bash
npm install
npm run seed:fresh
```

This command is intentionally destructive for trip-related demo data. It does NOT delete existing User accounts. If the database has no approved guide, it creates a demo guide. It also creates demo tourist accounts only when required for the sample bookings.

## Run the project

Backend:

```bash
cd backend
npm install
npm run dev
```

Frontend:

```bash
cd frontend
npm install
npm run dev
```
