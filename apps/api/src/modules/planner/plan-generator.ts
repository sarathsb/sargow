/**
 * Study plan generator. Pure and deterministic: no I/O, no clock.
 * Dates are IST calendar days as `YYYY-MM-DD` strings.
 *
 * How it works:
 * 1. Every plan day gets a capacity in 30-minute slots (weekday / holiday hours, breaks remove or lower it).
 * 2. Slots go to subjects in time order. A subject's weight is topics x (6 - confidence), so weaker and bigger
 *    subjects get more time. A subject takes no slots on or after its own exam date.
 * 3. Per subject, slots before its revision window walk through the chapters in order; slots in the last
 *    REVISION_DAYS days before its exam cycle through the chapters again as revision.
 */

export const SLOT_MIN = 30;
export const REVISION_DAYS = 10;
export const MAX_DAILY_HOURS = 12;

export type BreakKind = 'PRACTICAL' | 'MODEL_EXAM' | 'STUDY_LEAVE' | 'VACATION';

export type GenBreak = { kind: BreakKind; from: string; to: string };

export type GenSubject = {
  subjectId: string;
  /** 1 (weak) to 5 (strong). */
  confidence: number;
  /** First day of this subject's exam; no study is planned on or after it. Null = end of the plan. */
  examDate: string | null;
  /** Chapters in teaching order. */
  topicIds: string[];
  /** Chapters already studied (a re-plan). They are revised, not studied again. */
  doneTopicIds?: string[];
  /** Chapters with a practice quiz: their first revision slot includes it. */
  quizTopicIds?: string[];
  /** Chapters the learner does badly in: more time, revised first. */
  weakTopicIds?: string[];
};

export type GenInput = {
  /** Planning starts on the later of this and `startsOn`. */
  today: string;
  startsOn: string;
  endsOn: string;
  weekdayHours: number;
  holidayHours: number;
  saturdayHoliday: boolean;
  /** Weekly day with no study, 0 = Sunday. Null or absent = none. */
  restDay?: number | null;
  breaks: GenBreak[];
  subjects: GenSubject[];
};

export type GenItem = {
  date: string;
  subjectId: string;
  topicId: string;
  durationMin: number;
  revision: boolean;
  /** Practise with the chapter's quiz (only ever on revision items). */
  quiz?: boolean;
};

export type GenResult = {
  items: GenItem[];
  /** Subjects that got no chapters to plan (nothing published yet). */
  subjectsWithoutTopics: string[];
  /** Chapters that did not fit in the time available. */
  uncoveredTopicIds: string[];
};

const DAY_MS = 86_400_000;

export const parseDay = (d: string): number => Date.parse(`${d}T00:00:00.000Z`);
export const formatDay = (ms: number): string =>
  new Date(ms).toISOString().slice(0, 10);
export const addDays = (d: string, n: number): string =>
  formatDay(parseDay(d) + n * DAY_MS);

/** 0 = Sunday ... 6 = Saturday. */
const weekday = (d: string): number => new Date(parseDay(d)).getUTCDay();

export function dayCapacityMin(
  day: string,
  input: Pick<
    GenInput,
    'weekdayHours' | 'holidayHours' | 'saturdayHoliday' | 'breaks' | 'restDay'
  >,
): number {
  const brk = input.breaks.find((b) => day >= b.from && day <= b.to);
  if (brk && brk.kind !== 'STUDY_LEAVE') return 0;
  const dow = weekday(day);
  if (dow === input.restDay) return 0;
  const holiday = dow === 0 || (dow === 6 && input.saturdayHoliday);
  const hours =
    brk?.kind === 'STUDY_LEAVE' || holiday
      ? input.holidayHours
      : input.weekdayHours;
  const capped = Math.min(Math.max(hours, 0), MAX_DAILY_HOURS);
  return Math.floor((capped * 60) / SLOT_MIN) * SLOT_MIN;
}

