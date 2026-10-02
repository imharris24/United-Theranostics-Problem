# KPass Scheduling & Resource Availability System

## 1. Project Overview

KPass Scheduling is a web-based scheduling application designed to
replace a manual Excel-based scheduling workflow.

The system matches a predefined **KPass process pattern** against the
availability of four participant/resource types:

-   Doctor
-   NMT
-   Patient
-   Scan

There are five authenticated user roles:

1.  **Admin**
2.  **Doctor**
3.  **NMT**
4.  **Patient**
5.  **Scan**

The core purpose of the application is simple:

> Given a KPass process with multiple sequential steps, find the time
> slots where every required resource is available for every required
> step, while allowing the patient's availability to be ignored during
> configured gap periods.

The current Excel process uses 15-minute rows and represents
availability using binary values:

-   `0` = Available
-   `1` = Unavailable

The new application should preserve this underlying logic while
providing a clean, reliable, searchable, and user-friendly web
interface.

------------------------------------------------------------------------

# 2. Problem Statement

The existing scheduling process is maintained manually in Excel.

A typical KPass process may look like this:

  Step   Type         Duration
  ------ -------- ------------
  1      Doctor     45 minutes
  2      NMT        30 minutes
  3      Gap        30 minutes
  4      Gap        30 minutes
  5      Scan       30 minutes
  6      Scan       30 minutes
  7      Doctor     30 minutes

The process therefore occupies:

**45 + 30 + 30 + 30 + 30 + 30 + 30 = 225 minutes**

or:

**3 hours 45 minutes**

The scheduling system must search through a day's 15-minute time grid
and determine whether this entire sequence can fit.

For example, if a KPass starts at 08:00:

-   Doctor must be available from 08:00--08:45.
-   NMT must be available from 08:45--09:15.
-   The first gap occupies 09:15--09:45.
-   The second gap occupies 09:45--10:15.
-   Scan must be available from 10:15--10:45.
-   Scan must be available from 10:45--11:15.
-   Doctor must be available from 11:15--11:45.

The patient must be available during the actual treatment/service steps.

During gap steps, patient availability is **not required**.

The application must repeat this calculation for possible starting times
and return the valid schedules.

------------------------------------------------------------------------

# 3. Core Scheduling Concept

The application operates on a standard **15-minute time grid**.

For example:

``` text
08:00
08:15
08:30
08:45
09:00
09:15
09:30
...
```

Every user/resource has an availability value for each 15-minute slot.

### Availability convention

``` text
0 = Available
1 = Unavailable
```

The UI should display this in a human-friendly way, but the backend
should store availability as a boolean or equivalent normalized value.

Recommended internal representation:

``` text
available: true
available: false
```

The binary `0/1` representation can be used when importing/exporting
data or displaying a spreadsheet-like view.

------------------------------------------------------------------------

# 4. KPass Definition

A KPass is a reusable scheduling template created by an Admin.

A KPass consists of an ordered list of steps.

Example:

``` text
KPass: Standard Treatment

1. Doctor - 45 min
2. NMT    - 30 min
3. Gap    - 30 min
4. Gap    - 30 min
5. Scan   - 30 min
6. Scan   - 30 min
7. Doctor - 30 min
```

The order is critical.

The scheduler must never reorder KPass steps.

If a KPass contains:

``` text
Doctor -> NMT -> Gap -> Scan -> Doctor
```

the scheduler must find availability for exactly that sequence.

------------------------------------------------------------------------

# 5. KPass Step Types

Each KPass step should contain:

``` text
stepOrder
stepType
resourceType
durationMinutes
requiresPatient
requiresResource
```

### Supported step types

#### SERVICE

A service step requires a specific resource.

Examples:

``` text
Doctor
NMT
Scan
```

A service step normally requires:

-   The assigned resource to be available.
-   The patient to be available.

#### GAP

A gap represents elapsed process time without a service appointment.

A gap:

-   Consumes time.
-   Preserves the order of the KPass.
-   Does not require patient availability.
-   Does not require a Doctor, NMT, or Scan unless the KPass explicitly
    configures the gap as resource-blocking.

This behavior should be represented explicitly rather than hard-coded.

Recommended defaults:

``` text
requiresPatient = false
requiresResource = false
```

This makes the scheduling engine flexible enough for future KPass
variants.

------------------------------------------------------------------------

# 6. Example Scheduling Matrix

For the example KPass:

``` text
Doctor 45
NMT 30
Gap 30
Gap 30
Scan 30
Scan 30
Doctor 30
```

Because the system uses 15-minute increments, the KPass becomes:

``` text
Doctor Doctor Doctor
NMT    NMT
Gap    Gap
Gap    Gap
Scan   Scan
Scan   Scan
Doctor Doctor
```

In normalized 15-minute units:

``` text
[Doctor, Doctor, Doctor,
 NMT, NMT,
 GAP, GAP,
 GAP, GAP,
 Scan, Scan,
 Scan, Scan,
 Doctor, Doctor]
```

Total:

``` text
15 slots
```

15 slots × 15 minutes = 225 minutes.

The scheduler can therefore compare this normalized KPass matrix against
the availability matrices of the resources and patient.

------------------------------------------------------------------------

