import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, ValidateIf } from 'class-validator';

import { isPresent } from './is-present';

// PUT /me/consents (CU6.1, RG-05, RG-26): the choices to save; an absent one is left as it is.
export class UpdateConsentsDto {
  @ApiPropertyOptional({
    description:
      'Use of the position during a hunt (RG-05). Withdrawn: Position steps cannot be validated.',
  })
  @ValidateIf(isPresent)
  @IsBoolean()
  public geolocation?: boolean;

  @ApiPropertyOptional({ description: 'Optional notification e-mails (RG-26).' })
  @ValidateIf(isPresent)
  @IsBoolean()
  public notificationsEmail?: boolean;
}
