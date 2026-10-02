# UT Scheduling Problem — Task List

Work through this list top to bottom. Every item is an instruction: do it, verify it, then tick it off. Do not start a phase until the previous one is complete.

Checklist legend: `[ ]` not started, `[x]` done.

---

## Phase 0 — Project Foundations

- [x] 0.1 Read `docs/PROJECT_OVERVIEW.md` completely before writing any code, because it defines all business rules.
- [ ] 0.2 Keep the current stack: React (Vite) in `client/`, Express (ESM) in `server/`, MongoDB via Mongoose, run together with `npm run dev`.
- [x] 0.3 Remove the placeholder `Item` demo once real models exist: delete `server/src/models/Item.js`, `server/src/routes/items.js`, the `/api/items` mount in `server/src/index.js`, and the demo UI in `client/src/App.jsx`.
- [x] 0.4 Install the backend dependencies the app needs: `bcryptjs`, `jsonwebtoken`, `zod`, `cookie-parser`, `helmet`, `express-rate-limit`, `mongo-sanitize` (or an equivalent sanitizer compatible with the installed Express version).
- [x] 0.5 Install the frontend dependencies the app needs: `react-router-dom`, `axios`, `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`.
- [x] 0.6 Add a test runner to the server workspace (`vitest`) plus `supertest` for API tests, and expose it as `npm test` in `server/package.json` and the root `package.json`.
- [x] 0.7 Extend `server/.env.example` with `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_ORIGIN`, `BUSINESS_TIMEZONE`, `NODE_ENV`, and the working-hours defaults; never commit `server/.env`.
- [x] 0.8 Decide the folder layout now and stick to it:
  ```text
  server/src/
    config/         env + constants (roles, step types, status values)
    middleware/     auth, authorize, validate, error, rateLimit
    models/         User, KPass, Availability, Schedule, Settings, AuditLog
    routes/         auth, kpasses, availability, schedules, settings, users
    controllers/    one file per route group
    services/
      scheduling/   scheduler.service.js, availability.service.js,
                    kpass.service.js, schedule-validator.service.js
    utils/          time helpers (15-min grid), errors, response helpers
    seed/           seed.js (premade accounts + default KPass)
  client/src/
    api/            axios client + endpoint functions
    auth/           AuthContext, ProtectedRoute, role guards
    components/     shared app components + ui/ (shadcn)
    pages/          one folder per role (admin, doctor, nmt, scan, patient)
    hooks/          useAvailability, useSchedules, useKpasses
    lib/            existing utils + time constants
  ```
- [x] 0.9 Add shared time constants in one place on both sides: `SLOT_MINUTES = 15`, slot generation, `HH:mm` formatting/parsing, and slot-count math — never hard-code `15` inline elsewhere.

---

## Phase 1 — Backend Skeleton & Conventions

- [x] 1.1 Create `server/src/utils/errors.js` with an `AppError` class carrying `code`, `status`, and `message`, and register a single error-handling middleware in `server/src/index.js`.
- [x] 1.2 Make every API response consistent: success responses as `{ "success": true, "data": ... }` and errors as `{ "success": false, "error": { "code", "message" } }`, using the error codes listed in the overview (§36).
- [x] 1.3 Create a `validate(schema)` middleware that validates `body`, `query`, and `params` with Zod and throws `AppError` with status 400 on failure.
- [x] 1.4 Create `server/src/middleware/auth.js` that reads the JWT, verifies it, loads the user, and attaches `req.user`; protect all routes except `/api/health` and `/api/auth/login`.
- [x] 1.5 Create `server/src/middleware/authorize.js` exposing `authorize("admin")` and `authorize(["doctor","nmt"])`, and mount it per route group so permissions live in one place (§15).
- [x] 1.6 Apply security middleware in `server/src/index.js`: `helmet`, CORS restricted to `CLIENT_ORIGIN` with credentials enabled, `cookie-parser`, JSON body limit, and rate limiting on `/api/auth/*`.
- [x] 1.7 Keep the existing `/api/health` endpoint, but include DB connection state, environment, and version.
- [x] 1.8 Add a `PATCH`-safe 404 handler and a global error handler that logs with a request id and never leaks stack traces when `NODE_ENV=production`.
- [x] 1.9 Write an API smoke test with `supertest` that boots the app (without `listen`) and asserts `/api/health` returns 200.

