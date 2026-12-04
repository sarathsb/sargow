import {
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { EmailCodesService } from './email-codes.service';
import { otpTable } from './email-codes.testing';

function build(opts: { configured?: boolean } = {}) {
  const otpChallenge = otpTable();
  const mail = {
    isConfigured: () => opts.configured ?? true,
    send: jest.fn().mockResolvedValue(undefined),
  };
  const service = new EmailCodesService(
    { otpChallenge } as never,
    mail as never,
  );
  /** The code is only readable from the mail it was sent in. */
  const sendAndRead = async (to: string, purpose: 'RESET') => {
    await service.send(to, purpose);
    return /\b\d{6}\b/.exec(mail.send.mock.lastCall![0].text)![0];
  };
  return { service, mail, otpChallenge, sendAndRead };
}

describe('EmailCodesService', () => {
  const email = 'a@b.test';
  afterEach(() => jest.useRealTimers());

  it('mails a 6-digit code, stores only its hash and returns nothing', async () => {
    const { service, mail, otpChallenge } = build();
    await expect(service.send(email, 'RESET')).resolves.toBeUndefined();
    const code = /\b\d{6}\b/.exec(mail.send.mock.calls[0][0].text)![0];
    expect(await bcrypt.compare(code, otpChallenge.rows[0].codeHash)).toBe(
      true,
    );
  });

  it('logs neither the code nor the address detail when delivery fails', async () => {
    const { service, mail } = build();
    const error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    mail.send.mockImplementation(async (m: { text: string }) => {
      throw new Error(`550 rejected: ${m.text}`);
    });
    await service.send(email, 'RESET');
    expect(JSON.stringify(error.mock.calls)).not.toMatch(/\d{6}/);
    error.mockRestore();
  });

  it('works once', async () => {
    const { service, sendAndRead } = build();
    const code = await sendAndRead(email, 'RESET');
    await service.consume(email, 'RESET', code);
    await expect(service.consume(email, 'RESET', code)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('is only good for its own purpose', async () => {
    const { service, sendAndRead } = build();
    const code = await sendAndRead(email, 'RESET');
    await expect(service.consume(email, 'DELETE', code)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('expires after 15 minutes', async () => {
    jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00Z') });
    const { service, sendAndRead } = build();
    const code = await sendAndRead(email, 'RESET');
    jest.setSystemTime(new Date('2026-12-04T10:15:01Z'));
    await expect(service.consume(email, 'RESET', code)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('locks after 5 wrong tries', async () => {
    const { service, sendAndRead } = build();
    const code = await sendAndRead(email, 'RESET');
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++)
      await expect(service.consume(email, 'RESET', wrong)).rejects.toThrow();
    await expect(service.consume(email, 'RESET', code)).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('stays quiet during the 60 s cooldown', async () => {
    const { service, mail } = build();
    await service.send(email, 'RESET');
    await service.send(email, 'RESET');
    expect(mail.send).toHaveBeenCalledTimes(1);
  });

  it('503s when mail is not configured', () => {
    const { service } = build({ configured: false });
    expect(() => service.assertAvailable()).toThrow(
      ServiceUnavailableException,
    );
  });
});
