import { NotFoundException } from '@nestjs/common';
import {
  certificateText,
  generateCertCode,
  isValidCertCode,
} from './certificates';
import { CertificatesService, issueCertificate } from './certificates.service';

describe('certificate codes', () => {
  it('are 10 characters without look-alikes and validate', () => {
    for (let i = 0; i < 50; i += 1) {
      const c = generateCertCode();
      expect(isValidCertCode(c)).toBe(true);
    }
    expect(isValidCertCode('short')).toBe(false);
    expect(isValidCertCode('0OIl1AAAAA')).toBe(false);
  });
  it('words both languages', () => {
    const t = certificateText('LEAGUE_CHAMPION', {
      weekStart: '2026-12-07',
      groupSize: 30,
    });
    expect(t.title.en).toBe('League Champion');
    expect(t.detail.en).toContain('2026-12-07');
    expect(t.detail.ml).toContain('30');
  });
});

describe('issueCertificate', () => {
  it('issues once per achievement', async () => {
    const rows: any[] = [];
    const db: any = {
      certificate: {
        createMany: async ({ data }: any) => {
          const d = data[0];
          if (
            rows.some(
              (r) =>
                r.userId === d.userId &&
                r.kind === d.kind &&
                r.refKey === d.refKey,
            )
          )
            return { count: 0 };
          rows.push(d);
          return { count: 1 };
        },
      },
    };
    expect(await issueCertificate(db, 'u', 'LEAGUE_DIAMOND', 'DIAMOND')).toBe(
      true,
    );
    expect(await issueCertificate(db, 'u', 'LEAGUE_DIAMOND', 'DIAMOND')).toBe(
      false,
    );
    expect(
      await issueCertificate(db, 'u', 'LEAGUE_CHAMPION', '2026-12-07', {
        weekStart: '2026-12-07',
        groupSize: 12,
      }),
    ).toBe(true);
    expect(rows).toHaveLength(2);
  });
});

describe('CertificatesService.verify', () => {
  const svc = (row: any) =>
    new CertificatesService({
      certificate: { findUnique: async () => row },
    } as any);
  const code = 'ABCDEFGHJK';
  it('shows a child by nickname only', async () => {
    const out = await svc({
      code,
      title: { en: 'T' },
      detail: null,
      issuedAt: new Date('2026-12-20'),
      user: {
        displayName: 'Real Name',
        preference: {
          birthYear: new Date().getFullYear() - 10,
          leaderboardNickname: 'Star',
        },
      },
    }).verify(code.toLowerCase());
    expect(out.holder).toBe('Star');
    expect(out.valid).toBe(true);
  });
  it('shows an adult by name', async () => {
    const out = await svc({
      code,
      title: { en: 'T' },
      detail: null,
      issuedAt: new Date(),
      user: {
        displayName: 'Asha',
        preference: { birthYear: 1990, leaderboardNickname: null },
      },
    }).verify(code);
    expect(out.holder).toBe('Asha');
  });
  it('404s for a bad shape or an unknown code', async () => {
    await expect(svc(null).verify('nope')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(svc(null).verify(code)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
