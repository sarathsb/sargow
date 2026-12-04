import { mostAsked } from './most-asked';

const q = (topicId: string, year: number) => ({
  topicId,
  topicName: { en: topicId },
  subjectName: { en: 's' },
  year,
});

describe('mostAsked', () => {
  it('orders by questions, then by how many years', () => {
    const out = mostAsked([
      q('a', 2020),
      q('b', 2021),
      q('b', 2023),
      q('c', 2022),
      q('c', 2022),
    ]);
    expect(out.map((t) => [t.topicId, t.count, t.years])).toEqual([
      ['b', 2, [2023, 2021]],
      ['c', 2, [2022]],
      ['a', 1, [2020]],
    ]);
  });

  it('is empty without past questions', () => {
    expect(mostAsked([])).toEqual([]);
  });
});
