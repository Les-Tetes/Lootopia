# API conventions

How every route of the Lootopia API behaves (cahier des charges § 8.6). The code lives in
`apps/api/src/configure-app.ts` and `apps/api/src/http/`.

## Prefix

Every route is served under `/api/v1`, for example `GET /api/v1/hunts`. The health route stays
outside the version prefix for the supervision: `GET /health`.

## Errors

Every error is answered as *Problem Details* (RFC 9457) with the type `application/problem+json`,
under `/api/v1` and outside it: an unknown route (for example `GET /nope`) answers a 404 problem, never
an HTML page:

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "The request contains invalid fields.",
  "instance": "/api/v1/hunts",
  "code": "VALIDATION_FAILED",
  "errors": [{ "field": "limit", "message": "limit must not be greater than 100" }]
}
```

- `title` is the HTTP status text, `instance` the request path, without the query string (which may
  carry personal data). An unknown route answers the fixed `detail` "The requested route does not
  exist.", which never repeats the request.
- `code` is a stable application code. By default it is derived from the status (`NOT_FOUND`,
  `CONFLICT`...); a module gives its own code in the exception body:
  `throw new ConflictException({ code: 'HUNT_LOCKED', detail: 'The hunt is locked.' })`.
- `errors` is only present for a validation error: one entry per field in question (nested fields
  use a dotted path, for example `address.city`).
- Status codes: 400 invalid input, 401 no valid session, 403 insufficient role, 404 resource missing
  or not visible to the caller, 409 state conflict, 429 rate or attempt limit reached.
- An unexpected error answers 500 with a generic `detail`: the message and the stack trace stay in
  the server logs and are never sent to the client. A 5xx `HttpException` shows only a `detail` given on purpose
  in its body, never its `message` (which may wrap an internal error). A database error (pg `DatabaseError`) is
  logged by its class, its SQLSTATE code and its stack frames only: its message and detail may repeat row values.
- Invalid JSON and a badly encoded path answer 400 with a fixed `detail`: the parser message, which quotes the
  request, is not sent back.

## Rate limit and security headers

All routes, `/health` included, share one rate limit counter per client IP address (60 requests per 60 seconds by
default, `RATE_LIMIT` and `RATE_LIMIT_WINDOW_SECONDS`). Beyond it the API answers `429` problem details with the code
`TOO_MANY_REQUESTS` and a `Retry-After` header (seconds). Security headers, CORS and the OWASP review are described in
[securite.md](securite.md).

## Validation

Inputs (body, query, parameters) are declared in DTO classes with class-validator. The validation
works by allow list: a field that the DTO does not declare is refused with a 400. The answer gives one message per
field and lists at most 20 fields, so that a body full of unknown fields does not get a response as big as the request.
The request body is limited to 100 kB (Express default).

- A nested object or an array of objects is only checked with `@ValidateNested()` (`{ each: true }` for an array)
  and `@Type(() => ChildDto)`. With `@IsObject()` or `@IsArray()` alone, its unknown fields are not refused.
- A primitive route parameter (`@Param('id')`) is not validated by the global pipe: use `ParseUUIDPipe`,
  `ParseIntPipe` or a DTO, so that a malformed value answers 400 and not a 500.

## Pagination

Lists accept `page` (1 to 1,000,000, default 1) and `limit` (1 to 100, default 20) and answer:

```json
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 0 } }
```

A `limit` above 100 (or a `page` beyond 1,000,000) answers 400. In a controller, take `@Query() query: PaginationQuery`
and answer `findPage(query, fetchRows, countRows)` (`apps/api/src/http/pagination.ts`): it runs the page query
(`fetchRows` gets `{ limit, offset }` for `LIMIT $n OFFSET $m`) and the count at the same time, and builds the answer.
`countRows` returns a number: write `count(*)::int`, since pg returns a `bigint` as a string.
Sort the page query on an indexed column. A deep page makes PostgreSQL skip every earlier row: keyset pagination is
the later option if a list needs it. The two queries run outside a transaction, on two pool connections: under
concurrent writes `total` may differ by a few rows from the page. A list that needs an exact total reads the page
and the count in one SQL statement instead (the count as a sub-select): a statement reads one snapshot.

## OpenAPI and Swagger

The OpenAPI 3 description is generated from the controllers and the DTOs by `@nestjs/swagger`.

- The Swagger interface is served on `/api/docs` only when `NODE_ENV` is `development` or `test` (case and spaces
  ignored). With any other value, or when `NODE_ENV` is unset, it is not served (fail closed). `.env.example` leaves
  it commented out, so that a copy used to deploy does not turn it on.
- `npm run build` writes the description to `apps/api/dist/openapi.json`.

## Fichiers

Images uploaded by the users: avatar, hunt visual, hint image, badge, answer photo (cahier § 8.1, § 8.6). The code
lives in `apps/api/src/files/`.

- **Upload.** Each resource receives its image on its own route (for example `PUT /me/avatar`), in
  `multipart/form-data`, in the field `file`. The route uses the `@UploadImage()` decorator and gives `@UploadedFile()`
  to `FileStorageService.storeImage()`, which returns the id of the file.
- **Accepted files.** JPEG, PNG or WebP, 5 MB and 50 megapixels at most, 200 MB once decoded (a 16-bit image or
  one with an alpha channel takes more bytes per pixel). The type is read from the first bytes of
  the file (magic bytes), not from its name; the type declared by the client (`Content-Type` of the part, which the
  browser derives from the extension; `image/jpg` is read as `image/jpeg`) must match it, unless it is
  `application/octet-stream` (a Blob without a type) or `text/plain` (what the multipart parser gives a part sent
  without a type): the content then decides. Too big, another format, a
  declared type that lies, a broken or cut-off image (a JPEG that only makes the decoder warn is accepted) or a decode longer than 10 seconds:
  400 with the code `INVALID_IMAGE` and the detail
  `The file must be a JPEG, PNG or WebP image of 5 MB at most.` A request without a file gets the same answer. Other
  errors of the multipart parser (file sent under another field, more than one file, more than 20 text fields or a
  text field above 100 kB) answer 400 with the parser message.
- **Re-encoding.** The image is re-encoded with sharp in its own format: every metadata (EXIF, GPS position, camera)
  is removed, XMP and ICC profile included; the EXIF orientation is applied first so that the photo keeps its
  direction. At most 2 images are decoded at once (up to 400 MB each when the orientation is applied) and 8 more
  wait their turn; past that the upload answers 503 with the code `UPLOADS_BUSY` and `Retry-After: 10`, without being decoded.
  This bounds the decodes, not the uploads being received (multer holds each file, 5 MB at most, before this check):
  the number of uploads in progress is left to the rate limiting of the API (issue #78).
- **Storage.** The file is saved in the directory `FILES_DIRECTORY` (default `./uploads`, see
  `apps/api/.env.example`) under a random UUID (`crypto.randomUUID()`), for example
  `0b8f5c1e-3c1a-4c55-9d1e-2f7a1b6c9d00.jpeg`. No path is built from the request: an id that is not a UUID is refused.
  On Linux the files are readable by the account of the API only (mode 600), and so is the directory when the API
  creates it (mode 700): an existing directory, such as a mounted volume, keeps its mode and must be created with
  700 at deployment. A symbolic link put in the directory is not followed. The content of a file is flushed to the disk
  before its id is returned (not its directory entry: a power cut right after may still lose it), and a failed write
  removes the partial file (if it cannot be removed, a warning with its id is logged).
- **Reading.** `GET /api/v1/files/{id}` serves the file with its content type, `Cache-Control: private, no-cache` and
  `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`,
  `Cross-Origin-Resource-Policy: same-origin` and `Content-Disposition: inline; filename="<id>.<ext>"`, after the access
  check: the caller needs the same rights as on the resource the
  file is attached to. An unknown file, a malformed id and a file the caller may not see all answer the same 404.
- **Access check.** Each resource type that holds files gives a `FileAccessPolicy` (`file-access-policy.ts`):
  `canRead(fileId, request)` says whether the file is attached to a resource of this type that the caller may see.
  The file is served when one policy grants it. The policies are passed to `FilesModule.forRoot(directory, policies)`
  in `app.module.ts`. None exists yet (the resources come with later tickets): until then every
  file answers 404. Like every protected route, it first needs a session (see Authentification); the policies find the
  caller in `request.user`. An `<img src>` cannot send the `Authorization` header: the PWA shows these images with the
  `ProtectedImage` component (`apps/web/src/components/ProtectedImage.tsx`), which fetches the file with the access
  token (`api.requestBlob`) and displays it from an object URL, released when the image leaves the page.

## Authentification

Sign-up (CU1.1), login (CU1.2) and revocable sessions (RG-17, cahier § 8.3). The code lives in `apps/api/src/auth/`.

- **Deny by default.** A global guard (`AuthGuard`) protects every route. A public route says so with `@Public()`:
  `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh` and `GET /health`. On every other route the guard checks the access token
  (`Authorization: Bearer <token>`, scheme in any case), then reads the session by its id: it must not be revoked nor expired, it must
  belong to the user of the token, and the account must be active (not banned, not suspended until a later date).
  Otherwise: 401 with the code `UNAUTHENTICATED`. A revoked session is therefore refused at the next request. The
  controllers read the caller in `request.user`: `{ id, roles, sessionId }`.
- **Tokens.** The access token is a JWT signed with `JWT_SECRET` (HS256 only, at least 32 characters, see
  `apps/api/.env.example`), valid 15 minutes, with the claims `sub` (user id), `roles` and `sid` (session id), issuer `lootopia-api` and audience `lootopia-pwa`
  (another JWT signed with the same secret is refused). The
  refresh token is 32 random bytes, valid 30 days, set in the cookie `refresh_token` as `<session id>.<secret>` (`HttpOnly`,
  `SameSite=Strict`, `Path=/api/v1/auth`, and `Secure` unless `NODE_ENV` is `development` or `test`, so that a phone
  can use the development server over plain http on a LAN address; unset or any other value keeps it `Secure`); the database keeps only its SHA-256 hash (`session.jeton_hash`). The PWA
  keeps the access token in memory only. Closing a session (logout) comes with ticket P001-013;
  expired and revoked sessions (with their User-Agent) are purged 7 days later by the scheduled purge of P001-062
  (cahier § 8.7).
- **Passwords.** Hashed with Argon2id (`@node-rs/argon2`: 19 MiB, 2 passes, 1 thread). Policy (RG-01): 12 characters at
  least (code points), an uppercase letter, a digit and a special character (any character that is not a letter or a
  digit), 128 at most. A refused password answers 400 `VALIDATION_FAILED` whose message lists the missing criteria.

| Route | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /auth/register` | `email`, `nickname` (3 to 30 letters, digits, `.`, `-`, `_`, no space), `password`, `acceptTerms: true`, `confirmMinimumAge: true` | 201 | 400 `VALIDATION_FAILED` (also for any other field, such as `role`); 409 `REGISTRATION_REFUSED`; 409 `NICKNAME_TAKEN`; 503 `AUTH_BUSY` |
| `POST /auth/login` | `email`, `password` | 200 | 401 `INVALID_CREDENTIALS`; 403 `ACCOUNT_SUSPENDED` (`reason`, `suspensionEndsAt`) or `ACCOUNT_BANNED` (`reason`); 503 `AUTH_BUSY` |
| `POST /auth/refresh` | none (cookie `refresh_token`, header `Origin`) | 200 | 401 `UNAUTHENTICATED` (cookie cleared); 403 `ORIGIN_REFUSED` |

