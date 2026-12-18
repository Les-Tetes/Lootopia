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
npm run dev:api   # http://localhost:3000/health
npm run dev:web   # http://localhost:5173
```

Uncomment `NODE_ENV=development` in `apps/api/.env` to get the Swagger interface on
http://localhost:3000/api/docs (never in production, see [docs/api.md](docs/api.md)).
It also drops the `Secure` flag of the refresh cookie (kept for any other value, or none), which is needed
to open the PWA over plain http, for example from a phone on the local network.
The API refuses to start when `DATABASE_URL` is missing or invalid. `/health` answers 200 when the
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

## Front-end structure (`apps/web`)

- Stack (cahier § 8.1): TanStack Router (navigation), TanStack Query (server data), TanStack Form
  and Zod (forms), Tailwind CSS 4 and shadcn/ui components (Radix UI). No React Router, no React Hook Form.
- `src/main.tsx`: mounts the app with the Query client and the router.
- `src/router.tsx`: the whole route tree, declared in code. Two templates:
  - `layouts/PlayerLayout.tsx`: player, mobile first, bottom navigation bar (`/`, and `/design-system` in development only);
  - `layouts/BackOfficeLayout.tsx`: organizer and administrator, side navigation on computers
    (`/organizer`, `/admin`).
    Any unknown route shows `pages/NotFoundPage.tsx` (« Page introuvable »).
- `src/index.css`: design system tokens (`@theme`: colours, fonts). The colours come from the Figma
  mockup variables and fonts (Cinzel Decorative for h1-h3, Montserrat for the body, self-hosted); components use only the token names.
- `src/components/ui/`: shadcn/ui-style components (`Button` with the `action`, `details`, `accept`,
  `refuse` variants, `Input`, `Label`, `TextField`, `SearchBar`, `FormAlert`). `components.json`
  lets the shadcn CLI add more; the `@/` alias points to `src/`.
- `src/lib/api-client.ts`: the single API client (`api` in `src/lib/api.ts`, routes under `/api/v1`).
  It adds the `Authorization: Bearer` header when an access token is set (`lib/access-token.ts`, memory only)
  and turns every error response into an `ApiError` (`status`, `code`, `detail`, `errors`) read from
  the _Problem Details_ body (RFC 9457, cahier § 8.6). The token only goes to the same-origin API: the
  client refuses an absolute base URL and paths with `..`, `//` or `\`; encode every dynamic part with
  `pathSegment()` (for example `` `/hunts/${pathSegment(id)}` ``).
- `src/features/reference-form/`: the reference form (TanStack Form + Zod + shadcn/ui fields) that the
  next screens copy: input errors under each field, API `errors` under the fields, API `detail` above
  the form (`lib/form-errors.ts`; a generic message for a 5xx, whose body may leak internals). It is shown on `/design-system` with the buttons and the search bar;
  there it sends nothing to the API (the nickname « erreur » simulates an API refusal).
- Tests: unit tests next to the code (`*.test.ts(x)`, Jest + Testing Library, globals imported from
  `@jest/globals`, `npm run test`),
  end-to-end tests in `e2e/` (Playwright, `npm run test:e2e`).

## Scripts

- `npm run lint`: strict ESLint on the whole repository (zero warnings), including complexity rules
- `npm run duplication`: copy-paste detection with jscpd, fails above 3 % duplication (`.jscpd.json`)
- `npm run format:check`: Prettier check on the whole repository (`npm run format` fixes it)
- `npm run typecheck`: TypeScript checks
- `npm run test`: Jest unit and integration tests (the API integration tests need the database: `docker compose up -d`)
- `npm run build`: production builds

## CI

- On Pull Requests to `develop`, only the light checks run: `quality` (lint, complexity,
  duplication, formatting, types), `test` (unit and integration tests, with an ephemeral PostgreSQL), `pr-title`.
- On every Pull Request, `security.yml` runs the `security` job: Gitleaks on the whole git history (the image is pinned by digest) and
  `npm audit --omit=dev --audit-level=high`. Both block the PR: a secret, or a high or critical advisory on a production dependency.
  Advisories on development tools are followed without blocking. A false positive is handled by a traced exception
  (`.gitleaksignore` for Gitleaks, with the reason in the commit and the PR; R11 of the specification), never by disabling the job.
- The `test` job fails when the line coverage of the API (`apps/api/src`) is below 70 % (`coverageThreshold` in `jest.config.ts`).
  It uploads the artifact `test-and-coverage-report` (`coverage/`: `test-results.json`, `lcov-report/`, `lcov.info`), even on failure.
- The `build` job uploads the artifact `openapi` (`openapi.json`, written by `npm run build`).
- Every GitHub Action is pinned to a commit SHA (the version is in a comment). To update one, resolve the new tag to its SHA
  (`gh api repos/<owner>/<action>/git/ref/tags/<tag>`) and change both.
- On Pull Requests to `main`, `pre-release.yml` runs `quality`, `test`, `build` and `e2e`
  (reused through `workflow_call`), then the pre-release version when the PR comes from `develop`.
  `pr-title` runs on its own.
- On a push to `main` (the `develop` to `main` PR once merged), `release.yml` builds the project, then
  publishes the release (see [Releases](#releases)).

## Pre-release versions

The Pull Request from `develop` to `main` gets a pre-release version (`.github/workflows/pre-release.yml`),
shown in the job summary of the `pre-release` check, for example `0.4.0-pr.12.3`
(next version `0.4.0`, PR #12, 3 commits).

Once the other checks are green, semantic-release computes the next version in dry-run mode on the
merge commit of the PR (`main` with `develop` merged in), from the Conventional Commits since the last
`vX.Y.Z` tag: `fix`/`perf` bump the patch, `feat` the minor and `!` the major version. Nothing is
tagged or published. A PR with none of these commits gets no new version.

## Releases

When the `develop` to `main` PR is merged, `.github/workflows/release.yml` runs semantic-release
(configuration in `.releaserc.json`) with the same rules as the pre-release, then pushes the `vX.Y.Z`
tag and creates the GitHub Release, with notes grouped by commit type. With no `feat`, `fix`, `perf`
or breaking commit since the last tag, no release is created.

The release also carries the build of each app, `lootopia-api-vX.Y.Z.zip` (`apps/api/dist`) and
`lootopia-web-vX.Y.Z.zip` (`apps/web/dist`). They are built by `.github/workflows/build.yaml`, not
by the job that holds the write token.

Merge the `develop` to `main` PR with a **merge commit**, not a squash: `main` then gets every
Conventional Commit of `develop`, and the published version is the one the pre-release announced.
