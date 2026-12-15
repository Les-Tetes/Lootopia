import { z } from 'zod';

/**
Field error sent by the API in the `errors` list of a validation problem (cahier § 8.6).
*/
export interface ApiFieldError {
  field: string;
  message: string;
}

/**
RFC 9457 Problem Details, plus the application `code` and the `errors` list (cahier § 8.6).
Every member is optional: the client must not fail on a partial body.
*/
const fieldErrorSchema = z.object({ field: z.string(), message: z.string() });

export const problemDetailsSchema = z.object({
  type: z.string().optional(),
  title: z.string().optional(),
  status: z.number().optional(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  code: z.string().optional(),
  errors: z.array(fieldErrorSchema).optional(),
});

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
