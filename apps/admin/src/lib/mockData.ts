/** Presentation-ready mock data when live API is empty or unreachable. */

export const MOCK_DASHBOARD = {
  totalUsers: 18420,
  premiumUsers: 3124,
  quizAttempts: 95610,
  revenueInPaise: 482500000,
  weeklyActive: 6420,
  questionsPublished: 12840,
  institutes: 86,
  avgScore: 68.4,
};

export const MOCK_ACTIVITY = [
  { id: '1', title: 'PSC Polity quiz published', meta: 'Content · 12 min ago', tone: 'ok' as const },
  { id: '2', title: 'Fee reminder dispatched', meta: 'Demo Coaching · 28 min ago', tone: 'info' as const },
  { id: '3', title: 'Low attendance alert', meta: 'Kochi Morning Batch · 1h ago', tone: 'warn' as const },
  { id: '4', title: 'Question approved for Banking', meta: 'Review queue · 2h ago', tone: 'ok' as const },
  { id: '5', title: 'Institute exam scheduled', meta: 'PSC Morning Test 02 · 3h ago', tone: 'info' as const },
];

export const MOCK_PIPELINE = [
  { label: 'Draft', value: 214 },
  { label: 'In review', value: 48 },
  { label: 'Approved', value: 91 },
  { label: 'Published', value: 12840 },
];

export const MOCK_INSTITUTE_OPS = {
  students: 842,
  staff: 36,
  batches: 18,
  upcomingExams: 5,
  pendingFeesInr: 1245000,
  overdueFeesInr: 186000,
  attendanceToday: 92.4,
  announcements: 3,
};

export const MOCK_TOP_BATCHES = [
  { name: 'PSC Morning', code: 'PSC-M', attendance: 94, pendingFees: 42000 },
  { name: 'Banking Eve', code: 'BNK-E', attendance: 88, pendingFees: 61000 },
  { name: 'SSC Weekend', code: 'SSC-W', attendance: 81, pendingFees: 28000 },
];

export const MOCK_ORGS = [
  {
    id: 'demo-org',
    name: 'Demo Coaching Institute',
    code: 'DEMO-INST',
    status: 'ACTIVE',
    timezone: 'Asia/Kolkata',
    defaultLanguage: 'en',
    membershipRole: 'ORG_ADMIN',
    _count: { memberships: 878, branches: 2, academicYears: 1 },
  },
];

export const MOCK_INSTITUTE_DASHBOARD = {
  counts: {
    students: 842,
    staff: 36,
    batches: 18,
    openAttendanceSessions: 2,
    upcomingExams: 5,
    recentAnnouncements: 3,
  },
  fees: {
    assignedInPaise: 2485000000,
    collectedInPaise: 2239000000,
    pendingInPaise: 124500000,
    overdueInPaise: 18600000,
    overdueInstallmentCount: 41,
    todayCollectedInPaise: 8750000,
    todayPaymentCount: 18,
  },
  recentAssessments: [
    {
      id: 'exam-1',
      title: 'PSC Polity Weekly',
      status: 'SCHEDULED',
      startsAt: new Date(Date.now() + 86400000).toISOString(),
      batch: { name: 'PSC Morning', code: 'PSC-M' },
      attemptCount: 0,
    },
    {
      id: 'exam-2',
      title: 'Banking Quant Drill',
      status: 'COMPLETED',
      startsAt: new Date(Date.now() - 172800000).toISOString(),
      batch: { name: 'Banking Eve', code: 'BNK-E' },
      attemptCount: 64,
    },
  ],
  lowAttendanceStudents: [
    {
      studentProfileId: 's1',
      percentage: 68,
      totalSessions: 24,
      user: { displayName: 'Ananya R.', email: 'ananya@example.com' },
    },
    {
      studentProfileId: 's2',
      percentage: 71,
      totalSessions: 20,
      user: { displayName: 'Rahul M.', email: 'rahul@example.com' },
    },
    {
      studentProfileId: 's3',
      percentage: 62,
      totalSessions: 18,
      user: { displayName: 'Fathima K.', email: 'fathima@example.com' },
    },
  ],
};

export const MOCK_EXAM_ANALYTICS = [
  {
    id: 'exam-2',
    title: 'Banking Quant Drill',
    status: 'COMPLETED',
    startsAt: new Date(Date.now() - 172800000).toISOString(),
    batch: { name: 'Banking Eve', code: 'BNK-E' },
    attemptCount: 64,
    uniqueStudents: 58,
    averageScore: 42.5,
    totalMarks: 60,
  },
  {
    id: 'exam-3',
    title: 'SSC Reasoning Checkpoint',
    status: 'COMPLETED',
    startsAt: new Date(Date.now() - 432000000).toISOString(),
    batch: { name: 'SSC Weekend', code: 'SSC-W' },
    attemptCount: 41,
    uniqueStudents: 39,
    averageScore: 51.2,
    totalMarks: 75,
  },
];

