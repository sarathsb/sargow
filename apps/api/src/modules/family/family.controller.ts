import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import { ConsentDto } from './dto';
import { FamilyService } from './family.service';

type AuthUser = { id: string };

@ApiTags('family')
@ApiBearerAuth()
@Controller('family')
export class FamilyController {
  constructor(private readonly family: FamilyService) {}

  @Post('invites')
  createInvite(@CurrentUser() user: AuthUser) {
    return this.family.createInvite(user.id);
  }

  @Get('invites')
  listInvites(@CurrentUser() user: AuthUser) {
    return this.family.listInvites(user.id);
  }

  @Delete('invites/:id')
  deleteInvite(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.family.deleteInvite(user.id, id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('invites/:code/preview')
  preview(@Param('code') code: string) {
    return this.family.previewInvite(code.trim().toUpperCase());
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('invites/:code/accept')
  accept(
    @CurrentUser() user: AuthUser,
    @Param('code') code: string,
    @Body() dto: ConsentDto,
  ) {
    return this.family.acceptInvite(
      user.id,
      code.trim().toUpperCase(),
      dto.consentVersion,
    );
  }

  @Get('links')
  listLinks(@CurrentUser() user: AuthUser) {
    return this.family.listLinks(user.id);
  }

  @Delete('links/:id')
  revoke(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.family.revokeLink(user.id, id);
  }

  @Post('links/:id/confirm')
  confirm(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ConsentDto,
  ) {
    return this.family.confirmLink(user.id, id, dto.consentVersion);
  }
}