# 7. Scheduling Algorithm

The central scheduling engine is the most important part of the
application.

It should be implemented as a backend service/module rather than inside
React.

Recommended location:

``` text
server/src/services/scheduling/
```

Possible modules:

``` text
scheduler.service.js
availability.service.js
kpass.service.js
schedule-validator.service.js
```

------------------------------------------------------------------------

## 7.1 Algorithm Inputs

The scheduler receives:

``` javascript
{
  kpass,
  date,
  doctorAvailability,
  nmtAvailability,
  patientAvailability,
  scanAvailability
}
```

It should also receive the scheduling window:

``` javascript
{
  startTime: "08:00",
  endTime: "18:00"
}
```

------------------------------------------------------------------------

## 7.2 Convert KPass Into 15-Minute Units

Every KPass duration must be divisible by 15.

Examples:

``` text
15 min = 1 slot
30 min = 2 slots
45 min = 3 slots
60 min = 4 slots
```

The backend should reject invalid durations such as:

``` text
20 minutes
35 minutes
50 minutes
```

unless the product requirements are later expanded to support a
different time resolution.

------------------------------------------------------------------------

## 7.3 Generate Candidate Start Times

Suppose the working day is:

``` text
08:00 - 18:00
```

The scheduler checks:

``` text
08:00
08:15
08:30
08:45
09:00
...
```

Every candidate becomes a possible KPass starting point.

------------------------------------------------------------------------

## 7.4 Validate Each Candidate

For every candidate start time:

1.  Expand the KPass into 15-minute slots.
2.  Determine which resource is required for each slot.
3.  Determine whether patient availability is required.
4.  Check the corresponding availability.
5.  Reject the candidate immediately if any required slot is
    unavailable.
6.  Continue until the entire KPass is validated.
7.  If all required slots pass, return the candidate as a valid
    schedule.

------------------------------------------------------------------------

# 8. Pseudocode

``` javascript
function findAvailableSchedules({
  kpass,
  date,
  scheduleStart,
  scheduleEnd,
  availability
}) {
  const slots = expandKPassInto15MinuteSlots(kpass);

  const candidates = generateCandidateStartTimes(
    scheduleStart,
    scheduleEnd,
    slots.length
  );

  const results = [];

  for (const candidateStart of candidates) {
    let isValid = true;
    let currentTime = candidateStart;

    for (const slot of slots) {
      const timeKey = formatTime(currentTime);

      // Check resource availability when required
      if (slot.requiresResource) {
        const resource = availability[slot.resourceType];

        if (!resource[timeKey]?.available) {
          isValid = false;
          break;
        }
      }

      // Check patient availability when required
      if (slot.requiresPatient) {
        if (!availability.patient[timeKey]?.available) {
          isValid = false;
          break;
        }
      }

      currentTime = addMinutes(currentTime, 15);
    }

    if (isValid) {
      results.push({
        startTime: candidateStart,
        endTime: currentTime
      });
    }
  }

  return results;
}
```

The implementation should additionally validate that a candidate does
not extend beyond the configured scheduling window.

------------------------------------------------------------------------

# 9. Important Scheduling Rule

A KPass is valid only if **every required slot in the complete sequence
is valid**.

Finding a valid Doctor slot alone is not enough.

For example:

``` text
08:00 Doctor       AVAILABLE
08:15 Doctor       AVAILABLE
08:30 Doctor       AVAILABLE

08:45 NMT          AVAILABLE
09:00 NMT          UNAVAILABLE
```

The KPass beginning at 08:00 must be rejected.

The scheduler must not return partial matches.

------------------------------------------------------------------------

# 10. Patient Availability Rule

Patient availability is special.

For service steps:

``` text
requiresPatient = true
```

For normal gaps:

``` text
requiresPatient = false
```

Therefore:

``` text
Doctor -> Patient required
NMT    -> Patient required
Gap    -> Patient not required
Scan   -> Patient required
Doctor -> Patient required
```

This allows the patient to be unavailable during a gap without making
the entire KPass invalid.

This rule must be implemented in the scheduling engine itself and not
merely enforced by the frontend.

------------------------------------------------------------------------

# 11. Resource Availability

There are three resource types:

``` text
Doctor
NMT
Scan
```

Each resource has its own schedule.

Example:

``` text
Doctor

08:00  Available
08:15  Available
08:30  Unavailable
08:45  Available
```

NMT:

``` text
08:00  Available
08:15  Available
08:30  Available
08:45  Unavailable
```

Scan:

``` text
08:00  Unavailable
08:15  Unavailable
08:30  Available
08:45  Available
```

Patient:

``` text
08:00  Available
08:15  Available
08:30  Available
08:45  Available
```

The scheduler combines these independent schedules with the KPass
definition.

------------------------------------------------------------------------

# 12. User Roles

The system has exactly five primary roles.

## 12.1 Admin

Admin can:

-   Login.
-   Logout.
-   View dashboard.
-   Create KPass templates.
-   Edit KPass templates.
-   Delete/deactivate KPass templates.
-   View KPass details.
-   Configure scheduling hours.
-   View all schedules.
-   View all user availability.
-   Create users.
-   Edit users.
-   Activate/deactivate users.
-   Reset user credentials.
-   Search users.
-   View system activity/audit information.
-   Run availability searches.
-   View scheduling conflicts.
-   View successful and failed scheduling searches.

