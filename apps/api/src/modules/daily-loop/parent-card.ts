export type ChildDay = {
  name: string;
  activeMinutes: number;
  tasksDone: number;
  tasksDue: number;
};

export type ParentCard = { title: string; body: string; route: string };

const COPY = {
  en: {
    title: 'Today at Sargow',
    studied: (c: ChildDay) =>
      `${c.name}: ${c.activeMinutes} min, ${c.tasksDone}/${c.tasksDue} tasks`,
    none: (c: ChildDay) => `${c.name}: no study today`,
  },
  ml: {
    title: 'ഇന്ന് സർഗോവിൽ',
    studied: (c: ChildDay) =>
      `${c.name}: ${c.activeMinutes} മിനിറ്റ്, ${c.tasksDone}/${c.tasksDue} ടാസ്ക്`,
    none: (c: ChildDay) => `${c.name}: ഇന്ന് പഠനമില്ല`,
  },
} as const;

/** The evening push for a parent: one honest line per child, never rounded up. */
export function buildParentCard(
  children: ChildDay[],
  lang: 'en' | 'ml',
): ParentCard {
  const copy = COPY[lang];
  const lines = children.map((c) =>
    c.activeMinutes === 0 && c.tasksDone === 0 ? copy.none(c) : copy.studied(c),
  );
  return { title: copy.title, body: lines.join(' · '), route: '/parent' };
}