export const MOCK_FEE_REPORT = {
  totals: {
    assignedInPaise: 2485000000,
    collectedInPaise: 2239000000,
    pendingInPaise: 124500000,
    overdueInPaise: 18600000,
    todayCollectedInPaise: 8750000,
    paymentCount: 412,
  },
  overdueCount: 41,
};

export const MOCK_FEE_PLANS = [
  {
    id: 'plan-annual',
    code: 'ANNUAL',
    name: 'Annual Tuition',
    totalAmountInPaise: 5000000,
    installmentCount: 2,
    currency: 'INR',
    isActive: true,
  },
  {
    id: 'plan-term',
    code: 'TERM',
    name: 'Term Fee',
    totalAmountInPaise: 1800000,
    installmentCount: 1,
    currency: 'INR',
    isActive: true,
  },
];

export const MOCK_RECEIPTS = [
  {
    id: 'r1',
    receiptNumber: 'RCP-2026-0142',
    amountInPaise: 2500000,
    method: 'UPI',
    issuedAt: new Date().toISOString(),
  },
  {
    id: 'r2',
    receiptNumber: 'RCP-2026-0141',
    amountInPaise: 900000,
    method: 'CASH',
    issuedAt: new Date().toISOString(),
  },
  {
    id: 'r3',
    receiptNumber: 'RCP-2026-0140',
    amountInPaise: 1800000,
    method: 'CARD',
    issuedAt: new Date().toISOString(),
  },
];

export const MOCK_ANNOUNCEMENTS = [
  {
    id: 'a1',
    title: 'Holiday on Monday',
    body: 'Institute closed for Onam prep — catch-up class on Tuesday.',
    status: 'PUBLISHED',
    audience: 'ALL_MEMBERS',
  },
  {
    id: 'a2',
    title: 'Fee reminder — Term 2',
    body: 'Please clear Term 2 installments by the 15th.',
    status: 'PUBLISHED',
    audience: 'ROLE',
  },
  {
    id: 'a3',
    title: 'PSC mock this weekend',
    body: 'Full-length mock on Saturday 9:00 AM. Bring admit cards.',
    status: 'DRAFT',
    audience: 'BATCH',
  },
];

export const MOCK_INBOX = [
  {
    id: 'n1',
    kind: 'ANNOUNCEMENT',
    title: 'Holiday on Monday',
    body: 'Institute closed for Onam prep.',
    readAt: null,
  },
  {
    id: 'n2',
    kind: 'FEE_REMINDER',
    title: 'Installment due',
    body: '₹9,000 due in 3 days.',
    readAt: new Date().toISOString(),
  },
];

export const MOCK_QUESTIONS = [
  {
    id: 'q-mock-1',
    examId: 'exam-psc',
    subjectId: 'sub-polity',
    topicId: 'top-preamble',
    type: 'MCQ',
    difficulty: 'MEDIUM',
    status: 'PUBLISHED' as const,
    locale: 'en',
    stem: { en: 'The Preamble of the Indian Constitution declares India to be a…' },
    explanation: { en: 'Sovereign, Socialist, Secular, Democratic Republic.' },
    year: 2024,
    source: 'PSC Prelims',
    isPremium: false,
    publishedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    options: [
      { key: 'A', text: { en: 'Sovereign Socialist Secular Democratic Republic' }, isCorrect: true },
      { key: 'B', text: { en: 'Federal Secular Socialist State' }, isCorrect: false },
      { key: 'C', text: { en: 'Unitary Democratic Republic' }, isCorrect: false },
      { key: 'D', text: { en: 'Parliamentary Federation' }, isCorrect: false },
    ],
    exam: { id: 'exam-psc', slug: 'kerala-psc', code: 'PSC', name: { en: 'Kerala PSC' } },
    subject: { id: 'sub-polity', slug: 'polity', name: { en: 'Polity' } },
    topic: { id: 'top-preamble', slug: 'preamble', name: { en: 'Preamble' } },
  },
  {
    id: 'q-mock-2',
    examId: 'exam-bank',
    subjectId: 'sub-quant',
    topicId: 'top-si',
    type: 'MCQ',
    difficulty: 'EASY',
    status: 'REVIEW' as const,
    locale: 'en',
    stem: { en: 'Simple interest on ₹8,000 at 10% p.a. for 2 years is…' },
    year: 2025,
    source: 'Banking Drill',
    isPremium: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    options: [
      { key: 'A', text: { en: '₹1,600' }, isCorrect: true },
      { key: 'B', text: { en: '₹800' }, isCorrect: false },
      { key: 'C', text: { en: '₹1,200' }, isCorrect: false },
      { key: 'D', text: { en: '₹2,000' }, isCorrect: false },
    ],
    exam: { id: 'exam-bank', slug: 'banking', code: 'BNK', name: { en: 'Banking' } },
    subject: { id: 'sub-quant', slug: 'quant', name: { en: 'Quantitative Aptitude' } },
    topic: { id: 'top-si', slug: 'simple-interest', name: { en: 'Simple Interest' } },
  },
  {
    id: 'q-mock-3',
    examId: 'exam-ssc',
    subjectId: 'sub-reason',
    topicId: 'top-series',
    type: 'MCQ',
    difficulty: 'HARD',
    status: 'APPROVED' as const,
    locale: 'en',
    stem: { en: 'Find the next term: 2, 6, 12, 20, 30, ?' },
    year: 2023,
    source: 'SSC CGL',
    isPremium: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    options: [
      { key: 'A', text: { en: '42' }, isCorrect: true },
      { key: 'B', text: { en: '40' }, isCorrect: false },
      { key: 'C', text: { en: '36' }, isCorrect: false },
      { key: 'D', text: { en: '44' }, isCorrect: false },
    ],
    exam: { id: 'exam-ssc', slug: 'ssc', code: 'SSC', name: { en: 'SSC' } },
    subject: { id: 'sub-reason', slug: 'reasoning', name: { en: 'Reasoning' } },
    topic: { id: 'top-series', slug: 'number-series', name: { en: 'Number Series' } },
  },
];

