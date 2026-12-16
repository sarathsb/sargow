import { describe, expect, it } from 'vitest';
import { examsForTab, type Group } from './groups';

const group = (code: string, tab: Group['tab']) => ({ code, tab }) as Group;

describe('examsForTab', () => {
  const groups = [group('HS', 'CLASSES'), group('COMPETITIVE', 'EXAMS')];
  const exams = [{ id: 'a', level: 'HS' }, { id: 'b', level: 'COMPETITIVE' }, { id: 'c', level: null }];

  it('puts competitive exams only on the Exams tab', () => {
    expect(examsForTab(exams, groups, 'EXAMS').map((e) => e.id)).toEqual(['b']);
  });

  it('keeps classes, and anything with no group, on the Classes tab', () => {
    expect(examsForTab(exams, groups, 'CLASSES').map((e) => e.id)).toEqual(['a', 'c']);
  });
});
