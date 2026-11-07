// Presentation-ready content when live API is empty or unreachable.

class PresentationData {
  static const orgs = [
    {
      'id': 'demo-org',
      'name': 'Demo Coaching Institute',
      'code': 'DEMO-INST',
    },
  ];

  static const studyMaterials = [
    {
      'id': 'm1',
      'title': {'en': 'Kerala PSC — Indian Polity Crash Notes'},
      'materialType': 'NOTES',
      'isPremium': false,
      'blurb': 'Constitution, preamble, and fundamental rights in 12 pages.',
      'tag': 'PSC',
    },
    {
      'id': 'm2',
      'title': {'en': 'Banking Quant — Speed Maths Drills'},
      'materialType': 'PDF',
      'isPremium': true,
      'blurb': 'Percentages, SI/CI, and approximation shortcuts.',
      'tag': 'Banking',
    },
    {
      'id': 'm3',
      'title': {'en': 'SSC Reasoning — Number Series Patterns'},
      'materialType': 'NOTES',
      'isPremium': false,
      'blurb': 'Common series families with worked examples.',
      'tag': 'SSC',
    },
    {
      'id': 'm4',
      'title': {'en': 'Current Affairs — September Digest'},
      'materialType': 'PDF',
      'isPremium': false,
      'blurb': 'Kerala + national highlights for weekly revision.',
      'tag': 'CA',
    },
  ];

  static const mockTests = [
    {
      'id': 'mt1',
      'title': {'en': 'PSC Prelims Full Mock 01'},
      'durationSec': 7200,
      'totalMarks': 100,
      'isPremium': false,
    },
    {
      'id': 'mt2',
      'title': {'en': 'IBPS Quant Sectional'},
      'durationSec': 2400,
      'totalMarks': 50,
      'isPremium': true,
    },
    {
      'id': 'mt3',
      'title': {'en': 'SSC CGL Tier-I Practice'},
      'durationSec': 3600,
      'totalMarks': 100,
      'isPremium': false,
    },
  ];

  static const progress = {
    'streak': {'currentStreak': 12},
    'xp': {'totalXp': 2480, 'level': 8},
    'accuracy': 72,
    'weeklyMinutes': 186,
    'weakTopics': [
      {
        'topic': {
          'name': {'en': 'Simple Interest'},
        },
        'accuracy': 54,
      },
      {
        'topic': {
          'name': {'en': 'Preamble & Schedules'},
        },
        'accuracy': 61,
      },
      {
        'topic': {
          'name': {'en': 'Blood Relations'},
        },
        'accuracy': 58,
      },
    ],
  };

  static const feeSummary = {
    'pendingInPaise': 900000,
    'overdueInPaise': 0,
    'nextDueDate': '2026-10-15',
    'planName': 'Annual Tuition',
  };

  static const attendance = {
    'percentage': 91.5,
    'present': 37,
    'absent': 3,
    'late': 1,
  };

  static const exams = [
    {
      'id': 'e1',
      'title': 'PSC Polity Weekly',
      'startsAt': 'Tomorrow · 9:00 AM',
      'batch': 'PSC Morning',
      'status': 'SCHEDULED',
    },
    {
      'id': 'e2',
      'title': 'Banking Quant Drill',
      'startsAt': 'Sat · 6:30 PM',
      'batch': 'Banking Eve',
      'status': 'SCHEDULED',
    },
  ];

  static const inbox = [
    {
      'id': 'n1',
      'kind': 'ANNOUNCEMENT',
      'title': 'Holiday on Monday',
      'body': 'Institute closed — catch-up class on Tuesday.',
      'unread': true,
    },
    {
      'id': 'n2',
      'kind': 'FEE_REMINDER',
      'title': 'Installment due',
      'body': '₹9,000 due by 15 Oct.',
      'unread': true,
    },
    {
      'id': 'n3',
      'kind': 'EXAM',
      'title': 'PSC mock this weekend',
      'body': 'Full-length mock on Saturday 9:00 AM.',
      'unread': false,
    },
  ];

  static const dailyQuiz = {
    'id': 'daily-mock',
    'title': 'Daily PSC Warm-up',
    'description': '10 mixed questions · Polity, CA, and Reasoning.',
    'questionCount': 10,
    'durationSec': 900,
    'totalMarks': 10,
    'isPremium': false,
  };