All three answer `{ accessToken, expiresIn: 900, user: { id, nickname, roles } }` and set the refresh cookie. The account is
created with the Player role only (`JOUEUR`); `cgu_acceptees_le` records when the terms and the age (RG-19) were
accepted; the login updates `derniere_connexion_le`.

- **Renewal (RG-17, cahier § 8.3, Figure 8).** `POST /auth/refresh` reads the session named by the cookie, under a
  row lock (`SELECT ... FOR NO KEY UPDATE`, one transaction), and compares the SHA-256 of the secret (in SQL, hashes are not read back) with
  `session.jeton_hash`. If it matches, the token is replaced (single use): the old hash moves to
  `jeton_hash_precedent`, then new `jeton_hash`, `date_derniere_utilisation` and `date_expiration` (30 days from now,
  like the new cookie: the expiry slides, team decision), new access token with the roles read again. If the secret is
  the one replaced by the last renewal (`jeton_hash_precedent`), the token is reused: the session is closed
  (`date_revocation`), so neither the thief nor the owner can renew it, and both log in again. Any other secret
  (never issued for that session, or older than the last renewal) answers 401 without touching the session: knowing a
  session id is not enough to close it. Two refreshes with the same token run one after the other: the second finds
  it as the previous hash and closes the session. An unknown, revoked or expired session, or an account that is not
  active (RG-13), answers 401 too. Every 401 clears the cookie. A refresh whose answer is lost (network cut after the
  server committed) leaves the replaced token in the browser: the next refresh is a reuse and closes the session
  (kept strict on purpose, team decision: no grace period).
