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
  in its body, never its `message` (which may wrap an internal error). A Prisma error is logged by its class, its
  code and its stack frames only: its message may repeat the query values.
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
(`fetchRows` gets `{ skip, take }` for Prisma) and the count at the same time, and builds the answer.
Sort the page query on an indexed column. A deep page makes PostgreSQL skip every earlier row: keyset pagination is
the later option if a list needs it. The two queries run outside a transaction, on two pool connections: under
concurrent writes `total` may differ by a few rows from the page. A list that needs an exact total passes both
queries to `prisma.$transaction([...])` instead.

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

## Background jobs

A pg-boss queue runs inside the API process (cahier § 8.1, § 8.9). Its jobs are kept in PostgreSQL, in the
`pgboss` schema, which pg-boss creates and migrates at startup: no Prisma migration is needed. It connects with
`DATABASE_URL`, so the database user of the API needs the `CREATE` privilege on the database (to create the schema
at the first start) and owns the `pgboss` schema; a user limited to reading and writing rows cannot start the API.
The code lives in `apps/api/src/jobs/job-queue.service.ts`. The API refuses to start when the queue cannot start (database
unreachable at startup). The queue has its own pool of 5 connections, on top of Prisma's (10): count them in the
`max_connections` budget of PostgreSQL. Each worker polls every 5 seconds, and takes the next job at once while jobs
wait. pg-boss deletes the finished jobs every hour. On shutdown, running jobs get 30 seconds to finish (an SMTP call
is bounded by 30 s of inactivity): the deployment must wait longer than that before killing the process (for
example `stop_grace_period: 40s` in Docker Compose); an interrupted job is retried.

- **Job on demand**: in the service of the feature, declare the queue and its worker in `onModuleInit()` (the
  queue starts on first use), then add jobs from anywhere. The options (retries, retention) are applied again at
  each start, so a change takes effect at the next deployment:

  ```ts
  public async onModuleInit(): Promise<void> {
    await this.jobQueue.addWorker<ExportRequest>('data-export', { retryLimit: 3 }, async (job) => {
      await this.buildArchive(job.data.userId);
    });
  }

  await this.jobQueue.send('data-export', { userId });
  ```

  The handler throws to have the job retried; after `retryLimit` retries the job stays `failed`. Put only
  identifiers in the job data, not personal data: by default pg-boss keeps a job 7 days in the database after it
  is completed or failed (`deleteAfterSeconds`).
- **Scheduled job (cron)**: same place, one call. The cron expression is read in Paris time, and each occurrence
  runs on one API instance only:

  ```ts
  await this.jobQueue.schedule('expired-sessions-purge', '0 3 * * *', async () => {
    await this.purgeExpiredSessions();
  });
  ```

  A queue name is unique: letters, digits, `-`, `_` or `.`. Log through the Nest `Logger`, never with an e-mail
  address or other personal data in clear: log an identifier (user id, job id); if an address must appear, mask it
  with `maskEmail()` (`c***@***.org`, in `apps/api/src/mail/`); log errors with `describeError()`
  (`apps/api/src/logging/`).

## E-mails

`MailService.send(message)` (`apps/api/src/mail/`) puts the e-mail on the `mail` queue and returns at once. A worker
sends it by SMTP with Nodemailer. A failed sending is retried 5 times, 1 minute apart then doubling (about half an
hour of SMTP outage covered), then the job is left `failed`. Each SMTP call is bounded (connection and greeting
10 s, inactivity 30 s); a job still active after 10 minutes is retried. A mail job holds the whole e-mail: it is
deleted about 1 day after it is sent or abandoned (1 day plus up to 1 hour for the maintenance). The SMTP connection
is kept open between two e-mails. With `SMTP_SECURE=false`, the API requires STARTTLS (the e-mails and the
credentials never travel in clear), except towards a server on the same machine without credentials (`localhost`,
`127.0.0.1` or `::1`, the local Mailpit): a relay without STARTTLS on another host (another container,
`host.docker.internal`) is refused and its e-mails end `failed`. The logs name the mail job by its id, never the
recipient, and the error by its class and code only; the job output keeps only that description too, never the
SMTP error (it quotes the address). The recipient must be one bare address (`camille@example.org`): a list
(`a@x.fr, b@y.fr`), a display name (`Camille <camille@example.org>`) or a line break is refused by `send()` with a
400 error, so that an e-mail with a one-time link cannot reach a second person.

The queue does not limit the number of e-mails: a route that sends one (registration, password reset) must keep its
rate limit, and, when the e-mail can be asked for someone else's address, limit the sendings per recipient (for
example one password reset e-mail per address every few minutes), so that nobody can flood a mailbox.

The job data holds the whole message, links included, for about 1 day in the `pgboss.job` table: a link carrying a
one-time token (password reset, address verification) can be read there by anyone with access to the database or
its backups while the token is still valid. Give such tokens a short lifetime.

- **SMTP settings**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER` / `SMTP_PASSWORD`, `MAIL_FROM`
  (`apps/api/.env.example`). By default the e-mails go to the Mailpit of `compose.yaml`: read them on
  http://localhost:8025. In production only these variables change; the credentials stay in the environment file
  of the server, never in the repository.
- **Adding an e-mail**: write a function that builds the message in French, with a plain text version **and** an
  HTML version, and pass every value inserted in the HTML through `escapeHtml()` (a pseudo may contain `<`). A link
  (`href`) is built by the server from `PWA_ORIGIN`, never taken from a user value: `escapeHtml()` does not stop a
  `javascript:` URL:

  ```ts
  export function passwordResetEmail(to: string, pseudo: string, link: string): MailMessage {
    return {
      to,
      subject: 'Réinitialisation de votre mot de passe',
      text: `Bonjour ${pseudo},\n\nPour choisir un nouveau mot de passe, ouvrez ce lien : ${link}\n\nL’équipe Lootopia`,
      html: htmlLayout(
        'Réinitialisation de votre mot de passe',
        `<p>Bonjour ${escapeHtml(pseudo)},</p><p><a href="${escapeHtml(link)}">Choisir un nouveau mot de passe</a></p>`,
      ),
    };
  }

  await this.mailService.send(passwordResetEmail(user.email, user.pseudo, link));
  ```

- **Tests**: `apps/api/src/mail/mail.integration.spec.ts` sends through the real queue to Mailpit (`MAILPIT_URL`,
  default http://localhost:8025) and checks the retries on an SMTP failure; it needs `docker compose up -d`.