---

## Phase 2 — Data Models

- [x] 2.1 Create `models/User.js` with fields `name`, `email` (unique, lowercased), `passwordHash`, `role` (enum: `admin | doctor | nmt | patient | scan`), `isActive`, timestamps; index `email` (unique) and `role`.
- [x] 2.2 Create `models/KPass.js` with `name`, `description`, embedded `steps[]` (`order`, `type: SERVICE|GAP`, `resourceType: DOCTOR|NMT|SCAN|null`, `durationMinutes`, `requiresPatient`, `requiresResource`), `isActive`, `createdBy`, timestamps (§17).
- [x] 2.3 Create `models/Availability.js` with `userId`, `date` (`YYYY-MM-DD`), `slots[]` (`time`, `available`), timestamps; add the unique compound index `(userId, date)` (§18).
- [x] 2.4 Create `models/Schedule.js` with `patientId`, `kpassId`, `date`, `startTime`, `endTime`, `status` (enum `AVAILABLE|REQUESTED|CONFIRMED|CANCELLED|COMPLETED`), and a full `steps[]` snapshot containing `order`, `type`, `resourceType`, `resourceUserId`, `startTime`, `endTime`; add indexes on `date`, `patientId + date`, and `status` (§19).
- [x] 2.5 Create `models/Settings.js` (single document) holding the working-hours window per weekday, business timezone, and default scheduling window (§33, §32).
- [x] 2.6 Create `models/AuditLog.js` with `actorUserId`, `action`, `entityType`, `entityId`, `metadata`, `createdAt`, and index `createdAt` (§35).
- [x] 2.7 Write a small helper `services/audit.service.js` that records `LOGIN_SUCCESS`, `LOGIN_FAILED`, `ADMIN_CREATED_KPASS`, `ADMIN_UPDATED_KPASS`, `AVAILABILITY_UPDATED`, `SCHEDULE_CREATED`, `SCHEDULE_CANCELLED` on every relevant mutation.
- [x] 2.8 Verify all schemas use `strict: true` and that no user input can set `_id`, `role`, or timestamps directly.

---

## Phase 3 — Authentication & Seeded Accounts

- [x] 3.1 Implement `POST /api/auth/login`: validate the body with Zod, look up by email, compare the bcrypt hash, reject inactive users, and return `{ user: { id, name, role } }` plus a JWT — never return the password hash.
- [x] 3.2 Store the JWT in an HTTP-only, `SameSite` cookie named e.g. `token` (or return it in the body if you choose header auth — pick one and be consistent), and set `secure: true` when `NODE_ENV=production`.
- [x] 3.3 Implement `POST /api/auth/logout` to clear the cookie, `GET /api/auth/me` to return the current user from the token, and `POST /api/auth/change-password` requiring the current password.
- [x] 3.4 Rate-limit login attempts per IP (e.g. 10 per 15 minutes) and return `AUTH_INVALID_CREDENTIALS` for any wrong-email or wrong-password case so responses do not reveal which accounts exist.
- [x] 3.5 Write `server/src/seed/seed.js` that creates exactly one account per role (admin, doctor, nmt, patient, scan) with hashed passwords, plus one example active KPass matching the overview (Doctor 45, NMT 30, Gap 30, Gap 30, Scan 30, Scan 30, Doctor 30) and default working hours 09:00–17:00.
- [x] 3.6 Add an npm script `npm run seed -w server` and make the seed idempotent (upsert by email and by KPass name).
- [x] 3.7 Never write plaintext passwords anywhere except the seed file and the login-screen demo note; confirm `server/.env` and seed output stay out of Git.
- [x] 3.8 Test the auth flow end-to-end with `supertest`: login success, login failure, `/api/auth/me` with and without a token, and access to a protected route without a token returning `AUTH_UNAUTHORIZED`.

