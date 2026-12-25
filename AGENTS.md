# Language

Use English for all repository content, including skills, documentation, code comments, test descriptions, sample data, and application text. Write GitHub issues, pull requests, and commit messages for this repository in English. Use German when chatting directly with the user.

# Working on LineUp

- Keep changes focused and preserve unrelated behavior. Reuse existing components and libraries before adding dependencies.
- Follow the React and Tailwind patterns in `apps/web`. Check changed screens on narrow phones and desktops, including touch targets and form readability.
- Keep shared Zod schemas and TypeScript types in `packages/shared`. Check both the API and web client when changing data formats.
- Enforce team membership and permissions on the server in `apps/api`. Protect private member data and ensure each team retains at least one admin.
- Keep Prisma schema changes backward compatible. Test migrations on a copy of the SQLite database and verify existing data survives. Keep local databases, credentials and `.env` files out of Git.

## Development and verification

Run commands from the repository root. CI uses Node.js 22.

1. Run `npm ci` on a fresh checkout.
2. Run `npm run db:generate --workspace=@teamplaner/api` during setup and after Prisma schema changes.
3. After code changes, run `npm run build`, `npm run lint` and `npm test`. The build compiles the shared package first. Add a regression test for bug fixes where practical.
4. For functional checks, configure the development database and run `npm run dev`. Verify that `/api/health` on the web development server returns `ok: true`, then exercise the changed workflow.

Report which checks passed, failed or could not run. Explain any blockers.
