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
  the server logs and are never sent to the client.

## Validation

Inputs (body, query, parameters) are declared in DTO classes with class-validator. The validation
works by allow list: a field that the DTO does not declare is refused with a 400. The answer gives one message per
field and lists at most 20 fields, so that a body full of unknown fields does not get a response as big as the request.

## Pagination

Lists accept `page` (1 to 1,000,000, default 1) and `limit` (1 to 100, default 20) and answer:

```json
{ "data": [], "meta": { "page": 1, "limit": 20, "total": 0 } }
```

A `limit` above 100 (or a `page` beyond 1,000,000) answers 400. In a controller, take `@Query() query: PaginationQuery`
and answer `findPage(query, fetchRows, countRows)` (`apps/api/src/http/pagination.ts`): it runs the page query
(`fetchRows` gets `{ skip, take }` for Prisma) and the count at the same time, and builds the answer.
Sort the page query on an indexed column. A deep page makes PostgreSQL skip every earlier row: keyset pagination is
the later option if a list needs it.

## OpenAPI and Swagger

The OpenAPI 3 description is generated from the controllers and the DTOs by `@nestjs/swagger`.

- The Swagger interface is served on `/api/docs` only when `NODE_ENV` is `development` or `test` (case and spaces
  ignored). With any other value, or when `NODE_ENV` is unset, it is not served (fail closed).
- `npm run build` writes the description to `apps/api/dist/openapi.json`.
