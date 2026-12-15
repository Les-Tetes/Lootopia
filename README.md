# Lootopia

Monorepo for the Lootopia prototype:

- `apps/api`: NestJS API (TypeScript)
- `apps/web`: React + Vite front-end (TypeScript)

## Getting started

Requires Node.js >= 24.15 (see `.nvmrc`).

```bash
npm install
npm run dev:api   # http://localhost:3000/api/health
npm run dev:web   # http://localhost:5173
```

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
  the *Problem Details* body (RFC 9457, cahier § 8.6). The token only goes to the same-origin API: the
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
- `npm run typecheck`: TypeScript checks
- `npm run build`: production builds

## CI

- On Pull Requests to `develop`, only the light checks run: `quality` (lint, complexity,
  duplication, types), `test` (unit tests), `pr-title`.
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
