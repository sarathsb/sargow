import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsArray, IsObject } from 'class-validator';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/auth.decorators';
import type { Caller } from '../content-admin/content-admin.service';
import { DataTransferService } from './data-transfer.service';

type User = { id: string; roles?: string[]; permissions?: string[] };

export class ImportRowsDto {
  /** Each row is header name to cell text. */
  @IsArray()
  @IsObject({ each: true })
  rows!: Array<Record<string, string>>;
}

const caller = (u: User, req: Request): Caller => ({
  id: u.id,
  roles: u.roles,
  permissions: u.permissions,
  ip: req.ip,
});

/** CSV import and export for content and taxonomy. Each type checks its own permissions. */
@ApiTags('data-transfer')
@ApiBearerAuth()
@Controller('admin/data')
export class DataTransferController {
  constructor(private readonly data: DataTransferService) {}

  @Get()
  list(@CurrentUser() u: User, @Req() req: Request) {
    return this.data.list(caller(u, req));
  }

  @Get(':entity/template')
  template(
    @Param('entity') entity: string,
    @CurrentUser() u: User,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const csv = this.data.template(entity, caller(u, req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${entity}-template.csv"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    res.send(csv);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Get(':entity/export')
  async export(
    @Param('entity') entity: string,
    @CurrentUser() u: User,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const lines = this.data.exportLines(entity, caller(u, req));
    // First chunk (the header) is read before headers go out, so a refusal is still JSON.
    const first = await lines.next();
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${entity}-${stamp}.csv"`);
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    if (!first.done) res.write(first.value);
    for await (const line of lines) res.write(line);
    res.end();
  }

  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Post(':entity/import')
  import(
    @Param('entity') entity: string,
    @Body() dto: ImportRowsDto,
    @CurrentUser() u: User,
    @Req() req: Request,
  ) {
    if (dto.rows.some((r) => Object.values(r).some((v) => typeof v !== 'string')))
      throw new BadRequestException('Every cell must be text');
    return this.data.import(entity, dto.rows, caller(u, req));
  }
}
