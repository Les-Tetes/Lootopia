import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Equals, IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

import { IsCompliantPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../password-policy';

export const MIN_NICKNAME_LENGTH = 3;
export const MAX_NICKNAME_LENGTH = 30;
// RFC 5321 limit, also the size of the column.
export const MAX_EMAIL_LENGTH = 254;

function trim({ value }: { value: unknown }): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

// POST /auth/register (CU1.1). No `role` field: the account always gets the Player role, and the
// validation pipe refuses any field that is not declared here.
export class RegisterDto {
  @ApiProperty({ example: 'player@example.com', maxLength: MAX_EMAIL_LENGTH })
  @Transform(trim)
  @IsEmail({}, { message: 'email must be a valid e-mail address' })
  @MaxLength(MAX_EMAIL_LENGTH)
  public email: string;

  @ApiProperty({
    example: 'Explorer_42',
    minLength: MIN_NICKNAME_LENGTH,
    maxLength: MAX_NICKNAME_LENGTH,
    description: 'Letters, digits, spaces, dots, hyphens and underscores.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(MIN_NICKNAME_LENGTH)
  @MaxLength(MAX_NICKNAME_LENGTH)
  @Matches(/^[\p{L}\p{N} ._-]+$/u, {
    message: 'nickname may only contain letters, digits, spaces, dots, hyphens and underscores',
  })
  public nickname: string;

  @ApiProperty({
    format: 'password',
    minLength: MIN_PASSWORD_LENGTH,
    maxLength: MAX_PASSWORD_LENGTH,
    description: 'RG-01: an uppercase letter, a digit and a special character at least.',
  })
  @IsString()
  @MaxLength(MAX_PASSWORD_LENGTH)
  @IsCompliantPassword()
  public password: string;

  @ApiProperty({ description: 'The terms of use (CGU) are accepted: must be true.' })
  @Equals(true, { message: 'acceptTerms must be true: the terms of use must be accepted' })
  public acceptTerms: boolean;

  @ApiProperty({ description: 'The user declares being 15 or older (RG-19): must be true.' })
  @Equals(true, {
    message: 'confirmMinimumAge must be true: the account is for people aged 15 or more',
  })
  public confirmMinimumAge: boolean;
}
