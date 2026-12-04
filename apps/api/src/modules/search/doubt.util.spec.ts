import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { doubtTerms, likePattern } from './doubt.util';
import { DoubtQueryDto } from './dto/doubt-query.dto';

describe('doubtTerms', () => {
  it('drops filler words and short words', () => {
    expect(doubtTerms('Why is there a minus sign in Faraday’s law?')).toEqual([
      'minus',
      'sign',
      'faraday',
      'law',
    ]);
  });

  it('gives nothing for filler or symbols only', () => {
    expect(doubtTerms('what is the 🙂 ?? of it')).toEqual([]);
  });

  it('keeps Malayalam words whole', () => {
    expect(doubtTerms('ലെൻസ് നിയമം എന്താണ്?')).toContain('ലെൻസ്');
  });

  it('is unique and at most eight', () => {
    expect(
      doubtTerms('cell cell one1 two2 three four five six seven eight nine'),
    ).toHaveLength(8);
    expect(doubtTerms('Cell cell CELL')).toEqual(['cell']);
  });
});

describe('likePattern', () => {
  it('treats wildcards as plain text', () => {
    expect(likePattern('50%_x\\')).toBe('%50\\%\\_x\\\\%');
  });
});

describe('DoubtQueryDto', () => {
  const errors = (value: object) =>
    validateSync(plainToInstance(DoubtQueryDto, value)).map((e) => e.property);

  it('limits the doubt and checks the chapter id', () => {
    expect(errors({ q: 'lens law' })).toEqual([]);
    expect(errors({ q: 'a'.repeat(501) })).toEqual(['q']);
    expect(errors({ q: 'lens', topicId: 'nope' })).toEqual(['topicId']);
  });
});
