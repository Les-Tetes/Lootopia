import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

// PUT /me/consents (CU6.1, RG-05, RG-26): the choices to save; an absent one is left as it is.
export class UpdateConsentsDto {
  @ApiPropertyOptional({
    description:
      'Use of the position during a hunt (RG-05). Withdrawn: Position steps cannot be validated.',
  })
  @IsOptional()
  @IsBoolean()
  public geolocation?: boolean;

  @ApiPropertyOptional({ description: 'Optional notification e-mails (RG-26).' })
  @IsOptional()
  @IsBoolean()
  public notificationsEmail?: boolean;
}
