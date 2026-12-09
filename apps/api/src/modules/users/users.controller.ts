import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsInt,
  MaxLength,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  IsIn,
} from 'class-validator';
import { NotificationKind } from '@prisma/client';
import { KERALA_DISTRICTS } from '../leaderboards/districts';
import { MUTABLE_PUSH_KINDS } from '../notifications/push-preferences';
import { AVATAR_IDS } from './avatars';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { UsersService } from './users.service';

class UpdateProfileDto {
  @IsOptional()
  @IsString()
  displayName?: string;

  @IsOptional()
  @IsString()
  locale?: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

class UpdatePreferencesDto {
  /** Joins the district leaderboard; null leaves it. */
  @IsOptional()
  @IsIn(KERALA_DISTRICTS)
  district?: string | null;

  /** Preset avatar id (see avatars.ts); null clears it. */
  @IsOptional()
  @IsIn(AVATAR_IDS)
  avatar?: string | null;

  /** Notification kinds not wanted as phone pushes (FR-NTF-01). */
  @IsOptional()
  @IsArray()
  @IsIn(MUTABLE_PUSH_KINDS, { each: true })
  mutedPushKinds?: NotificationKind[];

  /** Stop the Sunday report email (the in-app card stays). */
  @IsOptional()
  @IsBoolean()
  weeklyEmailOptOut?: boolean;

  /** Personal quiet hours, IST; both null turns them off. */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  quietFromHour?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(23)
  quietUntilHour?: number | null;

  /** Shown on leaderboards for under-18s; empty clears it. */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  leaderboardNickname?: string | null;

  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  preferredExamIds?: string[];

  @IsOptional()
  @IsString()
  preparationLevel?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(480)
  dailyStudyTargetMin?: number;

  @IsOptional()
  @IsObject()
  studyGoals?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  onboardingCompleted?: boolean;

  @IsOptional()
  @IsBoolean()
  preferMalayalam?: boolean;

  @IsOptional()
  @IsBoolean()
  streakReminders?: boolean;

  @IsOptional()
  @IsBoolean()
  parentShareEnabled?: boolean;

  @IsOptional()
  @IsString()
  instituteBatchHint?: string;

  /** For DPDP child protections; unknown is treated as under 18. */
  @IsOptional()
  @IsInt()
  @Min(1900)
  @Max(new Date().getFullYear())
  birthYear?: number;
}

class CreateBookmarkDto {
  @IsString()
  entityType!: string;

  @IsUUID()
  entityId!: string;

  @IsOptional()
  @IsObject()
  title?: Record<string, string>;

  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
  async me(
    @CurrentUser()
    user: {
      id: string;
      roles?: string[];
      permissions?: string[];
    },
  ) {
    const profile = await this.users.me(user.id);
    // The admin console hides what the user can't do; the API still enforces it.
    return profile
      ? {
          ...profile,
          access: {
            roles: user.roles ?? [],
            permissions: user.permissions ?? [],
          },
        }
      : profile;
  }

  @Patch('me')
  updateMe(@CurrentUser() user: { id: string }, @Body() dto: UpdateProfileDto) {
    return this.users.updateProfile(user.id, dto);
  }

  @Get('me/preferences')
  preferences(@CurrentUser() user: { id: string }) {
    return this.users.getOrCreatePreferences(user.id);
  }

  @Patch('me/preferences')
  updatePreferences(
    @CurrentUser() user: { id: string },
    @Body() dto: UpdatePreferencesDto,
  ) {
    return this.users.updatePreferences(user.id, dto);
  }

  @Get('me/bookmarks')
  bookmarks(@CurrentUser() user: { id: string }) {
    return this.users.listBookmarks(user.id);
  }

  @Post('me/bookmarks')
  createBookmark(
    @CurrentUser() user: { id: string },
    @Body() dto: CreateBookmarkDto,
  ) {
    return this.users.createBookmark(user.id, dto);
  }

  @Delete('me/bookmarks/:id')
  deleteBookmark(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.users.deleteBookmark(user.id, id);
  }
}
