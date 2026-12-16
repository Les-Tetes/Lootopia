import { describe, expect, it } from '@jest/globals';
import { Type } from 'class-transformer';
import { IsString, ValidateNested } from 'class-validator';

import { createValidationPipe, MAX_FIELD_ERRORS } from './validation';

import type { BadRequestException } from '@nestjs/common';

class AddressBody {
  @IsString()
  public city: string;
}

class ProfileBody {
  @IsString()
  public nickname: string;

  @ValidateNested()
  @Type(() => AddressBody)
  public address: AddressBody;
}

async function validationErrorOf(body: object): Promise<unknown> {
  try {
    await createValidationPipe().transform(body, { type: 'body', metatype: ProfileBody });
  } catch (error: unknown) {
    return (error as BadRequestException).getResponse();
  }
  throw new Error('The body was accepted');
}

describe('createValidationPipe', () => {
  it('accepts a body with only the declared fields', async () => {
    const body = { nickname: 'Ana', address: { city: 'Lyon' } };

    await expect(
      createValidationPipe().transform(body, { type: 'body', metatype: ProfileBody }),
    ).resolves.toEqual(body);
  });

  it('refuses an unknown field and names it', async () => {
    await expect(
      validationErrorOf({ nickname: 'Ana', address: { city: 'Lyon' }, role: 'ADMIN' }),
    ).resolves.toEqual({
      code: 'VALIDATION_FAILED',
      detail: 'The request contains invalid fields.',
      errors: [{ field: 'role', message: 'property role should not exist' }],
    });
  });

  it('reports a nested field with its dotted path', async () => {
    await expect(
      validationErrorOf({ nickname: 'Ana', address: { city: 7 } }),
    ).resolves.toMatchObject({
      errors: [{ field: 'address.city', message: 'city must be a string' }],
    });
  });

  it('lists at most MAX_FIELD_ERRORS errors for a body full of unknown fields', async () => {
    const unknownFields = Object.fromEntries(
      Array.from({ length: 500 }, (_, index) => [`extra${String(index)}`, 1]),
    );

    const response = (await validationErrorOf({
      nickname: 'Ana',
      address: { city: 'Lyon' },
      ...unknownFields,
    })) as {
      errors: unknown[];
    };

    expect(response.errors).toHaveLength(MAX_FIELD_ERRORS);
  });

  it('gives one message per field', async () => {
    const response = (await validationErrorOf({ nickname: 7, address: { city: 'Lyon' } })) as {
      errors: { field: string }[];
    };

    expect(response.errors.filter(({ field }) => field === 'nickname')).toHaveLength(1);
  });
});