Admin is the only role allowed to create and modify KPass definitions.

------------------------------------------------------------------------

## 12.2 Doctor

Doctor can:

-   Login.
-   Logout.
-   View personal dashboard.
-   View own availability calendar.
-   Set availability for 15-minute slots.
-   Mark slots available/unavailable.
-   Update availability for selected dates.
-   View schedules involving the Doctor.
-   View assigned KPass information relevant to the Doctor.

Doctor cannot:

-   Create KPass templates.
-   Modify other users' availability.
-   Access Admin functionality.

------------------------------------------------------------------------

## 12.3 NMT

NMT can:

-   Login.
-   Logout.
-   View personal dashboard.
-   View own availability calendar.
-   Set 15-minute availability.
-   View schedules involving the NMT.
-   View relevant KPass information.

NMT cannot modify other resources or KPass definitions.

------------------------------------------------------------------------

## 12.4 Scan

Scan users represent the scanning resource.

Scan can:

-   Login.
-   Logout.
-   View personal dashboard.
-   Set scan availability in 15-minute slots.
-   View schedules involving Scan.
-   View relevant KPass information.

Scan cannot modify KPass definitions or other users' schedules.

------------------------------------------------------------------------

## 12.5 Patient

Patient can:

-   Login.
-   Logout.
-   View personal dashboard.
-   Set personal availability.
-   View available KPass scheduling options.
-   Select an available schedule.
-   View selected/upcoming schedules.
-   Cancel a pending/requested schedule if permitted by system rules.

The Patient must never be able to select a schedule that fails the
KPass/resource availability rules.

------------------------------------------------------------------------

# 13. Authentication

Authentication is mandatory for all five roles.

Recommended authentication architecture:

``` text
React Client
     |
     | HTTPS
     v
Express API
     |
     +---- Authentication
     |
     +---- Authorization
     |
     v
MongoDB
```

Recommended implementation:

-   JWT access token authentication.
-   Secure password hashing using bcrypt/Argon2.
-   Role-based access control.
-   HTTP-only secure cookies if cookie-based sessions are selected.
-   Rate limiting on authentication endpoints.
-   Account activation/deactivation.
-   Password reset flow.
-   Server-side authorization on every protected endpoint.

Do not rely on frontend route protection alone.

------------------------------------------------------------------------

# 14. Authentication Flow

### Login

``` text
User
  |
  v
Login Form
  |
  v
POST /api/auth/login
  |
  v
Validate credentials
  |
  v
Compare hashed password
  |
  v
Create authenticated session/token
  |
  v
Return authenticated user information
```

Example response:

``` json
{
  "user": {
    "id": "...",
    "name": "John Doe",
    "role": "doctor"
  }
}
```

The server must determine the user's role.

The client must never be allowed to submit:

``` text
role = admin
```

and have the backend trust it.

------------------------------------------------------------------------

# 15. Authorization

Use role-based access control.

Example:

``` javascript
authorize("admin")
```

or:

``` javascript
authorize(["doctor", "nmt"])
```

Example route permissions:

``` text
POST /api/kpasses
ADMIN only

PUT /api/kpasses/:id
ADMIN only

GET /api/kpasses
ADMIN + authorized users

PUT /api/availability
DOCTOR/NMT/SCAN/PATIENT

GET /api/schedules/my
ALL authenticated users

POST /api/schedules/search
PATIENT + ADMIN
```

The exact permissions should be centralized in middleware/policies
rather than duplicated across controllers.

------------------------------------------------------------------------

# 16. Recommended Technology Stack

## Frontend

``` text
React.js
Vite
React Router
TypeScript
Tailwind CSS
Axios
TanStack Query
React Hook Form
Zod
```

TypeScript is strongly recommended because the application contains
scheduling rules and several related data structures.

------------------------------------------------------------------------

## Backend

``` text
Node.js
Express.js
TypeScript
MongoDB
Mongoose
JWT
bcrypt or Argon2
Zod
```

------------------------------------------------------------------------

## Development Tools

``` text
ESLint
Prettier
Git
GitHub
Postman/Insomnia
MongoDB Compass
```

------------------------------------------------------------------------

# 17. Suggested Project Structure

``` text
kpass-scheduler/
│
├── client/
│   ├── src/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   ├── kpasses/
│   │   │   ├── availability/
│   │   │   ├── schedules/
│   │   │   └── users/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── lib/
│   │   ├── types/
│   │   ├── routes/
│   │   └── App.tsx
│   │
│   └── package.json
│
├── server/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   │   ├── auth/
│   │   │   ├── scheduling/
│   │   │   ├── availability/
│   │   │   └── kpass/
│   │   ├── validators/
│   │   ├── utils/
│   │   ├── types/
│   │   └── server.ts
│   │
│   └── package.json
│
├── shared/
│   └── types/
│
├── .env.example
├── README.md
└── project.md
```

------------------------------------------------------------------------

# 18. MongoDB Data Model

## 18.1 User

``` javascript
{
  _id,
  name,
  email,
  passwordHash,
  role,
  isActive,
  createdAt,
  updatedAt
}
```

