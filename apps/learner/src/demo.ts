import { ApiError, type LearnerApi, type RequestOptions } from './api';
import { copy, dayKey } from './data';
import type {
  Answer, Article, AttemptStart, Bookmark, Booking, LiveClass, Material, MaterialAccess, Notification,
  Page, PlannerItem, Profile, Progress, Question, Quiz, QuizResult, SearchItem, Task, TrackDetail, Tutor,
} from './types';

const words = (en: string, ml?: string) => ({ en, ml });
const now = Date.now();
const after = (minutes: number) => new Date(now + minutes * 60_000).toISOString();
const today = dayKey();
const todayAt = (time: string) => new Date(`${today}T${time}:00+05:30`).toISOString();

export const demoProfile: Profile = {
  id: 'preview', displayName: 'Ananya Nair', email: null, locale: 'en',
  preference: { dailyStudyTargetMin: 45, onboardingCompleted: true },
};

const light = {
  id: 'light', slug: 'light-and-electricity', name: words('Light & Electricity', 'പ്രകാശവും വൈദ്യുതിയും'),
  description: words('Explore how light reflects and how electric current moves through a circuit.'),
};
const physics = { id: 'physics', slug: 'physics', name: words('Physics', 'ഭൗതികശാസ്ത്രം') };
const school = {
  id: 'sslc', slug: 'ker-scert-10-en', name: words('Kerala SSLC · Class 10', 'കേരള എസ്.എസ്.എൽ.സി.'),
  description: words('Study Kerala SCERT subjects chapter by chapter, then practise with chapter quizzes.'),
  level: 'HS', category: { id: 'scert', slug: 'scert', name: words('Kerala SCERT') },
};
const psc = {
  id: 'psc', slug: 'kerala-psc', name: words('Kerala PSC Foundation'),
  description: words('Build a foundation in general knowledge and everyday science.'), level: 'COMPETITIVE',
};
const tracks: TrackDetail[] = [
  { ...school, subjects: [{ ...physics, topics: [light] }] },
  { ...psc, subjects: [{ id: 'gk', slug: 'gk', name: words('General knowledge'), topics: [
    { id: 'everyday-science', slug: 'everyday-science', name: words('Everyday Science') },
  ] }] },
];

export const demoChapter = { id: light.id, title: light.name, subject: physics.name, trackTitle: school.name, track: school.slug };

const daily: Quiz = {
  id: 'daily-light', title: words('Daily Science Sprint'), description: words('Put your understanding of light and circuits to the test.'),
  durationSec: 300, totalMarks: 4, isPremium: false, isDaily: true, _count: { questions: 4 }, exam: school,
};
const chapterQuiz: Quiz = {
  ...daily, id: 'light-quiz', title: words('Light & Electricity Checkpoint'), isDaily: false,
};
const mocks: Quiz[] = [{
  ...daily, id: 'sslc-mock', title: words('SSLC Physics Mini Mock'), isDaily: false, durationSec: 480, paperType: 'MODEL',
}];
const notes: Material[] = [
  { id: 'reflection-note', title: words('Reflection of Light'), description: words('Plane mirrors, the normal and the law of reflection.'), kind: 'NOTE', materialType: 'NOTE', isPremium: false, exam: school, topic: light },
  { id: 'circuits-map', title: words('Electric Circuits Concept Map'), description: words('See how current, voltage and resistance connect.'), kind: 'CONCEPT_MAP', materialType: 'CONCEPT_MAP', isPremium: false, exam: school, topic: light },
];
const materialContent: Record<string, MaterialAccess> = {
  'reflection-note': {
    delivery: 'text',
    body: words('Reflection happens when light bounces off a surface. A plane mirror produces a virtual image that is upright and the same size as the object.\n\nThe normal is a line drawn perpendicular to the mirror at the point where the ray hits. Measure both angles from this line. The angle of incidence equals the angle of reflection.\n\nTry it: Draw a ray striking a mirror at 35° to the normal. The reflected ray also makes a 35° angle with the normal, on the other side.'),
  },
  'circuits-map': {
    delivery: 'map',
    conceptMap: {
      nodes: [
        { id: 'voltage', label: words('Voltage') },
        { id: 'current', label: words('Current') },
        { id: 'resistance', label: words('Resistance') },
      ],
      edges: [
        { from: 'voltage', to: 'current', label: words('drives') },
        { from: 'resistance', to: 'current', label: words('opposes') },
      ],
    },
  },
};

