import { BadRequestException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';

describe('NotificationsService audience validation', () => {
  const service = new NotificationsService(
    {} as never,
    {} as never,
    {} as never,
    { isEnabled: () => false, enqueue: jest.fn() } as never,
  );

  it('requires batchId for BATCH audience', () => {
    expect(() =>
      (
        service as unknown as {
          validateAudience: (dto: unknown) => void;
        }
      ).validateAudience({
        title: 't',
        body: 'b',
        audience: 'BATCH',
      }),
    ).toThrow(BadRequestException);
  });

  it('requires courseId for COURSE audience', () => {
    expect(() =>
      (
        service as unknown as {
          validateAudience: (dto: unknown) => void;
        }
      ).validateAudience({
        title: 't',
        body: 'b',
        audience: 'COURSE',
      }),
    ).toThrow(BadRequestException);
  });

  it('requires roleTarget for ROLE audience', () => {
    expect(() =>
      (
        service as unknown as {
          validateAudience: (dto: unknown) => void;
        }
      ).validateAudience({
        title: 't',
        body: 'b',
        audience: 'ROLE',
      }),
    ).toThrow(BadRequestException);
  });

  it('accepts ALL_MEMBERS without extras', () => {
    expect(() =>
      (
        service as unknown as {
          validateAudience: (dto: unknown) => void;
        }
      ).validateAudience({
        title: 't',
        body: 'b',
        audience: 'ALL_MEMBERS',
      }),
    ).not.toThrow();
  });
});
