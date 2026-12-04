import type { ParentCard } from './parent-card';

export type ChildWeek = {
  name: string;
  minutes: number;
  daysStudied: number;
  tasksDone: number;
};

type Log = {
  activeSeconds: number;
  quizzesDone: number;
  questionsAnswered: number;
  tasksDone: number;
};

/** Totals for the last 7 IST days from the child's daily logs. Honest: only what was logged. */
export function summariseWeek(name: string, logs: Log[]): ChildWeek {
  const studied = logs.filter(
    (l) =>
      l.activeSeconds > 0 ||
      l.quizzesDone > 0 ||
      l.questionsAnswered > 0 ||
      l.tasksDone > 0,
  );
  return {
    name,
    minutes: Math.floor(logs.reduce((n, l) => n + l.activeSeconds, 0) / 60),
    daysStudied: studied.length,
    tasksDone: logs.reduce((n, l) => n + l.tasksDone, 0),
  };
}

const COPY = {
  en: {
    title: 'Sunday Care Report',
    fallback: 'Your child',
    line: (c: ChildWeek) =>
      c.daysStudied === 0
        ? `${c.name} did not study this week.`
        : `${c.name}: ${c.daysStudied} of 7 days, ${c.minutes} min, ${c.tasksDone} tasks done.`,
  },
  ml: {
    title: 'ഞായറാഴ്ച കെയർ റിപ്പോർട്ട്',
    fallback: 'നിങ്ങളുടെ കുട്ടി',
    line: (c: ChildWeek) =>
      c.daysStudied === 0
        ? `${c.name} ഈ ആഴ്ച പഠിച്ചില്ല.`
        : `${c.name}: 7-ൽ ${c.daysStudied} ദിവസം, ${c.minutes} മിനിറ്റ്, ${c.tasksDone} ടാസ്ക് പൂർത്തിയായി.`,
  },
};

export function buildWeeklyReport(
  children: ChildWeek[],
  lang: 'en' | 'ml',
): ParentCard {
  const copy = COPY[lang];
  const lines = children.map((c) =>
    copy.line({ ...c, name: c.name.trim() || copy.fallback }),
  );
  return { title: copy.title, body: lines.join(' · '), route: '/parent' };
}
