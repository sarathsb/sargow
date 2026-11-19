import { describe, expect, it } from 'vitest';
import { csvToRows, parseCsv, toCsv } from './csv';

describe('parseCsv', () => {
  it('strips a BOM and handles Windows line endings', () => {
    expect(csvToRows(parseCsv('﻿stem_en,correct\r\nQ1,A\r\n'))).toEqual({
      headers: ['stem_en', 'correct'],
      rows: [{ stem_en: 'Q1', correct: 'A' }],
    });
  });

  it('keeps commas, doubled quotes and line breaks inside quoted cells', () => {
    expect(parseCsv('a,b\n"x, ""y""\nz",2')).toEqual([
      ['a', 'b'],
      ['x, "y"\nz', '2'],
    ]);
  });

  it('keeps Malayalam text intact', () => {
    const text = 'കേരളത്തിന്റെ തലസ്ഥാനം?';
    expect(csvToRows(parseCsv(`stem_ml\n${text}`)).rows[0].stem_ml).toBe(text);
  });

  it('drops blank lines and a trailing empty row', () => {
    expect(csvToRows(parseCsv('stem_en\nQ1\n\n,\nQ2\n')).rows).toEqual([
      { stem_en: 'Q1' },
      { stem_en: 'Q2' },
    ]);
  });

  it('pads short rows and lower-cases headers', () => {
    expect(csvToRows(parseCsv(' Stem_EN ,Correct\nQ1')).rows).toEqual([
      { stem_en: 'Q1', correct: '' },
    ]);
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and newlines', () => {
    expect(toCsv([['a,b', 'say "hi"', 'x\ny']])).toBe('"a,b","say ""hi""","x\ny"');
  });
  it('neutralises formula injection', () => {
    expect(toCsv([['=SUM(A1)', '+1', '-2', '@x', 'ok']])).toBe("'=SUM(A1),'+1,'-2,'@x,ok");
  });
  it('writes empty cells for null and undefined', () => {
    expect(toCsv([[null, undefined, -3]])).toBe(',,-3');
  });
});
