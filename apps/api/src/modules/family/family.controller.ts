import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import type { ClientInfo } from '../auth/auth.service';
import { ConsentDto, CreateManagedChildDto, PinDto, SetPinDto } from './dto';
import { FamilyService } from './family.service';
import { ManagedChildrenService } from './managed-children.service';

type AuthUser = { id: string; sessionId?: string };

const clientOf = (req: Request): ClientInfo => ({
  userAgent: req.get('user-agent'),
  ip: req.ip,
  clientType: req.get('x-client') === 'mobile' ? 'mobile' : 'web',
});

@ApiTags('family')
@ApiBearerAuth()
@Controller('family')
export class FamilyController {
  constructor(
    private readonly family: FamilyService,
    private readonly managed: ManagedChildrenService,
  ) {}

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

  // Managed child profiles (FR-AUTH-06)

  @Get('managed-children')
  listManaged(@CurrentUser() user: AuthUser) {
    return this.managed.list(user.id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('managed-children')
  createManaged(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateManagedChildDto,
  ) {
    return this.managed.create(user.id, dto);
  }

  @Delete('managed-children/:id')
  removeManaged(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.managed.remove(user.id, id);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('managed-children/:id/switch')
  enterManaged(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: Request,
  ) {
    return this.managed.enter(user.id, user.sessionId ?? '', id, clientOf(req));
  }

  /** Called with the child's session: the parent PIN returns the parent. */
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('managed/leave')
  leaveManaged(
    @CurrentUser() user: AuthUser,
    @Body() dto: PinDto,
    @Req() req: Request,
  ) {
    return this.managed.leave(user.id, dto.pin, clientOf(req));
  }

  @Get('pin')
  pinStatus(@CurrentUser() user: AuthUser) {
    return this.managed.pinStatus(user.id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Put('pin')
  setPin(@CurrentUser() user: AuthUser, @Body() dto: SetPinDto) {
    return this.managed.setPin(user.id, dto.pin, {
      currentPin: dto.currentPin,
      password: dto.password,
    });
  }
}
