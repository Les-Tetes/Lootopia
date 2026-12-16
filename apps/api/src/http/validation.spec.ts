import { describe, expect, it } from '@jest/globals';
import { Type } from 'class-transformer';
import { IsString, ValidateNested } from 'class-validator';

import { createValidationPipe } from './validation';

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
    await expect(validationErrorOf({ nickname: 'Ana', address: { city: 'Lyon' }, role: 'ADMIN' })).resolves.toEqual({
      code: 'VALIDATION_FAILED',
      detail: 'The request contains invalid fields.',
      errors: [{ field: 'role', message: 'property role should not exist' }],
    });
  });

  it('reports a nested field with its dotted path', async () => {
    await expect(validationErrorOf({ nickname: 'Ana', address: { city: 7 } })).resolves.toMatchObject({
      errors: [{ field: 'address.city', message: 'city must be a string' }],
    });
  });
});
