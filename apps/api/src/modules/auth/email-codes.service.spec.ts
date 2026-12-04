import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EmailCodesService } from './email-codes.service';

type Row = { id: string; target: string; purpose: string; codeHash: string; attempts: number; consumedAt: Date | null; expiresAt: Date; createdAt: Date };

/** A tiny in-memory otp_challenges table, so the rules are tested for real. */
export function otpTable() {
  const rows: Row[] = [];
  const matches = (r: Row, w: any) =>
    (!w.id || r.id === w.id) &&
    (!w.target || r.target === w.target) &&
    (!w.purpose || r.purpose === w.purpose) &&
    (w.consumedAt !== null || r.consumedAt === null) &&
    (!w.expiresAt || r.expiresAt > w.expiresAt.gt) &&
    (!w.createdAt || r.createdAt >= w.createdAt.gte);
  const newest = (w: any) => [...rows].reverse().find((r) => matches(r, w)) ?? null;
  return {
    rows,
    findFirst: jest.fn(async ({ where }: any) => newest(where)),
    count: jest.fn(async ({ where }: any) => rows.filter((r) => matches(r, where)).length),
    create: jest.fn(async ({ data }: any) => {
      const row = { id: `c${rows.length}`, attempts: 0, consumedAt: null, createdAt: new Date(), ...data };
      rows.push(row);
      return row;
    }),
    updateMany: jest.fn(async ({ where, data }: any) => {
      const hit = rows.filter((r) => matches(r, where));
      hit.forEach((r) => Object.assign(r, { ...data, attempts: data.attempts ? r.attempts + 1 : r.attempts }));
      return { count: hit.length };
    }),
  };
}

function build(opts: { configured?: boolean; debug?: boolean } = {}) {
  const otpChallenge = otpTable();
  const mail = { isConfigured: () => opts.configured ?? true, send: jest.fn().mockResolvedValue(undefined) };
  const config = {
    get: (key: string) => (key === 'ALLOW_OTP_DEBUG' && (opts.debug ?? true) ? 'true' : key === 'NODE_ENV' ? 'test' : undefined),
  };
  const service = new EmailCodesService({ otpChallenge } as never, mail as never, config as never);
  return { service, mail, otpChallenge };
}

describe('EmailCodesService', () => {
  const email = 'a@b.test';
  afterEach(() => jest.useRealTimers());

  it('mails a 6-digit code and stores only its hash', async () => {
    const { service, mail, otpChallenge } = build();
    const { debugCode } = await service.send(email, 'RESET');
    expect(debugCode).toMatch(/^\d{6}$/);
    expect(mail.send.mock.calls[0][0].text).toContain(debugCode);
    expect(await bcrypt.compare(debugCode!, otpChallenge.rows[0].codeHash)).toBe(true);
  });

  it('keeps the code out of the reply when debug is off', async () => {
    const { service } = build({ debug: false });
    expect(await service.send(email, 'RESET')).toEqual({});
  });

  it('works once', async () => {
    const { service } = build();
    const { debugCode } = await service.send(email, 'RESET');
    await service.consume(email, 'RESET', debugCode!);
    await expect(service.consume(email, 'RESET', debugCode!)).rejects.toThrow(UnauthorizedException);
  });

  it('is only good for its own purpose', async () => {
    const { service } = build();
    const { debugCode } = await service.send(email, 'RESET');
    await expect(service.consume(email, 'DELETE', debugCode!)).rejects.toThrow(UnauthorizedException);
  });

  it('expires after 15 minutes', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00Z') });
    const { service } = build();
    const { debugCode } = await service.send(email, 'RESET');
    jest.setSystemTime(new Date('2026-12-04T10:15:01Z'));
    await expect(service.consume(email, 'RESET', debugCode!)).rejects.toThrow(UnauthorizedException);
  });

  it('locks after 5 wrong tries', async () => {
    const { service } = build();
    const { debugCode } = await service.send(email, 'RESET');
    const wrong = debugCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await expect(service.consume(email, 'RESET', wrong)).rejects.toThrow();
    await expect(service.consume(email, 'RESET', debugCode!)).rejects.toThrow(UnauthorizedException);
  });

  it('stays quiet during the 60 s cooldown', async () => {
    const { service, mail } = build();
    await service.send(email, 'RESET');
    expect(await service.send(email, 'RESET')).toEqual({});
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it('503s when mail is not configured', () => {
    const { service } = build({ configured: false });
    expect(() => service.assertAvailable()).toThrow(ServiceUnavailableException);
  });
});
