# Security architecture

**Principle:** the database is the authority. The API authenticates and validates; PostgreSQL decides what a user may see or change.

| Layer | Control |
|---|---|
| Authentication | Argon2id password hashes; 30-minute access JWT; rotating refresh tokens with reuse detection (a replayed token revokes the whole session family); lockout after 5 failures for 15 minutes; generic login errors and equalised timing. |
| Authorisation | Each request runs in a transaction as the Postgres role `authenticated`/`anon` with the caller's id in the JWT claims. Row Level Security is enabled on every table; roles come from the database, never from client data. |
| Business rules | SECURITY DEFINER functions (booking, matching, payments, commission). 127 SQL tests and 35 API tests cover them, including role isolation and privilege-escalation attempts. |
| Data gateway | Table/column names are checked against the catalogue, values are parameterised, `app_*` and idempotency tables are invisible, update/delete require a filter. |
| Files | Private bucket; own-folder uploads only; content sniffing (JPG/PNG/PDF), 5 MB cap; 15-minute signed links; path traversal rejected. |
| Abuse control | Per-IP sliding-window rate limit (stricter on auth), idempotency keys on booking creation, CSV formula-injection protection. |
| Transport & headers | HTTPS on Render/GitHub Pages; security headers, request ids and JSON access logs; CORS limited to the site origin. |
| Secrets | Connection strings and JWT secret live only in the host's environment. `.env*` is gitignored; the service-role key is never used. Production start-up refuses a weak `JWT_SECRET`. |
| Privacy | Phone numbers are shared with a technician only after they accept a job; arrival code (4 digits, 5 wrong attempts lock) gates every visit. |

## Known gaps (be honest before real customers)
- Password reset by email is built and tested but stays off until `EMAIL_API_KEY` (Resend) is set; email verification is not implemented. Google sign-in is built and tested but stays off until `GOOGLE_CLIENT_ID` is set.
- Never run the backend test suite against production: it deletes data. It refuses non-local databases by design.
- Free hosting sleeps when idle and has no uptime guarantee; no automated off-site backups beyond Neon's point-in-time restore window.
- No penetration test or third-party audit has been done.
- Payments are recorded (cash/UPI verified by an admin); no payment gateway is integrated.
- Rotate the Neon password and `JWT_SECRET` if either is ever exposed.
