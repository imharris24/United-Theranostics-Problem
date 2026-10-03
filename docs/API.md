# API Reference

Base URL: `http://localhost:5000/api` (the Vite dev server proxies `/api` from `http://localhost:5173`).

## Conventions

- **Envelope** — success: `{ "success": true, "data": { ... } }`; error: `{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human-readable message" } }`.
- **Auth** — `POST /auth/login` sets an httpOnly `token` cookie scoped to `/api`. The same token also works as `Authorization: Bearer <token>`. All endpoints except `GET /health` and `POST /auth/login` require it.
- **Dates** are `YYYY-MM-DD`; times are `HH:mm` on the 15-minute grid; all date/time logic uses the business timezone from settings, never the browser timezone.
- **Validation errors** return `400 VALIDATION_ERROR` with the first issue, e.g. `"steps.0.durationMinutes: Duration must be a multiple of 15 minutes"`.

### Error codes

| Code | HTTP | Meaning |
| ---- | ---- | ------- |
| `AUTH_INVALID_CREDENTIALS` | 401 | Wrong email/password |
| `AUTH_UNAUTHORIZED` | 401 | Missing or invalid session |
| `AUTH_FORBIDDEN` | 403 | Role/ownership not permitted |
| `USER_NOT_FOUND` | 404 | Target user does not exist |
| `KPASS_NOT_FOUND` | 404 | KPass id missing or invalid |
| `KPASS_INVALID` | 400 | KPass definition violates rules |
| `AVAILABILITY_INVALID` | 400 | Availability payload invalid |
| `SCHEDULE_CONFLICT` | 409 | Slot no longer bookable (conflict) |
| `SCHEDULE_NOT_FOUND` | 404 | Schedule id missing or invalid |
| `INVALID_TIME_RANGE` | 400 | Requested window outside working hours |
| `INVALID_DURATION` | 400 | Duration not a positive multiple of 15 |
| `VALIDATION_ERROR` | 400 | Request failed schema validation |
| `RATE_LIMITED` | 429 | Too many auth attempts |
| `INTERNAL_ERROR` | 500 | Unexpected server failure |

---

## Health

### `GET /health` — public

Response `200`:

```json
{ "success": true, "data": { "status": "ok", "db": "connected", "env": "development", "version": "1.0.0", "uptime": 12.3 } }
```

---

## Authentication

### `POST /auth/login` — public

Body:

```json
{ "email": "admin@unitedtheranostics.com", "password": "..." }
```

Response `200` (sets httpOnly `token` cookie):

```json
{ "success": true, "data": { "user": { "id": "…", "name": "Ayesha Rahman", "email": "admin@unitedtheranostics.com", "role": "admin" } } }
```

Errors: `401 AUTH_INVALID_CREDENTIALS`, `400 VALIDATION_ERROR`, `429 RATE_LIMITED`.

### `POST /auth/logout` — authenticated

Response `200`: `{ "success": true, "data": { "loggedOut": true } }` (clears the cookie).

### `GET /auth/me` — authenticated

Response `200`: `{ "success": true, "data": { "user": { "id", "name", "email", "role" } } }`.

### `POST /auth/change-password` — authenticated

Body: `{ "currentPassword": "…", "newPassword": "at least 8 chars" }`

Response `200`: `{ "success": true, "data": { "changed": true } }`.

Errors: `401 AUTH_INVALID_CREDENTIALS` (wrong current password), `400 VALIDATION_ERROR`.

---

## Availability

Slots are `{ "time": "HH:mm", "available": boolean }`. Missing slots default to unavailable (fail closed).

### `GET /availability?date=YYYY-MM-DD` — authenticated (own view)

Response `200`:

```json
{ "success": true, "data": { "date": "2026-11-16", "userId": "…", "window": { "start": "09:00", "end": "17:00" }, "slots": [ { "time": "09:00", "available": true } ] } }
```

`window` is `null` on closed days (then `slots` is `[]`).

### `GET /availability/:userId?date=YYYY-MM-DD` — owner or admin

