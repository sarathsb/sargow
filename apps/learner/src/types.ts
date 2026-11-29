export type Localized = string | { en?: string; ml?: string } | null;
export type Locale = 'en' | 'ml';
export type Decimal = string | number;

export interface Page<T> {
  items: T[];
  meta: { page: number; totalPages: number; total: number; limit: number };
}

export interface Preferences {
  dailyStudyTargetMin: number;
  onboardingCompleted: boolean;
  preferMalayalam?: boolean;
  birthYear?: number | null;
  streakReminders?: boolean;
  preferredExamIds?: string[];
}

export interface Profile {
  id: string;
  displayName: string | null;
  email: string | null;
  phone?: string | null;
  locale?: string;
  preference: Preferences | null;
}

export interface StudyLog {
  date: string;
  activeMinutes: number;
  quizzesDone: number;
  questionsAnswered: number;
  correctCount: number;
  tasksDue: number;
  tasksDone: number;
}

export interface Task {
  id: string;
  kind: 'TEST' | 'HOMEWORK' | 'PLANNER' | 'SUGGESTED';
  title: string;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'OVERDUE';
  dueAt: string | null;
  route: string;
  orgId?: string;
}

export interface Today {
  date: string;
  tasks: Task[];
  log: StudyLog;
  streak: number;
}

export interface PlannerItem {
  id: string;
  title: string;
  notes: string | null;
  scheduledAt: string | null;
  status: 'PENDING' | 'DONE' | 'CANCELLED';
}

export interface Bookmark {
  id: string;
  entityId: string;
  entityType: string;
  title: Localized;
  meta?: { examSlug?: string; trackSlug?: string; slug?: string };
}

export interface Named {
  id: string;
  slug: string;
  name: Localized;
}

export interface Track extends Named {
  description?: Localized;
  level?: string | null;
  category?: Named | null;
  isPremium?: boolean;
}

export interface Subject extends Named {
  topics: Topic[];
}

export interface Topic extends Named {
  description?: Localized;
}

export type TrackDetail = Track & { subjects: Subject[] };

export interface LastChapter {
  id: string;
  title: Localized;
  subject: Localized;
  trackTitle: Localized;
  track: string;
}

export interface Material {
  id: string;
  title: Localized;
  description?: Localized;
  kind?: string | null;
  materialType: string;
  isPremium: boolean;
  exam?: Named | null;
  topic?: Named | null;
}

export interface ConceptMap {
  nodes: { id: string; label: Localized }[];
  edges: { from: string; to: string; label?: Localized }[];
}

export type MaterialAccess =
  | { delivery: 'text'; body: Localized }
  | { delivery: 'map'; conceptMap: ConceptMap }
  | { delivery: 'embed'; url: string }
  | { delivery: 'file'; url: string; requiresAuth: boolean; mimeType: string; fileName: string | null };

export interface Quiz {
  id: string;
  title: Localized;
  description?: Localized;
  quizType?: string;
  durationSec?: number | null;
  totalMarks: Decimal;
  isPremium: boolean;
  isDaily?: boolean;
  maxAttempts?: number | null;
  negativeMarking?: Decimal | boolean;
  opensAt?: string | null;
  closesAt?: string | null;
  exam?: Named | null;
  _count?: { questions: number };
}

export interface Option {
  id: string;
  key: string;
  text: Localized;
}

export interface Question {
  id: string;
  stem: Localized;
  type: string;
  marks: Decimal;
  options: Option[];
}

export interface PastQuestion {
  id: string;
  year: number;
  stem: Localized;
  explanation: Localized;
  source?: string | null;
  locked?: boolean;
}

export interface Answer {
  questionId: string;
  selectedKeys: string[];
  markedForReview?: boolean;
}

export interface Attempt {
  id: string;
  startedAt: string;
  durationSec: number | null;
  status: string;
  score?: Decimal | null;
  maxScore?: Decimal | null;
  accuracy?: Decimal | null;
  correctCount?: number;
  wrongCount?: number;
  skippedCount?: number;
  timeTakenSec?: number | null;
}

