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

1. Build `apps/web` with:
   - `VITE_API_URL=https://api.yourdomain.example`
   - `VITE_APP_BASE=/your-repo-name/`
   - `VITE_USE_HASH_ROUTER=true` (recommended on GitHub Pages)
2. Expose `apps/api` over HTTPS (e.g. Caddy, Traefik, or Cloudflare Tunnel) and set `CORS_ORIGIN=https://yourusername.github.io`.