---

## Phase 4 — Scheduling Engine (build this before any scheduling UI)

- [x] $2 Create `services/scheduling/kpass.service.js` with `expandKPassIntoSlots(kpass)` that converts each step into 15-minute units and throws `INVALID_DURATION` for any duration that is not a positive multiple of 15.
- [x] $2 Make the expansion preserve step order exactly and attach to each slot: `stepOrder`, `type`, `resourceType`, `requiresPatient`, `requiresResource`, plus its absolute offset in slots.
- [x] $2 Create `services/scheduling/availability.service.js` with a function that, for a given date and set of user ids, loads all `Availability` documents and returns a map `{ userId: { "HH:mm": { available: boolean } } }`, defaulting any missing slot to `false` (unavailable) so gaps in data fail closed, not open.
- [x] $2 Create `services/scheduling/schedule-validator.service.js` with `validateCandidate({ slots, startMinutes, availabilityByUser, patientAvailability, existingSchedules })` that returns `{ valid: true }` or `{ valid: false, reason: { type, resource, time } }` (§48).
- [x] $2 Implement the patient rule exactly as specified: a slot with `requiresPatient: true` must have the patient available; a slot with `requiresPatient: false` (normal GAP) must skip the patient check entirely (§10).
- [x] $2 Implement the resource rule exactly as specified: a slot with `requiresResource: true` requires the assigned resource's availability for that slot; GAP steps default to `requiresResource: false`.
- [x] $2 Create `services/scheduling/scheduler.service.js` with `findAvailableSchedules({ kpass, date, scheduleStart, scheduleEnd, availability, existingSchedules, patientId })` implementing the pseudocode in §8: expand, generate candidates every 15 minutes, validate each, reject any candidate whose end exceeds the working-hours window, and return `{ startTime, endTime, durationMinutes, steps[] }` for every valid candidate (§7.3, §7.4, §33).
- [x] $2 Before returning candidates, filter out any candidate that overlaps an existing non-cancelled schedule for any required resource (double-booking prevention, §26).
- [x] $2 Never return partial matches: a candidate is valid only when every required slot in the entire sequence passes (§9).
- [x] $2 Keep the engine pure: no Mongoose models, no Express, no React inside `services/scheduling/` — accept plain objects so it can be unit tested in isolation (§51).
- [x] $2 Write the unit tests required by §39/§40 in `server/src/services/scheduling/__tests__/`:
  - [ ] all resources available → schedules returned
  - [ ] doctor unavailable in one required slot → rejected
  - [ ] NMT unavailable in one required slot → rejected
  - [ ] scan unavailable in one required slot → rejected
  - [ ] patient unavailable during a service step → rejected
  - [ ] patient unavailable during a gap → still valid
  - [ ] candidate extending past working hours → rejected
  - [ ] multiple valid start times → all returned in ascending order
  - [ ] overlapping existing booking → rejected
  - [ ] duration of 20 minutes → `INVALID_DURATION` validation error
- [x] $2 Run the test suite and make every test pass before moving on.

---

## Phase 5 — Availability API

- [x] - [ ] 5.1 Implement `GET /api/availability?date=YYYY-MM-DD` returning the authenticated user's own availability for that date, generating the full grid from working hours if no document exists yet.
- [x] - [ ] 5.2 Implement `GET /api/availability/:userId?date=...` allowing a user to read their own record and an admin to read anyone's; return `AUTH_FORBIDDEN` for everyone else.
- [x] - [ ] 5.3 Implement `PUT /api/availability` accepting `{ date, slots: [{ time, available }] }`, validating that every `time` is on the 15-minute grid and inside working hours, and upserting on `(userId, date)`.
- [x] - [ ] 5.4 Allow a user to modify only their own availability; the admin may modify any user's; reject all other cases server-side (rule 16).
- [x] - [ ] 5.5 Audit every successful availability update with `AVAILABILITY_UPDATED`.
- [x] - [ ] 5.6 Support bulk operations (`select all`, `clear all`) by accepting the full slot array in one `PUT`, not one request per slot.
- [x] - [ ] 5.7 Test `PUT /api/availability` then `GET /api/availability` round-trip, plus a forbidden cross-user write attempt.

