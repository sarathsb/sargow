import { Body, Controller, Delete, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { AccountDeletionService } from './account-deletion.service';

export class DeletionRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(128)
  password?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6)
  code?: string;
}

export class PublicDeletionCodeDto {
  @IsEmail()
  email!: string;
}

export class PublicDeletionDto extends PublicDeletionCodeDto {
  @IsString()
  @MaxLength(6)
  code!: string;
}

type AuthUser = { id: string };

@ApiTags('privacy')
@ApiBearerAuth()
@Controller('users/me/deletion')
export class AccountDeletionController {
  constructor(private readonly deletion: AccountDeletionService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('code')
  code(@CurrentUser() user: AuthUser) {
    return this.deletion.sendCode(user.id);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  request(@CurrentUser() user: AuthUser, @Body() dto: DeletionRequestDto) {
    return this.deletion.request(user.id, dto);
  }

  @Delete()
  cancel(@CurrentUser() user: AuthUser) {
    return this.deletion.cancel(user.id);
  }
}

/** For the page on sargow.in: Play Store requires deletion without the app. */
@ApiTags('privacy')
@Controller('public/account-deletion')
export class PublicAccountDeletionController {
  constructor(private readonly deletion: AccountDeletionService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('code')
  code(@Body() dto: PublicDeletionCodeDto) {
    return this.deletion.publicCode(dto.email);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  request(@Body() dto: PublicDeletionDto) {
    return this.deletion.publicRequest(dto.email, dto.code);
  }
}
