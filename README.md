# Lootopia

Monorepo for the Lootopia prototype:

- `apps/api`: NestJS API (TypeScript)
- `apps/web`: React + Vite front-end (TypeScript)

## Getting started

Requires Node.js >= 24.15 (see `.nvmrc`), npm 11.19.1 exactly (`packageManager` and `engines` in `package.json`; `npm install -g npm@11.19.1`) and Docker (with Docker Compose).

```bash
npm install
docker compose up -d                      # PostgreSQL (port 5432) and Mailpit (http://localhost:8025)
cp apps/api/.env.example apps/api/.env    # local settings, never committed
npm run db:migrate                        # apply the Prisma migrations to the local database
npm run db:generate                       # generate the Prisma Client (after each schema change)
npm run dev:api   # http://localhost:3000/api/health
npm run dev:web   # http://localhost:5173
```

The API refuses to start when `DATABASE_URL` is missing or invalid. `/api/health` answers 200 when the
database is reachable, 503 otherwise. Stop the services with `docker compose down` (add `-v` to delete
the database volume).

Host ports can be changed through environment variables (`POSTGRES_PORT`, `MAILPIT_SMTP_PORT`,
`MAILPIT_UI_PORT`), for example to run a second checkout side by side:
`POSTGRES_PORT=55432 docker compose -p lootopia-2 up -d`, with the same port in `DATABASE_URL`.

### Database (Prisma)

The schema and the migrations live in `apps/api/prisma/` (configuration: `apps/api/prisma.config.ts`).

- `npm run db:migrate`: create and apply a development migration (`prisma migrate dev`)
- `npm run db:generate`: generate the Prisma Client into `apps/api/src/generated/` (not committed)
- `npm run db:validate`: validate the Prisma schema

Prisma Migrate has no down migration: to undo a migration locally, run `npx prisma migrate reset` in `apps/api` (drops and recreates the database); to fix a deployed database, write a new forward migration. A database that already holds the tables (created by hand) must be baselined once with `npx prisma migrate resolve --applied <migration>` before `migrate deploy`.

## Scripts

- `npm run lint`: strict ESLint on the whole repository (zero warnings), including complexity rules
- `npm run duplication`: copy-paste detection with jscpd, fails above 3 % duplication (`.jscpd.json`)
- `npm run typecheck`: TypeScript checks
- `npm run test`: Jest unit and integration tests (the API integration tests need the database: `docker compose up -d`)
- `npm run build`: production builds

## CI

- On Pull Requests to `develop`, only the light checks run: `quality` (lint, complexity,
  duplication, types), `test` (unit and integration tests, with an ephemeral PostgreSQL), `pr-title`.
- On Pull Requests to `main`, `pre-release.yml` runs `quality`, `test`, `build` and `e2e`
  (reused through `workflow_call`), then the pre-release version when the PR comes from `develop`.
  `pr-title` runs on its own.

## Pre-release versions

The Pull Request from `develop` to `main` gets a pre-release version (`.github/workflows/pre-release.yml`),
shown in the job summary of the `pre-release` check, for example `0.4.0-pr.12.3`
(next version `0.4.0`, PR #12, 3 commits).

Once the other checks are green, semantic-release computes the next version in dry-run mode from the
Conventional Commits since the last `vX.Y.Z` tag: `fix`/`perf` bump the patch, `feat` the minor and
`!` the major version. Nothing is tagged or published. A PR with none of these commits gets no new version.