---

## Phase 6 — KPass API (Admin only)

- [ ] 6.1 Implement `GET /api/kpasses` returning active KPasses for normal users and all KPasses (including inactive) for admins.
- [ ] 6.2 Implement `GET /api/kpasses/:id` with `KPASS_NOT_FOUND` for missing or inactive ids.
- [ ] 6.3 Implement `POST /api/kpasses` behind `authorize("admin")` only (§15).
- [ ] 6.4 Validate the KPass payload with Zod per §23: name required, at least one step, steps renumbered into contiguous `order` values, positive durations divisible by 15, `SERVICE` steps must have `resourceType ∈ {DOCTOR, NMT, SCAN}` and `requiresResource: true`, `GAP` steps default to `resourceType: null`, `requiresPatient: false`, `requiresResource: false`.
- [ ] 6.5 Compute and return `totalDurationMinutes` and `totalSlots` on every KPass response so the UI never recalculates totals.
- [ ] 6.6 Implement `PATCH /api/kpasses/:id` (admin only) with the same validation, and `DELETE /api/kpasses/:id` as a soft delete that sets `isActive: false` (§12.1).
- [ ] 6.7 Ensure editing or deactivating a KPass never alters existing `Schedule` documents, because each schedule stores its own KPass snapshot (§20, rule 18).
- [ ] 6.8 Audit `ADMIN_CREATED_KPASS` and `ADMIN_UPDATED_KPASS`.
- [ ] 6.8b Test that a non-admin receives `AUTH_FORBIDDEN` on `POST`, `PATCH`, and `DELETE`.
- [ ] 6.9 Test that an invalid duration (20 minutes) is rejected by the backend even if the frontend sent it.

---

## Phase 7 — Scheduling API (search + booking)

- [ ] 7.1 Implement `POST /api/schedules/search` for patient and admin roles with body `{ kpassId, date, startTime, endTime, patientId? }`, validated with Zod.
- [ ] 7.2 In the search handler, load the KPass, the working-hours settings, availability for every resource user involved, the patient's availability, and the existing schedules for that date, then call `findAvailableSchedules`.
- [ ] 7.3 Return the response shape from §28: `{ date, kpass: { id, name }, slots: [{ startTime, endTime, durationMinutes }] }` with slots ordered ascending.
- [ ] 7.4 Implement `POST /api/schedules` to book a selected slot: re-run the full availability + conflict validation on the server immediately before inserting (§25), and return `SCHEDULE_CONFLICT` if anything changed since the search.
- [ ] 7.5 On successful booking, save the KPass snapshot into `schedule.steps` (order, type, resourceType, resourceUserId, startTime, endTime per step) and set the initial status (`CONFIRMED`, or `REQUESTED` if you keep an approval step).
- [ ] 7.6 Prevent double booking with a final overlap check against non-cancelled schedules for every required resource, and use a Mongo transaction (or a unique-guard/atomic strategy if transactions are unavailable) so two simultaneous requests cannot both succeed (§26).
- [ ] 7.7 Audit `SCHEDULE_CREATED`.
- [ ] 7.8 Implement `GET /api/schedules` (filters: `date`, `status`, `role`-scoped so users only see schedules they participate in), `GET /api/schedules/:id`, and `PATCH /api/schedules/:id/cancel` (patient may cancel own pending schedule; admin may cancel any), auditing `SCHEDULE_CANCELLED`.
- [ ] 7.9 Enforce route permissions exactly: `POST /api/schedules/search` → patient + admin; `POST /api/schedules` → patient (+ admin); `GET /api/schedules/my` or equivalent → all authenticated users.
- [ ] 7.10 Write integration tests: search returns expected slots from seeded data, booking a valid slot succeeds, booking an already-booked slot returns `SCHEDULE_CONFLICT`, and booking without a token returns `AUTH_UNAUTHORIZED`.