Role enum:

``` text
admin
doctor
nmt
patient
scan
```

Email must be unique.

Passwords must never be stored in plain text.

------------------------------------------------------------------------

# 19. KPass Model

Recommended structure:

``` javascript
{
  _id,
  name,
  description,
  steps: [
    {
      order: 1,
      type: "SERVICE",
      resourceType: "DOCTOR",
      durationMinutes: 45,
      requiresPatient: true,
      requiresResource: true
    },
    {
      order: 2,
      type: "SERVICE",
      resourceType: "NMT",
      durationMinutes: 30,
      requiresPatient: true,
      requiresResource: true
    },
    {
      order: 3,
      type: "GAP",
      resourceType: null,
      durationMinutes: 30,
      requiresPatient: false,
      requiresResource: false
    }
  ],
  isActive,
  createdBy,
  createdAt,
  updatedAt
}
```

------------------------------------------------------------------------

# 20. Availability Model

Availability should be stored by user/resource and date.

Recommended structure:

``` javascript
{
  _id,
  userId,
  date: "2026-10-03",
  slots: [
    {
      time: "08:00",
      available: true
    },
    {
      time: "08:15",
      available: false
    },
    {
      time: "08:30",
      available: true
    }
  ],
  createdAt,
  updatedAt
}
```

Because availability is date-specific, the same user can have different
schedules on different dates.

Recommended unique index:

``` text
(userId, date)
```

------------------------------------------------------------------------

# 21. Schedule Model

A confirmed/requested schedule should preserve the exact KPass snapshot
used at the time of scheduling.

Recommended structure:

``` javascript
{
  _id,

  patientId,

  kpassId,

  date,

  startTime,

  endTime,

  status,

  steps: [
    {
      order,
      type,
      resourceType,
      resourceUserId,
      startTime,
      endTime
    }
  ],

  createdAt,
  updatedAt
}
```

Recommended status values:

``` text
AVAILABLE
REQUESTED
CONFIRMED
CANCELLED
COMPLETED
```

The actual workflow can be simplified if the business process does not
require approval.

------------------------------------------------------------------------

# 22. Why Store the KPass Snapshot?

KPass definitions may change in the future.

Suppose an Admin changes:

``` text
Doctor 45 minutes
```

to:

``` text
Doctor 60 minutes
```

An already-created appointment must not silently change.

Therefore, confirmed schedules should preserve the KPass configuration
that was used when the schedule was created.

This gives the system historical consistency.

------------------------------------------------------------------------

# 23. Availability UI

The availability screen should be highly visual.

Example:

``` text
Monday, October 5

Time     Availability

08:00    [ Available ]
08:15    [ Available ]
08:30    [ Busy      ]
08:45    [ Available ]
09:00    [ Available ]
09:15    [ Busy      ]
```

A grid view is preferable:

``` text
              MONDAY

Time       Doctor
08:00      ✓
08:15      ✓
08:30      ✕
08:45      ✓
09:00      ✓
09:15      ✕
```

Users should be able to click a slot to toggle its state.

Also provide:

-   Select all.
-   Clear all.
-   Copy previous day.
-   Copy previous week.
-   Set recurring availability.
-   Save changes.

Recurring availability can be added after the MVP if necessary.

------------------------------------------------------------------------

# 24. Admin KPass Builder

The Admin should not have to manually edit JSON.

Create a visual KPass builder.

Example:

``` text
KPass Name
[ Standard Treatment                    ]

Steps

┌─────┬──────────┬──────────┬──────────┐
│ #   │ Type     │ Resource │ Duration │
├─────┼──────────┼──────────┼──────────┤
│ 1   │ Service  │ Doctor   │ 45 min   │
│ 2   │ Service  │ NMT      │ 30 min   │
│ 3   │ Gap      │ —        │ 30 min   │
│ 4   │ Gap      │ —        │ 30 min   │
│ 5   │ Service  │ Scan     │ 30 min   │
│ 6   │ Service  │ Scan     │ 30 min   │
│ 7   │ Service  │ Doctor   │ 30 min   │
└─────┴──────────┴──────────┴──────────┘

[ + Add Step ]

[ Save KPass ]
```

Steps should be reorderable.

Drag-and-drop is desirable but not mandatory for the first version.

------------------------------------------------------------------------

# 25. KPass Validation

Before saving a KPass, the frontend and backend should validate:

-   Name is present.
-   At least one step exists.
-   Step order is valid.
-   Duration is positive.
-   Duration is divisible by 15.
-   Service steps have a valid resource type.
-   Gap steps do not require a resource by default.
-   No invalid resource types are accepted.
-   Total duration is calculated correctly.

Backend validation is mandatory even if the frontend already validates
the form.

------------------------------------------------------------------------

# 26. Patient Scheduling Interface

The Patient should see a simple scheduling workflow.

### Step 1

Select date:

``` text
[ October 5, 2026 ▼ ]
```

### Step 2

Select KPass:

``` text
[ Standard Treatment ▼ ]
```

### Step 3

Click:

``` text
[ Find Available Slots ]
```

### Step 4

The backend runs the scheduling engine.

The result may look like:

