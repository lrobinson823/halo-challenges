# Halo Challenges

Challenge your friends in Halo Infinite. Players sign in with Xbox, add
friends, and send 1v1 challenges ("first to 10 Killing Sprees", "most kills
over 5 ranked matches", …) that are judged from real match data.

## Stack

| Layer | Choice |
|---|---|
| Frontend | React 19 + TypeScript + Vite |
| UI | Tailwind CSS |
| Routing | React Router 7 |
| Data fetching | TanStack Query 5 + axios |
| Backend | Node.js + Express 5 + TypeScript |
| Validation | zod |
| Database | PostgreSQL (Docker locally) + Prisma 6 |
| Halo / Xbox | Our own client for Halo's official API (`server/src/lib/halo-api.ts`, sign-in chain in `xbox-auth.ts`), `@azure/msal-node` (Sign in with Microsoft) |

## How the code is organized

```
halo-challenges/
├── client/                    the website (React, runs in the browser)
│   └── src/
│       ├── App.tsx            every URL → the page it shows
│       ├── pages/             one file per screen
│       ├── components/        UI pieces used on several pages
│       ├── api/               functions that call the server, one file per area
│       ├── lib/               small helpers and text (styles, medal explanations)
│       └── types/             the shapes of the data the server sends
├── server/                    the API (Express, runs on Node)
│   ├── prisma/
│   │   ├── schema.prisma      the database tables
│   │   ├── migrations/        SQL history of the schema
│   │   └── seed.ts            fake test players for local testing
│   └── src/
│       ├── index.ts           starts Express and plugs in the routes
│       ├── config.ts          every setting read from .env
│       ├── routes/            one file per API area (/api/friends, /api/challenges, …)
│       └── lib/               the logic: database queries, Halo API, sign-in
├── shared/
│   └── challenge-rules.ts     challenge rules used by BOTH client and server
├── docker-compose.yml         the local Postgres database
└── package.json               npm workspaces: runs client + server together
```

**How a click becomes data.** For example, opening the Friends page:

```
pages/friends-page.tsx  →  api/friends.ts  →  GET /api/friends  →  routes/friends.ts  →  lib/friends.ts  →  database
     (the screen)          (axios call)        (over HTTP)          (checks who you are)   (the query)
```

In development the React app runs on port 5173 and the API on port 3000. Vite
forwards every `/api/...` request to the API (see `client/vite.config.ts`), so
the browser only ever talks to one address.

## Setup

Needs Node 24+, Docker, and an Azure app registration (Sign in with Microsoft).

1. **Azure:** app registration supporting *personal Microsoft accounts*, with a
   **Web** redirect URI `http://localhost:3000/auth/callback` and a client secret.
2. **Settings:** `cp server/.env.example server/.env` and fill it in.
3. **Install:** `npm install` (also generates the Prisma client).
4. **Database:** `npm run db:up`, then `npm run db:migrate`.
5. **Run:** `npm run dev`, then open http://localhost:5173.
6. **First admin steps:** sign in, open **Admin**, connect the service account,
   and click **Sync medals & career ranks**.

## Scripts (run from the project root)

| Command | What it does |
|---|---|
| `npm run dev` | Start the API and the website together |
| `npm run db:up` | Start Postgres in Docker |
| `npm run db:migrate` | Apply schema changes (after editing `schema.prisma`) |
| `npm run db:studio` | Browse the database in a web UI |
| `npm run db:seed` | Add fake test players and friend requests |
| `npm run typecheck` | Type-check client and server |
| `npm run lint` | Lint the client |
| `npm run build` | Production build of both |