---

## Phase 8 — Settings & Admin Visibility

- [ ] 8.1 Implement `GET /api/settings` (public to authenticated users) and `PUT /api/settings` (admin only) for the working-hours window per weekday and the business timezone (§33, §32).
- [ ] 8.2 Make the scheduler read working hours from settings rather than from constants, and ensure no candidate can extend past the configured end time.
- [ ] 8.3 Implement an admin endpoint that aggregates dashboard data: active KPass count, today's schedules, upcoming appointments, and conflict counts (§29).
- [ ] 8.4 Implement a diagnostics endpoint (admin only) that runs a search including rejected candidates with their `reason` so the admin can debug why a slot failed (§48).
- [ ] 8.5 Expose `GET /api/audit` (admin only) listing recent audit entries with actor, action, and timestamp, paginated.

---

## Phase 9 — Client Foundation (auth shell, routing, API layer)

- [ ] 9.1 Create `client/src/api/client.js`: an axios instance with `baseURL: '/api'`, `withCredentials: true`, and an interceptor that maps `{ error: { code } }` responses to friendly messages in one place.
- [ ] 9.2 Create `client/src/auth/AuthContext.jsx` exposing `user`, `login()`, `logout()`, `loading`, and hydrating from `GET /api/auth/me` on mount.
- [ ] 9.3 Add React Router with the route tree from §43 (`/login`, `/admin/*`, `/doctor/*`, `/nmt/*`, `/scan/*`, `/patient/*`).
- [ ] 9.4 Create a `ProtectedRoute` component that checks authentication and role client-side for fast feedback, while remembering that the server is the real authority.
- [ ] 9.5 Redirect logic: unauthenticated → `/login`; authenticated → the dashboard of their own role (`role` comes from the server, never from the URL or a form field).
- [ ] 9.6 Wrap the app in `QueryClientProvider` and use TanStack Query for all data fetching; never call `fetch` directly inside components.
- [ ] 9.7 Build a shared `AppLayout` with side navigation, header, user name/role badge, and logout — with nav links generated from the user's role.
- [ ] 9.8 Add a global toast/notification system for API errors and success confirmations, translating error codes into human messages (§36).

---

## Phase 10 — Login Page

- [ ] 10.1 Build the login page with email + password, loading state, and inline error messages.
- [ ] 10.2 On the login screen, list the five premade accounts with an info **(i)** icon; clicking it reveals that account's password together with the note "Passwords are shown for interview purposes only." (§13).
- [ ] 10.3 After a successful login, store the session, fetch `/api/auth/me`, and redirect to the correct role dashboard.
- [ ] 10.4 Handle logout from the app layout, clearing client state and calling `POST /api/auth/logout`.
- [ ] 10.5 Test all five premade accounts log in and land on their own dashboards.

---

## Phase 11 — Availability Grid (shared by doctor, nmt, scan, patient)

- [ ] 11.1 Build a reusable `AvailabilityGrid` component that renders the day's 15-minute slots from working hours as rows (or columns) with a clear Available/Unavailable state per slot (§21).
- [ ] 11.2 Let users click a slot to toggle its state, drag across multiple slots to bulk-toggle, and show `✓ / ✕` icons plus text so state is never communicated by color alone (§31).
- [ ] 11.3 Provide **Select all**, **Clear all**, and **Save** controls; keep unsaved changes visibly pending and disable Save when nothing changed.
- [ ] 11.4 Add a date picker with the selected date displayed (e.g. "Monday, October 5"), and reload the grid when the date changes.
- [ ] 11.5 Save with one `PUT /api/availability` request containing the whole slot array; show success/error toasts and refetch after save.
- [ ] 11.6 Make the grid responsive: full desktop table, horizontally scrollable on tablet, and a compact list on mobile for the patient experience (§44).
- [ ] 11.7 Create the per-role availability pages (`/doctor/availability`, `/nmt/availability`, `/scan/availability`, `/patient/availability`) that all reuse `AvailabilityGrid`.
- [ ] 11.8 Test the flow manually: change slots, save, reload the page, and confirm the state persisted.