``` text
Available Schedules

08:00 → 11:45
09:15 → 13:00
10:30 → 14:15
13:00 → 16:45
```

The Patient can select one.

------------------------------------------------------------------------

# 27. Important: Do Not Trust Frontend Availability

The frontend may display:

``` text
08:00 → Available
```

but another user may change availability before the patient confirms the
schedule.

Therefore, the backend must run the availability validation again
immediately before creating the schedule.

The process should be:

``` text
Find Slots
   ↓
Display Slots
   ↓
Patient Selects Slot
   ↓
POST /api/schedules
   ↓
Server Re-checks Availability
   ↓
If valid → Create Schedule
If invalid → Return conflict
```

Never assume that a previously calculated slot is still available.

------------------------------------------------------------------------

# 28. Prevent Double Booking

The system must prevent two patients from booking the same resource at
the same time.

Example:

``` text
Patient A
Doctor 10:00–10:30

Patient B
Doctor 10:00–10:30
```

This must not be allowed.

The backend should perform a final conflict check before creating the
schedule.

For stronger concurrency protection, schedule creation should use an
appropriate MongoDB transaction/atomic strategy where practical.

------------------------------------------------------------------------

# 29. API Design

## Authentication

``` text
POST /api/auth/login
POST /api/auth/logout
GET  /api/auth/me
POST /api/auth/change-password
```

------------------------------------------------------------------------

## Users

``` text
GET    /api/users
GET    /api/users/:id
POST   /api/users
PATCH  /api/users/:id
PATCH  /api/users/:id/status
```

Admin only unless explicitly stated otherwise.

------------------------------------------------------------------------

## KPasses

``` text
GET    /api/kpasses
GET    /api/kpasses/:id
POST   /api/kpasses
PATCH  /api/kpasses/:id
DELETE /api/kpasses/:id
```

------------------------------------------------------------------------

## Availability

``` text
GET  /api/availability
GET  /api/availability/:userId
PUT  /api/availability
```

The authenticated user should normally be allowed to modify only their
own availability.

Admin may manage/view availability according to permissions.

------------------------------------------------------------------------

## Scheduling

``` text
POST /api/schedules/search
POST /api/schedules
GET  /api/schedules
GET  /api/schedules/:id
PATCH /api/schedules/:id/cancel
```

------------------------------------------------------------------------

# 30. Search Availability API

Example request:

``` http
POST /api/schedules/search
```

``` json
{
  "kpassId": "kpass_123",
  "date": "2026-10-05",
  "startTime": "08:00",
  "endTime": "18:00",
  "patientId": "patient_123"
}
```

Example response:

``` json
{
  "date": "2026-10-05",
  "kpass": {
    "id": "kpass_123",
    "name": "Standard Treatment"
  },
  "slots": [
    {
      "startTime": "08:00",
      "endTime": "11:45",
      "durationMinutes": 225
    },
    {
      "startTime": "09:15",
      "endTime": "13:00",
      "durationMinutes": 225
    }
  ]
}
```

------------------------------------------------------------------------

# 31. Dashboard Requirements

## Admin Dashboard

Show:

-   Total users.
-   Users by role.
-   Active KPasses.
-   Today's schedules.
-   Available schedules.
-   Upcoming appointments.
-   Scheduling conflicts.
-   Recent activity.

------------------------------------------------------------------------

## Doctor Dashboard

Show:

-   Today's schedule.
-   Current availability.
-   Upcoming assignments.
-   Availability editor.

------------------------------------------------------------------------

## NMT Dashboard

Show:

-   Today's schedule.
-   Availability.
-   Upcoming assignments.

------------------------------------------------------------------------

## Scan Dashboard

Show:

-   Today's scan schedule.
-   Availability.
-   Upcoming scans.

------------------------------------------------------------------------

## Patient Dashboard

Show:

-   Upcoming schedule.
-   Recent schedule.
-   Find a new schedule.
-   Personal availability.
-   Selected KPass.

------------------------------------------------------------------------

# 32. UI/UX Direction

The application should feel like a modern professional scheduling
platform rather than an Excel clone.

Recommended visual direction:

-   Clean white/light background.
-   Strong typography.
-   Dark text.
-   One primary accent color.
-   Soft borders.
-   Rounded cards.
-   Compact but readable tables.
-   Clear status badges.
-   Responsive design.
-   Desktop-first scheduling grid.
-   Mobile-friendly patient experience.

Avoid excessive gradients, unnecessary animations, and decorative UI
that makes scheduling harder to understand.

The availability grid should remain the visual centerpiece.

------------------------------------------------------------------------

# 33. Status Colors

Use consistent semantic states:

``` text
Available   → positive
Unavailable → neutral/danger
Selected    → primary
Conflict    → warning/danger
Confirmed   → positive
Cancelled   → muted
```

Do not rely on color alone.

Every status should also have text/icon information for accessibility.

------------------------------------------------------------------------

# 34. Timezone

The application must have an explicit timezone configuration.

Recommended approach:

``` text
Store date/time consistently.
Render according to configured business timezone.
```

For an initial deployment, the organization timezone can be configured
in environment/application settings.

Do not allow the browser's local timezone to silently change scheduling
calculations.

------------------------------------------------------------------------

# 35. Working Hours

