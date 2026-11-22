import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/teach_today/data/teach_today_api.dart';
import 'package:sargow/features/teach_today/presentation/quick_quiz_sheet.dart';

import 'fakes.dart';

// 15:30 IST on 22 Nov, written as a UTC instant so nothing depends on the
// machine's time zone.
final _tenUtc = DateTime.utc(2026, 11, 22, 10, 0);

Future<void> open(
  WidgetTester tester,
  FakeTeachApi api, {
  DateTime Function()? clock,
  FakeLearn? learn,
}) async {
  FlutterSecureStorage.setMockInitialValues({});
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        teachTodayApiProvider.overrideWithValue(api),
        learnRepositoryProvider.overrideWithValue(learn ?? FakeLearn()),
      ],
      child: MaterialApp(
        home: Scaffold(
          body: Builder(
            builder: (context) => ElevatedButton(
              onPressed: () => showQuickQuizSheet(
                context,
                orgId: orgA,
                batchId: batchA1,
                batchName: 'Class 8 A',
                clock: clock ?? () => _tenUtc,
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('open'));
  await tester.pumpAndSettle();
}

void main() {
  group('due times (IST)', () {
    test('tonight 9 PM IST is 15:30Z the same IST day', () {
      expect(
        tonightNinePm(DateTime.utc(2026, 11, 22, 10, 0)),
        DateTime.utc(2026, 11, 22, 15, 30),
      );
      // 01:30 IST on the 23rd is still the 23rd in India.
      expect(
        tonightNinePm(DateTime.utc(2026, 11, 22, 20, 0)),
        DateTime.utc(2026, 11, 23, 15, 30),
      );
    });

    test('tomorrow 9 AM IST is 03:30Z the next IST day', () {
      expect(
        tomorrowNineAm(DateTime.utc(2026, 11, 22, 10, 0)),
        DateTime.utc(2026, 11, 23, 3, 30),
      );
      expect(
        tomorrowNineAm(DateTime.utc(2026, 11, 22, 20, 0)),
        DateTime.utc(2026, 11, 24, 3, 30),
      );
    });

    test('default is tonight, or tomorrow morning once 9 PM has passed', () {
      expect(
        defaultDue(DateTime.utc(2026, 11, 22, 10, 0)),
        DateTime.utc(2026, 11, 22, 15, 30),
      );
      expect(
        defaultDue(DateTime.utc(2026, 11, 22, 16, 0)),
        DateTime.utc(2026, 11, 23, 3, 30),
      );
    });

    test('past and over-14-day times are refused', () {
      final now = DateTime.utc(2026, 11, 22, 10, 0);
      expect(
        validateDue(now.subtract(const Duration(minutes: 1)), now),
        DueProblem.past,
      );
      expect(validateDue(now, now), DueProblem.past);
      expect(
        validateDue(now.add(const Duration(days: 14, minutes: 1)), now),
        DueProblem.tooFar,
      );
      expect(validateDue(now.add(const Duration(days: 14)), now), isNull);
      expect(validateDue(now.add(const Duration(hours: 2)), now), isNull);
    });
  });

  group('QuickQuizSheet', () {
    Future<void> pickFractions(WidgetTester tester) async {
      await tester.tap(find.text('Maths'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Fractions'));
      await tester.pumpAndSettle();
    }

    testWidgets('lists syllabus chapters and filters them by search', (
      tester,
    ) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      await open(tester, api);
      expect(find.text('Maths'), findsOneWidget);
      await tester.tap(find.text('Maths'));
      await tester.pumpAndSettle();
      expect(find.text('Fractions'), findsOneWidget);
      expect(find.text('Decimals'), findsOneWidget);
      await tester.enterText(find.byKey(const Key('quiz-search')), 'frac');
      await tester.pumpAndSettle();
      expect(find.text('Fractions'), findsOneWidget);
      expect(find.text('Decimals'), findsNothing);
    });

    testWidgets('falls back to the full content tree when examId is null', (
      tester,
    ) async {
      final api = FakeTeachApi(); // examId null, no subjects
      final learn = FakeLearn();
      await open(tester, api, learn: learn);
      expect(find.text('Choose from all chapters'), findsOneWidget);
      await tester.tap(find.text('Kindergarten'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('LKG').first);
      await tester.pumpAndSettle();
      expect(learn.trackCalls, ['ker-scert-lkg']);
      await tester.tap(find.text('Rhymes'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Animal rhymes'));
      await tester.pumpAndSettle();
      // Picked: now on the quiz-settings step.
      expect(find.byKey(const Key('qq-assign')), findsOneWidget);
    });

    testWidgets('no request is possible before a chapter is chosen', (
      tester,
    ) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      await open(tester, api);
      expect(find.byKey(const Key('qq-assign')), findsNothing);
      expect(api.assigns, isEmpty);
    });

    testWidgets('stepper stays within 5..20, default 10', (tester) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      await open(tester, api);
      await pickFractions(tester);
      String count() =>
          tester.widget<Text>(find.byKey(const Key('qq-count'))).data!;
      expect(count(), '10');
      for (var i = 0; i < 20; i++) {
        await tester.tap(find.byKey(const Key('qq-plus')));
        await tester.pump();
      }
      expect(count(), '20');
      for (var i = 0; i < 30; i++) {
        await tester.tap(find.byKey(const Key('qq-minus')));
        await tester.pump();
      }
      expect(count(), '5');
    });

    testWidgets('assigns with the default tonight 9 PM IST instant', (
      tester,
    ) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      await open(tester, api);
      await pickFractions(tester);
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pumpAndSettle();
      expect(api.assigns, [
        {
          'orgId': orgA,
          'batchId': batchA1,
          'topicId': topicX,
          'questionCount': 10,
          'dueAt': '2026-11-22T15:30:00.000Z',
        },
      ]);
      // Closed, with a confirmation.
      expect(find.byType(QuickQuizSheet), findsNothing);
      expect(find.text('Quiz assigned to Class 8 A'), findsOneWidget);
    });

    testWidgets('tomorrow 9 AM preset sends 03:30Z next day', (tester) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      await open(tester, api);
      await pickFractions(tester);
      await tester.tap(find.byKey(const Key('due-tomorrow')));
      await tester.pump();
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pumpAndSettle();
      expect(api.assigns.single['dueAt'], '2026-11-23T03:30:00.000Z');
    });

    testWidgets('after 9 PM the default is tomorrow 9 AM and tonight is off', (
      tester,
    ) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      await open(tester, api, clock: () => DateTime.utc(2026, 11, 22, 16, 0));
      await pickFractions(tester);
      final tonight = tester.widget<ChoiceChip>(
        find.byKey(const Key('due-tonight')),
      );
      expect(tonight.onSelected, isNull);
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pumpAndSettle();
      expect(api.assigns.single['dueAt'], '2026-11-23T03:30:00.000Z');
    });

    testWidgets('a due time that has passed by tap time is not sent', (
      tester,
    ) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      var now = _tenUtc;
      await open(tester, api, clock: () => now);
      await pickFractions(tester);
      now = DateTime.utc(2026, 11, 22, 16, 0); // 9:30 PM IST, past 9 PM
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pumpAndSettle();
      expect(api.assigns, isEmpty);
      expect(find.byKey(const Key('qq-error')), findsOneWidget);
      expect(find.byType(QuickQuizSheet), findsOneWidget);
    });

    testWidgets('422 shows a friendly message and keeps the sheet open', (
      tester,
    ) async {
      final api = FakeTeachApi()
        ..syllabi[batchA1] = syllabusOf()
        ..assignError = apiError(
          422,
          message: 'Not enough published questions in this chapter',
        );
      await open(tester, api);
      await pickFractions(tester);
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pumpAndSettle();
      expect(
        find.text(
          'This chapter does not have enough published questions yet. '
          'Choose another chapter.',
        ),
        findsOneWidget,
      );
      expect(find.byType(QuickQuizSheet), findsOneWidget);
      // Usable again after the failure.
      final button = tester.widget<FilledButton>(
        find.byKey(const Key('qq-assign')),
      );
      expect(button.onPressed, isNotNull);
    });

    testWidgets('double tap sends exactly one request', (tester) async {
      final api = FakeTeachApi()
        ..syllabi[batchA1] = syllabusOf()
        ..delay = const Duration(milliseconds: 200);
      await open(tester, api);
      await pickFractions(tester);
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.tap(find.byKey(const Key('qq-assign')), warnIfMissed: false);
      await tester.pumpAndSettle();
      expect(api.assigns, hasLength(1));
    });
  });

  group('error and edge cases', () {
    Future<void> pickFractions(WidgetTester tester) async {
      await tester.tap(find.text('Maths'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Fractions'));
      await tester.pumpAndSettle();
    }

    Future<void> assignWith(WidgetTester tester, Object error) async {
      final api = FakeTeachApi()
        ..syllabi[batchA1] = syllabusOf()
        ..assignError = error;
      await open(tester, api);
      await pickFractions(tester);
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pumpAndSettle();
    }

    testWidgets('400 gives a neutral time-range message', (tester) async {
      await assignWith(tester, apiError(400));
      expect(
        find.text('Pick a time between now and 14 days from now'),
        findsOneWidget,
      );
      expect(find.textContaining('has passed'), findsNothing);
    });

    testWidgets('404 for the chapter is not a batch access problem', (
      tester,
    ) async {
      await assignWith(tester, apiError(404, message: 'Chapter not found'));
      expect(
        find.text("That chapter isn't available yet — pick another"),
        findsOneWidget,
      );
      expect(find.textContaining("can't assign"), findsNothing);
    });

    testWidgets('404 for the batch keeps the batch message', (tester) async {
      await assignWith(tester, apiError(404, message: 'Batch not found'));
      expect(find.text("You can't assign to this batch."), findsOneWidget);
    });

    testWidgets('the sheet cannot be dismissed while a request is in flight', (
      tester,
    ) async {
      final api = FakeTeachApi()
        ..syllabi[batchA1] = syllabusOf()
        ..delay = const Duration(milliseconds: 300);
      await open(tester, api);
      await pickFractions(tester);
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pump();
      await tester.tapAt(const Offset(10, 10)); // the scrim
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.byType(QuickQuizSheet), findsOneWidget);
      await tester.pumpAndSettle();
      expect(api.assigns, hasLength(1));
      expect(find.byType(QuickQuizSheet), findsNothing);
    });

    testWidgets('dragging the sheet down mid-request does not close it', (
      tester,
    ) async {
      final api = FakeTeachApi()
        ..syllabi[batchA1] = syllabusOf()
        ..delay = const Duration(milliseconds: 500);
      await open(tester, api);
      await pickFractions(tester);
      await tester.tap(find.byKey(const Key('qq-assign')));
      await tester.pump();
      await tester.fling(
        find.textContaining('Assign a quick quiz'),
        const Offset(0, 500),
        2000,
      );
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.byType(QuickQuizSheet), findsOneWidget);
      await tester.pumpAndSettle();
      expect(api.assigns, hasLength(1));
      expect(find.byType(QuickQuizSheet), findsNothing);
      expect(find.text('Quiz assigned to Class 8 A'), findsOneWidget);
    });

    testWidgets('an empty track says so, unlike an empty search', (
      tester,
    ) async {
      await open(tester, FakeTeachApi(), learn: EmptyTrackLearn());
      await tester.tap(find.text('Kindergarten'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('LKG').first);
      await tester.pumpAndSettle();
      expect(find.text('No chapters in this track yet'), findsOneWidget);
      expect(find.text('No chapters match'), findsNothing);
    });

    testWidgets('a search with no hits says no chapters match', (tester) async {
      final api = FakeTeachApi()..syllabi[batchA1] = syllabusOf();
      await open(tester, api);
      await tester.enterText(find.byKey(const Key('quiz-search')), 'zzz');
      await tester.pumpAndSettle();
      expect(find.text('No chapters match'), findsOneWidget);
      expect(find.text('No chapters in this track yet'), findsNothing);
    });

    test('due label is localised', () {
      final due = DateTime.utc(2026, 11, 22, 15, 30);
      expect(dueLabel(due, const AppStrings(ml: false)), '22 Nov, 9:00 PM IST');
      final ml = dueLabel(due, const AppStrings(ml: true));
      expect(ml, contains('നവം'));
      expect(ml, contains('രാത്രി'));
      expect(ml, isNot(contains('PM')));
      expect(ml, isNot(contains('Nov')));
    });
  });
}