export interface ReviewItem extends Answer {
  stem: Localized;
  explanation?: Localized;
  options: Option[];
  correctKeys: string[];
  isCorrect: boolean | null;
}

export interface QuizResult {
  attempt: Attempt;
  review: ReviewItem[];
  quiz?: { title: Localized };
  mockTest?: { title: Localized };
}

export interface AttemptStart {
  attempt: Attempt;
  questions: Question[];
  savedAnswers: Answer[];
  endsAt: string | null;
  serverNow: string;
}

export interface TopicProgress {
  topicId: string;
  topic: Named & { subject: Named & { exam: { slug: string } } };
  accuracy: Decimal;
  masteryScore: Decimal;
  questionsAttempted: number;
}

export interface RecentAttempt {
  id: string;
  type: string;
  score: Decimal | null;
  maxScore: Decimal | null;
  accuracy: Decimal | null;
  submittedAt: string;
  quizId: string | null;
  mockTestId: string | null;
}

export interface Progress {
  streak: { currentStreak: number; longestStreak: number } | null;
  xp: { totalXp: number; level: number } | null;
  accuracy: number | null;
  weeklyMinutes: number;
  topicProgress: TopicProgress[];
  weakTopics: TopicProgress[];
  strongTopics: TopicProgress[];
  recentAttempts: RecentAttempt[];
}

export interface Dashboard {
  learner: { displayName: string | null; streak: number; xp: number; level: number };
  preference: Preferences;
  dailyQuiz: Quiz | null;
  weakTopics: { topicId: string; name: Localized; accuracy: number; examSlug: string }[];
  recommendedMaterials: Material[];
  recommendedMocks: Quiz[];
  dailyGoalMinutes: number;
}

export interface LiveClass {
  id: string;
  title: Localized;
  description?: Localized;
  startsAt: string;
  endsAt: string;
  priceInPaise: number;
  kind?: string;
  status?: string;
  subject?: string | null;
  capacity?: number | null;
  seatsLeft?: number | null;
  teacher?: { id: string; user?: { displayName: string | null } } | null;
  myBooking?: { id: string; status: string } | null;
  join?: { open: boolean; opensAt?: string; closesAt?: string };
}

export interface Offering {
  id: string;
  title: string;
  subject: string | null;
  durationMinutes: number;
  priceInPaise: number;
  isTrial: boolean;
}

export interface Tutor {
  id: string;
  name: string;
  headline: string | null;
  bio?: string | null;
  subjects: string[];
  languages: string[];
  experienceYears: number;
  fromPriceInPaise?: number | null;
  ratingAvg: Decimal | null;
  ratingCount: number;
  offerings?: Offering[];
  upcomingClasses?: LiveClass[];
}

export interface Booking {
  id: string;
  status: string;
  sessionId: string;
  session: LiveClass;
  priceInPaise: number;
  canJoin?: boolean;
  canReview?: boolean;
  review?: { rating: number; comment: string | null; teacherReply: string | null } | null;
  cancel?: { allowed: boolean; refundInPaise: number };
  join?: LiveClass['join'];
}

export interface Plan {
  id: string;
  code: string;
  name: Localized;
  description?: Localized;
  priceInPaise: number;
  interval: string;
  allowAutopay?: boolean;
  razorpayPlanId?: string | null;
  features?: Record<string, boolean> | string[];
}

export interface Subscription {
  plan: Plan;
  status: string;
  endsAt: string;
  autoRenew: boolean;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface Article {
  id: string;
  slug: string;
  title: Localized;
  excerpt?: Localized;
  body?: Localized;
  publishedAt?: string | null;
  kind?: string;
  summary?: Localized;
  sourceName?: string | null;
  sourceUrl?: string | null;
}

export interface Rank {
  userId: string;
  rank: number;
  score: Decimal;
  user?: { displayName: string | null } | null;
}

export interface SearchItem {
  id: string;
  title: string;
  type: 'exam' | 'material' | 'quiz' | 'mock' | 'blog';
  slug: string;
}
