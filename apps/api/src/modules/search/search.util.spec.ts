import {
  parseSearchTypes,
  pickLocalizedLabel,
  searchHref,
} from './search.util';

describe('search.util', () => {
  it('parseSearchTypes defaults and filters unknown', () => {
    expect(parseSearchTypes(undefined)).toEqual([
      'quiz',
      'mock',
      'material',
      'blog',
      'exam',
    ]);
    expect(parseSearchTypes('quiz,mock,unknown')).toEqual(['quiz', 'mock']);
    expect(parseSearchTypes('   ')).toEqual([
      'quiz',
      'mock',
      'material',
      'blog',
      'exam',
    ]);
  });

  it('pickLocalizedLabel prefers en then ml', () => {
    expect(pickLocalizedLabel({ en: 'English', ml: 'Malayalam' })).toBe(
      'English',
    );
    expect(pickLocalizedLabel({ ml: 'Malayalam' })).toBe('Malayalam');
    expect(pickLocalizedLabel('plain')).toBe('plain');
  });

  it('searchHref maps content types to app paths', () => {
    expect(searchHref('quiz', 'id-1', 'slug')).toBe('/quiz/id-1');
    expect(searchHref('mock', 'id-2', 'slug')).toBe('/mock-test/id-2');
    expect(searchHref('material', 'id-3', 'slug')).toBe('/materials/id-3');
    expect(searchHref('blog', 'id-4', 'my-post')).toBe('/blogs/my-post');
    expect(searchHref('exam', 'id-5', 'psc')).toBe('/study?exam=psc');
  });
});
