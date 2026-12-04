import { checkNickname, NICKNAME_MAX, partnerStage } from './nickname';

describe('checkNickname', () => {
  it('accepts English and Malayalam names, trimmed and single-spaced', () => {
    expect(checkNickname('  Kuttu ')).toEqual({ ok: true, nickname: 'Kuttu' });
    expect(checkNickname('Mini   Moon')).toEqual({
      ok: true,
      nickname: 'Mini Moon',
    });
    expect(checkNickname('കുട്ടു')).toEqual({ ok: true, nickname: 'കുട്ടു' });
  });

  it('counts letters, not bytes: 12 is the limit for both scripts', () => {
    expect(checkNickname('a'.repeat(NICKNAME_MAX)).ok).toBe(true);
    expect(checkNickname('a'.repeat(NICKNAME_MAX + 1))).toEqual({
      ok: false,
      reason: 'TOO_LONG',
    });
    expect(checkNickname('കുട്ടു'.repeat(3)).ok).toBe(false); // 18 code points
  });

  it('rejects empty, digits, symbols and link-like text', () => {
    expect(checkNickname('   ')).toEqual({ ok: false, reason: 'EMPTY' });
    expect(checkNickname('Kuttu1')).toEqual({
      ok: false,
      reason: 'BAD_CHARACTERS',
    });
    expect(checkNickname('9876543210')).toEqual({
      ok: false,
      reason: 'BAD_CHARACTERS',
    });
    expect(checkNickname('a@b.in')).toEqual({
      ok: false,
      reason: 'BAD_CHARACTERS',
    });
    expect(checkNickname('Kut-tu')).toEqual({
      ok: false,
      reason: 'BAD_CHARACTERS',
    });
  });

  it('rejects rude words, also when spaced out or mixed case', () => {
    expect(checkNickname('Fuck')).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(checkNickname('f u c k')).toEqual({
      ok: false,
      reason: 'NOT_ALLOWED',
    });
    expect(checkNickname('Poda')).toEqual({ ok: false, reason: 'NOT_ALLOWED' });
    expect(checkNickname('പട്ടി')).toEqual({
      ok: false,
      reason: 'NOT_ALLOWED',
    });
  });
});

describe('partnerStage', () => {
  it('grows with the longest streak and tells when the next stage comes', () => {
    expect(partnerStage(0)).toEqual({ stage: 1, nextStageAt: 3 });
    expect(partnerStage(6)).toEqual({ stage: 2, nextStageAt: 7 });
    expect(partnerStage(7)).toEqual({ stage: 3, nextStageAt: 14 });
    expect(partnerStage(30)).toEqual({ stage: 5, nextStageAt: null });
    expect(partnerStage(400)).toEqual({ stage: 5, nextStageAt: null });
  });
});
