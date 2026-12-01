# TripStep — Local Guide Booking Platform

> Graduation project · MERN stack (MongoDB, Express, React, Node.js)

TripStep connects travelers with **verified local guides**. A traveler picks a real available date from the guide's live calendar, tells TripStep whether they are already in the city or arriving by flight, and TripStep calculates the **earliest safe meeting time** (landing time + airport buffer + transfer time). The guide accepts the time or suggests another one, and **payment opens only after both sides agree**.

---

## 1. The problem and the solution

| Problem when booking a guide abroad | How TripStep solves it |
| --- | --- |
| Two travelers book the same guide for the same day | A unique database index locks a departure once the guide accepts (`unique_locked_departure`) |
| The traveler's flight lands late and the meeting is missed | Smart meeting planner: earliest meeting = landing + buffer + transfer, enforced in UI **and** API |
| Paying before the guide confirms | Request → agreement → 24-hour payment window → confirmation |
| Fake or unqualified guides | Admin approval of guides and moderation of tours, audit log of every admin action |
| Guide contact details leaked | Guide phone/email are hidden until the traveler has paid |

## 2. Main features

**Traveler** — browse/search/filter/sort tours · favorites ❤️ · 60-day live calendar · smart meeting planner · accept or decline the guide's suggested time · demo Visa payment with 24-hour countdown · cancellation with refund preview · reviews with photos · notifications 🔔 · profile & password change.

**Guide** — registration + admin approval · Guide Studio: create/edit/publish tours, open dates, meeting window, slot size, airport buffer, meeting points with transfer times, cover image and video · accept / suggest another time / reject · trip status workflow · rate travelers · calendar archive.

**Administrator** — dashboard & monthly analytics · approve/reject guides · moderate tours · suspend accounts · bookings, payments, reviews · contact messages inbox · guide schedules · monthly CSV report · audit log.

**New in v3** — group discounts by number of travelers · admin discount campaigns with notes (all or selected tours, date range) · live price breakdown · "N travelers booked this tour last month" social proof · tour comments with reply threads · FAQ page managed by the admin · paid bookings for travelers (with printable receipt), guides (earnings + CSV) and admins.

**Account security** — bcrypt password hashing · JWT sessions (7 days) · password policy (8+ characters, letters and numbers) · **3-step password recovery** (see §6) · every session is signed out after a password reset · rate limiting on login and recovery · CORS allow-list · security headers.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Client["Frontend — React 19 + Vite"]
    Pages["Pages & components"] --> Ctx["AuthContext · FavoritesContext · UIProvider"]
    Ctx --> Axios["axios + 401 interceptor"]
  end
  Axios -- "REST /api (JSON, JWT Bearer)" --> API
  subgraph Server["Backend — Node.js + Express 5"]
    API["app.js: security headers · rate limit · CORS"] --> Routes["routes/*"]
    Routes --> MW["middleware: protect · allowRoles · upload"]
    Routes --> Utils["utils: email · cancellation · payment expiry · validators"]
    Routes --> Models["Mongoose models"]
    Timer["every 60 s: release expired payment locks"] --> Models
  end
  Models --> DB[("MongoDB")]
  Utils -- "HTTPS" --> Mail["Resend / Brevo email"]
  Routes --> Files["/uploads (images, videos)"]