export const MOCK_TAXONOMY = [
  {
    id: 'exam-psc',
    name: 'Kerala PSC',
    code: 'PSC',
    subjects: [
      { id: 'sub-polity', name: 'Polity', topics: 42, questions: 1860 },
      { id: 'sub-ca', name: 'Current Affairs', topics: 28, questions: 2400 },
      { id: 'sub-geo', name: 'Geography', topics: 35, questions: 980 },
    ],
  },
  {
    id: 'exam-bank',
    name: 'Banking',
    code: 'BNK',
    subjects: [
      { id: 'sub-quant', name: 'Quantitative Aptitude', topics: 40, questions: 3200 },
      { id: 'sub-eng', name: 'English', topics: 22, questions: 1100 },
    ],
  },
  {
    id: 'exam-ssc',
    name: 'SSC',
    code: 'SSC',
    subjects: [
      { id: 'sub-reason', name: 'Reasoning', topics: 30, questions: 2100 },
      { id: 'sub-gs', name: 'General Studies', topics: 48, questions: 2600 },
    ],
  },
];

export const MOCK_BLOGS = [
  {
    id: 'b1',
    title: 'How to revise Polity in 14 days',
    status: 'PUBLISHED',
    author: 'Content Desk',
    views: 12840,
    locale: 'en',
  },
  {
    id: 'b2',
    title: 'Banking exam speed maths checklist',
    status: 'PUBLISHED',
    author: 'Quant Coach',
    views: 8420,
    locale: 'en',
  },
  {
    id: 'b3',
    title: 'PSC interview calm tips (Malayalam)',
    status: 'DRAFT',
    author: 'Editorial',
    views: 0,
    locale: 'ml',
  },
];

export const MOCK_MATERIALS = [
  {
    id: 'm1',
    title: 'Kerala PSC — Indian Polity Crash Notes',
    type: 'NOTES',
    exam: 'PSC',
    premium: false,
    downloads: 4200,
  },
  {
    id: 'm2',
    title: 'Banking Quant — Speed Maths Drills',
    type: 'PDF',
    exam: 'Banking',
    premium: true,
    downloads: 2100,
  },
  {
    id: 'm3',
    title: 'SSC Reasoning — Number Series Patterns',
    type: 'NOTES',
    exam: 'SSC',
    premium: false,
    downloads: 1800,
  },
  {
    id: 'm4',
    title: 'Current Affairs — September Digest',
    type: 'PDF',
    exam: 'All',
    premium: false,
    downloads: 5600,
  },
];

export const MOCK_USERS = [
  { id: 'u1', name: 'Ananya R.', email: 'ananya@example.com', role: 'STUDENT', plan: 'Premium', status: 'ACTIVE' },
  { id: 'u2', name: 'Rahul M.', email: 'rahul@example.com', role: 'STUDENT', plan: 'Free', status: 'ACTIVE' },
  { id: 'u3', name: 'Coach Meera', email: 'meera@demo.inst', role: 'STAFF', plan: '—', status: 'ACTIVE' },
  { id: 'u4', name: 'Ops Admin', email: 'admin@vidhyamithru.local', role: 'ADMIN', plan: '—', status: 'ACTIVE' },
  { id: 'u5', name: 'Fathima K.', email: 'fathima@example.com', role: 'STUDENT', plan: 'Premium', status: 'SUSPENDED' },
];