const quizContent = [
  {
    stem: 'A ray strikes a plane mirror at 30° to the normal. What is the angle of reflection?',
    options: ['15°', '30°', '60°', '90°'], correct: 'B',
    explanation: 'The angle of reflection equals the angle of incidence. Both are measured from the normal.',
  },
  {
    stem: 'Which quantity is measured in amperes?',
    options: ['Resistance', 'Voltage', 'Electric current', 'Electrical energy'], correct: 'C',
    explanation: 'An ampere is the SI unit of electric current.',
  },
  {
    stem: 'What happens to current when resistance is doubled at constant voltage?',
    options: ['It halves', 'It doubles', 'It stays the same', 'It becomes zero'], correct: 'A',
    explanation: 'Ohm’s law gives I = V ÷ R. With voltage fixed, twice the resistance gives half the current.',
  },
  {
    stem: 'Which material is the best electrical conductor?',
    options: ['Glass', 'Dry wood', 'Rubber', 'Copper'], correct: 'D',
    explanation: 'Copper conducts electricity well, which is why it is widely used in wiring.',
  },
];

const questions: Question[] = quizContent.map((question, index) => ({
  id: `preview-q${index + 1}`, stem: words(question.stem), type: 'SINGLE', marks: 1,
  options: question.options.map((title, option) => ({
    id: `q${index}-${option}`, key: String.fromCharCode(65 + option), text: words(title),
  })),
}));

const demoClass: LiveClass = {
  id: 'physics-live', title: 'Physics doubt-clearing class', description: 'Bring your questions about mirrors and circuits to a live revision session.',
  subject: 'Physics', kind: 'GROUP', status: 'SCHEDULED',
  priceInPaise: 0, startsAt: after(1440), endsAt: after(1485), seatsLeft: 12,
  teacher: { id: 'meera', user: { displayName: 'Meera Thomas' } }, join: { open: false, opensAt: after(1425) },
};

const tutor: Tutor = {
  id: 'meera', name: 'Meera Thomas', headline: 'Kerala SSLC physics tutor',
  bio: 'Meera helps learners connect physics concepts with examples from everyday life.',
  subjects: ['Physics', 'Science'], languages: ['English', 'Malayalam'], levels: ['HS'], experienceYears: 8,
  ratingAvg: '4.8', ratingCount: 24, fromPriceInPaise: 0,
  offerings: [{ id: 'intro', title: 'Introductory physics session', subject: 'Physics', durationMinutes: 30, priceInPaise: 0, isTrial: true }],
  upcomingClasses: [demoClass],
};

const article: Article = {
  id: 'active-recall', slug: 'active-recall', title: words('How to use active recall after a lesson'),
  excerpt: words('Put your notes away and try to explain what you just learned.'),
  body: words('Start with one topic. Close your book and write three things you remember. Check your notes to see what you missed, then turn each gap into a short question.\n\nTry those questions the next day without looking at your answers. Spend extra time on the ideas that are still hard to explain.'),
  publishedAt: after(-1440),
};

function page<T>(items: T[]): Page<T> {
  return { items, meta: { page: 1, totalPages: items.length ? 1 : 0, total: items.length, limit: 20 } };
}

