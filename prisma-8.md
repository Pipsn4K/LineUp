# Prisma 8 database workflow

The API now uses Prisma 8's typed SQLite runtime. The data contract is
[`apps/api/src/prisma/contract.prisma`](apps/api/src/prisma/contract.prisma),
and the runtime client is initialized in
[`apps/api/src/prisma/db.ts`](apps/api/src/prisma/db.ts). The contract keeps the
existing SQLite table and column names so previously stored rows remain
compatible. New string IDs use CUID2; existing IDs are not rewritten.

## Local development

Set `DATABASE_URL` to a SQLite file path, then run:

```bash
npm ci
npm run contract:emit
npm run db:init
npm run dev
```

`db:init` is additive and initializes/signs the contract against the selected
database. The API test suite creates its own temporary database and runs this
step automatically.

## Schema changes

After changing the contract, regenerate its typed artifacts and create a
migration from the current `db` ref:

```bash
npm run contract:emit
npx prisma migration plan --name describe-the-change
npm run db:migrate
```

Review the generated operation list before applying it. `db:update` is for
local iteration only; it does not create a migration package. Do not point
either command at production unless the migration has been reviewed and the
database is backed up.

The checked-in initial migration describes a new empty database. A database
created before Prisma 8 should be adopted by signing its verified current
contract; do not apply the empty-database baseline over populated tables.
Container startup runs additive `db:init --no-advance-ref` so the existing
SQLite volume is retained.
