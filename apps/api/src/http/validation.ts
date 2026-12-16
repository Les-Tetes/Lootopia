// Input validation by allow list (cahier § 8.6): DTOs declare their fields with class-validator,
// any unknown field is refused, and the errors list the fields in question.
import { BadRequestException, ValidationPipe } from '@nestjs/common';

import type { FieldError } from './problem-details.filter';
import type { ValidationError } from '@nestjs/common';

export const VALIDATION_FAILED = 'VALIDATION_FAILED';
// A body full of unknown keys must not give a response as big as the request.
export const MAX_FIELD_ERRORS = 20;

// Nested DTOs give a dotted path, for example `address.city`.
export function toFieldErrors(errors: ValidationError[], parentPath = ''): FieldError[] {
  return errors.flatMap((error) => {
    const field = parentPath === '' ? error.property : `${parentPath}.${error.property}`;
    const own = Object.values(error.constraints ?? {}).map((message) => ({ field, message }));
    return [...own, ...toFieldErrors(error.children ?? [], field)];
  });
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    // One message per field, and no copy of the DTO or of the submitted values in each error.
    stopAtFirstError: true,
    validationError: { target: false, value: false },
    exceptionFactory: (errors) =>
      new BadRequestException({
        code: VALIDATION_FAILED,
        detail: 'The request contains invalid fields.',
        errors: toFieldErrors(errors).slice(0, MAX_FIELD_ERRORS),
      }),
  });
}
