# Inkwell

A small publishing platform: readers browse essays, writers sign up and publish their
own. The front end is plain HTML/CSS/JavaScript; the back end is Node.js + Express with a
PostgreSQL database. It is ready to deploy on **Render** with **Supabase** (or any other
PostgreSQL provider).

## Features

- Email/username sign up and sign in with **bcrypt** password hashing
- Server-side sessions stored in PostgreSQL, delivered as **HTTP-only cookies**
- Secure cookies behind a proxy (`trust proxy` + `NODE_ENV=production`)
- Anyone can read published stories without an account
- Registered users can publish stories, save drafts, edit and delete their own work
- Drafts are only visible to their author
- Likes, tags, search, sorting, author profiles
- Homepage "About Me" hero introducing the author
- Tables are created automatically at startup; the app starts with a clean feed and no
  demo content
- No build step, no front-end framework

## Requirements

- **Node.js 18.17 or newer** (Node 20 or 22 LTS recommended)
- npm (comes with Node.js)
- A PostgreSQL database (local, Supabase, Render Postgres, Neon, …)

Check what you have:

```bash
node -v
npm -v
```

If those commands are not found, install Node.js:

- **Windows (winget):** `winget install OpenJS.NodeJS.LTS`
- Or download the LTS installer from <https://nodejs.org>

After installing, close and reopen your terminal so PATH is refreshed.

## Configure

Copy `.env.example` to `.env` and set your connection string:

```bash
DATABASE_URL=postgresql://user:password@host:5432/dbname?sslmode=require
PORT=3000
NODE_ENV=development
```

`DATABASE_URL` is required. TLS is enabled in production and for non-local hosts; you can
force it with `PGSSL=true` (or disable with `PGSSL=false`). Supabase pooler connections
usually need `?sslmode=require` and work with either the "Session" or "Transaction"
pooler URI.

### Supabase

1. Create a project at <https://supabase.com>.
2. Open **Project Settings → Database → Connection string → URI**.
3. Copy the URI, replace `[YOUR-PASSWORD]`, and keep `?sslmode=require`.
4. Use it as `DATABASE_URL` locally and in Render.

## Run it locally

```bash
cd "C:\Users\TUSHAR\Documents\Default Project"
npm install
npm start
```

Open **http://localhost:3000**.

> Open the site through the server, not by double-clicking `index.html`. The pages call
> the API on the same origin and `file://` has no server behind it.

Different port:

```bash
# PowerShell
$env:PORT=4000; npm start

# macOS / Linux
PORT=4000 npm start
```

Auto-restart while editing:

```bash
npm run dev
```

## Deploy to Render + Supabase

1. Push this folder to a GitHub repository.
2. Create the Supabase project and copy its **connection URI** (see above).
3. In Render, choose **New → Blueprint** and point it at the repository
   (`render.yaml` is included), or create a **Web Service** manually with:
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Health check path:** `/api/health`
4. Add environment variables in the Render dashboard:
   - `DATABASE_URL` — your Supabase URI
   - `NODE_ENV=production`
   - `PGSSL=true` if your provider needs TLS forced (Supabase does)
5. Deploy. On first boot the server creates the tables, removes any legacy demo content,
   then listens on `process.env.PORT` (Render provides it). The feed starts empty.

`render.yaml` declares the service and marks `DATABASE_URL` as a secret you paste in the
dashboard, so no credentials are committed.

> Free Render instances sleep after inactivity; the first request after a sleep takes a
> few seconds. The `/api/health` check also verifies the database connection.

## Accounts and publishing

- **Reading is public.** Every published story is readable without signing in.
- **Publishing requires an account.** Use the sign-up form on `auth.html` to create one;
  accounts are stored permanently in PostgreSQL with bcrypt-hashed passwords.
- The database starts empty. The homepage shows *"No articles published yet — be the
  first to write one!"* until the first story is published.

On startup, an idempotent cleanup removes the original demo accounts (`maya`, `daniel`,
`lena`) and their five seeded articles if they exist, so an existing database from the
earlier version is cleaned automatically. It only matches the known demo ids and
usernames, so real accounts are never touched.

## The database

- Tables: `users`, `articles`, `likes`, `sessions` (created by `server/db.js`)
- Article tags are stored as `jsonb`
- Passwords are stored only as bcrypt hashes
- Session tokens are random 256-bit values; only their SHA-256 hashes are stored
- Sessions expire after 30 days and expired rows are pruned on login/startup
- Startup cleanup is guarded by a PostgreSQL advisory lock, so two instances starting
  together cannot race
