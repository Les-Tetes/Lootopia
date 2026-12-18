import { Body, Controller, Get, Patch, Put, Req, UploadedFile, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { UploadImage } from '../files/upload-image.decorator';
import { UserWriteLimitGuard } from '../http/user-write-limit.guard';

import { ProfileDto } from './dto/profile.dto';
import { UpdateConsentsDto } from './dto/update-consents.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { PROFILE_WRITE_LIMITS } from './profile-write-limits';
import { ProfileService } from './profile.service';

import type { AuthenticatedUser } from '../auth/auth.guard';
import type { UploadedImage } from '../files/image';
import type { Profile } from './profile.repository';

interface CallerRequest {
  user: AuthenticatedUser;
}

// The profile of the caller only: no route takes a user id (CU6.1).
@ApiTags('me')
@ApiUnauthorizedResponse({ description: 'UNAUTHENTICATED: no valid session.' })
@ApiTooManyRequestsResponse({
  description: 'TOO_MANY_REQUESTS: too many changes of this kind by the user, with Retry-After.',
})
@Controller('me')
export class ProfileController {
  public constructor(private readonly profiles: ProfileService) {}

  @Get()
  @ApiOperation({ summary: 'Read one’s own profile and preferences (CU6.1).' })
  @ApiOkResponse({ type: ProfileDto })
  public async read(@Req() request: CallerRequest): Promise<Profile> {
    return await this.profiles.getProfile(request.user.id);
  }

  @Patch()
  @UseGuards(UserWriteLimitGuard(PROFILE_WRITE_LIMITS.nickname))
  @ApiOperation({ summary: 'Change one’s nickname (CU6.1).' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({
    description:
      'VALIDATION_FAILED: invalid nickname, or a field other than `nickname` (role, status, crown balance, e-mail...).',
  })
  @ApiConflictResponse({ description: 'NICKNAME_TAKEN, whatever the case.' })
  public async update(
    @Req() request: CallerRequest,
    @Body() body: UpdateProfileDto,
  ): Promise<Profile> {
    return await this.profiles.updateProfile(request.user.id, body);
  }

  @Put('avatar')
  @UseGuards(UserWriteLimitGuard(PROFILE_WRITE_LIMITS.avatar))
  @UploadImage({ fields: 0 })
  @ApiOperation({ summary: 'Replace one’s avatar: JPEG, PNG or WebP, 5 MB at most (CU6.1).' })
  @ApiOkResponse({ type: ProfileDto })
  public async replaceAvatar(
    @Req() request: CallerRequest,
    @UploadedFile() file: UploadedImage | undefined,
  ): Promise<Profile> {
    return await this.profiles.replaceAvatar(request.user.id, file);
  }

  @Put('consents')
  @UseGuards(UserWriteLimitGuard(PROFILE_WRITE_LIMITS.consents))
  @ApiOperation({
    summary: 'Save one’s geolocation and notification e-mail choices (CU6.1, RG-05, RG-26).',
    description:
      'Each change adds a dated row to the consent history; an unchanged value adds nothing.',
  })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({ description: 'VALIDATION_FAILED: not a boolean, or an unknown field.' })
  public async updateConsents(
    @Req() request: CallerRequest,
    @Body() body: UpdateConsentsDto,
  ): Promise<Profile> {
    return await this.profiles.updateConsents(request.user.id, body);
  }
}
