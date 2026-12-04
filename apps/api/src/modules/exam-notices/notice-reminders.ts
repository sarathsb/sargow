/** When a followed notice reminds. Pure: no I/O. */
export const REMIND_DAYS_BEFORE = [3, 1];

export function reminderDates(today: Date): Date[] {
  return REMIND_DAYS_BEFORE.map(
    (n) => new Date(today.getTime() + n * 86_400_000),
  );
}

const WHAT = {
  APPLY_LAST: { en: 'Last date to apply', ml: 'അപേക്ഷിക്കാനുള്ള അവസാന തീയതി' },
  EXAM: { en: 'Exam day', ml: 'പരീക്ഷാ ദിവസം' },
  SCHOLARSHIP: {
    en: 'Scholarship last date',
    ml: 'സ്കോളർഷിപ്പ് അവസാന തീയതി',
  },
  FEE_LAST: { en: 'Fee last date', ml: 'ഫീസ് അടയ്ക്കാനുള്ള അവസാന തീയതി' },
  RESULT: { en: 'Result day', ml: 'ഫല ദിവസം' },
};

export function reminderText(
  kind: keyof typeof WHAT,
  title: unknown,
  daysLeft: number,
) {
  const t = (title ?? {}) as { en?: string; ml?: string };
  const when =
    daysLeft === 1
      ? { en: 'tomorrow', ml: 'നാളെ' }
      : { en: `in ${daysLeft} days`, ml: `${daysLeft} ദിവസത്തിൽ` };
  return {
    title: {
      en: `${WHAT[kind].en}: ${when.en}`,
      ml: `${WHAT[kind].ml}: ${when.ml}`,
    },
    body: { en: t.en || t.ml || '', ml: t.ml || t.en || '' },
  };
}
