# LineUp (TeamPlaner)

Self-hosted team planner for volleyball teams (SpielerPlus alternative). Manage recurring weekly trainings, match days, cup games, attendance, guest players, and team invites.

## Features (MVP)

- **Accounts & Security**: Email + password registration/login (Argon2id), JWT access tokens + rotating refresh tokens, rate-limiting, Helmet headers, strict CORS allowlist, and member email privacy.
- **Teams & Roles**: Create teams (creator becomes `ADMIN`), multi-team membership, grant/revoke `ADMIN` role, and built-in protection so the last admin can never be demoted or removed.
- **Invite Links**: Admins generate cryptographically random invite links (with optional expiry & max uses) and can revoke them anytime. Public invite preview (`/join/:token`) redirects to login/sign-up if needed.
- **Recurring Trainings & One-off Events**: Weekly training series (`EventSeries`) materialize concrete `Event` occurrences for a rolling 10-week window in `Europe/Berlin` (preserving wall-clock time across DST), plus one-off events (`TRAINING`, `MATCH`, `CUP`, `TOURNAMENT`, `OTHER`), editing, cancellation, and `.ics` calendar export.
- **Attendance & Guest Players**: Quick `YES` / `MAYBE` / `NO` buttons with optional comments, grouped participant overview including **Not Responded Yet**, minimum participant warnings, and guest player registration/removal.

## Install LineUp

Open the production site over HTTPS and select **Install app**. When the browser
does not offer an in-app install prompt, the button shows where to look in the
browser menu. On Android Chrome, launch LineUp from its home-screen icon to open
it in its own window.

Sign-in and team data require a connection. After a new release, close all LineUp
windows and reopen the app to let the new service worker take over.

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

## GitHub Actions

CI checks tracked files for private network addresses, local configuration, and
common credential formats. It runs the workspace checks, builds both Docker
images, and verifies the API container's health endpoint and CORS response. The Ubuntu deployment service
uses the successful push CI result for the exact commit on `main`.

Pull requests also run Dependency Review and CodeQL. CodeQL runs weekly as
well, and Dependabot proposes weekly dependency updates. Enable Dependency
graph in the repository's [security settings](https://github.com/Pipsn4K/LineUp/settings/security_analysis)
to use Dependency Review with the built-in GitHub token. Configure branch
protection to require the desired checks before merging.

Keep real deployment settings and credentials in ignored local environment files
or the deployment environment. Use documentation ranges and reserved example
domains in committed examples. Run `git ls-files -z | node scripts/check-repository-privacy.mjs`
before opening a pull request. Confirmed exposed credentials should be rotated.

## Split Hosting (GitHub Pages + Self-Hosted API)

1. Host the API and its database separately. Expose the API over HTTPS and set
   `CORS_ORIGIN=https://pipsn4k.github.io` on the API (no `/LineUp/` path).
2. Before deploying Pages, set the repository variable `VITE_API_URL` under
   **Settings → Secrets and variables → Actions → Variables** to its public
   HTTPS base URL, including any API path prefix. The URL is bundled into the
   frontend. Keep database and JWT settings on the API host; the workflow does
   not use the local `.env`. Use a public hostname intended for clients. The
   Pages build requires this setting, including for existing deployments that
   previously relied on the default or used a retired hostname.
3. In **Settings → Pages**, set **Build and deployment → Source** to
   **GitHub Actions**. Merge the workflow into `main` to publish at
   <https://pipsn4k.github.io/LineUp/>.

After CI succeeds for a push to `main` (including a merge), the Pages
workflow builds and deploys that commit. Outdated deployments are skipped.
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

## Ubuntu backend deployment

The Ubuntu server pulls the current `main` only after the push CI workflow
has succeeded for that exact commit. A systemd timer checks every five minutes.
The server needs outbound HTTPS access to GitHub and Docker Hub, Git, Docker
Compose, curl, Python 3 and systemd. The repository must be publicly readable
for the unauthenticated GitHub API and Git clone used by this setup.

From a trusted checkout on the server, install the service with:

```sh
sudo ./ops/backend/install.sh
sudo /usr/local/sbin/lineup-deploy --check
```

The installer creates `/opt/lineup` and installs the service and timer.
Deployment remains inactive until explicitly activated. Configure
`/opt/lineup/.env` with strong JWT secrets, `API_BIND_ADDRESS=127.0.0.1`,
`CORS_ORIGIN=https://pipsn4k.github.io`, `COOKIE_SECURE=true` and
`COOKIE_SAME_SITE=none`. Keep this file readable only by root.

Before activating an existing installation, take a consistent SQLite backup
of the old database and transfer it securely to the new Compose volume
`lineup_teamplaner_data` as `teamplaner.db`. Preserve the existing JWT
secrets if existing sessions should remain valid. Stop writes on the old
backend during the final copy and retain a backup. Verify the restored data
before switching traffic. The deployment script backs up an existing SQLite
database before each subsequent deployment to
`/var/lib/lineup-deploy/backups`. Review and rotate these backups as needed.

After migration, activate and run the first deployment:

```sh
sudo touch /var/lib/lineup-deploy/activated
sudo systemctl start lineup-deploy.service
sudo systemctl enable --now lineup-deploy.timer
curl -fsS http://127.0.0.1:3000/health
```

For public access, configure Tailscale Funnel on the Ubuntu server:

```sh
sudo tailscale funnel --bg http://127.0.0.1:3000
tailscale funnel status
```

Set the repository Actions variable `VITE_API_URL` to the new public HTTPS
Funnel URL and rerun the Pages workflow on `main`. Verify the public health
endpoint and CORS before retiring the old backend. Inspect deployment logs
with `sudo journalctl -u lineup-deploy.service`. To pause deployments, stop
the timer and remove the activation marker. Reinstall the service files with
`install.sh` after changes to the deployment tooling.

The old Funnel can temporarily proxy to the Ubuntu API during migration.
Once the published Pages bundle uses the Ubuntu URL, remove the temporary
`lineup-api-bridge` container on the old server and retire its LineUp Funnel
configuration. Keep any unrelated Tailscale services intact.
