import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/guest/data/guest_api.dart';
import 'package:sargow/features/guest/presentation/guest_quiz_screen.dart';
import 'package:sargow/features/leaderboard/presentation/leaderboard_screen.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';
import 'package:sargow/features/quizzes/presentation/widgets/question_provenance.dart';
import 'package:sargow/features/quizzes/presentation/widgets/standing_card.dart';

const _en = AppStrings(ml: false);

Widget _app(Widget child, {List<Override> overrides = const []}) => ProviderScope(
  overrides: [appStringsProvider.overrideWithValue(_en), ...overrides],
  child: MaterialApp(home: child),
);

class _FakeGuestApi implements GuestApi {
  _FakeGuestApi({this.fail = false});
  bool fail;
  Map<String, List<String>>? checked;

  @override
  Future<Map<String, dynamic>> daily() async {
    if (fail) throw Exception('offline');
    return {
      'id': 'quiz1',
      'title': {'en': 'Daily 10'},
      'questions': [
        {
          'id': 'q1',
          'stem': {'en': 'Capital of Kerala?'},
          'options': [
            {'key': 'A', 'text': {'en': 'Kochi'}},
            {'key': 'B', 'text': {'en': 'Thiruvananthapuram'}},
          ],
        },
      ],
    };
  }

  @override
  Future<Map<String, dynamic>> check(String id, Map<String, List<String>> answers) async {
    checked = answers;
    return {
      'correct': 1,
      'total': 1,
      'results': [
        {'questionId': 'q1', 'correctKeys': ['B'], 'isCorrect': true, 'explanation': {'en': 'It is the capital.'}},
      ],
    };
  }
}

void main() {
  test('district is sent only when one is chosen', () {
    expect(leaderboardQuery('weekly', null), {'period': 'weekly'});
    expect(leaderboardQuery('monthly', 'Kollam'), {'period': 'monthly', 'district': 'Kollam'});
    expect(keralaDistricts.length, 14);
  });

  test('review items and results keep source and standing', () {
    final result = QuizResult.fromJson({
      'attempt': {'id': 'a', 'quizId': 'z', 'status': 'SUBMITTED', 'startedAt': '2026-12-04T00:00:00Z'},
      'standing': {'rank': 2, 'total': 5, 'percentile': 75},
      'review': [
        {'questionId': 'q', 'stem': {'en': 's'}, 'paperCode': '12/2023', 'keyStatus': 'FINAL'},
      ],
    });
    expect(result.standing?.rank, 2);
    expect(result.standing?.total, 5);
    expect(result.review.single.provenance['paperCode'], '12/2023');
  });

  test('source line names paper, question and key, and skips empty parts', () {
    expect(
      provenanceLine({
        'source': 'Kerala PSC LDC', 'year': 2023, 'paperCode': '12/2023',
        'paperQuestionNo': 7, 'examDate': '2023-05-14T00:00:00.000Z', 'keyStatus': 'PROVISIONAL',
      }, _en),
      'Kerala PSC LDC · 2023 · Paper 12/2023 · Q 7 · Exam 14/05/2023 · Provisional key',
    );
    expect(provenanceLine(const {}, _en), '');
  });

  testWidgets('only https paper links are offered', (tester) async {
    await tester.pumpWidget(_app(const Scaffold(body: QuestionProvenance(data: {
      'paperUrl': 'https://example.org/p.pdf', 'keyUrl': 'javascript:alert(1)',
    }))));
    expect(find.text('Question paper'), findsOneWidget);
    expect(find.text('Answer key'), findsNothing);
  });

  testWidgets('standing card shows rank', (tester) async {
    await tester.pumpWidget(_app(const Scaffold(
      body: StandingCard(standing: MockStanding(rank: 2, total: 5, percentile: 75)),
    )));
    expect(find.text('Rank 2 of 5'), findsOneWidget);
    expect(find.text('Ahead of 75% of the others'), findsOneWidget);
  });

  testWidgets('guest answers the daily set and sees the score', (tester) async {
    final api = _FakeGuestApi();
    await tester.pumpWidget(_app(const GuestQuizScreen(), overrides: [guestApiProvider.overrideWithValue(api)]));
    await tester.pumpAndSettle();
    await tester.tap(find.text('B. Thiruvananthapuram'));
    await tester.pump();
    await tester.tap(find.text('Check answers'));
    await tester.pumpAndSettle();
    expect(api.checked, {'q1': ['B']});
    expect(find.text('You got 1 of 1'), findsOneWidget);
    expect(find.text('It is the capital.'), findsOneWidget);
    expect(find.text('Create a free account'), findsOneWidget);
  });

  testWidgets('guest sees an error and can retry', (tester) async {
    final api = _FakeGuestApi(fail: true);
    await tester.pumpWidget(_app(const GuestQuizScreen(), overrides: [guestApiProvider.overrideWithValue(api)]));
    await tester.pumpAndSettle();
    expect(find.text('Could not load the questions.'), findsOneWidget);
    api.fail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Capital of Kerala?'), findsOneWidget);
  });
}
