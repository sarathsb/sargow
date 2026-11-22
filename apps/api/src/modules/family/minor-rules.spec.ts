import { canPurchase, isLimited, isMinor } from './minor-rules';

const now = new Date('2026-06-01T00:00:00Z');

describe('minor rules', () => {
  it('treats an unknown birth year as a minor', () => {
    expect(isMinor(null, now)).toBe(true);
  });

  it('is not a minor at exactly 18 by year', () => {
    expect(isMinor(2008, now)).toBe(false);
    expect(isMinor(2009, now)).toBe(true);
  });

  it('is limited only while a minor has no parental consent', () => {
    expect(isLimited({ birthYear: 2012, parentalConsentAt: null }, now)).toBe(
      true,
    );
    expect(
      isLimited({ birthYear: 2012, parentalConsentAt: new Date() }, now),
    ).toBe(false);
    expect(isLimited({ birthYear: 1990, parentalConsentAt: null }, now)).toBe(
      false,
    );
    expect(isLimited({ birthYear: null, parentalConsentAt: null }, now)).toBe(
      true,
    );
  });

  it('never lets a minor purchase, consented or not', () => {
    expect(canPurchase({ birthYear: 2012 }, now)).toBe(false);
    expect(canPurchase({ birthYear: null }, now)).toBe(false);
    expect(canPurchase({ birthYear: 1990 }, now)).toBe(true);
  });
});
