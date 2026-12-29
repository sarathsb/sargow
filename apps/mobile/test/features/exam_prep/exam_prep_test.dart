import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/core/push/push_router.dart';
import 'package:sargow/features/exam_prep/data/exam_prep_api.dart';
import 'package:sargow/features/exam_prep/presentation/exam_prep_lists.dart';
import 'package:sargow/features/progress/data/coach_api.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Api implements ExamPrepApi {
  bool fail = false;
  final follows = <(String, bool)>[];

  @override
  Future<List<Map<String, dynamic>>> papers(String trackSlug) async => [
    {
      'id': 'mock1',
      'title': {'en': 'Timed paper'},
      'paperType': 'MODEL',
      'paperYear': 2024,
      'durationSec': 3600,
      'totalMarks': 100,
    },
  ];

  @override
  Future<List<Map<String, dynamic>>> pdfPapers(String trackSlug) async {
    if (fail) throw Exception('offline');
    return [
      {
        'id': 'pdf1',
        'kind': 'QUESTION_PAPER',
        'title': {'en': 'Maths March'},
        'paperType': 'PREVIOUS',
        'paperYear': 2025,
        'subject': {
          'id': 's1',
          'name': {'en': 'Maths'},
        },
      },
      {
        'id': 'pdf2',
        'kind': 'QUESTION_PAPER',
        'title': {'en': 'Whole exam'},
        'paperType': 'PREVIOUS',
        'paperYear': 2023,
        'subject': null,
      },
    ];
  }

  @override
  Future<List<Map<String, dynamic>>> mostAsked(String trackSlug) async {
    if (fail) throw Exception('offline');
    return [
      {
        'topicId': 't1',
        'name': {'en': 'Rivers'},
        'subjectName': {'en': 'Geography'},
        'count': 4,
        'years': [2025, 2023],
      },
    ];
  }

  @override
  Future<List<Map<String, dynamic>>> notices(String? trackSlug) async => [
    {
      'id': 'n1',
      'kind': 'APPLY_LAST',
      'title': {'en': 'LDC'},
      'date': '2027-01-15T00:00:00.000Z',
      'following': false,
    },
  ];

  @override
  Future<void> follow(String noticeId, bool follow) async =>
      follows.add((noticeId, follow));

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Widget _app(Widget child, _Api api, {List<Override> more = const []}) =>
    ProviderScope(
      overrides: [
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
        examPrepApiProvider.overrideWithValue(api),
        ...more,
      ],
      child: MaterialApp(home: child),
    );

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('most asked shows counts and years', (tester) async {
    await tester.pumpWidget(_app(const MostAskedScreen(), _Api()));
    await tester.pumpAndSettle();
    expect(find.text('Rivers'), findsOneWidget);
    expect(find.text('Geography · 4 questions · 2025, 2023'), findsOneWidget);
  });

  testWidgets('PDF papers sit with timed ones and filter by subject', (
    tester,
  ) async {
    await tester.pumpWidget(_app(const ExamPapersScreen(), _Api()));
    await tester.pumpAndSettle();
    expect(find.text('Previous year · 2025 · Maths · PDF'), findsOneWidget);
    expect(find.text('Previous year · 2023 · PDF'), findsOneWidget);
    expect(find.text('Model · 2024 · 60 min · 100 marks'), findsOneWidget);
    double top(String title) => tester.getTopLeft(find.text(title)).dy;
    expect(top('Maths March'), lessThan(top('Timed paper')));
    expect(top('Timed paper'), lessThan(top('Whole exam')));

    await tester.tap(find.widgetWithText(ChoiceChip, 'Maths'));
    await tester.pumpAndSettle();
    expect(find.text('Maths March'), findsOneWidget);
    expect(find.text('Whole exam'), findsNothing);
    expect(find.text('Timed paper'), findsNothing);
  });

  testWidgets('papers that fail to load offer a retry', (tester) async {
    await tester.pumpWidget(
      _app(const ExamPapersScreen(), _Api()..fail = true),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Could not load'), findsOneWidget);
    expect(find.text('Timed paper'), findsNothing);
  });

  testWidgets('a failed load offers a retry, never sample data', (
    tester,
  ) async {
    final api = _Api()..fail = true;
    await tester.pumpWidget(_app(const MostAskedScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text('Rivers'), findsNothing);
    expect(find.textContaining('Could not load'), findsOneWidget);
  });

  testWidgets('the bell asks to be reminded', (tester) async {
    final api = _Api();
    await tester.pumpWidget(_app(const ExamDatesScreen(), api));
    await tester.pumpAndSettle();
    expect(find.text('Last date to apply · 15/01/2027'), findsOneWidget);
    await tester.tap(find.byTooltip('Remind me'));
    await tester.pumpAndSettle();
    expect(api.follows, [('n1', true)]);
  });

  testWidgets('target compares accuracy with the aim', (tester) async {
    await tester.pumpWidget(
      _app(
        const TargetScreen(),
        _Api(),
        more: [
          coachProvider.overrideWith(
            (ref) async => const CoachData(
              focus: [],
              forgotten: [],
              subjects: [
                {
                  'subjectId': 's1',
                  'name': {'en': 'Physics'},
                  'accuracy': 65,
                },
              ],
              week: {},
            ),
          ),
        ],
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Now 65%, target 90%: 25% to go'), findsOneWidget);
    await tester.tap(find.text('60%'));
    await tester.pumpAndSettle();
    expect(find.text('Now 65%, target 60% reached'), findsOneWidget);
  });

  test('mock results carry subject scores', () {
    final result = QuizResult.fromJson({
      'attempt': {'id': 'a', 'startedAt': '2026-12-04T00:00:00Z'},
      'review': [],
      'subjects': [
        {'subjectId': 's1', 'score': 0.34},
      ],
    });
    expect(result.subjects.single['score'], 0.34);
  });

  test('an exam date reminder opens the dates', () {
    expect(pushRouteFor({'route': '/exam-dates'}), '/exam-dates');
  });
}
