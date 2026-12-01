# Professional Upgrade — Phase 5

## Admin governance
- Replaced destructive user deletion in the Admin UI with suspend/reactivate account controls.
- Added persistent `accountStatus` and suspension metadata to users.
- Restricted suspended/banned accounts at authentication middleware level.
- Added professional admin confirmation dialogs and toast feedback; native alert/confirm/prompt usage was removed from AdminDashboard.
- Added tour moderation controls (approve/reject with rejection reason).
- New tours created by guides now enter `pending` moderation instead of being auto-approved.
- Added an Admin Audit Log with actor, action, target, summary, metadata, IP and timestamp.
- Guide approval/rejection, account restrictions, tour moderation/deletion and review deletion are audited.

## Security baseline
- Added security response headers.
- Added lightweight API and auth rate limiting without adding a new dependency.
- Improved the global error response shape with success/code/message fields and production-safe server errors.
- Preserved CORS origin allow-list and disabled Express x-powered-by.

## Verification
- `node --check` passed for server.js, adminRoutes.js, tourRoutes.js, auth middleware, security middleware, User model and AuditLog model.
- AdminDashboard has zero browser-native alert/prompt/confirm calls after this phase.

## Important behavior change
New guide-created tours are now pending admin approval. Existing approved tours remain unchanged.
