import { ExecutionContext, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminLiveController } from './admin-live.controller';
import {
  LiveClassesController,
  TeacherStudioController,
} from './live-classes.controller';
import { LiveEnabledGuard } from './live-enabled.guard';

// The real package is ESM only, which this jest setup cannot load.
jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: new Proxy({}, { get: () => '* * * * *' }),
}));

describe('LiveEnabledGuard', () => {
  const run = (method: string, env: Record<string, string>) =>
    new LiveEnabledGuard(new ConfigService(env)).canActivate({
      switchToHttp: () => ({ getRequest: () => ({ method }) }),
    } as unknown as ExecutionContext);
  const saved = process.env.LIVE_CLASSES_ENABLED;
  beforeEach(() => delete process.env.LIVE_CLASSES_ENABLED);
  afterAll(() => {
    if (saved !== undefined) process.env.LIVE_CLASSES_ENABLED = saved;
  });

  it('refuses writes while live classes are off', () => {
    const post = () => run('POST', { LIVE_CLASSES_ENABLED: 'false' });
    expect(post).toThrow(ServiceUnavailableException);
    expect(post).toThrow('Live classes are not available yet');
  });
  it('lets reads through while off', () => {
    expect(run('GET', { LIVE_CLASSES_ENABLED: 'false' })).toBe(true);
  });
  it('lets writes through when the flag is unset', () => {
    expect(run('POST', {})).toBe(true);
  });

  it('guards the student, teacher and admin scheduling routes', () => {
    const guards = (target: object): unknown[] =>
      (Reflect.getMetadata('__guards__', target) as unknown[]) ?? [];
    expect(guards(LiveClassesController)).toContain(LiveEnabledGuard);
    expect(guards(TeacherStudioController)).toContain(LiveEnabledGuard);
    const schedule = Object.getOwnPropertyDescriptor(
      AdminLiveController.prototype,
      'schedule',
    )!.value as object;
    expect(guards(schedule)).toContain(LiveEnabledGuard);
  });
});