Admin should be able to configure the scheduling window.

Example:

``` text
Monday
08:00 - 18:00

Tuesday
08:00 - 18:00

Wednesday
08:00 - 18:00
```

The scheduling engine must not return a KPass that extends beyond the
configured working hours.

Example:

``` text
Working hours:
08:00 - 18:00

KPass duration:
3h 45m

Candidate:
15:00

End:
18:45
```

This candidate must be rejected.

------------------------------------------------------------------------

# 36. Business Rules

The following rules are mandatory:

1.  Time resolution is 15 minutes.
2.  KPass durations must be multiples of 15 minutes.
3.  KPass step order cannot be changed by the scheduling engine.
4.  A service step requires its configured resource.
5.  A normal service step requires patient availability.
6.  A normal gap does not require patient availability.
7.  A gap consumes time.
8.  A schedule is valid only when every required slot is available.
9.  A schedule cannot extend beyond working hours.
10. A resource cannot be double-booked.
11. Patient cannot book an unavailable schedule.
12. Backend performs final validation before booking.
13. Authentication is required for all user dashboards.
14. Authorization is enforced on the server.
15. Admin is the only role that creates/edits KPass definitions.
16. Users can modify only their permitted availability.
17. Passwords are never stored in plain text.
18. Existing confirmed schedules must not silently change when a KPass
    is edited.
19. Inactive users cannot create new schedules or modify availability.
20. All important scheduling mutations should be auditable.

------------------------------------------------------------------------

# 37. Audit Log

For a production-quality system, create an audit log.

Example:

``` javascript
{
  _id,
  actorUserId,
  action,
  entityType,
  entityId,
  metadata,
  createdAt
}
```

Examples:

``` text
ADMIN_CREATED_KPASS
ADMIN_UPDATED_KPASS
USER_CREATED
AVAILABILITY_UPDATED
SCHEDULE_CREATED
SCHEDULE_CANCELLED
LOGIN_SUCCESS
LOGIN_FAILED
```

This will be especially useful when investigating scheduling conflicts.

------------------------------------------------------------------------

# 38. Error Handling

The API should return consistent errors.

Example:

``` json
{
  "success": false,
  "error": {
    "code": "SCHEDULE_CONFLICT",
    "message": "The selected schedule is no longer available."
  }
}
```

Suggested error codes:

``` text
AUTH_INVALID_CREDENTIALS
AUTH_UNAUTHORIZED
AUTH_FORBIDDEN
USER_NOT_FOUND
KPASS_NOT_FOUND
KPASS_INVALID
AVAILABILITY_INVALID
SCHEDULE_CONFLICT
SCHEDULE_NOT_FOUND
INVALID_TIME_RANGE
INVALID_DURATION
RESOURCE_UNAVAILABLE
```

The frontend should translate these into useful messages rather than
displaying raw server errors.

------------------------------------------------------------------------

# 39. Validation and Security

The backend must validate:

-   Request bodies.
-   IDs.
-   Dates.
-   Times.
-   Roles.
-   KPass steps.
-   Durations.
-   Availability values.

Security requirements:

-   Password hashing.
-   Authentication middleware.
-   Authorization middleware.
-   Rate limiting.
-   CORS configuration.
-   Helmet/security headers.
-   Input validation.
-   MongoDB query sanitization.
-   Secure environment variables.
-   No secrets committed to Git.
-   HTTPS in production.

------------------------------------------------------------------------

# 40. Environment Variables

Example:

``` env
NODE_ENV=development

PORT=5000

MONGODB_URI=mongodb://localhost:27017/kpass_scheduler

JWT_SECRET=change_me

CLIENT_URL=http://localhost:5173

BUSINESS_TIMEZONE=Asia/Karachi
```

Production secrets must be stored using the hosting provider's
secret/environment-variable system.

------------------------------------------------------------------------

# 41. Testing Strategy

The scheduling engine is business-critical and must have automated
tests.

At minimum, test:

### Basic availability

``` text
All resources available
→ schedule returned
```

### Doctor unavailable

``` text
Doctor unavailable during required slot
→ schedule rejected
```

### NMT unavailable

``` text
NMT unavailable during required slot
→ schedule rejected
```

### Scan unavailable

``` text
Scan unavailable during required slot
→ schedule rejected
```

### Patient unavailable during service

``` text
Patient unavailable during Doctor/NMT/Scan step
→ schedule rejected
```

### Patient unavailable during gap

``` text
Patient unavailable during GAP
→ schedule remains valid
```

### Outside working hours

``` text
KPass extends beyond working hours
→ schedule rejected
```

### Multiple valid slots

``` text
Several start times satisfy all constraints
→ all valid slots returned
```

### Double booking

``` text
Resource already booked
→ conflicting slot rejected
```

### Invalid duration

``` text
20-minute service
→ KPass validation error
```

------------------------------------------------------------------------

# 42. Scheduling Engine Unit Tests

The scheduling engine should be testable without React, MongoDB, or
HTTP.

For example:

