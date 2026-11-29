import '../mock/presentation_data.dart';

/// Isolated demo/presentation data source.
/// Production screens must call this only when [AppSession.isDemo] is true.
class DemoRepository {
  const DemoRepository();

  Map<String, dynamic> homeDashboard() {
    final progress = PresentationData.progress;
    final streak = progress['streak'] as Map;
    final xp = progress['xp'] as Map;
    return {
      'learner': {
        'displayName': PresentationData.profile['name'],
        'streak': streak['currentStreak'],
        'xp': xp['totalXp'],
        'level': xp['level'],
        'plan': {'code': 'PREMIUM', 'name': PresentationData.profile['plan']},
      },
      'preference': {
        'onboardingCompleted': true,
        'dailyStudyTargetMin': 45,
        'preferredExamIds': <String>[],
      },
      'dailyQuiz': PresentationData.dailyQuiz,
      'weakTopics': (progress['weakTopics'] as List)
          .map(
            (raw) => {
              'name': ((raw as Map)['topic'] as Map)['name'],
              'accuracy': raw['accuracy'],
            },
          )
          .toList(),
      'recommendedMaterials': PresentationData.studyMaterials,
      'recommendedMocks': PresentationData.mockTests,
      'blogs': PresentationData.blogs,
      'dailyGoalMinutes': 45,
    };
  }

  List<Map<String, dynamic>> studyMaterials() =>
      PresentationData.studyMaterials
          .map((e) => Map<String, dynamic>.from(e))
          .toList();

  List<Map<String, dynamic>> mockTests() => PresentationData.mockTests
      .map((e) => Map<String, dynamic>.from(e))
      .toList();

  Map<String, dynamic> progress() => {
        ...PresentationData.progress,
        // The 12 days up to today, matching the demo streak.
        'studyDays': [
          for (var i = 11; i >= 0; i--)
            DateTime.now()
                .subtract(Duration(days: i))
                .toIso8601String()
                .substring(0, 10),
        ],
      };

  List<Map<String, dynamic>> bookmarks() => PresentationData.bookmarks
      .map(
        (e) => {
          'id': e['id'],
          'entityType': 'MATERIAL',
          'entityId': e['id'],
          'title': {'en': e['title']},
          'meta': {'type': e['type'], 'tag': e['tag']},
        },
      )
      .toList();

  List<Map<String, dynamic>> subscriptionPlans() => const [
        {
          'code': 'FREE',
          'name': {'en': 'Learner Free'},
          'priceInPaise': 0,
          'interval': 'MONTH',
          'features': ['Daily quiz', 'Limited materials'],
        },
        {
          'code': 'PREMIUM_MONTHLY',
          'name': {'en': 'Premium Monthly'},
          'priceInPaise': 29900,
          'interval': 'MONTH',
          'features': ['All mocks', 'Premium notes', 'Weak-topic coach'],
        },
        {
          'code': 'PREMIUM_YEARLY',
          'name': {'en': 'Premium Yearly'},
          'priceInPaise': 249900,
          'interval': 'YEAR',
          'features': ['All monthly benefits', '2 months free'],
        },
      ];
}

const demoRepository = DemoRepository();
