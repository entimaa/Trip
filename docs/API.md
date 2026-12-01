# TripStep REST API

Base URL: `http://localhost:5000/api` · JSON in / JSON out · Protected routes need `Authorization: Bearer <token>`.

Errors always look like `{ "message": "...", "code": "OPTIONAL_CODE" }`.
Common status codes: `400` invalid input · `401` not logged in / session expired · `403` wrong role or restricted account · `404` not found · `409` conflict (e.g. date already booked) · `429` too many requests.

Legend — 🌐 public · 🔒 any logged-in user · 🧳 tourist · 🧭 guide · 🛡️ admin

## Auth — `/auth`
| Method | Path | Access | Body / notes |
| --- | --- | --- | --- |
| POST | `/register` | 🌐 | `name, email, password, role (tourist\|guide)` + guide fields `phone, bio, languages, cities, specialties, pricePerDay, experienceYears`. Returns `{ token, user }` |
| POST | `/login` | 🌐 | `email, password` → `{ token, user }`. 20 attempts / 15 min per IP |
| GET | `/me` | 🔒 | Current user |
| PUT | `/me` | 🔒 | `name, phone, image` (guides change public fields through `/guides/me`) |
| POST | `/upload-image` | 🔒 | multipart `image` (JPG/PNG/WEBP ≤ 5 MB) → `{ url }` |
| PUT | `/change-password` | 🔒 | `currentPassword, newPassword` → new `{ token, user }`; other sessions are signed out |
| POST | `/forgot-password` | 🌐 | `email` → generic message, `cooldownSeconds`, `expiresInMinutes` (+ `devCode` only in development when email is not delivered). 6 requests / 15 min |
| POST | `/verify-reset-code` | 🌐 | `email, code` → `{ valid, expiresAt }` or `WRONG_CODE` (with `attemptsLeft`), `CODE_EXPIRED`, `NO_ACTIVE_CODE`, `TOO_MANY_ATTEMPTS` |
| POST | `/reset-password` | 🌐 | `email, code, newPassword` → password updated, code burned, old sessions revoked |

## Guides — `/guides`
| Method | Path | Access | Body / notes |
| --- | --- | --- | --- |
| GET | `/` | 🌐 | Approved, active guides (no email/phone) |
| GET | `/:id` | 🌐 | Public guide profile (no email/phone) |
| GET | `/me` | 🧭 | Own full profile |
| PUT | `/me` | 🧭 | Profile fields. Changing public fields sends the profile back to admin review |

## Tours — `/tours`
| Method | Path | Access | Body / notes |
| --- | --- | --- | --- |
| GET | `/` | 🌐 | Active, published, approved tours of approved guides |
| GET | `/:id` | 🌐 | Tour details with guide |
| GET | `/my` | 🧭 | Guide's own tours |
| GET | `/my/calendar-history` | 🧭 | Past opened dates |
| POST | `/` | 🧭 | multipart: `title, city, description, price, duration, durationDays, capacity, availableFrom, availableUntil, slotMinutes (30\|60), airportBufferMinutes, meetingPoints (JSON), availableDates (JSON), itinerary, image, video` |
| PUT | `/:id` | 🧭 | Same fields as create |
| PUT | `/:id/publish` | 🧭 | `isPublished` |
| PUT | `/:id/cancel` | 🧭 | `reason` |
| DELETE | `/:id` | 🧭 | Only when the tour has no bookings |

## Bookings — `/bookings`
| Method | Path | Access | Body / notes |
| --- | --- | --- | --- |
| GET | `/availability/:tourId` | 🧳 | 60-day calendar with `available / requested / booked` status, meeting points and windows |
| POST | `/` | 🧳 | `tourId, startDate, travelers, requestedMeetingTime, meetingPointId, arrivalMode (city\|flight), flightNumber, arrivalAirport, landingDate, landingTime, meetingNotes` |
| GET | `/my` | 🧳🧭 | Own bookings (guide contact hidden until paid) |
| PUT | `/:id/accept` | 🧭 | Accept requested time → locks date, opens 24 h payment window |
| PUT | `/:id/propose-time` | 🧭 | `meetingTime` |
| PUT | `/:id/reject` | 🧭 | `reason` |
| PUT | `/:id/accept-proposed-time` | 🧳 | Accept guide's suggestion |
| PUT | `/:id/decline-proposed-time` | 🧳 | Keep original time |
| PUT | `/:id/pay` | 🧳 | `cardholderName, cardNumber, expiry, cvv` (demo Visa, only last 4 digits stored) |
| GET | `/:id/cancellation-preview` | 🧳 | Refund / fee preview |
| PUT | `/:id/cancel-tourist` | 🧳 | `reason` |
| PUT | `/:id/cancel-guide` | 🧭 | `reason` |
| PUT | `/:id/status` | 🧭🛡️ | `status` — trip workflow `preparing → guide_waiting → in_progress → completed` |
| PUT | `/:id/rate-tourist` | 🧭 | multipart `rating, comment, photos[]` |
| GET | `/guide/tickets` | 🧭 | `search, status, sort, page, limit` |
| GET | `/guide/paid` | 🧭 | Paid bookings |