export const MOCK_PLANS = [
  { id: 'p1', name: 'Learner Free', priceInr: 0, seats: 'Unlimited', features: ['Daily quiz', 'Blogs', 'Limited materials'] },
  { id: 'p2', name: 'Premium Monthly', priceInr: 299, seats: '1', features: ['All mocks', 'Premium notes', 'Weak-topic coach'] },
  { id: 'p3', name: 'Premium Yearly', priceInr: 2499, seats: '1', features: ['All monthly benefits', '2 months free', 'Priority support'] },
  { id: 'p4', name: 'Institute Seat Pack', priceInr: 199, seats: 'Per student / mo', features: ['LMS', 'Fees', 'Attendance', 'Announcements'] },
];

export const MOCK_COUPONS = [
  { code: 'ONAM20', discount: '20%', uses: 412, status: 'ACTIVE' },
  { code: 'PSC100', discount: '₹100', uses: 88, status: 'ACTIVE' },
  { code: 'WELCOME', discount: '15%', uses: 1204, status: 'EXPIRED' },
];

export const MOCK_CAMPAIGNS = [
  { id: 'c1', name: 'October PSC Push', channel: 'Push + Email', reach: 12400, openRate: '38%', status: 'RUNNING' },
  { id: 'c2', name: 'Fee reminder drip', channel: 'SMS', reach: 860, openRate: '72%', status: 'SCHEDULED' },
  { id: 'c3', name: 'Banking mock promo', channel: 'In-app', reach: 5400, openRate: '41%', status: 'DRAFT' },
];

export const MOCK_FEATURE_FLAGS = [
  { key: 'razorpay_live', label: 'Razorpay live mode', enabled: false },
  { key: 'fcm_push', label: 'FCM push delivery', enabled: true },
  { key: 'ml_locale', label: 'Malayalam locale UI', enabled: true },
  { key: 'parent_app', label: 'Parent guardian view', enabled: true },
  { key: 'ai_explain', label: 'AI explanations (beta)', enabled: false },
];

export const MOCK_TIMETABLE = [
  { day: 'Mon', slots: ['PSC Polity 7–9 AM', 'Banking Quant 6–8 PM'] },
  { day: 'Tue', slots: ['SSC Reasoning 7–9 AM', 'Doubt clinic 6–7 PM'] },
  { day: 'Wed', slots: ['Current Affairs 7–8 AM', 'PSC Mock review 6–8 PM'] },
  { day: 'Thu', slots: ['Banking English 7–9 AM', 'Parent meet 5–6 PM'] },
  { day: 'Fri', slots: ['Full syllabus revision', 'Fee desk open 4–7 PM'] },
  { day: 'Sat', slots: ['Full mock 9 AM–12 PM', 'Result counselling 4 PM'] },
  { day: 'Sun', slots: ['Optional self-study lab'] },
];

export const MOCK_LEADERBOARD = [
  { rank: 1, name: 'Ananya R.', batch: 'PSC-M', score: 94, streak: 18 },
  { rank: 2, name: 'Nikhil S.', batch: 'BNK-E', score: 91, streak: 12 },
  { rank: 3, name: 'Fathima K.', batch: 'PSC-M', score: 89, streak: 9 },
  { rank: 4, name: 'Arjun P.', batch: 'SSC-W', score: 87, streak: 14 },
  { rank: 5, name: 'Sneha V.', batch: 'BNK-E', score: 86, streak: 7 },
];

export const MOCK_SUPPORT_TICKETS = [
  { id: 'T-1042', subject: 'Receipt PDF missing Malayalam', priority: 'Medium', status: 'OPEN' },
  { id: 'T-1038', subject: 'Batch transfer request', priority: 'Low', status: 'IN_PROGRESS' },
  { id: 'T-1021', subject: 'Razorpay webhook retry', priority: 'High', status: 'RESOLVED' },
];

export const MOCK_NOTIFICATIONS_BELL = [
  { id: 'nb1', title: '48 questions waiting in review', time: '12 min ago' },
  { id: 'nb2', title: '41 fee installments overdue', time: '28 min ago' },
  { id: 'nb3', title: 'Saturday mock roster finalized', time: '1h ago' },
];

export const MOCK_COMMANDS = [
  { label: 'Enquiries', to: '/leads' },
  { label: 'Classes & exams', to: '/content/classes' },
  { label: 'News, current affairs & GK', to: '/content/feed' },
  { label: 'Blog comments', to: '/content/comments' },
  { label: 'New question', to: '/content/questions/new' },
  { label: 'Institute ops', to: '/institute-dashboard' },
  { label: 'Fee desk', to: '/fees' },
  { label: 'Publish announcement', to: '/notifications' },
  { label: 'Study materials', to: '/content/materials' },
  { label: 'Timetable', to: '/timetable' },
  { label: 'Leaderboard', to: '/leaderboard' },
  { label: 'Monetization', to: '/monetization' },
];
