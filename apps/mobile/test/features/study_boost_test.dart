import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/countdown/exam_countdown.dart';
import 'package:sargow/features/mistakes/data/mistakes_api.dart';
import 'package:sargow/features/mistakes/presentation/mistakes_screen.dart';
import 'package:sargow/features/offline/saved_notes.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  test('countdown counts calendar days, not hours', () {
    final goal = ExamGoal('PSC', DateTime(2026, 12, 1));
    expect(goal.daysLeft(DateTime(2026, 11, 29, 23, 59)), 2);
    expect(goal.daysLeft(DateTime(2026, 12, 1, 8)), 0);
    expect(goal.daysLeft(DateTime(2026, 12, 2)), -1);
  });

  test('a resumed attempt keeps the saved answers', () {
    final payload = QuizStartPayload.fromJson({
      'attempt': {
        'id': 'a1',
        'quizId': 'q1',
        'status': 'IN_PROGRESS',
        'startedAt': '2026-11-29T10:00:00.000Z',
      },
      'questions': [],
      'resumed': true,
      'savedAnswers': [
        {
          'questionId': 'x',
          'selectedKeys': ['B'],
          'markedForReview': true,
        },
      ],
    });
    expect(payload.savedAnswers, {
      'x': ['B'],
    });
    expect(payload.markedForReview, {'x'});
  });

  test('saved notes: newest first, saving again does not duplicate', () async {
    await SavedNotes.save(const SavedNote(id: '1', title: 'a', body: 'b'));
    await SavedNotes.save(const SavedNote(id: '2', title: 'c', body: 'd'));
    await SavedNotes.save(const SavedNote(id: '1', title: 'a2', body: 'b'));
    expect([for (final n in await SavedNotes.load()) n.title], ['a2', 'c']);
    await SavedNotes.clear();
    expect(await SavedNotes.load(), isEmpty);
  });

  testWidgets('mistake book: wrong answer is explained, run ends with score', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [mistakesApiProvider.overrideWithValue(DemoMistakesApi())],
        child: const MaterialApp(home: MistakesScreen()),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('A. Article 14'));
    await tester.pumpAndSettle();
    expect(find.text('Not yet. Back tomorrow.'), findsOneWidget);

    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('B. ₹200'));
    await tester.pumpAndSettle();
    expect(find.text('Right'), findsOneWidget);

    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    expect(find.text('1 of 2 right'), findsOneWidget);
  });
}
