import { ApiProperty } from '@nestjs/swagger';

export class ConsentDto {
  @ApiProperty()
  public granted: boolean;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Date of the last change; null when the user never chose (not granted).',
  })
  public changedAt: Date | null;
}

export class ConsentsDto {
  @ApiProperty({ type: ConsentDto, description: 'Position during a hunt (RG-05).' })
  public geolocation: ConsentDto;

  @ApiProperty({ type: ConsentDto, description: 'Optional notification e-mails (RG-26).' })
  public notificationsEmail: ConsentDto;
}

// The profile of the caller (GET /me and the answer of every change).
export class ProfileDto {
  @ApiProperty({ format: 'uuid' })
  public id: string;

  @ApiProperty({
    example: 'player@example.com',
    description: 'Read only here (see POST /me/email).',
  })
  public email: string;

  @ApiProperty({ example: 'Explorer_42' })
  public nickname: string;

  @ApiProperty({
    type: String,
    format: 'uuid',
    nullable: true,
    description: 'File of the avatar, served by GET /files/{id}; null without avatar.',
  })
  public avatarFileId: string | null;

  @ApiProperty({ example: 0, description: 'Crown balance, read only.' })
  public crownBalance: number;

  @ApiProperty({ format: 'date-time' })
  public createdAt: Date;

  @ApiProperty({ type: ConsentsDto })
  public consents: ConsentsDto;
}