- No demo data is inserted automatically

**Reset everything:** drop and recreate the database (or run the SQL below), then
restart the server. The feed starts empty.

```sql
DROP TABLE IF EXISTS likes, sessions, articles, users CASCADE;
```

> Data from the earlier localStorage/SQLite version is not migrated.

## Project structure

```
.
├── index.html            Feed: search, tags, sorting
├── article.html          Read a story
├── write.html            Editor (new story / drafts / edits)
├── auth.html             Sign in and sign up
├── profile.html          Author profile + your drafts
├── assets/
│   ├── api.js            fetch() client for the API (window.Ink)
│   ├── ui.js             Shared header, markdown, avatars, toasts
│   ├── feed.js           Feed page logic
│   ├── article.js        Story page logic
│   ├── write.js          Editor logic
│   ├── auth.js           Auth page logic
│   ├── profile.js        Profile page logic
│   └── style.css         Dark minimal theme
├── server/
│   ├── index.js          Express app + JSON API
│   └── db.js             PostgreSQL pool, schema, legacy demo cleanup
├── .env.example          Template for local configuration
├── render.yaml           Render Blueprint
├── package.json
└── README.md
```

## API overview

All endpoints return JSON. Authentication uses the `inkwell_session` cookie.

| Method | Path                     | Auth | Purpose                              |
| ------ | ------------------------ | ---- | ------------------------------------ |
| GET    | `/api/health`            | —    | Liveness + database check            |
| POST   | `/api/auth/signup`       | —    | Create account and session           |
| POST   | `/api/auth/login`        | —    | Sign in                              |
| POST   | `/api/auth/logout`       | —    | Destroy session                      |
| GET    | `/api/auth/me`           | —    | Current user or `null`               |
| PATCH  | `/api/users/me`          | yes  | Update name / bio                    |
| GET    | `/api/users/:username`   | —    | Profile + stats                      |
| GET    | `/api/articles`          | —    | List stories (`q`, `tag`, `sort`, `author`, `includeDrafts`, `limit`) |
| GET    | `/api/articles/:id`      | —    | One story (drafts: owner only)       |
| POST   | `/api/articles`          | yes  | Create story or draft                |
| PATCH  | `/api/articles/:id`      | yes  | Update own story                     |
| DELETE | `/api/articles/:id`      | yes  | Delete own story                     |
| POST   | `/api/articles/:id/like` | yes  | Toggle like                          |
| GET    | `/api/tags`              | —    | Tags with counts                     |

Errors use a consistent shape: `{ "error": "Human readable message." }` with an
appropriate status code (400, 401, 403, 404, 500).

## Security notes

This is a small, focused platform, not a hardened enterprise service. It does use real
password hashing, real server sessions and secure cookies behind a proxy, but before
exposing it to real users you should at minimum:

- Add rate limiting on login/signup
- Add CSRF protection or stricter origin checks for state-changing requests
- Keep `DATABASE_URL` in environment variables only (never commit `.env`)
- Configure database backups, connection limits and monitoring
- Consider a Content-Security-Policy header

## Troubleshooting

**`DATABASE_URL is not set`** — create `.env` from `.env.example`, or add the variable in
your host's dashboard. The server reads `.env` automatically via `dotenv`.

**`ECONNREFUSED` / `ENOTFOUND` / `password authentication failed`** — check the host,
port, user, password and database name in `DATABASE_URL`. Render services cannot reach
a database on your laptop; use a hosted database.

**SSL errors against Supabase** — keep `?sslmode=require` in the URI, or set
`PGSSL=true`. To force TLS off (local only) use `PGSSL=false`.

**`EADDRINUSE`** — port 3000 is busy. Start with `$env:PORT=4000; npm start` (PowerShell).

**PowerShell says "npm.ps1 cannot be loaded because running scripts is disabled"** — Windows
execution policy is blocking the npm wrapper. Use the `.cmd` shims instead:

```powershell
npm.cmd install
npm.cmd start
```

Or allow local scripts once with
`Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` and reopen the terminal.

**"Can't reach the Inkwell server"** — the page was opened from `file://` or the server
is not running. Start `npm start` and use http://localhost:3000.
