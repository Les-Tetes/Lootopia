import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

import { MAX_PASSWORD_LENGTH } from '../password-policy';

import { MAX_EMAIL_LENGTH } from './register.dto';

// POST /auth/login (CU1.2). The e-mail is not checked for its format: any typed value gets the same
// "invalid credentials" answer as a wrong password.
export class LoginDto {
  @ApiProperty({ example: 'player@example.com', maxLength: MAX_EMAIL_LENGTH })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_EMAIL_LENGTH)
  public email: string;

  @ApiProperty({ format: 'password', maxLength: MAX_PASSWORD_LENGTH })
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_PASSWORD_LENGTH)
  public password: string;
}
