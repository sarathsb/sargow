import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/homework/data/homework_api.dart';
import 'package:sargow/features/homework/presentation/homework_marking_screen.dart';
import 'package:sargow/features/homework/presentation/homework_screen.dart';
import 'package:sargow/features/today/data/today_api.dart';
import 'package:sargow/features/today/presentation/today_card.dart';

const _question = {
  'id': 'q1',
  'type': 'SHORT_ANSWER',
  'stem': {'en': 'Why do plants need sunlight?'},
  'maxLength': 1000,
  'pointCount': 3,
};
const _key = {
  'modelAnswer': {'en': 'Plants make food using sunlight.'},
  'points': [
    {'en': 'Uses sunlight'},
    {'en': 'Needs chlorophyll'},
    {'en': 'Gives oxygen'},
  ],
};

class _FakeApi implements HomeworkApi {
  _FakeApi(this.json);

  Map<String, dynamic> json;
  String? submitted;
  List<int>? gradedPoints;
  int? gradedMarks;
  String? gradedRemarks;

  @override
  Future<Homework> get(String orgId, String id) async =>
      Homework.fromJson(json);

  @override
  Future<List<Homework>> list(String orgId) async => [Homework.fromJson(json)];

  @override
  Future<void> submit(String orgId, String id, String text) async {
    submitted = text;
    json = {
      ...json,
      'mySubmission': {'id': 's1', 'status': 'SUBMITTED', 'textAnswer': text},
    };
  }

  @override
  Future<HomeworkSubmission> grade(
    String orgId,
    String id,
    String submissionId, {
    List<int>? pointsHit,
    int? marksAwarded,
    String? remarks,
  }) async {
    gradedPoints = pointsHit;
    gradedMarks = marksAwarded;
    gradedRemarks = remarks;
    return HomeworkSubmission.fromJson({
      'id': submissionId,
      'status': 'GRADED',
    });
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Map<String, dynamic> _homework({
  Map<String, dynamic>? question,
  Map<String, dynamic>? mine,
  List<Map<String, dynamic>> submissions = const [],
}) => {
  'id': 'h1',
  'title': 'Photosynthesis',
  'status': 'PUBLISHED',
  'maxMarks': 6,
  'dueAt': '2026-12-20T10:00:00.000Z',
  'batch': {'name': 'Class 8 A'},
  'question': ?question,
  'mySubmission': ?mine,
  'submissions': submissions,
};

Future<void> _pump(
  WidgetTester tester,
  _FakeApi api,
  Widget screen, {
  bool ml = false,
}) async {
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        homeworkApiProvider.overrideWithValue(api),
        appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
      ],
      child: MaterialApp(home: screen),
    ),
  );
  await tester.pumpAndSettle();
}

