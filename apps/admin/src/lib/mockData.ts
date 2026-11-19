/** Presentation-ready mock data when live API is empty or unreachable. */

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

