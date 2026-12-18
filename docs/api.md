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
  The file is served when one policy grants it. The policy classes are passed to `FilesModule.forRoot(directory,
  policies)` in `app.module.ts`: they are providers, so they get their dependencies (`DatabaseService`) by injection.
  A file that no policy grants answers 404. Avatars (`AvatarFilePolicy`) are visible to every signed-in user, since
  they are shown to the other players (leaderboard). `FileStorageService.remove(id)` deletes a file that nothing uses
  any more (a replaced avatar); a failure is logged by the id, not thrown. Like every protected route, it first needs a session (see Authentification); the policies find the
  caller in `request.user`. An `<img src>` cannot send the `Authorization` header: the PWA shows these images with the
  `ProtectedImage` component (`apps/web/src/components/ProtectedImage.tsx`), which fetches the file with the access
  token (`api.requestBlob`) and displays it from an object URL, released when the image leaves the page.

## Profil

The profile of the caller (CU6.1). The code lives in `apps/api/src/profile/`. No route takes a user id: the user
always comes from the session, so a user reads and changes their own profile only.

- `GET /me` answers `{ id, email, nickname, avatarFileId, crownBalance, createdAt, consents }`, where `consents`
  holds `geolocation` and `notificationsEmail`, each `{ granted, changedAt }` (`changedAt` null and `granted` false
  when the user never chose: opt-in, RG-05). Every change route answers the same body.
- `PATCH /me` accepts `nickname` only (3 to 30 letters, digits, dots, hyphens, underscores). Any other field (role,
  status, crown balance, e-mail...) is refused with 400 `VALIDATION_FAILED` and nothing is saved. A nickname used by
  another account, whatever the case, answers 409 `NICKNAME_TAKEN` with an `errors` entry on `nickname`. Against
  look-alike nicknames, the nickname is stored in its NFKC form (fullwidth `Ａｄｍｉｎ` or bold `𝐀𝐝𝐦𝐢𝐧` become
  `Admin`, so they collide with `Admin`) and may not mix Latin, Greek and Cyrillic letters (400 on `nickname`).
- `PUT /me/avatar` takes the image in the field `file` (see Fichiers) and no other field (400 `VALIDATION_FAILED`).
  `utilisateur.avatar_url` holds the URL of the
  file in the API (`/api/v1/files/<id>`); the previous avatar file is removed. Only the re-encoded square, 256 px (or the shorter
  side of a smaller image), is stored (no metadata, original not kept). Any code that clears or replaces `utilisateur.avatar_url` (anonymisation,
  CU1.6 and RG-20; reset by a moderator, CU8.9) must also call `FileStorageService.remove(fileIdOf(url))`: the photo
  must not outlive the erasure. A file whose removal failed (logged by its id) or that the server left behind when it
  stopped between the save and the removal is attached to nothing: the nightly purge of P001-062 must also delete
  the files that no row points to.
- `PUT /me/consents` takes `geolocation` and `notificationsEmail` (booleans, both optional). Each value that changes
  adds one row to `consentement`, dated by the database (`clock_timestamp()`); an unchanged value adds nothing. The
  saves of one user are ordered by a lock on the account row, so the last row of a type is the current choice. The
  validation of Position steps (CU3.1) will have to read it: a withdrawn consent blocks them. A row is the proof of
  consent (type, value, date; kept for the life of the account, cahier § 8.7) and goes into the export of P001-061.
  The PWA does not save the consents with the profile form: each switch sends its own choice as soon as the user
  changes it (one consent per request, one request at a time) and then shows the choice as returned, so a stale
  form can never send a consent back.
- Besides the global limit per IP address, each user has a limit per hour on each kind of write (`PATCH /me` 10,
  `PUT /me/avatar` 10, `PUT /me/consents` 30, `profile-write-limits.ts`): beyond it, 429 `TOO_MANY_REQUESTS` with
  `Retry-After`. One account can then neither keep the image decode queue busy nor fill its consent history.

## Authentification

Sign-up (CU1.1), login (CU1.2) and revocable sessions (RG-17, cahier § 8.3). The code lives in `apps/api/src/auth/`.

- **Deny by default.** A global guard (`AuthGuard`) protects every route. A public route says so with `@Public()`:
  `POST /auth/register`, `POST /auth/login` and `GET /health`. On every other route the guard checks the access token
  (`Authorization: Bearer <token>`, scheme in any case), then reads the session by its id: it must not be revoked nor expired, it must
  belong to the user of the token, and the account must be active (not banned, not suspended until a later date).
  Otherwise: 401 with the code `UNAUTHENTICATED`. A revoked session is therefore refused at the next request. The
  controllers read the caller in `request.user`: `{ id, roles, sessionId }`.
- **Tokens.** The access token is a JWT signed with `JWT_SECRET` (HS256 only, at least 32 characters, see
  `apps/api/.env.example`), valid 15 minutes, with the claims `sub` (user id), `roles` and `sid` (session id), issuer `lootopia-api` and audience `lootopia-pwa`
  (another JWT signed with the same secret is refused). The
  refresh token is 32 random bytes, valid 30 days, set in the cookie `refresh_token` (`HttpOnly`,
  `SameSite=Strict`, `Path=/api/v1/auth`, and `Secure` unless `NODE_ENV` is `development` or `test`, so that a phone
  can use the development server over plain http on a LAN address; unset or any other value keeps it `Secure`); the database keeps only its SHA-256 hash (`session.jeton_hash`). The PWA
  keeps the access token in memory only. Renewing and closing a session come with tickets P001-011 and P001-013;
  expired and revoked sessions (with their User-Agent) are purged 7 days later by the scheduled purge of P001-062
  (cahier § 8.7).
- **Passwords.** Hashed with Argon2id (`@node-rs/argon2`: 19 MiB, 2 passes, 1 thread). Policy (RG-01): 12 characters at
  least (code points), an uppercase letter, a digit and a special character (any character that is not a letter or a
  digit), 128 at most. A refused password answers 400 `VALIDATION_FAILED` whose message lists the missing criteria.

| Route | Body | Success | Errors |
| --- | --- | --- | --- |
| `POST /auth/register` | `email`, `nickname` (3 to 30 letters, digits, `.`, `-`, `_`, no space), `password`, `acceptTerms: true`, `confirmMinimumAge: true` | 201 | 400 `VALIDATION_FAILED` (also for any other field, such as `role`); 409 `REGISTRATION_REFUSED`; 409 `NICKNAME_TAKEN`; 503 `AUTH_BUSY` |
| `POST /auth/login` | `email`, `password` | 200 | 401 `INVALID_CREDENTIALS`; 403 `ACCOUNT_SUSPENDED` (`reason`, `suspensionEndsAt`) or `ACCOUNT_BANNED` (`reason`); 503 `AUTH_BUSY` |

Both answer `{ accessToken, expiresIn: 900, user: { id, nickname, roles } }` and set the refresh cookie. The account is
created with the Player role only (`JOUEUR`); `cgu_acceptees_le` records when the terms and the age (RG-19) were
accepted; the login updates `derniere_connexion_le`.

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
