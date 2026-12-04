import { RequireReauth } from '../../common/guards/reauth.guard';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { toCsvLine } from '../../common/csv';
import {
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  JoinWaitlistDto,
  ListWaitlistQueryDto,
  UpdateWaitlistSignupDto,
} from './dto/waitlist.dto';
import { WaitlistActor, WaitlistService } from './waitlist.service';

const actorOf = (user: { id: string }, req: Request): WaitlistActor => ({
  id: user.id,
  ip: req.ip,
  userAgent: req.get('user-agent')?.slice(0, 300),
});

/** The sargow.in early-access form. No login, no organization (docs/website.md). */
@ApiTags('public-waitlist')
@Controller('public/waitlist')
export class PublicWaitlistController {
  constructor(private readonly waitlist: WaitlistService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  join(@Body() dto: JoinWaitlistDto) {
    return this.waitlist.join(dto);
  }
}

@ApiTags('admin-waitlist')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('admin/waitlist')
export class AdminWaitlistController {
  constructor(private readonly waitlist: WaitlistService) {}

  @RequirePermissions('waitlist.read')
  @Get()
  list(@Query() query: ListWaitlistQueryDto) {
    return this.waitlist.list(query);
  }

  @RequirePermissions('waitlist.read')
  @Get('summary')
  summary() {
    return this.waitlist.summary();
  }

  /** Streams every matching sign-up as CSV (same filters as the list). Audited. */
  @RequireReauth()
  @RequirePermissions('waitlist.read')
  @Get('export')
  async export(
    @Query() query: ListWaitlistQueryDto,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const rows = this.waitlist.exportRows(query);
    // Fetch the first batch before sending headers, so a DB error still gets a JSON response.
    const first = await rows.next();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="waitlist-${stamp}.csv"`,
    );
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.write('﻿');
    res.write(
      toCsvLine([
        'ID',
        'Name',
        'Phone',
        'Email',
        'Role',
        'Interest',
        'Language',
        'Source',
        'Medium',
        'Campaign',
        'Content',
        'Referrer',
        'Sign-ups',
        'Consent version',
        'Consent at',
        'Contacted at',
        'Joined',
      ]),
    );
    let count = 0;
    const writeRow = (r: Awaited<ReturnType<typeof rows.next>>['value']) => {
      if (!r) return;
      res.write(
        toCsvLine([
          r.id,
          r.name,
          r.phone,
          r.email,
          r.role,
          r.interest,
          r.language,
          r.utmSource,
          r.utmMedium,
          r.utmCampaign,
          r.utmContent,
          r.referrerHost,
          r.signupCount,
          r.consentVersion,
          r.consentAt.toISOString(),
          r.contactedAt?.toISOString() ?? '',
          r.createdAt.toISOString(),
        ]),
      );
      count += 1;
    };
    try {
      if (!first.done) writeRow(first.value);
      for await (const r of rows) writeRow(r);
    } catch (err) {
      // Headers are already sent: cut the download so it can't pass as complete.
      res.destroy(err instanceof Error ? err : new Error('Export failed'));
      return;
    }
    res.end();
    await this.waitlist.logExport(actorOf(user, req), query, count);
  }

  @RequirePermissions('waitlist.manage')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWaitlistSignupDto,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.waitlist.setContacted(id, dto.contacted, actorOf(user, req));
  }

  @RequirePermissions('waitlist.manage')
  @Delete(':id')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string },
    @Req() req: Request,
  ) {
    return this.waitlist.remove(id, actorOf(user, req));
  }
}
