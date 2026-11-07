import { GrowthService } from './growth.service';

describe('GrowthService.computeDiscountInPaise', () => {
  const service = new GrowthService({} as never, { log: jest.fn() } as never);

  it('applies percent discounts', () => {
    expect(service.computeDiscountInPaise('PERCENT', 10, 10_000)).toBe(1000);
  });

  it('caps percent at amount', () => {
    expect(service.computeDiscountInPaise('PERCENT', 150, 1000)).toBe(1000);
  });

  it('applies flat rupee discounts as paise when small', () => {
    expect(service.computeDiscountInPaise('FLAT', 50, 10_000)).toBe(5000);
  });
});
