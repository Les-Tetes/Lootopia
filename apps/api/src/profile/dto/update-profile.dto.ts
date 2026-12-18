import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';

import { MAX_NICKNAME_LENGTH, MIN_NICKNAME_LENGTH } from '../../auth/dto/register.dto';

import { isPresent } from './is-present';

function trim({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

/*
PATCH /me (CU6.1). Allow list: the nickname only. The validation pipe refuses (400) any other field,
role, account status, crown balance or e-mail address included: the e-mail changes through
POST /me/email (P001-018), the avatar through PUT /me/avatar, the consents through PUT /me/consents.
*/
export class UpdateProfileDto {
  @ApiPropertyOptional({
    example: 'Explorer_42',
    minLength: MIN_NICKNAME_LENGTH,
    maxLength: MAX_NICKNAME_LENGTH,
    description:
      'Letters, digits, dots, hyphens and underscores, no space. Unique, whatever the case.',
  })
  @ValidateIf(isPresent)
  @Transform(trim)
  @IsString()
  @MinLength(MIN_NICKNAME_LENGTH)
  @MaxLength(MAX_NICKNAME_LENGTH)
  @Matches(/^[\p{L}\p{N}._-]+$/u, {
    message: 'nickname may only contain letters, digits, dots, hyphens and underscores',
  })
  public nickname?: string;
}
