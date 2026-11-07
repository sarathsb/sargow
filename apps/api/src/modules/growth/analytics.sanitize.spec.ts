import { GrowthService } from './growth.service';

describe('GrowthService analytics sanitization', () => {
  const service = new GrowthService({} as never, { log: jest.fn() } as never);

  it('strips identity and secret fields from properties', () => {
    const cleaned = service.sanitizeAnalyticsProperties({
      screen: 'home',
      userId: 'attacker',
      organizationId: 'other-org',
      password: 'x',
      token: 'secret',
      durationMs: 120,
    });
    expect(cleaned).toEqual({ screen: 'home', durationMs: 120 });
  });

  it('returns undefined for empty sanitized object', () => {
    expect(
      service.sanitizeAnalyticsProperties({ userId: 'x', token: 'y' }),
    ).toBeUndefined();
  });
});