- **CSRF.** The route reads a cookie: besides `SameSite=Strict`, it answers only when the `Origin` header equals
  `PWA_ORIGIN`; a missing or other origin gets 403 `ORIGIN_REFUSED` and the session is not touched. To open the
  development server from a phone on a LAN address, set `PWA_ORIGIN` to that address.
- **PWA.** At the first route of a page load, the PWA calls `/auth/refresh` once, so a reload keeps the user logged in
  (a visitor without session stays on the public pages). On a 401 of any other route, the API client renews once and
  sends the call again; a second 401 is not renewed (no loop) and, like a refused renewal (401, 403), clears the
  session and loads `/login`. A network error, a 5xx or a 429 keeps the session, without redirect (offline use). Concurrent renewals share one request, and the tabs of the browser take
  turns through the Web Locks API, so that two tabs never present the same token (which would close the session).
  Web Locks exist in secure contexts only (https, localhost): in development over plain http on a LAN address (a
  phone on `http://192.168.x.x:5173`), two tabs refreshing together can still close the session; log in again, or
  keep one tab open (accepted, team decision).
  A flag `lootopia.session` in `localStorage` (no secret) records that the browser holds a session: without it, a page
  load sends no refresh (a visitor never waits for, nor causes a 401). When `localStorage` is blocked, every page load
  tries the refresh. The flag holds no identifier: setting it by hand only sends one refresh, which the cookie decides. While the session is restored the PWA shows a
  « Chargement… » status; a restore that fails for lack of network or server shows a notice with « Réessayer » (and
  retries when the network returns; a login or a renewal clears it, and only a retry that brings the session back
  reloads the page). A closed session loads `/login?session=expired` (message « Votre session a
  expiré », focused) and is announced to the other tabs through a `BroadcastChannel`; a refused public call never
  redirects a visitor. No return path to the previous page yet (not in the cahier).