---

## Phase 12 — Admin KPass Builder

- [ ] 12.1 Build the KPass list page (`/admin/kpasses`) showing name, total duration, step count, and active status, with a create button.
- [ ] 12.2 Build the visual KPass builder (`/admin/kpasses/new` and `/admin/kpasses/:id`) with a name field, description, and a steps table showing `#`, Type, Resource, Duration (§22).
- [ ] 12.3 Provide an **Add step** control, per-step edit controls (type select, resource select shown only for SERVICE, duration select with 15/30/45/60… options), a delete button, and move up/down controls so steps are reorderable.
- [ ] 12.4 Auto-disable the resource selector for GAP steps and auto-set `requiresPatient`/`requiresResource` defaults (service → patient required, gap → both false).
- [ ] 12.5 Show a live total duration ("225 min / 3h 45m") and a normalized slot preview so the admin sees exactly what the scheduler will compute (§6).
- [ ] 12.6 Validate the form with React Hook Form + Zod before submitting (name required, ≥1 step, duration multiple of 15, service steps have a resource), and show field-level errors.
- [ ] 12.7 Submit to `POST /api/kpasses` / `PATCH /api/kpasses/:id`, handle backend validation errors by mapping them back onto the form, and redirect to the list on success.
- [ ] 12.8 Add deactivate/reactivate actions on the list with confirmation, calling the soft-delete endpoint.
- [ ] 12.9 Verify an edited KPass does not change any already-created schedule (snapshot behavior, §20).

---

## Phase 13 — Dashboards (all five roles)

- [ ] 13.1 Build the Admin dashboard: active KPasses, today's schedules, upcoming appointments, and conflicts (§29).
- [ ] 13.2 Build the Doctor dashboard: today's schedule, current availability summary, upcoming assignments, and a link into the availability editor.
- [ ] 13.3 Build the NMT dashboard with the same structure as the Doctor dashboard.
- [ ] 13.4 Build the Scan dashboard: today's scan schedule, availability, and upcoming scans.
- [ ] 13.5 Build the Patient dashboard: upcoming schedule, most recent schedule, a prominent **Find a new schedule** action, personal availability shortcut, and selected KPass.
- [ ] 13.6 Every dashboard must show real data from the API with loading skeletons and an empty state, not placeholder text.
- [ ] 13.7 Add a schedules list view per role (`/doctor/schedules`, `/nmt/schedules`, `/scan/schedules`, `/admin/schedules`, `/patient/schedules`) filtered to what that role is allowed to see.

---

## Phase 14 — Patient Scheduling Flow

- [ ] 14.1 Build `/patient/find-schedule` as a stepped flow: select date → select KPass → **Find Available Slots** (§24).
- [ ] 14.2 Call `POST /api/schedules/search` and render the returned slots as selectable cards showing `09:00 → 12:45` and the duration.
- [ ] 14.3 Add an expandable explanation per slot that lists each KPass step with its time range and a ✓, so the result is explainable (§47).
- [ ] 14.4 On selection, show a confirmation summary (date, KPass, start, end, duration) before booking.
- [ ] 14.5 Confirm with `POST /api/schedules`; on `SCHEDULE_CONFLICT`, show "The selected schedule is no longer available.", invalidate the query, and refresh the slot list instead of failing silently (§25, §36).
- [ ] 14.6 On success, redirect to `/patient/schedules` with the new schedule highlighted.
- [ ] 14.7 Build `/patient/schedules` listing upcoming and past schedules with status badges and a cancel action where permitted (§12.5).
- [ ] 14.8 Guard the whole flow so a patient can never book a slot that fails validation — the server enforces this regardless of what the UI shows (rule 11, §25).

---

## Phase 15 — Admin Schedule Management

