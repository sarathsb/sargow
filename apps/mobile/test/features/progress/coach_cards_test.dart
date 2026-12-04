import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/progress/data/coach_api.dart';
import 'package:sargow/features/progress/presentation/coach_cards.dart';

const _focus = {
  'topicId': 't1',
  'trackSlug': 'class-10',
  'name': {'en': 'Lens', 'ml': 'ലെൻസ്'},
  'subjectName': {'en': 'Physics'},
  'accuracy': 40,
  'mistakesDue': 5,
  'idleDays': 12,
};

CoachData _data({bool empty = false}) => CoachData(
      focus: empty ? const [] : const [_focus],
      forgotten: empty
          ? const []
          : const [
              {
                'topicId': 't2',
                'trackSlug': 'class-10',
                'name': {'en': 'Motion'},
                'idleDays': 20,
              },
            ],
      subjects: empty
          ? const []
          : const [
              {
                'name': {'en': 'Physics'},
                'accuracy': 65,
                'level': 'AVERAGE',
                'practised': 2,
                'total': 8,
              },
            ],
      week: const {
        'current': {'minutes': 40, 'questions': 20, 'accuracy': 70},
        'previous': {'minutes': 10, 'questions': 5, 'accuracy': null},
      },
    );

class _Api implements CoachApi {
  _Api(this.data, {this.fail = false});
  CoachData data;
  final int added = 7;
  bool fail;
  int plans = 0;
  Completer<int>? gate;

  @override
  Future<CoachData> fetch() async {
    if (fail) throw Exception('offline');
    return data;
  }

  @override
  Future<int> makeWeekPlan() async {
    plans++;
    return gate?.future ?? added;
  }
}

class _Repo implements LearnRepository {
  @override
  Future<List<Map<String, dynamic>>> chapterMaterials(String id) async => [
        {'id': 'n1', 'kind': 'NOTE', 'title': 'Note'},
      ];
  @override
  Future<List<Map<String, dynamic>>> chapterQuizzes(String id) async => const [];
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<void> _open(
  WidgetTester tester,
  _Api api,
  Widget child, {
  bool ml = false,
  bool enabled = true,
}) async {
  tester.view.physicalSize = const Size(800, 2400);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      coachApiProvider.overrideWithValue(api),
      coachEnabledProvider.overrideWithValue(enabled),
      learnRepositoryProvider.overrideWithValue(_Repo()),
      appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
    ],
    child: MaterialApp(
      home: Scaffold(body: SingleChildScrollView(child: child)),
    ),
  ));
  await tester.pumpAndSettle();
}

const _home = CoachFocusSection(fallback: Text('OLD FOCUS'));

void main() {
  testWidgets('shows why a chapter needs work', (tester) async {
    await _open(tester, _Api(_data()), _home);
    expect(find.text('Lens'), findsOneWidget);
    expect(
      find.text('40% correct · 5 mistakes to redo · 12 days ago'),
      findsOneWidget,
    );
    expect(find.text('OLD FOCUS'), findsNothing);
  });

  testWidgets('a chapter opens the Read and Practise sheet', (tester) async {
    await _open(tester, _Api(_data()), _home);
    await tester.tap(find.text('Lens'));
    await tester.pumpAndSettle();
    expect(find.text('1. Read'), findsOneWidget);
  });

  testWidgets('the plan button runs once and says what it added',
      (tester) async {
    final api = _Api(_data())..gate = Completer<int>();
    await _open(tester, api, _home);
    await tester.tap(find.text('Make my 7-day plan'));
    await tester.pump();
    await tester.tap(find.text('Make my 7-day plan'));
    api.gate!.complete(7);
    await tester.pumpAndSettle();
    expect(api.plans, 1);
    expect(find.text('7 tasks added to your planner'), findsOneWidget);
  });

  testWidgets('home keeps the old list without suggestions or on error',
      (tester) async {
    await _open(tester, _Api(_data(empty: true)), _home);
    expect(find.text('OLD FOCUS'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    await _open(tester, _Api(_data(), fail: true), _home);
    expect(find.text('OLD FOCUS'), findsOneWidget);
  });

  testWidgets('progress shows all four parts', (tester) async {
    await _open(tester, _Api(_data()), const CoachProgressSection());
    expect(find.text('Motion'), findsOneWidget);
    expect(find.text('Average · 65% · 2 of 8 chapters'), findsOneWidget);
    expect(find.text('40 min (before: 10)'), findsOneWidget);
    expect(find.text('70% (before: —)'), findsOneWidget);
  });

  testWidgets('a new student is told to take a quiz', (tester) async {
    await _open(
        tester, _Api(_data(empty: true)), const CoachProgressSection());
    expect(find.text('Take a quiz to get suggestions.'), findsOneWidget);
    expect(find.text('Make my 7-day plan'), findsNothing);
  });

  testWidgets('progress offers a retry', (tester) async {
    final api = _Api(_data(), fail: true);
    await _open(tester, api, const CoachProgressSection());
    api.fail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Lens'), findsOneWidget);
  });

  testWidgets('demo shows no coach cards', (tester) async {
    await _open(tester, _Api(_data()), const CoachProgressSection(),
        enabled: false);
    expect(find.text('Lens'), findsNothing);
  });

  testWidgets('Malayalam labels', (tester) async {
    await _open(tester, _Api(_data()), _home, ml: true);
    expect(find.text('ലെൻസ്'), findsOneWidget);
    expect(find.text('എന്റെ 7 ദിവസ പദ്ധതി'), findsOneWidget);
  });
}
