import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { publicName } from '../leaderboards/leaderboards.service';
import {
  type CertKind,
  certificateText,
  generateCertCode,
  isValidCertCode,
} from './certificates';

type Db = Pick<Prisma.TransactionClient, 'certificate'>;

/**
 * Issues one certificate per achievement. Calling again for the same
 * (user, kind, refKey) returns nothing new, so settle jobs can rerun safely.
 */
export async function issueCertificate(
  db: Db,
  userId: string,
  kind: CertKind,
  refKey: string,
  detail: { weekStart?: string; groupSize?: number } = {},
) {
  const text = certificateText(kind, detail);
  // skipDuplicates (ON CONFLICT DO NOTHING) keeps a repeat from aborting the
  // caller's transaction, which a unique-violation error would.
  const made = await db.certificate.createMany({
    data: [
      {
        code: generateCertCode(),
        userId,
        kind,
        refKey,
        title: text.title,
        detail: text.detail,
      },
    ],
    skipDuplicates: true,
  });
  return made.count > 0;
}

@Injectable()
export class CertificatesService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string) {
    return this.prisma.certificate.findMany({
      where: { userId },
      orderBy: { issuedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        code: true,
        kind: true,
        title: true,
        detail: true,
        issuedAt: true,
      },
    });
  }

  /** Public check of a code: who earned what and when, never anything else. */
  async verify(code: string) {
    const clean = code.trim().toUpperCase();
    if (!isValidCertCode(clean)) throw new NotFoundException('Not found');
    const cert = await this.prisma.certificate.findUnique({
      where: { code: clean },
      select: {
        code: true,
        title: true,
        detail: true,
        issuedAt: true,
        user: {
          select: {
            displayName: true,
            preference: {
              select: { birthYear: true, leaderboardNickname: true },
            },
          },
        },
      },
    });
    if (!cert) throw new NotFoundException('Not found');
    return {
      valid: true,
      code: cert.code,
      holder: publicName(cert.user),
      title: cert.title,
      detail: cert.detail,
      issuedAt: cert.issuedAt.toISOString(),
    };
  }
}