``` javascript
describe("KPass Scheduler", () => {
  it("finds valid schedules", () => {});

  it("rejects unavailable doctor slots", () => {});

  it("rejects unavailable NMT slots", () => {});

  it("rejects unavailable scan slots", () => {});

  it("requires patient during service steps", () => {});

  it("does not require patient during gaps", () => {});

  it("rejects schedules outside working hours", () => {});

  it("handles multiple valid start times", () => {});
});
```

This separation is important because the scheduling logic is the core
intellectual property of the application.

------------------------------------------------------------------------

# 43. Performance Considerations

For a normal daily schedule, a brute-force 15-minute scan is completely
reasonable.

For example:

``` text
08:00–18:00
= 10 hours
= 40 candidate starting slots
```

A KPass with:

``` text
225 minutes
= 15 slots
```

requires only a small number of comparisons.

Therefore, do not prematurely introduce a complicated scheduling solver.

A deterministic sliding-window algorithm is easier to understand, test,
debug, and maintain.

If the application later needs:

-   hundreds of resources,
-   thousands of appointments,
-   multiple simultaneous patients,
-   complex dependencies,
-   priorities,
-   optimization,
-   resource substitution,

then the scheduling engine can be evolved into a more sophisticated
constraint solver.

------------------------------------------------------------------------

# 44. MongoDB Indexing

Recommended indexes:

### Users

``` text
email: unique
role
isActive
```

### Availability

``` text
userId + date: unique
```

### Schedules

``` text
date
patientId + date
status
```

Resource-specific schedule queries may require additional indexes
depending on the final schema.

------------------------------------------------------------------------

# 45. Frontend Routing

Suggested routes:

``` text
/login

/admin
/admin/dashboard
/admin/users
/admin/kpasses
/admin/kpasses/new
/admin/kpasses/:id
/admin/availability
/admin/schedules

/doctor
/doctor/dashboard
/doctor/availability
/doctor/schedules

/nmt
/nmt/dashboard
/nmt/availability
/nmt/schedules

/scan
/scan/dashboard
/scan/availability
/scan/schedules

/patient
/patient/dashboard
/patient/availability
/patient/find-schedule
/patient/schedules
```

Protected routes must check authentication and role.

------------------------------------------------------------------------

# 46. Responsive Design

Desktop should be the primary environment because scheduling grids
contain a lot of information.

However:

### Desktop

Use:

-   Full scheduling grid.
-   Side navigation.
-   Dashboard cards.
-   Large KPass builder.
-   Multi-column schedule results.

### Tablet

Collapse secondary navigation.

### Mobile

Prioritize:

-   Patient schedule selection.
-   Personal availability.
-   Today's appointments.
-   Basic dashboard information.

The complex Admin KPass builder can remain desktop-optimized.

------------------------------------------------------------------------

# 47. Recommended User Flow

## Admin

``` text
Login
  ↓
Dashboard
  ↓
Create KPass
  ↓
Define steps
  ↓
Save
  ↓
View available scheduling data
```

## Doctor

``` text
Login
  ↓
Dashboard
  ↓
Availability
  ↓
Select date
  ↓
Set 15-minute slots
  ↓
Save
```

## NMT

Same availability workflow as Doctor.

## Scan

Same availability workflow as Doctor.

## Patient

``` text
Login
  ↓
Dashboard
  ↓
Set availability
  ↓
Find Schedule
  ↓
Select KPass
  ↓
Select Date
  ↓
Find Available Slots
  ↓
Review Results
  ↓
Select Slot
  ↓
Confirm
  ↓
Schedule Created
```

------------------------------------------------------------------------

# 48. Example End-to-End Scenario

Assume:

``` text
KPass:
Doctor 45
NMT 30
Gap 30
Gap 30
Scan 30
Scan 30
Doctor 30
```

Patient searches for:

``` text
October 5
08:00–18:00
```

The scheduler checks:

``` text
08:00
08:15
08:30
08:45
...
```

Suppose at 08:00:

``` text
Doctor 08:00  Available
Doctor 08:15  Available
Doctor 08:30  Available

NMT 08:45      Available
NMT 09:00      Available

Gap 09:15       Valid
Gap 09:30       Valid

Scan 09:45      Available
Scan 10:00      Available

Doctor 10:15    Available
Doctor 10:30    Available
```

The complete KPass is valid.

If the patient is unavailable at:

``` text
09:15
09:30
```

the schedule is still valid because these are gap slots.

But if the patient is unavailable at:

``` text
09:45
```

the schedule becomes invalid because Scan is a service step and patient
availability is required.

------------------------------------------------------------------------

# 49. Schedule Result Explanation

The application should not simply show:

``` text
08:00 Available
```

It should allow the user to inspect why the slot is valid.

Example:

``` text
08:00 → 11:45

Doctor
✓ 08:00–08:45

NMT
✓ 08:45–09:15

Gap
✓ 09:15–09:45

Gap
✓ 09:45–10:15

Scan
✓ 10:15–10:45

Scan
✓ 10:45–11:15

Doctor
✓ 11:15–11:45
```

This makes the system explainable and makes troubleshooting much easier.

------------------------------------------------------------------------

# 50. Conflict Explanation

If a candidate fails, the backend can optionally provide a diagnostic
reason.

Example:

``` json
{
  "startTime": "08:00",
  "valid": false,
  "reason": {
    "type": "RESOURCE_UNAVAILABLE",
    "resource": "SCAN",
    "time": "10:15"
  }
}
```

