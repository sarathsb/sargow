import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { pageMeta, paginate } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.module';
import { AuditService } from '../audit/audit.service';
import { JoinWaitlistDto, ListWaitlistQueryDto } from './dto/waitlist.dto';

export type WaitlistActor = { id: string; ip?: string; userAgent?: string };

const EXPORT_BATCH = 500;

@Injectable()
export class WaitlistService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Adds or refreshes one early-access sign-up. The response is the same whether the contact is
   * new or already listed, so the endpoint can't be used to check who signed up.
   */
  async join(dto: JoinWaitlistDto): Promise<{ accepted: true }> {
    if (Boolean(dto.phone) === Boolean(dto.email)) {
      throw new BadRequestException('Send exactly one of phone or email');
    }
    const contact = dto.phone ? { phone: dto.phone } : { email: dto.email! };
    const now = new Date();
    const fields = {
      name: dto.name,
      role: dto.role,
      language: dto.language,
      consentVersion: dto.consentVersion,
      consentAt: now,
    };
    const a = dto.attribution ?? {};
    const create: Prisma.WaitlistSignupCreateInput = {
      ...contact,
      ...fields,
      interest: dto.interest ?? null,
      utmSource: a.utmSource || null,
      utmMedium: a.utmMedium || null,
      utmCampaign: a.utmCampaign || null,
      utmContent: a.utmContent || null,
      referrerHost: a.referrerHost || null,
      landingPath: a.landingPath || null,
    };
    // Keep the first sign-up's campaign (first touch); refresh the rest.
    const update: Prisma.WaitlistSignupUpdateInput = {
      ...fields,
      ...(dto.interest ? { interest: dto.interest } : {}),
      signupCount: { increment: 1 },
    };

    try {
      await this.prisma.waitlistSignup.upsert({
        where: contact,
        create,
        update,
      });
    } catch (e) {
      // Two requests for the same new contact raced; the row exists now, so update it.
      if (!(
        e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
      ))
        throw e;
      await this.prisma.waitlistSignup.update({ where: contact, data: update });
    }
    return { accepted: true };
  }

  async list(query: ListWaitlistQueryDto) {
    const { skip, take, page, limit } = paginate(query.page, query.limit);
    const where = this.where(query);
    const [items, total] = await Promise.all([
      this.prisma.waitlistSignup.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.waitlistSignup.count({ where }),
    ]);
    return { items, meta: pageMeta(total, page, limit) };
  }

  /** Counts for the marketing view: total, last 7 days, and splits by source, campaign, role and interest. */
  async summary() {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [
      total,
      last7Days,
      contacted,
      bySource,
      byCampaign,
      byRole,
      byInterest,
    ] = await Promise.all([
      this.prisma.waitlistSignup.count(),
      this.prisma.waitlistSignup.count({
        where: { createdAt: { gte: since } },
      }),
      this.prisma.waitlistSignup.count({
        where: { contactedAt: { not: null } },
      }),
      this.prisma.waitlistSignup.groupBy({
        by: ['utmSource'],
        _count: { _all: true },
      }),
      this.prisma.waitlistSignup.groupBy({
        by: ['utmSource', 'utmCampaign'],
        _count: { _all: true },
        where: { utmCampaign: { not: null } },
      }),
      this.prisma.waitlistSignup.groupBy({
        by: ['role'],
        _count: { _all: true },
      }),
      this.prisma.waitlistSignup.groupBy({
        by: ['interest'],
        _count: { _all: true },
      }),
    ]);
    const sorted = <T extends { count: number }>(rows: T[]) =>
      rows.sort((x, y) => y.count - x.count);
    return {
      total,
      last7Days,
      contacted,
      bySource: sorted(
        bySource.map((r) => ({
          source: r.utmSource ?? 'direct',
          count: r._count._all,
        })),
      ),
      byCampaign: sorted(
        byCampaign.map((r) => ({
          source: r.utmSource ?? 'direct',
          campaign: r.utmCampaign,
          count: r._count._all,
        })),
      ),
      byRole: sorted(
        byRole.map((r) => ({ role: r.role, count: r._count._all })),
      ),
      byInterest: sorted(
        byInterest.map((r) => ({
          interest: r.interest ?? 'none',
          count: r._count._all,
        })),
      ),
    };
  }

  async *exportRows(query: ListWaitlistQueryDto) {
    const where = this.where(query);
    for (let skip = 0; ; skip += EXPORT_BATCH) {
      const rows = await this.prisma.waitlistSignup.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip,
        take: EXPORT_BATCH,
      });
      yield* rows;
      if (rows.length < EXPORT_BATCH) return;
    }
  }

  async setContacted(id: string, contacted: boolean, actor: WaitlistActor) {
    const existing = await this.prisma.waitlistSignup.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Sign-up not found');
    const updated = await this.prisma.waitlistSignup.update({
      where: { id },
      data: {
        contactedAt: contacted ? (existing.contactedAt ?? new Date()) : null,
      },
    });
    await this.audit.log({
      actorId: actor.id,
      action: 'WAITLIST_CONTACTED_SET',
      entityType: 'WaitlistSignup',
      entityId: id,
      before: { contactedAt: existing.contactedAt },
      after: { contactedAt: updated.contactedAt },
      ipAddress: actor.ip,
      userAgent: actor.userAgent,
    });
    return updated;
  }

  /** Erases a sign-up (DPDP deletion request). The audit row keeps no contact details. */
  async remove(id: string, actor: WaitlistActor) {
    const existing = await this.prisma.waitlistSignup.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Sign-up not found');
    await this.prisma.waitlistSignup.delete({ where: { id } });
    await this.audit.log({
      actorId: actor.id,
      action: 'WAITLIST_SIGNUP_DELETED',
      entityType: 'WaitlistSignup',
      entityId: id,
      ipAddress: actor.ip,
      userAgent: actor.userAgent,
    });
    return { deleted: true };
  }

  logExport(actor: WaitlistActor, query: ListWaitlistQueryDto, count: number) {
    return this.audit.log({
      actorId: actor.id,
      action: 'WAITLIST_EXPORTED',
      entityType: 'WaitlistSignup',
      entityId: 'export',
      after: {
        filters: { ...query, page: undefined, limit: undefined },
        count,
      },
      ipAddress: actor.ip,
      userAgent: actor.userAgent,
    });
  }

  private where(query: ListWaitlistQueryDto): Prisma.WaitlistSignupWhereInput {
    const where: Prisma.WaitlistSignupWhereInput = {};
    if (query.role) where.role = query.role;
    if (query.interest) where.interest = query.interest;
    if (query.source)
      where.utmSource =
        query.source === 'direct' ? null : query.source.toLowerCase();
    if (query.contacted)
      where.contactedAt = query.contacted === 'yes' ? { not: null } : null;
    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search.toLowerCase() } },
        { phone: { contains: search.replace(/\s/g, '') } },
      ];
    }
    return where;
  }
}
