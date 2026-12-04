import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequireReauth } from '../../common/guards/reauth.guard';
import { AdminSecurityService } from './admin-security.service';
import { toCsvLine } from '../../common/csv';
import { type Actor, AdminUsersService } from './admin-users.service';
import {
  BulkAdminUsersDto,
  CreateUserNoteDto,
  ListAdminUsersQueryDto,
  PatchAdminUserStatusDto,
  PutAdminUserRolesDto,
  UserAttemptsQueryDto,
} from './dto/admin-users.dto';

function actorOf(user: { id: string }, req: Request): Actor {
  return {
    id: user.id,
    ip: req.ip,
    userAgent: req.get('user-agent')?.slice(0, 300),
  };
}

@ApiTags('admin-users')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly adminUsers: AdminUsersService,
    private readonly security: AdminSecurityService,
  ) {}

  @RequirePermissions('user.read')
  @Get()
  list(@Query() query: ListAdminUsersQueryDto) {
    return this.adminUsers.list(query);
  }

  /** Streams every matching user as CSV (same filters as the list). */
  @RequirePermissions('user.read', 'user.export')
  @RequireReauth()
  @Get('export')
  async export(
    @Query() query: ListAdminUsersQueryDto,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const rows = this.adminUsers.exportRows(query);
    // Fetch the first page before sending headers, so bad filters still get a JSON error.
    const first = await rows.next();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="users-${stamp}.csv"`,
    );
    // The admin runs on another origin; let it read the file name.
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.write('﻿');
    res.write(
      toCsvLine([
        'ID',
        'Name',
        'Email',
        'Phone',
        'Status',
        'Plan',
        'Plan ends',
        'Language',
        'Roles',
        'Joined',
        'Last login',
      ]),
    );
    let count = 0;
    const writeRow = (u: Awaited<ReturnType<typeof rows.next>>['value']) => {
      if (!u) return;
      res.write(
        toCsvLine([
          u.id,
          u.displayName,
          u.email,
          u.phone,
          u.status,
          u.planName ?? 'Free',
          u.planEndsAt?.toISOString() ?? '',
          u.locale,
          u.roles.map((r) => r.code).join(' '),
          u.createdAt.toISOString(),
          u.lastLoginAt?.toISOString() ?? '',
        ]),
      );
      count += 1;
    };
    try {
      if (!first.done) writeRow(first.value);
      for await (const u of rows) writeRow(u);
    } catch (err) {
      // Headers are already sent: cut the download so it can't pass as complete.
      res.destroy(err instanceof Error ? err : new Error('Export failed'));
      return;
    }
    res.end();
    await this.adminUsers.logExport(actorOf(user, req), query, count);
  }

  @RequirePermissions('user.read')
  @Get('filters')
  filters() {
    return this.adminUsers.filterOptions();
  }

  @RequirePermissions('user.suspend')
  @Post('bulk')
  bulk(
    @Body() dto: BulkAdminUsersDto,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.adminUsers.bulk(dto, actorOf(user, req));
  }

  @RequirePermissions('user.read')
  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.getById(id);
  }

  @RequirePermissions('user.read', 'subscription.read')
  @Get(':id/subscriptions')
  subscriptions(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.subscriptions(id);
  }

  @RequirePermissions('user.read', 'subscription.read')
  @Get(':id/payments')
  payments(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.payments(id);
  }

  @RequirePermissions('user.read')
  @Get(':id/progress')
  progress(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.progress(id);
  }

  @RequirePermissions('user.read')
  @Get(':id/attempts')
  attempts(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: UserAttemptsQueryDto,
  ) {
    return this.adminUsers.attempts(id, q);
  }

  @RequirePermissions('user.read')
  @Get(':id/devices')
  devices(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.devices(id);
  }

  @RequirePermissions('user.read', 'audit.read')
  @Get(':id/audit')
  audit(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.userAudit(id);
  }

  @RequirePermissions('user.read')
  @Get(':id/notes')
  notes(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminUsers.notes(id);
  }

  @RequirePermissions('user.read')
  @Post(':id/notes')
  addNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateUserNoteDto,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.adminUsers.addNote(id, dto.body, actorOf(user, req));
  }

  @RequirePermissions('user.read')
  @Delete(':id/notes/:noteId')
  deleteNote(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('noteId', ParseUUIDPipe) noteId: string,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.adminUsers.deleteNote(id, noteId, actorOf(user, req));
  }

  @RequirePermissions('user.suspend')
  @Patch(':id/status')
  patchStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PatchAdminUserStatusDto,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.adminUsers.patchStatus(id, dto, actorOf(user, req));
  }

  @RequirePermissions('user.suspend')
  @Post(':id/sessions/revoke')
  revokeSessions(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.adminUsers.revokeSessions(id, actorOf(user, req));
  }

  @RequirePermissions('user.roles')
  @RequireReauth()
  @Put(':id/roles')
  async setRoles(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PutAdminUserRolesDto,
    @CurrentUser()
    user: { id: string; roles?: string[]; permissions?: string[] },
    @Req() req: Request,
  ) {
    await this.security.assertMayAssign(user, id, dto.roleCodes);
    return this.adminUsers.setRoles(id, dto, actorOf(user, req));
  }
}
