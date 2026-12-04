import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.module';
import { FcmClient } from '../notifications/fcm.client';
import type { Channel } from './dto';
import { MailService } from './mail.service';
import {
  type CampaignContent,
  renderAll,
  renderFor,
  type SegmentRules,
  segmentWhere,
  userLocale,
} from './segments';

const BATCH = 200;

type Recipient = {
  id: string;
  email: string | null;
  displayName: string | null;
  locale: string;
  preference: { preferMalayalam: boolean } | null;
};

/**
 * Sends campaigns. Each learner gets at most one delivery row per channel
 * (unique key), so a run that stops (email daily cap, restart, crash) resumes
 * where it left off: the next run only picks learners without a row yet.
 */
@Injectable()
export class CampaignSender {
  private readonly logger = new Logger(CampaignSender.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly fcm: FcmClient,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  /** Starts due scheduled campaigns and resumes ones still sending (called every minute by CampaignScheduler). */
  async tick() {
    if (process.env.CAMPAIGN_CRON_ENABLED === 'false' || this.running) return;
    this.running = true;
    try {
      await this.prisma.marketingCampaign.updateMany({
        where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } },
        data: { status: 'SENDING' },
      });
      const due = await this.prisma.marketingCampaign.findMany({
        where: { status: 'SENDING' },
        select: { id: true },
        take: 5,
      });
      for (const c of due) await this.run(c.id);
    } catch (err) {
      this.logger.error('Campaign sender failed', err as Error);
    } finally {
      this.running = false;
    }
  }

  async audienceWhere(rules: SegmentRules | null, now = new Date()) {
    const r = rules ?? {};
    const levelExamIds = r.levels?.length
      ? (
          await this.prisma.exam.findMany({
            where: { level: { in: r.levels }, deletedAt: null },
            select: { id: true },
          })
        ).map((e) => e.id)
      : [];
    return segmentWhere(r, now, levelExamIds);
  }

  /** Sends what is left of one SENDING campaign. Returns true when it finished. */
  async run(id: string): Promise<boolean> {
    const c = await this.prisma.marketingCampaign.findUnique({
      where: { id },
      include: { segment: true },
    });
    if (!c || c.status !== 'SENDING') return false;
    const content = c.content as CampaignContent | null;
    if (!content) {
      await this.prisma.marketingCampaign.update({
        where: { id },
        data: { status: 'FAILED', lastError: 'No message text' },
      });
      return true;
    }
    const where = await this.audienceWhere(
      (c.segment?.rules as SegmentRules | undefined) ?? null,
    );
    let paused: string | null = null;
    for (const channel of c.channels as Channel[]) {
      const res = await this.sendChannel(
        c.id,
        channel,
        where,
        content,
        c.linkUrl,
      );
      if (res.paused) paused = res.paused;
    }
    const [reach, opened] = await Promise.all([
      this.prisma.campaignDelivery.count({
        where: { campaignId: id, status: 'SENT' },
      }),
      this.prisma.campaignDelivery.count({
        where: { campaignId: id, openedAt: { not: null } },
      }),
    ]);
    await this.prisma.marketingCampaign.update({
      where: { id },
      data: paused
        ? { reachCount: reach, openCount: opened, lastError: paused }
        : {
            status: 'SENT',
            sentAt: new Date(),
            reachCount: reach,
            openCount: opened,
            lastError: null,
          },
    });
    return !paused;
  }

  private async sendChannel(
    campaignId: string,
    channel: Channel,
    audience: object,
    content: CampaignContent,
    linkUrl: string | null,
  ): Promise<{ paused?: string }> {
    for (;;) {
      if (channel === 'EMAIL' && (await this.emailsLeftToday()) <= 0) {
        return { paused: 'Daily email limit reached; the rest send tomorrow' };
      }
      // Learners in the audience who have no delivery for this channel yet.
      const batch: Recipient[] = await this.prisma.user.findMany({
        where: {
          AND: [
            audience,
            { NOT: { campaignDeliveries: { some: { campaignId, channel } } } },
          ],
        },
        select: {
          id: true,
          email: true,
          displayName: true,
          locale: true,
          preference: { select: { preferMalayalam: true } },
        },
        orderBy: { id: 'asc' },
        take:
          channel === 'EMAIL'
            ? Math.min(BATCH, await this.emailsLeftToday())
            : BATCH,
      });
      if (!batch.length) return {};
      if (channel === 'IN_APP')
        await this.inApp(campaignId, batch, content, linkUrl);
      if (channel === 'PUSH')
        await this.push(campaignId, batch, content, linkUrl);
      if (channel === 'EMAIL')
        await this.email(campaignId, batch, content, linkUrl);
    }
  }

  private record(
    campaignId: string,
    userId: string,
    channel: Channel,
    status: 'SENT' | 'FAILED' | 'SKIPPED',
    error?: string,
  ) {
    return {
      campaignId,
      userId,
      channel,
      status,
      error: error?.slice(0, 300) ?? null,
    };
  }

  private async inApp(
    campaignId: string,
    users: Recipient[],
    content: CampaignContent,
    linkUrl: string | null,
  ) {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.notification.createMany({
        data: users.map((u) => {
          const text = renderAll(content, u.displayName);
          return {
            userId: u.id,
            kind: 'GENERAL' as const,
            channel: 'IN_APP' as const,
            title: text.title,
            body: text.body,
            data: {
              type: 'MARKETING_CAMPAIGN',
              campaignId,
              ...(linkUrl ? { linkUrl } : {}),
            },
            relatedEntityType: 'MarketingCampaign',
            relatedEntityId: campaignId,
            sentAt: now,
          };
        }),
      }),
      this.prisma.campaignDelivery.createMany({
        data: users.map((u) => this.record(campaignId, u.id, 'IN_APP', 'SENT')),
        skipDuplicates: true,
      }),
    ]);
  }

  private async push(
    campaignId: string,
    users: Recipient[],
    content: CampaignContent,
    linkUrl: string | null,
  ) {
    const tokens = await this.prisma.deviceToken.findMany({
      where: { userId: { in: users.map((u) => u.id) }, isActive: true },
      select: { userId: true, token: true },
    });
    const byUser = new Map<string, string[]>();
    for (const t of tokens)
      byUser.set(t.userId, [...(byUser.get(t.userId) ?? []), t.token]);
    const rows = [];
    for (const u of users) {
      const userTokens = byUser.get(u.id);
      if (!userTokens?.length) {
        rows.push(
          this.record(
            campaignId,
            u.id,
            'PUSH',
            'SKIPPED',
            'No device registered',
          ),
        );
        continue;
      }
      const text = renderFor(content, userLocale(u), u.displayName);
      const res = await this.fcm.sendToTokens({
        tokens: userTokens,
        title: text.title,
        body: text.body,
        data: {
          type: 'MARKETING_CAMPAIGN',
          campaignId,
          ...(linkUrl ? { linkUrl } : {}),
        },
      });
      rows.push(
        res.successCount > 0
          ? this.record(campaignId, u.id, 'PUSH', 'SENT')
          : this.record(
              campaignId,
              u.id,
              'PUSH',
              'FAILED',
              res.configured ? 'Push rejected' : 'Push is not configured',
            ),
      );
    }
    await this.prisma.campaignDelivery.createMany({
      data: rows,
      skipDuplicates: true,
    });
  }

  private async email(
    campaignId: string,
    users: Recipient[],
    content: CampaignContent,
    linkUrl: string | null,
  ) {
    const base = this.config.get<string>('PUBLIC_API_URL')?.replace(/\/$/, '');
    for (const u of users) {
      if (!u.email) {
        await this.prisma.campaignDelivery.createMany({
          data: [
            this.record(
              campaignId,
              u.id,
              'EMAIL',
              'SKIPPED',
              'No email address',
            ),
          ],
          skipDuplicates: true,
        });
        continue;
      }
      // Create the row first so its id can carry click tracking; it starts as FAILED until the send succeeds.
      const row = await this.prisma.campaignDelivery.upsert({
        where: {
          campaignId_userId_channel: {
            campaignId,
            userId: u.id,
            channel: 'EMAIL',
          },
        },
        create: this.record(
          campaignId,
          u.id,
          'EMAIL',
          'FAILED',
          'Not sent yet',
        ),
        update: {},
      });
      const text = renderFor(content, userLocale(u), u.displayName);
      const link = linkUrl
        ? base
          ? `${base}/api/v1/c/${row.id}`
          : linkUrl
        : null;
      try {
        await this.mail.send({
          to: u.email,
          subject: text.title,
          text: link ? `${text.body}\n\n${link}` : text.body,
          html: emailHtml(text.title, text.body, link),
        });
        await this.prisma.campaignDelivery.update({
          where: { id: row.id },
          data: { status: 'SENT', error: null },
        });
      } catch (e) {
        await this.prisma.campaignDelivery.update({
          where: { id: row.id },
          data: { error: (e as Error).message.slice(0, 300) },
        });
      }
    }
  }

  /** Emails still allowed today (India day) across all campaigns. */
  async emailsLeftToday(now = new Date()) {
    const ist = new Date(now.getTime() + 330 * 60_000);
    const start = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) -
        330 * 60_000,
    );
    const sent = await this.prisma.campaignDelivery.count({
      where: { channel: 'EMAIL', status: 'SENT', createdAt: { gte: start } },
    });
    return Math.max(0, this.mail.dailyCap() - sent);
  }
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

export function emailHtml(title: string, body: string, link: string | null) {
  const paragraphs = esc(body)
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
  const button = link
    ? `<p><a href="${esc(link)}" style="display:inline-block;background:#1255A5;color:#fff;padding:10px 18px;border-radius:12px;text-decoration:none;font-weight:600">Open in Sargow</a></p>`
    : '';
  return `<div style="font-family:Montserrat,Arial,sans-serif;color:#071B35;max-width:560px;margin:auto;padding:24px"><h2 style="margin:0 0 16px">${esc(title)}</h2>${paragraphs}${button}<p style="color:#667;font-size:12px;margin-top:24px">Sargow · Where Minds Grow Bright</p></div>`;
}
