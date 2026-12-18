import { ApiProperty } from '@nestjs/swagger';

export class SessionUserDto {
  @ApiProperty({ format: 'uuid' })
  public id: string;

  @ApiProperty({ example: 'Explorer_42' })
  public nickname: string;

  @ApiProperty({
    example: 0,
    description: 'Role, hierarchical: 0 player, 1 organizer, 2 administrator.',
    enum: [0, 1, 2],
  })
  public role: number;
}

// Body of a successful sign-up or login. The refresh token is not in the body: it is set in the
// httpOnly cookie `refresh_token` (path /api/v1/auth, 30 days).
export class AuthResponseDto {
  @ApiProperty({
    description: 'JWT to send in the Authorization header (Bearer), kept in memory only.',
  })
  public accessToken: string;

  @ApiProperty({ example: 900, description: 'Lifetime of the access token, in seconds.' })
  public expiresIn: number;

  @ApiProperty({ type: SessionUserDto })
  public user: SessionUserDto;
}