## Reviews — `/reviews`
| Method | Path | Access | Body / notes |
| --- | --- | --- | --- |
| POST | `/` | 🧳 | multipart `bookingId, rating (1–5), comment, photos[]` — only after a completed trip |
| GET | `/tour/:tourId` | 🌐 | Public reviews of a tour |
| GET | `/guide/:guideId` | 🌐 | Public reviews of a guide |
| GET | `/booking/:bookingId` | 🔒 | Reviews of one booking (participants / admin) |

## Favorites — `/favorites` (🧳)
`GET /` list · `POST /:tourId` add · `DELETE /:tourId` remove

## Notifications — `/notifications` (🔒)
`GET /` last 100 · `PUT /:id/read` · `PUT /read-all`

## Contact — `/contact`
`POST /` 🌐 `name, email, subject, message` · `GET /` 🛡️ · `PUT /:id/status` 🛡️ `status (new|in_progress|resolved)`

## Admin — `/admin` (🛡️)
`GET /stats` · `GET /analytics/monthly` · `GET /users` · `GET /guides/pending` · `PUT /guides/:id/approve` · `PUT /guides/:id/reject` · `PUT /users/:id/status` (`status, reason`) · `GET /tours` · `PUT /tours/:id/moderation` (`approvalStatus, rejectionReason`) · `DELETE /tours/:id` · `GET /bookings` · `GET /guide-schedules` · `GET /reviews` · `DELETE /reviews/:id` · `GET /audit-logs` · `GET /reports/monthly-guide?month=YYYY-MM&guideId=` · `GET /reports/monthly-guide.csv`

## Other
`GET /health` 🌐 server and database status · `GET /stats/public` 🌐 home-page counters · `POST /visitors/track` 🌐 anonymous daily visitor counter

## Pricing — `/pricing` (🌐)
| Method | Path | Notes |
| --- | --- | --- |
| GET | `/info` | Group-discount tiers, running campaigns (with the current window dates) and the next `upcoming` campaign |
| GET | `/quote?tourId=&travelers=` | Price breakdown exactly as it will be saved: `subtotal, groupPercent, groupAmount, promoTitle, promoPercent, promoAmount, discountTotal, total, nextTier` |
| GET | `/popularity` | Last calendar month per tour: `bookings, travelers, sharePercent, trendPercent, rank` (cached 5 min) |

## Discounts — `/admin/discounts` (🛡️)
`GET /group` · `PUT /group` (`enabled, tiers[{minTravelers, percent}]`) · `GET /` · `POST /` · `PUT /:id` (`title, note, percent, scope (all|tours), tours[], startsAt, endsAt, active, recurrence (none|monthly), monthDayFrom, monthDayTo, theme (crimson|midnight|sunset)`) · `DELETE /:id`

## Comments — `/comments`
| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/tour/:tourId` | 🌐 | `{ count, threads[{ …comment, replies[] }] }` |
| POST | `/` | 🔒 | `tourId, text, parentId?` — a reply always joins the root thread |
| PUT | `/:id` | 🔒 author | `text` |
| DELETE | `/:id` | 🔒 author or 🛡️ | soft delete |
| GET | `/admin/latest` | 🛡️ | moderation list |

## FAQ — `/faq`
`GET /` 🌐 published questions (built-in defaults when the collection is empty) · `GET /all` 🛡️ · `POST /` 🛡️ · `POST /import-defaults` 🛡️ · `PUT /:id` 🛡️ · `DELETE /:id` 🛡️
