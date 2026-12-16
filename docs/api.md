# API conventions

How every route of the Lootopia API behaves (cahier des charges § 8.6). The code lives in
`apps/api/src/configure-app.ts` and `apps/api/src/http/`.

## Prefix

Every route is served under `/api/v1`, for example `GET /api/v1/hunts`. The health route stays
outside the version prefix for the supervision: `GET /health`.

## Errors

Every error is answered as *Problem Details* (RFC 9457) with the type `application/problem+json`:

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
  carry personal data; it is also removed from the `detail` of an unknown route).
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

## Background jobs

A pg-boss queue runs inside the API process (cahier § 8.1, § 8.9). Its jobs are kept in PostgreSQL, in the
`pgboss` schema, which pg-boss creates and migrates at startup: no Prisma migration is needed. The code lives in
`apps/api/src/jobs/job-queue.service.ts`. The API refuses to start when the queue cannot start (database
unreachable at startup). On shutdown, running jobs get 10 seconds to finish; an interrupted job is retried.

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
  address or other personal data in clear (`maskEmail()` in `apps/api/src/mail/`, `describeError()` in
  `apps/api/src/logging/`).

## E-mails

`MailService.send(message)` (`apps/api/src/mail/`) puts the e-mail on the `mail` queue and returns at once. A worker
sends it by SMTP with Nodemailer. A failed sending is retried 5 times, 1 minute apart then doubling (about half an
hour of SMTP outage covered), then the job is left `failed`. Each SMTP call is bounded (connection and greeting
10 s, inactivity 30 s); a job still active after 10 minutes is retried. A mail job holds the whole e-mail: it is
deleted 1 day after it is sent or abandoned. With `SMTP_USER` set and `SMTP_SECURE=false`, the API requires
STARTTLS and never sends the credentials in clear. The logs show the address masked (`c***@example.org`) and the error by its class and code
only.

- **SMTP settings**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER` / `SMTP_PASSWORD`, `MAIL_FROM`
  (`apps/api/.env.example`). By default the e-mails go to the Mailpit of `compose.yaml`: read them on
  http://localhost:8025. In production only these variables change; the credentials stay in the environment file
  of the server, never in the repository.
- **Adding an e-mail**: write a function that builds the message in French, with a plain text version **and** an
  HTML version, and pass every value inserted in the HTML through `escapeHtml()` (a pseudo may contain `<`):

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
