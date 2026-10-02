# United-Theranostics-Problem

React (Vite) + Express + MongoDB (Atlas).

## Setup

```
npm install
```

1. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI` to your MongoDB Atlas connection string.
2. Whitelist your IP (`0.0.0.0/0` for dev) in Atlas Network Access.

## Run

```
npm run dev
```

- Web: http://localhost:5173
- API: http://localhost:5000/api/health (proxied through Vite at `/api`)

## Structure

- `client/` — React app (Vite), lint with `npm run lint`, build with `npm run build`
- `server/` — Express API (ESM), routes in `server/src/routes/`, Mongoose models in `server/src/models/`

## UI (shadcn/ui)

Tailwind v4 + shadcn (radix base, nova preset). Components live in `client/src/components/ui`, imported as `@/components/ui/...`:

```
npx shadcn@latest add <component> -c client
```

## API

| Method | Endpoint          | Description   |
| ------ | ----------------- | ------------- |
| GET    | /api/health       | Health + DB state |
| GET    | /api/items        | List items    |
| POST   | /api/items        | Create item   |
| PUT    | /api/items/:id    | Update item   |
| DELETE | /api/items/:id    | Delete item   |
