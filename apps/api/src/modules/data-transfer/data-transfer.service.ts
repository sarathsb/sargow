import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { PrismaService } from '../../prisma/prisma.module';
import { toCsvLine } from '../../common/csv';
import { AuditService } from '../audit/audit.service';
import { BlogsService } from '../blogs/blogs.service';
import { CreateBlogDto } from '../blogs/dto/blog.dto';
import { can, type Caller } from '../content-admin/content-admin.service';
import { CreateFeedItemDto } from '../feed/dto/feed.dto';
import { FeedService } from '../feed/feed.service';
import { CreateCouponDto } from '../growth/dto/growth.dto';
import { GrowthService } from '../growth/growth.service';
import { CreateStudyMaterialDto } from '../study-materials/dto/material.dto';
import { StudyMaterialsService } from '../study-materials/study-materials.service';
import { ENTITIES } from './data-definitions';
import type { CsvRow, EntityDef } from './data-entities';

export const MAX_IMPORT_ROWS = 2000;

export type ImportResult = {
  total: number;
  created: number;
  failed: number;
  errors: Array<{ row: number; message: string }>;
};

/** Plain-language text for a failed row. */
const reason = (e: unknown) => {
  if (e instanceof HttpException) {
    const res = e.getResponse();
    const msg = typeof res === 'object' && res ? (res as { message?: unknown }).message : res;
    return [msg ?? e.message].flat().join('; ');
  }
  return e instanceof Error ? e.message : 'Could not be saved';
};

@Injectable()
export class DataTransferService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly materials: StudyMaterialsService,
    private readonly blogs: BlogsService,
    private readonly feed: FeedService,
    private readonly growth: GrowthService,
  ) {}

  /** What this person may export and import. */
  list(caller: Caller) {
    return ENTITIES.filter((e) => can(caller, e.readPermission)).map((e) => ({
      key: e.key,
      label: e.label,
      help: e.help,
      columns: e.columns,
      canImport: Boolean(e.importRow && e.importPermission && can(caller, e.importPermission)),
    }));
  }

  def(key: string, caller: Caller): EntityDef {
    const e = ENTITIES.find((x) => x.key === key);
    if (!e) throw new NotFoundException('Unknown data type');
    if (!can(caller, e.readPermission))
      throw new ForbiddenException(`You need ${e.readPermission}`);
    return e;
  }

  template(key: string, caller: Caller) {
    const e = this.def(key, caller);
    if (!e.importRow) throw new BadRequestException('This data type is export only');
    return '\uFEFF' + toCsvLine(e.columns) + toCsvLine(e.sample);
  }

  /** Every row and every column, in pieces so large tables stream. */
  async *exportLines(key: string, caller: Caller) {
    const e = this.def(key, caller);
    yield '\uFEFF' + toCsvLine(e.columns);
    let count = 0;
    for await (const cells of e.rows(this.prisma)) {
      count += 1;
      yield toCsvLine(cells.map((c) => (typeof c === 'boolean' ? (c ? 'yes' : 'no') : c)));
    }
    await this.audit.log({
      actorId: caller.id,
      action: 'DATA_EXPORTED',
      entityType: 'DataExport',
      entityId: key,
      after: { entity: key, rows: count },
      ipAddress: caller.ip,
    });
  }

  private async checked<T extends object>(cls: new () => T, plain: object): Promise<T> {
    const inst = plainToInstance(cls, plain);
    const errors = await validate(inst, { whitelist: true, forbidNonWhitelisted: true });
    if (errors.length)
      throw new Error(errors.flatMap((x) => Object.values(x.constraints ?? {})).join('; '));
    return inst;
  }

  async import(key: string, rows: CsvRow[], caller: Caller): Promise<ImportResult> {
    const e = this.def(key, caller);
    if (!e.importRow || !e.importPermission)
      throw new BadRequestException('This data type is export only');
    if (!can(caller, e.importPermission))
      throw new ForbiddenException(`You need ${e.importPermission}`);
    if (!rows.length) throw new BadRequestException('The file has no rows');
    if (rows.length > MAX_IMPORT_ROWS)
      throw new BadRequestException(`At most ${MAX_IMPORT_ROWS} rows at a time`);
    const ctx = {
      prisma: this.prisma,
      actorId: caller.id,
      create: {
        material: async (d: object, a: string) =>
          this.materials.create(await this.checked(CreateStudyMaterialDto, d), a),
        blog: async (d: object, a: string) =>
          this.blogs.create(await this.checked(CreateBlogDto, d), a),
        feed: async (d: object, a: string) =>
          this.feed.create(await this.checked(CreateFeedItemDto, d), a),
        coupon: async (d: object, a: string) =>
          this.growth.createCoupon(await this.checked(CreateCouponDto, d), a),
      },
    };
    const result: ImportResult = { total: rows.length, created: 0, failed: 0, errors: [] };
    for (const [i, row] of rows.entries()) {
      try {
        await e.importRow(row, ctx);
        result.created += 1;
      } catch (err) {
        result.failed += 1;
        // Row 1 is the first line after the header; the sheet's own line is +1.
        if (result.errors.length < 200)
          result.errors.push({ row: i + 2, message: reason(err) });
      }
    }
    await this.audit.log({
      actorId: caller.id,
      action: 'DATA_IMPORTED',
      entityType: 'DataImport',
      entityId: key,
      after: { entity: key, total: result.total, created: result.created, failed: result.failed },
      ipAddress: caller.ip,
    });
    return result;
  }
}