The public patient UI does not necessarily need to display every
rejected candidate, but this information is extremely useful for Admin
debugging.

------------------------------------------------------------------------

# 51. MVP Scope

The first production-ready version should include:

### Authentication

-   Login.
-   Logout.
-   Password hashing.
-   JWT/session authentication.
-   Role-based authorization.

### Admin

-   Dashboard.
-   User management.
-   KPass creation.
-   KPass editing.
-   KPass activation/deactivation.
-   Availability overview.
-   Schedule overview.

### Resource Users

-   Doctor availability.
-   NMT availability.
-   Scan availability.

### Patient

-   Patient availability.
-   KPass selection.
-   Date selection.
-   Find available schedules.
-   Schedule confirmation.
-   Upcoming schedules.

### Scheduling Engine

-   15-minute resolution.
-   Sequential KPass processing.
-   Resource availability validation.
-   Patient availability validation.
-   Gap handling.
-   Working-hours validation.
-   Conflict checking.
-   Double-booking prevention.

------------------------------------------------------------------------

# 52. Post-MVP Features

Potential future features:

-   Recurring availability.
-   Holiday calendars.
-   Leave management.
-   Multiple locations.
-   Multiple doctors.
-   Multiple NMTs.
-   Multiple scanning machines.
-   Resource pools.
-   Automatic assignment.
-   Schedule optimization.
-   Waitlists.
-   SMS notifications.
-   Email notifications.
-   WhatsApp notifications.
-   Calendar integrations.
-   Export to Excel.
-   PDF schedules.
-   Reporting.
-   Audit log viewer.
-   Advanced scheduling constraints.
-   Drag-and-drop schedule management.

These should not complicate the MVP unless they are required by the
actual business workflow.

------------------------------------------------------------------------

# 53. Important Architectural Principle

Keep the scheduling algorithm independent from the UI.

The architecture should be:

``` text
React
  ↓
Express API
  ↓
Scheduling Service
  ↓
Availability + KPass + Existing Schedules
  ↓
MongoDB
```

Do not put the core scheduling algorithm inside React components.

This makes it possible to:

-   Test the algorithm independently.
-   Reuse it from Admin and Patient workflows.
-   Change the frontend later.
-   Add mobile applications later.
-   Run automated scheduling jobs.
-   Maintain one source of truth.

------------------------------------------------------------------------

# 54. Definition of Done

The project is considered complete when:

-   All five roles can authenticate.
-   Unauthorized users cannot access protected resources.
-   Admin can create a KPass.
-   Admin can define arbitrary ordered steps.
-   Durations are restricted to 15-minute increments.
-   Doctor can set availability.
-   NMT can set availability.
-   Scan can set availability.
-   Patient can set availability.
-   The system stores date-specific availability.
-   Patient can select a KPass.
-   Patient can select a date.
-   The scheduler can find all valid starting slots.
-   Doctor availability is enforced.
-   NMT availability is enforced.
-   Scan availability is enforced.
-   Patient availability is enforced for service steps.
-   Patient availability is ignored for normal gaps.
-   Working hours are enforced.
-   Existing bookings are considered.
-   Double booking is prevented.
-   Backend re-validates a slot before confirmation.
-   Confirmed schedules preserve the KPass snapshot.
-   Scheduling logic has automated unit tests.
-   UI is responsive.
-   Errors are handled consistently.
-   Authentication and authorization are enforced server-side.

------------------------------------------------------------------------

# 55. Final Product Vision

The final application should turn the existing Excel-based scheduling
process into a reliable scheduling system.

The Excel spreadsheet currently acts as:

``` text
Availability Database
        +
KPass Definition
        +
Manual Scheduling Algorithm
```

The web application should separate these concerns:

``` text
                  ┌───────────────────┐
                  │      Admin        │
                  │   KPass Builder   │
                  └─────────┬─────────┘
                            │
                            ▼
                    ┌───────────────┐
                    │     KPass     │
                    │   Definition  │
                    └───────┬───────┘
                            │
                            ▼
┌──────────┐       ┌──────────────────┐       ┌───────────┐
│  Doctor  │───────▶│                  │◀──────│    NMT    │
│Availability     │ │ Scheduling       │ │      │Availability
└──────────┘       │ Engine           │       └───────────┘
                   │                  │
┌──────────┐       │                  │       ┌───────────┐
│  Patient │──────▶│                  │◀──────│   Scan    │
│Availability     │ └────────┬─────────┘       │Availability
└──────────┘                 │                 └───────────┘
                             ▼
                    ┌─────────────────┐
                    │ Valid Schedule  │
                    │     Options     │
                    └────────┬────────┘
                             │
                             ▼
                       ┌───────────┐
                       │  Patient  │
                       │  Selects  │
                       └───────────┘
```

The fundamental rule is:

> **A schedule is valid only when the complete KPass sequence fits
> inside the selected time window and every required resource and
> participant is available at every required 15-minute interval.**

The system should make this rule deterministic, transparent, testable,
and independent of the interface.

That scheduling engine is the heart of the product. Everything else ---
authentication, dashboards, availability grids, KPass management, and
schedule selection --- should be built around it.