  static const bookmarks = [
    {
      'id': 'bm1',
      'title': 'Preamble of India — quick revision',
      'type': 'Note',
      'tag': 'PSC',
    },
    {
      'id': 'bm2',
      'title': 'SI/CI formula sheet',
      'type': 'PDF',
      'tag': 'Banking',
    },
    {
      'id': 'bm3',
      'title': 'Blood relations flash cards',
      'type': 'Drill',
      'tag': 'SSC',
    },
  ];

  static const timetable = [
    {
      'id': 'tt1',
      'dayOfWeek': 1,
      'startTime': '09:00',
      'endTime': '10:30',
      'title': 'Polity — Fundamentals',
      'subject': 'PSC',
    },
    {
      'id': 'tt2',
      'dayOfWeek': 1,
      'startTime': '11:00',
      'endTime': '12:00',
      'title': 'Quant drill',
      'subject': 'Banking',
    },
    {
      'id': 'tt3',
      'dayOfWeek': 3,
      'startTime': '09:00',
      'endTime': '11:00',
      'title': 'Current affairs review',
      'subject': 'General',
    },
    {
      'id': 'tt4',
      'dayOfWeek': 5,
      'startTime': '16:00',
      'endTime': '18:00',
      'title': 'Full-length mock debrief',
      'subject': 'Mocks',
    },
  ];

  static const planner = [
    {
      'id': 'pl1',
      'title': 'Polity — Fundamental Rights',
      'when': 'Today · 7:00 PM',
      'done': false,
    },
    {
      'id': 'pl2',
      'title': 'Daily quiz (10 Q)',
      'when': 'Today · 8:30 PM',
      'done': true,
    },
    {
      'id': 'pl3',
      'title': 'Banking Quant sectional',
      'when': 'Tomorrow · 6:30 PM',
      'done': false,
    },
    {
      'id': 'pl4',
      'title': 'Current Affairs digest',
      'when': 'Wed · 7:00 AM',
      'done': false,
    },
  ];

  static const leaderboard = [
    {'rank': 1, 'name': 'Ananya R.', 'score': 94, 'batch': 'PSC-M'},
    {'rank': 2, 'name': 'You', 'score': 91, 'batch': 'PSC-M'},
    {'rank': 3, 'name': 'Nikhil S.', 'score': 89, 'batch': 'BNK-E'},
    {'rank': 4, 'name': 'Fathima K.', 'score': 87, 'batch': 'PSC-M'},
    {'rank': 5, 'name': 'Arjun P.', 'score': 86, 'batch': 'SSC-W'},
  ];

  static const notifications = [
    {
      'id': 'pn1',
      'title': 'Streak reminder',
      'body': 'Solve today’s warm-up to keep your 12-day streak.',
      'time': '10 min ago',
      'kind': 'SYSTEM',
      'unread': true,
    },
    {
      'id': 'pn2',
      'title': 'Institute exam',
      'body': 'PSC Polity Weekly is tomorrow at 9:00 AM.',
      'time': '1h ago',
      'kind': 'EXAM_REMINDER',
      'unread': true,
    },
    {
      'id': 'pn3',
      'title': 'Fee due soon',
      'body': '₹9,000 installment due by 15 Oct.',
      'time': 'Yesterday',
      'kind': 'FEE_REMINDER',
      'unread': false,
    },
  ];

  static const blogs = [
    {
      'id': 'b1',
      'title': {'en': 'How to revise Polity in 14 days'},
      'excerpt': 'A calm day-by-day plan for Kerala PSC aspirants.',
    },
    {
      'id': 'b2',
      'title': {'en': 'Banking exam speed maths checklist'},
      'excerpt': 'Approximation, squares, and percentage shortcuts.',
    },
  ];

  static const profile = {
    'name': 'Demo Learner',
    'email': 'learner@vidhyamithru.local',
    'batch': 'PSC Morning',
    'plan': 'Premium',
    'locale': 'English + Malayalam',
  };

  static const searchSuggestions = [
    'Polity preamble',
    'Simple interest',
    'PSC mock',
    'Fee receipt',
    'Attendance',
    'Current affairs',
  ];
}
