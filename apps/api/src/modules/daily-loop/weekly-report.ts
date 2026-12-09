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

const EMAIL_COPY = {
  en: {
    hello: 'Hello,',
    outro:
      'You get this on Sundays because you are linked to your child on Sargow. You can turn the email off in the app: Me, Notifications.',
    tip: 'Small and steady beats long and rare. A few minutes a day is plenty.',
  },
  ml: {
    hello: 'നമസ്കാരം,',
    outro:
      'Sargow-ൽ കുട്ടിയുമായി ബന്ധിപ്പിച്ചിരിക്കുന്നതിനാലാണ് ഞായറാഴ്ചകളിൽ ഇത് ലഭിക്കുന്നത്. ആപ്പിൽ Me, Notifications-ൽ ഇമെയിൽ ഓഫ് ചെയ്യാം.',
    tip: 'ദിവസവും കുറച്ച് മിനിറ്റ് മതി. സ്ഥിരതയാണ് പ്രധാനം.',
  },
};

const escapeHtml = (t: string) =>
  t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The Sunday Care Report as an email: one line per child, nothing but what was logged. */
export function buildWeeklyEmail(
  children: ChildWeek[],
  lang: 'en' | 'ml',
): { subject: string; text: string; html: string } {
  const copy = COPY[lang];
  const mail = EMAIL_COPY[lang];
  const lines = children.map((c) =>
    copy.line({ ...c, name: c.name.trim() || copy.fallback }),
  );
  const text = [mail.hello, '', ...lines, '', mail.tip, '', mail.outro].join(
    '\n',
  );
  const html =
    `<p>${mail.hello}</p><ul>` +
    lines.map((l) => `<li>${escapeHtml(l)}</li>`).join('') +
    `</ul><p>${escapeHtml(mail.tip)}</p>` +
    `<p style="color:#666;font-size:12px">${escapeHtml(mail.outro)}</p>`;
  return { subject: `Sargow: ${copy.title}`, text, html };
}