```

## 4. Database model (ERD)

```mermaid
erDiagram
  USER ||--o{ TOUR : "guides"
  USER ||--o{ BOOKING : "books (tourist)"
  USER ||--o{ BOOKING : "receives (guide)"
  TOUR ||--o{ BOOKING : "has"
  BOOKING ||--o{ REVIEW : "is reviewed in"
  USER ||--o{ REVIEW : "writes / receives"
  USER ||--o{ NOTIFICATION : "gets"
  USER }o--o{ TOUR : "favorites"
  USER ||--o{ AUDITLOG : "admin actions"
  TOUR ||--o{ COMMENT : "has questions"
  USER ||--o{ COMMENT : "writes"
  COMMENT ||--o{ COMMENT : "replies"
  DISCOUNT }o--o{ TOUR : "applies to"
  BOOKING }o--o| DISCOUNT : "used campaign"
  USER {
    string name
    string email UK
    string password "bcrypt hash"
    enum role "tourist | guide | admin"
    enum approvalStatus
    enum accountStatus
    number rating
  }
  TOUR {
    string title
    string city
    number price
    string availableFrom
    string availableUntil
    number slotMinutes
    number airportBufferMinutes
    array meetingPoints
    array availableDates
    enum status
  }
  BOOKING {
    date startDate
    string requestedMeetingTime
    string confirmedMeetingTime
    enum status
    enum paymentStatus
    date paymentExpiresAt
    bool dateLocked
    string ticketNumber UK
  }
  REVIEW { number rating string comment }
  NOTIFICATION { string title bool read }
  CONTACTMESSAGE { string subject enum status }
  VISITOR { string visitorKey date visitedAt }
  DISCOUNT { string title number percent enum scope date endsAt string note }
  COMMENT { string text ObjectId parent }
  FAQ { string question string answer enum category }
  SETTING { string key mixed value }
```

## 5. Booking life-cycle

```mermaid
stateDiagram-v2
  [*] --> pending: traveler sends request
  pending --> pending: guide suggests another time
  pending --> accepted: time agreed, date locked, 24 h to pay
  pending --> rejected: guide rejects or date booked by someone else
  accepted --> confirmed: demo payment, contact unlocked
  accepted --> payment_expired: 24 h passed, lock released
  confirmed --> preparing
  preparing --> guide_waiting
  guide_waiting --> in_progress
  in_progress --> completed
  confirmed --> cancelled: tourist or guide cancels
  completed --> [*]: reviews
```

Cancellation policy for travelers: ≥ 72 h full refund · 48–72 h 80 % · 24–48 h 50 % · < 24 h no refund.
Guide cancellation penalty: < 72 h 10 % · < 24 h 15 % · < 6 h 25 %.

## 6. Password recovery (forgot password)

```mermaid
sequenceDiagram
  actor U as User
  participant F as Frontend
  participant A as API
  participant E as Email service
  U->>F: Enter email
  F->>A: POST /auth/forgot-password
  A->>A: create 6-digit code (stored as SHA-256 hash, valid 10 min)
  A->>E: send code
  A-->>F: same generic answer for every email (no account discovery)
  U->>F: Enter code
  F->>A: POST /auth/verify-reset-code (max 5 wrong attempts)
  U->>F: New password + confirmation
  F->>A: POST /auth/reset-password
  A->>A: hash password, burn code, set passwordChangedAt
  A->>E: "your password was changed" email
  Note over A: every token issued before passwordChangedAt is rejected
```

* Resend button with a 60-second cooldown, live 10-minute countdown, code paste support.
* **Development demo mode:** if no email provider is configured (or delivery fails) and `NODE_ENV` is not `production`, the code is printed in the server console and shown on the screen inside a clearly marked "Demo mode" box. This never happens in production.
* Logged-in users can also change their password from **Profile → Change password**.

> ⚠️ **Email delivery note.** With Resend's test sender `onboarding@resend.dev`, Resend only delivers to the email that owns the Resend account. To send codes to any user either verify your own domain in Resend, or add a free **Brevo** key (`BREVO_API_KEY` + a verified `BREVO_SENDER_EMAIL`) — TripStep falls back to Brevo automatically.

## 7. Project structure

```
TripStep/
├── backend/
│   ├── app.js              Express app (middleware + routes)
│   ├── server.js           start-up: env checks, MongoDB, payment-expiry timer
│   ├── middleware/         auth (JWT, roles), security (headers, rate limit), uploads
│   ├── models/             User, Tour, Booking, Review, Notification, ContactMessage, AuditLog, Visitor
│   ├── routes/             auth, guides, tours, bookings, reviews, favorites, notifications, contact, admin, visitors
│   ├── utils/              email, cancellation policy, payment expiry, validators, dates
│   ├── scripts/            migration + demo-data scripts
│   └── tests/              unit tests + API tests
├── frontend/
│   └── src/
│       ├── pages/          Home, Tours, TourDetails, GuideProfile, Login, Register, ForgotPassword,
│       │                   Profile, Favorites, Contact, TouristBookings, Payment, GuideDashboard, AdminDashboard, NotFound
│       ├── components/     Navbar, Footer, NotificationBell, FavoriteButton, PasswordField, UIProvider, LocationMap
│       ├── context/        AuthContext, FavoritesContext
│       ├── utils/          assets & formatting helpers
│       └── styles/         additions.css
└── docs/                   API reference, change log, project history
```

## 8. Running the project

Requirements: **Node.js 20+** and a MongoDB database (local or Atlas).

```bash
# 1) Backend
cd backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run gen:secret          # paste the result into JWT_SECRET in .env
npm run dev                 # http://localhost:5000  (health check: /api/health)

# 2) Frontend (second terminal)
cd frontend
npm install
cp .env.example .env        # VITE_API_URL=http://localhost:5000/api
npm run dev                 # http://localhost:5173
```

Production build: `cd frontend && npm run build` (output in `frontend/dist`). Set `NODE_ENV=production` on the server.

### Tests

```bash
cd backend
npm test                                                         # unit tests
TEST_MONGO_URI="mongodb://127.0.0.1:27017/tripstep_test" npm test # + API tests on a throw-away database
```

The API tests create one temporary user and delete only that user. They refuse to run against a database called `tripstep`.

### Existing database

All upgrades are **backwards compatible**: no collection or field was removed, new fields are optional, and old records keep working. If you use a database from an older TripStep version, run once (after a backup): `npm run migrate:booking-index`.

> ⚠️ `npm run seed:fresh` **deletes** demo data and recreates it. Do not run it on a database you want to keep.

## 9. Technologies

React 19 · React Router 7 · Vite 8 · Framer Motion · Lucide icons · Axios · Node.js · Express 5 · MongoDB + Mongoose 9 · JSON Web Tokens · bcrypt · Multer · Resend / Brevo email APIs · Node test runner.

## 10. Security notes

* Never commit `backend/.env` — it is in `.gitignore`. If a real key was ever shared, rotate it (MongoDB password, Resend key, JWT secret).
* Passwords and reset codes are stored only as hashes; card numbers are never stored (only the last 4 digits of the demo card).
* Payment is a **demo** for the graduation project — no real card is charged.

More details: [`docs/API.md`](docs/API.md) · [`docs/CHANGELOG.md`](docs/CHANGELOG.md) · older iteration notes in [`docs/history/`](docs/history/).
