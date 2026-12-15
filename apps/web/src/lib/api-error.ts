import { z } from 'zod';

/**
Field error sent by the API in the `errors` list of a validation problem (cahier § 8.6).
*/
export interface ApiFieldError {
  field: string;
  message: string;
}

const fieldErrorSchema = z.object({ field: z.string(), message: z.string() });

/*
RFC 9457 Problem Details, plus the application `code` and the `errors` list (cahier § 8.6).
Lenient on purpose: a malformed member is dropped (`catch`), the valid ones are kept.
The real HTTP status comes from the response, not from the body.
*/
export const problemDetailsSchema = z.object({
  title: z.string().optional().catch(undefined),
  detail: z.string().optional().catch(undefined),
  code: z.string().optional().catch(undefined),
  errors: z.array(z.unknown()).optional().catch(undefined),
});

/**
Keeps the items of the `errors` list that have the expected `{ field, message }` shape.
*/
export function toFieldErrors(items: readonly unknown[] | undefined): ApiFieldError[] {
  return (items ?? []).flatMap((item) => {
    const parsed = fieldErrorSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
Error thrown by the API client for any non-2xx response.
*/
export class ApiError extends Error {
  public readonly status: number;
  /**
  Stable application code, for example `HUNT_LOCKED`; `UNKNOWN_ERROR` when the API sent none.
  */
  public readonly code: string;
  public readonly detail: string | undefined;
  public readonly errors: readonly ApiFieldError[];

  public constructor(parameters: {
    status: number;
    code: string;
    title: string;
    detail?: string | undefined;
    errors?: readonly ApiFieldError[] | undefined;
  }) {
    super(parameters.title);
    this.name = 'ApiError';
    this.status = parameters.status;
    this.code = parameters.code;
    this.detail = parameters.detail;
    this.errors = parameters.errors ?? [];
  }
}