export function generatePlan(input: GenInput): GenResult {
  const first = input.today > input.startsOn ? input.today : input.startsOn;
  const subjectsWithoutTopics = input.subjects
    .filter((s) => s.topicIds.length === 0)
    .map((s) => s.subjectId);
  const subjects = input.subjects
    .filter((s) => s.topicIds.length > 0)
    .map((s) => ({
      ...s,
      // Study on the exam day itself is not planned, so the cut-off is the exam day.
      cutoff: s.examDate ?? addDays(input.endsOn, 1),
      weight: s.topicIds.length * (6 - clampConfidence(s.confidence)),
    }));

  // 1. Slots per day.
  const slots: { day: string; subjectIdx: number }[] = [];
  const given = subjects.map(() => 0);
  for (let day = first; day <= input.endsOn; day = addDays(day, 1)) {
    const count = dayCapacityMin(day, input) / SLOT_MIN;
    for (let i = 0; i < count; i++) {
      // 2. Most behind its share first; ties go to the heavier subject, then input order.
      let best = -1;
      let bestRatio = Infinity;
      subjects.forEach((s, idx) => {
        if (day >= s.cutoff) return;
        const ratio = given[idx] / s.weight;
        if (
          ratio < bestRatio ||
          (ratio === bestRatio && best >= 0 && s.weight > subjects[best].weight)
        ) {
          best = idx;
          bestRatio = ratio;
        }
      });
      if (best < 0) break;
      given[best]++;
      slots.push({ day, subjectIdx: best });
    }
  }

  // 3. Turn each subject's slots into chapters.
  const perSubject = subjects.map(() => [] as string[]);
  slots.forEach((s) => perSubject[s.subjectIdx].push(s.day));

  const assigned: GenItem[] = [];
  const covered = new Set<string>();
  subjects.forEach((s, idx) => {
    const days = perSubject[idx];
    // A short run-up studies first: revision takes at most a third of the days left.
    const spanDays = Math.round(
      (parseDay(s.cutoff) - parseDay(first)) / DAY_MS,
    );
    const revisionDays = Math.min(REVISION_DAYS, Math.floor(spanDays / 3));
    const revisionFrom = addDays(s.cutoff, -revisionDays);
    const studyCount = days.filter((d) => d < revisionFrom).length;
    // With no study slots (a short plan) everything is revision-style cycling.
    const topics = s.topicIds;
    const done = new Set(s.doneTopicIds ?? []);
    const weak = new Set(s.weakTopicIds ?? []);
    const pending = topics.filter((t) => !done.has(t));
    // A weak chapter counts twice, but only when every chapter still fits.
    const doubled = pending.flatMap((t) => (weak.has(t) ? [t, t] : [t]));
    const studyTopics = doubled.length <= studyCount ? doubled : pending;
    const revisionCycle = [...topics.filter((t) => weak.has(t)), ...topics];
    done.forEach((t) => covered.add(t));
    let studySeen = 0;
    let revisionSeen = 0;
    days.forEach((day) => {
      const revision = studyTopics.length === 0 || day >= revisionFrom;
      let topicId: string;
      if (!revision) {
        const t = Math.min(
          studyTopics.length - 1,
          Math.floor((studySeen * studyTopics.length) / studyCount),
        );
        // Few slots: each slot is a new chapter, in order.
        topicId = studyTopics[studyCount < studyTopics.length ? studySeen : t];
        studySeen++;
        covered.add(topicId);
      } else {
        topicId = revisionCycle[revisionSeen % revisionCycle.length];
        revisionSeen++;
        covered.add(topicId);
      }
      assigned.push({
        date: day,
        subjectId: s.subjectId,
        topicId,
        durationMin: SLOT_MIN,
        revision,
      });
    });
  });

  // Merge neighbouring slots of one chapter on one day. Stable order: date, then subject input order.
  const order = new Map(subjects.map((s, i) => [s.subjectId, i]));
  assigned.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (order.get(a.subjectId) ?? 0) - (order.get(b.subjectId) ?? 0),
  );
  const items: GenItem[] = [];
  for (const it of assigned) {
    const last = items[items.length - 1];
    if (
      last &&
      last.date === it.date &&
      last.topicId === it.topicId &&
      last.revision === it.revision
    ) {
      last.durationMin += it.durationMin;
    } else {
      items.push({ ...it });
    }
  }

  const withQuiz = addQuizItems(
    items,
    new Set(input.subjects.flatMap((s) => s.quizTopicIds ?? [])),
  );

  const uncoveredTopicIds = subjects
    .flatMap((s) => s.topicIds)
    .filter((t) => !covered.has(t));
  return { items: withQuiz, subjectsWithoutTopics, uncoveredTopicIds };
}

/**
 * The first revision item of a chapter gives one slot to its quiz: the end of a longer item, or all of a
 * one-slot item. Study time per day does not change.
 */
function addQuizItems(items: GenItem[], quizTopics: Set<string>): GenItem[] {
  const left = new Set(quizTopics);
  return items.flatMap((it) => {
    if (!it.revision || !left.delete(it.topicId)) return [it];
    const quiz = { ...it, durationMin: SLOT_MIN, quiz: true };
    return it.durationMin > SLOT_MIN
      ? [{ ...it, durationMin: it.durationMin - SLOT_MIN }, quiz]
      : [quiz];
  });
}

function clampConfidence(c: number): number {
  return Math.min(5, Math.max(1, Math.round(c)));
}
