// @nestjs/schedule ships ESM that Jest can't load; the cron decorator isn't under test.
jest.mock('@nestjs/schedule', () => ({ Cron: () => () => undefined }));

import { ValidationPipe } from '@nestjs/common';
import { PERMISSIONS_KEY } from '../../common/decorators/auth.decorators';
import {
  DailyLoopAdminController,
  RunDailyLoopJobDto,
} from './daily-loop-admin.controller';

describe('DailyLoopAdminController', () => {
  it('requires notification.send', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, DailyLoopAdminController),
    ).toEqual(['notification.send']);
  });

  it('accepts only the two known jobs', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    const meta = { type: 'body' as const, metatype: RunDailyLoopJobDto };
    await expect(
      pipe.transform({ job: 'parent-cards' }, meta),
    ).resolves.toBeDefined();
    await expect(
      pipe.transform({ job: 'close-day' }, meta),
    ).resolves.toBeDefined();
    await expect(pipe.transform({ job: 'rm-rf' }, meta)).rejects.toBeDefined();
    await expect(pipe.transform({}, meta)).rejects.toBeDefined();
    await expect(
      pipe.transform({ job: 'close-day', extra: 1 }, meta),
    ).rejects.toBeDefined();
  });

  it('runs the chosen job', async () => {
    const scheduler: any = {
      sendParentCards: jest.fn().mockResolvedValue({ processed: 3, sent: 2 }),
      closeYesterday: jest.fn().mockResolvedValue({ processed: 5 }),
    };
    const controller = new DailyLoopAdminController(scheduler);
    expect(await controller.run({ job: 'parent-cards' })).toEqual({
      job: 'parent-cards',
      processed: 3,
      sent: 2,
    });
    expect(await controller.run({ job: 'close-day' })).toEqual({
      job: 'close-day',
      processed: 5,
    });
  });

  describe('parent-cards before 21:00 IST in production', () => {
    const env = process.env.NODE_ENV;
    afterEach(() => {
      jest.useRealTimers();
      process.env.NODE_ENV = env;
    });
    const make = () => {
      const scheduler: any = {
        sendParentCards: jest.fn().mockResolvedValue({ processed: 1, sent: 1 }),
        closeYesterday: jest.fn().mockResolvedValue({ processed: 1 }),
      };
      return { scheduler, controller: new DailyLoopAdminController(scheduler) };
    };

    it('is refused with TOO_EARLY', async () => {
      process.env.NODE_ENV = 'production';
      jest.useFakeTimers().setSystemTime(new Date('2026-11-22T06:30:00.000Z')); // 12:00 IST
      const { scheduler, controller } = make();
      await expect(
        controller.run({ job: 'parent-cards' }),
      ).rejects.toMatchObject({
        status: 409,
        response: expect.objectContaining({ code: 'TOO_EARLY' }),
      });
      expect(scheduler.sendParentCards).not.toHaveBeenCalled();
      await expect(controller.run({ job: 'close-day' })).resolves.toBeDefined();
    });

    it('is allowed at 21:00 IST in production, and any time outside it', async () => {
      const { controller } = make();
      process.env.NODE_ENV = 'production';
      jest.useFakeTimers().setSystemTime(new Date('2026-11-22T15:30:00.000Z'));
      await expect(
        controller.run({ job: 'parent-cards' }),
      ).resolves.toBeDefined();
      process.env.NODE_ENV = 'development';
      jest.setSystemTime(new Date('2026-11-22T06:30:00.000Z'));
      await expect(
        controller.run({ job: 'parent-cards' }),
      ).resolves.toBeDefined();
    });
  });
});
