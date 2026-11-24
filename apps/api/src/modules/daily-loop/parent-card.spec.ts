import { buildParentCard } from './parent-card';

describe('buildParentCard', () => {
  const sana = { name: 'Sana', activeMinutes: 42, tasksDone: 2, tasksDue: 3 };
  const quiet = { name: 'Arun', activeMinutes: 0, tasksDone: 0, tasksDue: 0 };

  it('shows minutes and tasks in English', () => {
    expect(buildParentCard([sana], 'en')).toEqual({
      title: 'Today at Sargow',
      body: 'Sana: 42 min, 2/3 tasks',
      route: '/parent',
    });
  });

  it('shows an honest zero day', () => {
    const card = buildParentCard(
      [{ name: 'Arun', activeMinutes: 0, tasksDone: 0, tasksDue: 2 }],
      'en',
    );
    expect(card.body).toBe('Arun: no study today');
  });

  it('is not a zero day when only tasks were done', () => {
    const card = buildParentCard(
      [{ name: 'Arun', activeMinutes: 0, tasksDone: 1, tasksDue: 2 }],
      'en',
    );
    expect(card.body).toBe('Arun: 0 min, 1/2 tasks');
  });

  it('joins several children with a middle dot', () => {
    expect(buildParentCard([sana, quiet], 'en').body).toBe(
      'Sana: 42 min, 2/3 tasks · Arun: no study today',
    );
  });

  it('uses Malayalam copy', () => {
    expect(buildParentCard([sana, quiet], 'ml')).toEqual({
      title: 'ഇന്ന് സർഗോവിൽ',
      body: 'Sana: 42 മിനിറ്റ്, 2/3 ടാസ്ക് · Arun: ഇന്ന് പഠനമില്ല',
      route: '/parent',
    });
  });

  it('omits the task fragment when nothing was due', () => {
    const c = { name: 'Sana', activeMinutes: 12, tasksDone: 0, tasksDue: 0 };
    expect(buildParentCard([c], 'en').body).toBe('Sana: 12 min');
    expect(buildParentCard([c], 'ml').body).toBe('Sana: 12 മിനിറ്റ്');
  });

  it('falls back to a generic name when the display name is blank', () => {
    const blank = { name: '  ', activeMinutes: 5, tasksDone: 1, tasksDue: 1 };
    expect(buildParentCard([blank], 'en').body).toBe(
      'Your child: 5 min, 1/1 tasks',
    );
    expect(
      buildParentCard([{ ...blank, activeMinutes: 0, tasksDone: 0 }], 'ml')
        .body,
    ).toBe('നിങ്ങളുടെ കുട്ടി: ഇന്ന് പഠനമില്ല');
  });
});
