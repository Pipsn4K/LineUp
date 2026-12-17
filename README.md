# LineUp (TeamPlaner)

Self-hosted team planner for volleyball teams (SpielerPlus alternative). Manage recurring weekly trainings, match days, cup games, attendance, guest players, and team invites.

## Features (MVP)

- **Accounts & Security**: Email + password registration/login (Argon2id), JWT access tokens + rotating refresh tokens, rate-limiting, Helmet headers, strict CORS allowlist, and member email privacy.
- **Teams & Roles**: Create teams (creator becomes `ADMIN`), multi-team membership, grant/revoke `ADMIN` role, and built-in protection so the last admin can never be demoted or removed.
- **Invite Links**: Admins generate cryptographically random invite links (with optional expiry & max uses) and can revoke them anytime. Public invite preview (`/join/:token`) redirects to login/sign-up if needed.
- **Recurring Trainings & One-off Events**: Weekly training series (`EventSeries`) materialize concrete `Event` occurrences for a rolling 10-week window in `Europe/Berlin` (preserving wall-clock time across DST), plus one-off events (`TRAINING`, `MATCH`, `CUP`, `TOURNAMENT`, `OTHER`), editing, cancellation, and `.ics` calendar export.
- **Attendance & Guest Players**: Quick `YES` / `MAYBE` / `NO` buttons with optional comments, grouped participant overview including **Not Responded Yet**, minimum participant warnings, and guest player registration/removal.

## Project Structure

```
├─ apps/
│  ├─ api/          # Fastify + Prisma + SQLite REST API
│  └─ web/          # React + Vite + TypeScript + Tailwind CSS frontend
├─ packages/
│  └─ shared/       # Shared Zod validation schemas & TypeScript types
├─ docker-compose.yml
└─ .env.example
```

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

- Web UI: http://localhost:8080
- API: http://localhost:3000

## Local Development

Requirements: Node.js >= 20, npm.

```bash
cp .env.example .env
npm install
npm run db:generate --workspace=@teamplaner/api
npm run db:push --workspace=@teamplaner/api
npm run db:seed --workspace=@teamplaner/api
npm run dev
```

- Web UI: http://localhost:5173
- API: http://localhost:3000

### Demo Accounts (from `db:seed`)

All seeded accounts use password `volleyball123`:
- `lena@volleyball.local` (Admin of **VC Smash Mixed 1**)
- `marco@volleyball.local` (Member)
- `sophie@volleyball.local` (Member)
- `jonas@volleyball.local` (Member)

## Scripts

- `npm run dev` – run API and web dev servers concurrently
- `npm run build` – build `shared`, `api`, and `web`
- `npm run lint` – TypeScript typecheck across all workspaces
- `npm run test` – run Vitest suites across `shared`, `api`, and `web`

## Split Hosting (GitHub Pages + Self-Hosted API)

1. Host the API and its database separately. Expose the API over HTTPS and set
   `CORS_ORIGIN=https://pipsn4k.github.io` on the API (no `/LineUp/` path).
2. The Pages workflow defaults to LineUp's Tailscale Funnel URL. To use
   a different API, set the repository variable `VITE_API_URL` under
   **Settings → Secrets and variables → Actions → Variables** to its public
   HTTPS base URL, including any API path prefix. The URL is bundled into the
   frontend. Keep database and JWT settings on the API host; the workflow does
   not use the local `.env`.
3. In **Settings → Pages**, set **Build and deployment → Source** to
   **GitHub Actions**. Merge the workflow into `main` to publish at
   <https://pipsn4k.github.io/LineUp/>.

Every push to `main` (including a merge) rebuilds and deploys the frontend.
After changing the API URL, run **Deploy frontend to GitHub Pages** from the
**Actions** tab on `main` to rebuild without another merge. The workflow uses
the Pages base path and hash routing so invite links and refreshed routes work
on the static host.

### Raspberry Pi with Tailscale Funnel

Funnel publishes just the API over HTTPS, without port forwarding on the router.
[Install Tailscale on the Pi](https://tailscale.com/download/linux) and connect
it to your Tailscale account with `sudo tailscale up` if it isn't connected yet.

In the LineUp checkout **on the Pi**, use your existing `.env` or copy
`.env.example` if you don't have one. Set these values there:

```dotenv
API_BIND_ADDRESS=127.0.0.1
CORS_ORIGIN=https://pipsn4k.github.io
COOKIE_SECURE=true
COOKIE_SAME_SITE=none
```

Replace any example values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`
with two different secrets (run `openssl rand -hex 32` once for each). If the
Pi already uses strong secrets, keep them. Do not copy these values to GitHub.

On the Pi, use the same Compose project as your existing LineUp deployment
to retain the SQLite volume:

```sh
docker compose up -d --build api
curl -fsS http://127.0.0.1:3000/health
sudo tailscale funnel --bg http://127.0.0.1:3000
tailscale funnel status
```

If Tailscale prompts you to enable Funnel or HTTPS, follow the link in the
terminal and rerun the Funnel command. Use the resulting
`https://<pi>.<tailnet>.ts.net` URL (without `/health`) for `VITE_API_URL` in
GitHub. Before deploying Pages, verify that the public URL works and allows
requests from the frontend origin:

```sh
curl -fsSi -H 'Origin: https://pipsn4k.github.io' 'https://<pi>.<tailnet>.ts.net/health'
```

Expect HTTP 200, `"ok":true`, and
`Access-Control-Allow-Origin: https://pipsn4k.github.io`. Then merge to
`main` or run the Pages workflow manually if it is already on `main`.