Same response shape. Errors: `403 AUTH_FORBIDDEN` (another user's id without admin), `404 USER_NOT_FOUND`, `400 VALIDATION_ERROR` (bad id/date).

### `PUT /availability` — owner or admin

Body:

```json
{ "date": "2026-11-16", "userId": "<optional, admin only>", "slots": [ { "time": "09:00", "available": true } ] }
```

Rules: at most 96 slots, no duplicate times, every time on the 15-minute grid. Response `200`: same view shape as `GET`.

Audited as `AVAILABILITY_UPDATED`.

---

## KPasses

KPass step: `{ "type": "SERVICE" | "GAP", "resourceType": "DOCTOR" | "NMT" | "SCAN" (required for SERVICE, forbidden for GAP), "durationMinutes": 15–180 multiple of 15, "requiresPatient": boolean }`.

### `GET /kpasses` — authenticated

List. Admins also see inactive KPasses. Response `200`:

```json
{ "success": true, "data": { "kpasses": [ { "id": "…", "name": "Example Theranostics Pathway", "description": "…", "steps": [ { "type": "SERVICE", "resourceType": "DOCTOR", "durationMinutes": 45, "requiresPatient": true } ], "isActive": true } ] } }
```

### `GET /kpasses/:id` — authenticated

Response `200`: `{ "success": true, "data": { "kpass": { … } } }`. Errors: `404 KPASS_NOT_FOUND`.

### `POST /kpasses` — admin

Body: `{ "name": "…", "description": "…", "steps": [ … ] }` (1–50 steps).

Response `201`: `{ "success": true, "data": { "kpass": { … } } }`.

Errors: `400 KPASS_INVALID` / `400 INVALID_DURATION`, `403 AUTH_FORBIDDEN`. Audited as `ADMIN_CREATED_KPASS`.

### `PATCH /kpasses/:id` — admin

Body: any of `{ "name", "description", "steps", "isActive" }` (at least one). Existing confirmed schedules keep their stored snapshot — edits never mutate booked schedules.

Response `200`: `{ "success": true, "data": { "kpass": { … } } }`. Audited as `ADMIN_UPDATED_KPASS`.

### `DELETE /kpasses/:id` — admin

Deactivates (soft delete). Response `200`: `{ "success": true, "data": { "deleted": true } }`.

---

## Scheduling

### `POST /schedules/search` — patient or admin

Body:

```json
{ "kpassId": "…", "date": "2026-11-16", "startTime": "09:00 (optional)", "endTime": "17:00 (optional)", "patientId": "<admin only, optional>" }
```

Response `200`:

```json
{ "success": true, "data": { "date": "2026-11-16", "kpass": { "id": "…", "name": "…" }, "slots": [ { "startTime": "09:00", "endTime": "12:45", "durationMinutes": 225 } ] } }
```

Empty `slots` (or `[]` on closed days) means nothing is bookable. Errors: `403 AUTH_FORBIDDEN` (non-patient/admin), `400 INVALID_TIME_RANGE`, `404 KPASS_NOT_FOUND`.

### `POST /schedules` — patient or admin

Body: `{ "kpassId": "…", "date": "YYYY-MM-DD", "startTime": "HH:mm on grid", "patientId": "<admin only, optional>" }`

The server re-validates everything (working hours, resource/patient availability, existing bookings) against the current data before booking.

Response `201`:

```json
{ "success": true, "data": { "schedule": { "id": "…", "date": "2026-11-16", "startTime": "09:00", "endTime": "12:45", "status": "CONFIRMED", "patientId": "…", "kpassId": "…", "patient": { "id": "…", "name": "Fatima Noor" }, "kpass": { "id": "…", "name": "…" }, "steps": [ { "order": 1, "type": "SERVICE", "resourceType": "DOCTOR", "resourceUserId": "…", "startTime": "09:00", "endTime": "09:15" } ], "createdAt": "…", "updatedAt": "…" } } }
```

Errors: `409 SCHEDULE_CONFLICT` (slot taken/unavailable — the client should refresh the search), `400 VALIDATION_ERROR`. Audited as `SCHEDULE_CREATED`.

### `GET /schedules?date=YYYY-MM-DD&status=STATUS` — authenticated

Role-scoped: admin sees everything; a patient sees their own; doctor/nmt/scan see schedules where they are the assigned resource. `date` and `status` are optional; status ∈ `AVAILABLE | REQUESTED | CONFIRMED | CANCELLED | COMPLETED`.

Response `200`: `{ "success": true, "data": { "schedules": [ <schedule> ] } }`.

### `GET /schedules/:id` — participant or admin

Response `200`: `{ "success": true, "data": { "schedule": <schedule> } }`. Errors: `404 SCHEDULE_NOT_FOUND` (also returned to non-participants).

### `PATCH /schedules/:id/cancel` — owning patient or admin

Only `REQUESTED`/`CONFIRMED` schedules can be cancelled; the slot becomes bookable again.

Response `200`: `{ "success": true, "data": { "schedule": { …, "status": "CANCELLED" } } }`.

Errors: `409 CONFLICT` (already cancelled/completed), `404 SCHEDULE_NOT_FOUND`, `403 AUTH_FORBIDDEN`. Audited as `SCHEDULE_CANCELLED`.

---

## Settings

### `GET /settings` — authenticated

Response `200`:

```json
{ "success": true, "data": { "settings": { "timezone": "Asia/Karachi", "workingHours": { "monday": { "start": "09:00", "end": "17:00", "closed": false } }, "defaultWindow": { "start": "09:00", "end": "17:00" } } } }
```

### `PUT /settings` — admin

Body (any subset, at least one): `{ "timezone": "IANA name", "workingHours": { "monday": { "start", "end", "closed" }, … }, "defaultWindow": { "start", "end" } }`

Each day needs `start < end` on the 15-minute grid. Response `200`: `{ "success": true, "data": { "settings": { … } } }`. Audited as `ADMIN_UPDATED_SETTINGS`.

---

## Admin

### `GET /admin/dashboard` — admin

Response `200`:

```json
{ "success": true, "data": { "dashboard": { "date": "…", "timezone": "…", "activeKpasses": 1, "todaySchedules": 0, "upcomingAppointments": 0, "conflicts": 0 } } }
```

### `GET /admin/users` — admin

Active users for admin pickers (availability overview, diagnostics). Response `200`:

```json
{ "success": true, "data": { "users": [ { "id": "…", "name": "…", "email": "…", "role": "doctor" } ] } }
```

### `POST /admin/diagnostics` — admin

Runs a search without booking and reports accepted and rejected candidates with reasons.

Body: `{ "kpassId": "…", "date": "YYYY-MM-DD", "startTime": "HH:mm (optional)", "endTime": "HH:mm (optional)", "patientId": "… (optional)" }`

Response `200`:

```json
{
  "success": true,
  "data": {
    "diagnostics": {
      "date": "2026-11-16",
      "kpass": { "id": "…", "name": "…" },
      "window": { "start": "09:00", "end": "17:00" },
      "slots": [ { "startTime": "09:00", "endTime": "12:45", "durationMinutes": 225 } ],
      "rejected": [
        { "startTime": "09:15", "endTime": "13:00", "durationMinutes": 225, "valid": false,
          "reason": { "type": "RESOURCE_UNAVAILABLE", "resource": "SCAN", "time": "10:15" } }
      ]
    }
  }
}
```

Reason types: `OUTSIDE_WORKING_HOURS`, `RESOURCE_UNAVAILABLE`, `DOUBLE_BOOKING` (§48 conflict explanation).

---

## Audit

### `GET /audit?page=1&limit=20&action=ACTION` — admin

`page ≥ 1`, `limit 1–100`, `action` optional (one of the `AUDIT_ACTIONS`: `LOGIN_SUCCESS`, `LOGIN_FAILED`, `ADMIN_CREATED_KPASS`, `ADMIN_UPDATED_KPASS`, `ADMIN_UPDATED_SETTINGS`, `AVAILABILITY_UPDATED`, `SCHEDULE_CREATED`, `SCHEDULE_CANCELLED`).

Response `200`:

```json
{
  "success": true,
  "data": {
    "entries": [
      { "id": "…", "actor": { "id": "…", "name": "…", "email": "…", "role": "admin" },
        "action": "SCHEDULE_CREATED", "entityType": "Schedule", "entityId": "…",
        "metadata": { "date": "2026-11-16" }, "createdAt": "2026-10-03T…" }
    ],
    "page": 1, "limit": 20, "total": 42
  }
}
```

`actor` is `null` for system events. Timestamps are rendered in the business timezone by the client.