- [ ] 15.1 Build `/admin/schedules` with filters for date, status, and role participant, plus a clear table of schedules (§30: compact, readable, status badges).
- [ ] 15.2 Build a schedule detail view showing the full step timeline with each step's resource, start/end times, and status.
- [ ] 15.3 Add the availability overview page (`/admin/availability`) where the admin can view and edit any user's availability using the shared `AvailabilityGrid`.
- [ ] 15.4 Add the diagnostics view (from §8.4) so an admin can run a search and see rejected candidates with reasons.
- [ ] 15.5 Add the audit log view (`/admin` area) listing recent actions with actor, action, entity, and time.

---

## Phase 16 — Consistency, Polish, and UI Direction

- [ ] 16.1 Apply one visual direction across all pages: clean light background, strong typography, dark text, one primary accent, soft borders, rounded cards (§30) — avoid gradients and decorative animation.
- [ ] 16.2 Standardize status colors and badges: Available → positive, Unavailable → neutral/danger, Selected → primary, Conflict → warning, Confirmed → positive, Cancelled → muted, always paired with text/icon (§31).
- [ ] 16.3 Make every page responsive: side nav collapses on tablet; patient pages prioritize schedule selection, availability, and today's appointments on mobile (§44).
- [ ] 16.4 Add loading, empty, and error states to every data view; no page may show raw JSON or an unhandled exception.
- [ ] 16.5 Run `npm run lint` and fix all reported issues; keep `npm run build` green.

---

## Phase 17 — Hardening, Timezone, and Final Validation

- [ ] 17.1 Enforce the business timezone: format and parse all dates/times using `BUSINESS_TIMEZONE`, never the browser's local timezone, and confirm a date like `2026-10-05` means the same day everywhere (§32).
- [ ] 17.2 Verify server-side validation on every endpoint: request bodies, ObjectIds, dates (`YYYY-MM-DD`), times (on the 15-minute grid), roles, KPass steps, durations, and availability values (§37).
- [ ] 17.3 Confirm no route trusts the client for authorization — try calling each protected endpoint directly with a wrong-role token and with no token.
- [ ] 17.4 Confirm no secrets are committed: check `.gitignore` covers `server/.env`, `node_modules`, `client/dist`, and that `server/.env.example` contains placeholders only.
- [ ] 17.5 Confirm password hashing (bcrypt), rate-limited auth, helmet headers, CORS restricted to `CLIENT_ORIGIN`, and sanitized MongoDB queries are all active.
- [ ] 17.6 Run the full test suite (`npm test`) including the scheduling engine unit tests and the API integration tests; all must pass.
- [ ] 17.7 Perform a complete end-to-end walkthrough of §46: seed data → admin verifies the KPass → doctor/NMT/scan set availability → patient sets availability → patient searches → books → schedule appears for admin and each resource user.
- [ ] 17.8 Manually verify every business rule in §34 (rules 1–19) one by one against the running app and tick them off.
- [ ] 17.9 Verify the Definition of Done (§52) item by item — the project is complete only when every line there holds true.

---

## Phase 18 — Documentation & Delivery

- [ ] 18.1 Update `README.md`: setup, env vars, seed command, run commands, test command, folder structure, and the current API table (replace the `/api/items` row with the real endpoints).
- [ ] 18.2 Document the five premade accounts and their roles (emails only; passwords come from the seed and the login-screen info icon).
- [ ] 18.3 Write a short `docs/API.md` listing every endpoint with method, auth/role requirement, request body, and response shape.
- [ ] 18.4 Commit the work in logical commits (one per phase or feature), with clear messages, only after verifying lint, build, and tests pass.

---

## Out of Scope for MVP (do not build now)

Listed so they are not accidentally added: holiday calendars, leave management, multiple locations/resources per type, resource pools, automatic assignment, optimization, waitlists, notifications (SMS/email/WhatsApp), calendar integrations, Excel/PDF export, reporting, and drag-and-drop scheduling (§50). Revisit only after the Definition of Done is met.