- **Load.** Password hashing (Argon2) runs on the shared thread pool, so at most 3 run at once: 1 for sign-ups and 2 for
  logins, each with its own queue of 100. Past a queue, the request answers 503 `AUTH_BUSY` with `Retry-After: 5`,
  without being hashed. A flood of sign-ups thus cannot make logins fail. Sign-up and login are under the global
  rate limit (see [Rate limit and security headers](#rate-limit-and-security-headers)): beyond it a client gets 429
  before any password is hashed, so one IP address cannot keep the login queue full (it may send 60 requests a minute
  by default, fewer than the 2 + 100 places). A flood spread over many addresses can still fill it for a while; the
  failed-login limit per e-mail and IP address (RG-18, P001-012, #27) is still to come and is required before any
  public opening. The PWA shows « Réessayez dans quelques secondes » for `AUTH_BUSY`.
- **Disclosure at sign-up.** An e-mail address already used answers 409 `REGISTRATION_REFUSED`, whose message does
  not say why and invites to log in. Apart from a rare race between two simultaneous sign-ups, this is its only cause,
  and a successful sign-up tells that the address was free: sign-up does reveal whether an address has an account
  (accepted for the prototype, which has no e-mail confirmation; no sign-up-specific limit is planned, the global API
  rate limit of the API hardening ticket P001-063 also applies to sign-up). The nickname is checked
  first, so a taken nickname says nothing about the address, and the password is hashed before the checks, so both
  cases take a close time (Argon2 dominates). At login, an
  unknown address, an anonymized account and a wrong password give the same 401, after the same Argon2 work (a dummy
  hash is checked when no account matches). The status of the account (suspended, banned) is only revealed after the
  right password. E-mail and nickname are compared without case.
- **Extension members.** A module can add RFC 9457 extension members to a problem with
  `extensions: { reason: '...' }` in the exception body: flat values only (text, number, boolean, null), never a standard
  member, and never on a 5xx.