Future<void> _tapVisible(WidgetTester tester, Finder f) async {
  await tester.scrollUntilVisible(
    f,
    150,
    scrollable: find.byType(Scrollable).last,
  );
  await tester.pumpAndSettle();
  await tester.tap(f);
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  testWidgets('a student writes, hands in and waits for marks', (tester) async {
    final api = _FakeApi(_homework(question: _question));
    await _pump(tester, api, const HomeworkScreen(orgId: 'o1', id: 'h1'));

    expect(find.text('Why do plants need sunlight?'), findsOneWidget);
    expect(find.text('Model answer'), findsNothing);
    await tester.enterText(
      find.byKey(const ValueKey('homework-answer')),
      '  For food  ',
    );
    await tester.pump();
    await _tapVisible(tester, find.text('Hand in'));
    expect(api.submitted, 'For food');
    expect(find.text('Handed in. Your teacher will mark it.'), findsOneWidget);
    expect(find.text('Change my answer'), findsOneWidget);
  });

  testWidgets('a marked homework shows marks, the key and the points', (
    tester,
  ) async {
    final api = _FakeApi(
      _homework(
        question: {..._question, ..._key},
        mine: {
          'id': 's1',
          'status': 'GRADED',
          'textAnswer': 'For food',
          'marksAwarded': 2,
          'remarks': 'Mention chlorophyll',
          'pointsHit': [0],
        },
      ),
    );
    await _pump(tester, api, const HomeworkScreen(orgId: 'o1', id: 'h1'));
    expect(find.text('2 / 6'), findsOneWidget);
    expect(find.text('Mention chlorophyll'), findsOneWidget);
    expect(find.text('Plants make food using sunlight.'), findsOneWidget);
    expect(find.text('Points you covered: 1 of 3'), findsOneWidget);
    expect(find.byKey(const ValueKey('homework-answer')), findsNothing);
  });

  testWidgets('a teacher ticks points and the marks follow', (tester) async {
    final api = _FakeApi(
      _homework(
        question: {..._question, ..._key},
        submissions: [
          {
            'id': 's1',
            'status': 'SUBMITTED',
            'textAnswer': 'Plants use sunlight to make food',
            'studentProfile': {
              'user': {'displayName': 'Anu'},
            },
          },
          {'id': 's2', 'status': 'NOT_STARTED'},
        ],
      ),
    );
    await _pump(
      tester,
      api,
      const HomeworkMarkingScreen(orgId: 'o1', id: 'h1'),
    );
    expect(find.text('1 handed in · 1 to mark'), findsOneWidget);

    await tester.tap(find.text('Anu'));
    await tester.pumpAndSettle();
    expect(find.text('Marks: 0 / 6'), findsOneWidget);
    await _tapVisible(tester, find.byKey(const ValueKey('mark-point-0')));
    await _tapVisible(tester, find.byKey(const ValueKey('mark-point-2')));
    expect(find.text('Marks: 4 / 6'), findsOneWidget);
    await tester.enterText(find.byKey(const ValueKey('mark-remarks')), 'Good');
    await _tapVisible(tester, find.text('Save marks'));
    expect(api.gradedPoints, [0, 2]);
    expect(api.gradedMarks, isNull);
    expect(api.gradedRemarks, 'Good');
  });

  testWidgets('without a question the teacher types the marks', (tester) async {
    final api = _FakeApi(
      _homework(
        submissions: [
          {'id': 's1', 'status': 'SUBMITTED', 'textAnswer': 'Essay'},
        ],
      ),
    );
    await _pump(
      tester,
      api,
      const HomeworkMarkingScreen(orgId: 'o1', id: 'h1'),
    );
    await tester.tap(find.text('Student'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('mark-marks')), '9');
    await tester.pump();
    final save = find.ancestor(
      of: find.text('Save marks'),
      matching: find.byType(FilledButton),
    );
    expect(tester.widget<FilledButton>(save).onPressed, isNull);
    await tester.enterText(find.byKey(const ValueKey('mark-marks')), '5');
    await tester.pump();
    await _tapVisible(tester, find.text('Save marks'));
    expect(api.gradedMarks, 5);
    expect(api.gradedPoints, isNull);
  });

  testWidgets('Malayalam', (tester) async {
    await _pump(
      tester,
      _FakeApi(_homework(question: _question)),
      const HomeworkScreen(orgId: 'o1', id: 'h1'),
      ml: true,
    );
    expect(find.text('സമർപ്പിക്കൂ'), findsOneWidget);
  });

  test('marks from points round like the server', () {
    expect(marksFromPoints(2, 3, 10), 7);
    expect(marksFromPoints(0, 0, 10), 0);
  });

  test('homework on Today opens its own page', () {
    TodayTask task(String kind, String? org) => TodayTask(
      id: 'h1',
      kind: kind,
      title: 'HW',
      status: 'TODO',
      route: '/institute',
      orgId: org,
    );
    expect(homeworkRoute(task('HOMEWORK', 'o1')), '/institute/homework/o1/h1');
    expect(
      resolveTaskRoute('/institute/homework/o1/h1'),
      '/institute/homework/o1/h1',
    );
    expect(homeworkRoute(task('HOMEWORK', null)), isNull);
    expect(homeworkRoute(task('TEST', 'o1')), isNull);
  });
}