/** Sample data stays in this browser tab and never handles account requests. */
export function createDemoApi(): LearnerApi {
  let profile = demoProfile;
  let planner: PlannerItem[] = [
    { id: 'revise', title: 'Revise reflection of light', notes: null, scheduledAt: todayAt('17:00'), status: 'PENDING' },
    { id: 'practice', title: 'Finish the daily science quiz', notes: null, scheduledAt: todayAt('18:30'), status: 'PENDING' },
    { id: 'read', title: 'Read your physics notes', notes: null, scheduledAt: todayAt('09:00'), status: 'DONE' },
  ];
  let bookmarks: Bookmark[] = [{ id: 'sample-bookmark', entityId: notes[0].id, entityType: 'MATERIAL', title: notes[0].title }];
  let notifications: Notification[] = [{
    id: 'daily-reminder', title: 'Your daily quiz is ready', body: 'Try the Daily Science Sprint in Practice.',
    readAt: null, createdAt: after(-20),
  }];
  const attempts = new Map<string, AttemptStart>();
  const results = new Map<string, QuizResult>();
  let bookings: Booking[] = [];
  let studySeconds = 22 * 60;

  function resolve(resource: string, { method = 'GET', body }: RequestOptions = {}): unknown {
    const url = new URL(resource, 'https://preview.invalid');
    const parts = url.pathname.split('/').slice(1).map(decodeURIComponent);
    const [root, id, action, attemptId] = parts;
    const path = url.pathname;
    const quizResults = [...results.values()];
    const availableClasses = [{ ...demoClass, myBooking: bookings.find((row) => row.sessionId === demoClass.id && row.status === 'CONFIRMED') ?? null }];

    if (path === '/users/me') {
      if (method === 'PATCH') profile = { ...profile, ...body };
      return profile;
    }
    if (path === '/users/me/preferences') {
      if (method === 'PATCH') profile = { ...profile, preference: { ...profile.preference!, ...body } };
      return profile.preference;
    }
    if (path === '/home') {
      return {
        learner: { displayName: profile.displayName, streak: 5, xp: 1240 + quizResults.length * 20, level: 3 },
        preference: profile.preference, dailyQuiz: daily,
        dailyGoalMinutes: profile.preference?.dailyStudyTargetMin ?? 45,
        recommendedMaterials: notes, recommendedMocks: mocks,
        weakTopics: [{ topicId: light.id, name: light.name, examSlug: school.slug, accuracy: 68 }],
      };
    }
    if (path === '/me/today') {
      const tasks: Task[] = planner.filter((item) => item.status !== 'CANCELLED' && item.scheduledAt && dayKey(item.scheduledAt) === today)
        .map((item) => ({
          id: item.id, title: item.title, kind: 'PLANNER', dueAt: item.scheduledAt,
          status: item.status === 'DONE' ? 'DONE' : 'TODO', route: '/planner',
        }));
      return { date: today, tasks, streak: 5, log: {
        date: today, activeMinutes: Math.floor(studySeconds / 60), quizzesDone: quizResults.length,
        questionsAnswered: quizResults.reduce((n, row) => n + (row.attempt.correctCount ?? 0) + (row.attempt.wrongCount ?? 0), 0),
        correctCount: quizResults.reduce((n, row) => n + (row.attempt.correctCount ?? 0), 0),
        tasksDue: tasks.length, tasksDone: tasks.filter((task) => task.status === 'DONE').length,
      } };
    }
    if (path === '/me/study-time') {
      studySeconds += (body as { seconds: number }).seconds;
      return { saved: true };
    }
    if (path === '/progress') {
      const focus = { topicId: light.id, topic: { ...light, subject: { ...physics, exam: school } }, accuracy: 68, masteryScore: 68, questionsAttempted: 25 };
      const progress: Progress = {
        accuracy: 78, weeklyMinutes: 138, xp: { totalXp: 1240 + quizResults.length * 20, level: 3 },
        streak: { currentStreak: 5, longestStreak: 12 }, topicProgress: [focus], weakTopics: [focus], strongTopics: [],
        recentAttempts: [...results.entries()].reverse().map(([key, row]) => {
          const [kind, quizId] = key.split('/');
          return { id: row.attempt.id, type: kind === 'quizzes' ? 'QUIZ' : 'MOCK_TEST', quizId: kind === 'quizzes' ? quizId : null,
            mockTestId: kind === 'quizzes' ? null : quizId, score: row.attempt.score ?? null, maxScore: row.attempt.maxScore ?? null,
            accuracy: row.attempt.accuracy ?? null, submittedAt: new Date().toISOString() };
        }),
      };
      return progress;
    }
    if (root === 'exams') {
      if (id === 'groups' || id === 'levels') return { items: [
        { code: 'HS', level: 'HS', name: words('High School', 'ഹൈസ്കൂൾ'), caption: 'Class 8–10' },
        { code: 'COMPETITIVE', level: 'COMPETITIVE', name: words('Competitive exams', 'മത്സര പരീക്ഷകൾ'), caption: 'PSC · SSC' },
      ] };
      if (id) return tracks.find((track) => track.slug === id) ?? null;
      const level = url.searchParams.get('level');
      return page(tracks.filter((track) => !level || track.level === level));
    }
    if (root === 'study-materials') {
      if (action === 'access' && id in materialContent) return materialContent[id];
      if (id) return notes.find((note) => note.id === id) ?? null;
      const topicId = url.searchParams.get('topicId');
      return page(notes.filter((note) => !topicId || topicId === note.topic?.id));
    }
    if (path === '/gk/today') return { text: words('Sound travels faster in water than in air.', 'വായുവിനേക്കാൾ വേഗത്തിൽ ശബ്ദം വെള്ളത്തിലൂടെ സഞ്ചരിക്കുന്നു.'), category: 'Science' };
    if (path === '/questions/pyq') return [];
    if (root === 'quizzes' || root === 'mock-tests') {
      if (id === 'daily') return daily;
      if (!id) {
        if (root === 'mock-tests') {
          const examSlug = url.searchParams.get('examSlug');
          const paperType = url.searchParams.get('paperType');
          return page(mocks.filter((item) => (!examSlug || item.exam?.slug === examSlug)
            && (!paperType || item.paperType === paperType || (paperType === 'ANY' && Boolean(item.paperType)))));
        }
        const topicId = url.searchParams.get('topicId');
        return !topicId || topicId === light.id ? [chapterQuiz] : [];
      }
      const quiz = [...mocks, daily, chapterQuiz].find((item) => item.id === id);
      if (!quiz) throw new ApiError('Practice set not found.', 404);
      if (!action) return quiz;
      const key = `${root}/${id}`;
      if (action === 'attempts' && parts[4] === 'review' && attemptId) {
        const result = results.get(`${key}/${attemptId}`);
        if (!result) throw new ApiError('This attempt is no longer in the preview.', 404);
        return result;
      }
      if (action === 'start') {
        const existing = attempts.get(key);
        if (existing) return { ...existing, serverNow: new Date().toISOString() };
        const next = {
          attempt: { id: crypto.randomUUID(), startedAt: new Date().toISOString(), durationSec: quiz.durationSec ?? null, status: 'IN_PROGRESS' },
          questions, savedAnswers: [], endsAt: new Date(Date.now() + (quiz.durationSec ?? 300) * 1000).toISOString(),
          serverNow: new Date().toISOString(),
        };
        attempts.set(key, next);
        return next;
      }
      const attempt = attempts.get(key);
      const payload = body as { attemptId: string; answers: Answer[] };
      const completed = quizResults.find((row) => row.attempt.id === payload.attemptId);
      if (completed && action === 'submit') return completed;
      if (!attempt || attempt.attempt.id !== payload.attemptId) throw new ApiError('This attempt has ended.', 404);
      if (action === 'progress') {
        const all = new Map(attempt.savedAnswers.map((answer) => [answer.questionId, answer]));
        payload.answers.forEach((answer) => all.set(answer.questionId, answer));
        attempt.savedAnswers = [...all.values()];
        return { saved: true };
      }
      if (action === 'submit') {
        const picked = new Map([...attempt.savedAnswers, ...payload.answers].map((answer) => [answer.questionId, answer]));
        const review = questions.map((question, index) => {
          const selectedKeys = picked.get(question.id)?.selectedKeys ?? [];
          return {
            questionId: question.id, stem: question.stem, options: question.options, selectedKeys,
            correctKeys: [quizContent[index].correct], explanation: words(quizContent[index].explanation),
            isCorrect: selectedKeys.length ? selectedKeys.includes(quizContent[index].correct) : null,
          };
        });
        const correct = review.filter((row) => row.isCorrect).length;
        const wrong = review.filter((row) => row.isCorrect === false).length;
        const result: QuizResult = {
          attempt: {
            ...attempt.attempt, status: 'SUBMITTED', score: correct, maxScore: questions.length,
            correctCount: correct, wrongCount: wrong, skippedCount: questions.length - correct - wrong,
            accuracy: correct + wrong ? Math.round(correct / (correct + wrong) * 100) : 0,
          },
          quiz, review,
        };
        results.set(`${key}/${result.attempt.id}`, result);
        attempts.delete(key);
        return result;
      }
    }
    if (root === 'planner') {
      if (method === 'GET') return planner;
      if (method === 'POST') {
        const item = { id: crypto.randomUUID(), status: 'PENDING', ...(body as Omit<PlannerItem, 'id' | 'status'>) } satisfies PlannerItem;
        planner = [...planner, item];
        return item;
      }
      if (method === 'DELETE') planner = planner.filter((item) => item.id !== id);
      if (method === 'PATCH') planner = planner.map((item) => item.id === id ? { ...item, ...(action === 'done' ? { status: 'DONE' } : body) } : item);
      return planner.find((item) => item.id === id);
    }
    if (id === 'me' && action === 'bookmarks') {
      if (method === 'POST') bookmarks = [...bookmarks, { id: crypto.randomUUID(), ...(body as Omit<Bookmark, 'id'>) }];
      if (method === 'DELETE') bookmarks = bookmarks.filter((row) => row.id !== attemptId);
      return bookmarks;
    }
    if (id === 'me' && action?.startsWith('notification')) {
      if (path.endsWith('/unread-count')) return { unreadCount: notifications.filter((row) => !row.readAt).length };
      if (method !== 'GET') notifications = notifications.map((row) => (
        attemptId === 'read-all' || row.id === attemptId ? { ...row, readAt: new Date().toISOString() } : row
      ));
      return notifications;
    }
    if (root === 'live-classes') {
      if (!id) {
        const search = (url.searchParams.get('search') ?? '').toLowerCase();
        const kind = url.searchParams.get('kind');
        return page(availableClasses.filter((row) => (!kind || row.kind === kind) &&
          `${copy(row.title)} ${row.subject ?? ''}`.toLowerCase().includes(search)));
      }
      if (action === 'enroll') {
        const booking = { id: 'demo-group-booking', sessionId: demoClass.id, status: 'CONFIRMED', priceInPaise: 0, session: demoClass };
        bookings = [...bookings.filter((row) => row.id !== booking.id), booking];
        return { booking, checkout: null };
      }
      return availableClasses[0];
    }
    if (root === 'teachers') {
      if (action === 'slots') return { days: [{ date: dayKey(after(2880)), slots: [2880, 3000, 3120].map(after) }] };
      if (id) return tutor;
      const search = (url.searchParams.get('search') ?? '').toLowerCase();
      const language = url.searchParams.get('language');
      const level = url.searchParams.get('level');
      const price = url.searchParams.get('maxPriceInPaise');
      const matches = `${tutor.name} ${tutor.headline} ${tutor.bio} ${tutor.subjects.join(' ')}`.toLowerCase().includes(search) &&
        (!language || tutor.languages.includes(language)) && (!level || tutor.levels?.includes(level)) &&
        (price == null || tutor.offerings?.some((offering) => offering.priceInPaise <= Number(price)));
      return page(matches ? [tutor] : []);
    }
    if (root === 'bookings') {
      if (method === 'GET' && id === 'mine') return page(bookings.filter((row) => url.searchParams.get('scope') === 'past' ? row.status === 'CANCELLED' : row.status === 'CONFIRMED'));
      if (!id && method === 'POST') {
        const slot = body as { startsAt: string };
        const session = { ...demoClass, id: 'preview-private', title: 'Introductory physics session', startsAt: slot.startsAt, endsAt: new Date(Date.parse(slot.startsAt) + 30 * 60_000).toISOString() };
        const booking = { id: crypto.randomUUID(), status: 'CONFIRMED', sessionId: session.id, priceInPaise: 0, session };
        bookings = [...bookings, booking];
        return { booking, checkout: null };
      }
      if (action === 'cancel') bookings = bookings.map((row) => row.id === id ? { ...row, status: 'CANCELLED' } : row);
      const booking = bookings.find((row) => row.id === id);
      if (!booking) throw new ApiError('Booking not found.', 404);
      return { ...booking, canJoin: false, cancel: { allowed: booking.status === 'CONFIRMED', refundInPaise: 0 } };
    }
    if (root === 'leaderboard') {
      return [
        { userId: 'r1', rank: 1, score: 68, user: { displayName: 'PhysicsOwl' } },
        { userId: 'r2', rank: 2, score: 63, user: { displayName: 'StudyBee' } },
        { userId: 'preview', rank: 3, score: 59, user: { displayName: 'BlueNotebook' } },
      ];
    }
    if (root === 'blogs') return id ? article : page([article]);
    if (root === 'feed') return page([]);
    if (path === '/subscription/plans') return [];
    if (path === '/subscription') return null;
    if (path === '/payments/mine') return [];
    if (path === '/me/roles') return { student: true, needsBirthYear: false, limited: false, parentOf: [], pendingConfirmations: [], teacherIn: [] };
    if (path === '/family/invites' || path === '/family/links') return [];
    if (root === 'search') {
      const q = url.searchParams.get('q')?.toLowerCase() ?? '';
      const toItem = (type: SearchItem['type'], row: { id: string; title: Material['title']; slug?: string }): SearchItem => ({ type, id: row.id, slug: row.slug ?? row.id, title: copy(row.title) });
      const items = [
        ...tracks.map((row) => toItem('exam', { ...row, title: row.name })),
        ...notes.map((row) => toItem('material', row)),
        ...[daily, chapterQuiz].map((row) => toItem('quiz', row)),
        ...mocks.map((row) => toItem('mock', row)),
        toItem('blog', article),
      ];
      return { items: items.filter((row) => row.title.toLowerCase().includes(q)) };
    }
    throw new ApiError('This page has no sample data.', 404);
  }

  return {
    async request<T>(path: string, options?: RequestOptions) {
      options?.signal?.throwIfAborted();
      return resolve(path, options) as T;
    },
    async file() {
      throw new ApiError('This file is available in the signed-in workspace.', 404);
    },
  };
}
