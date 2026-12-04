import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/learn/data/learn_repository.dart';
import 'package:sargow/features/learn/presentation/fix_chapter_sheet.dart';
import 'package:sargow/features/study_material/data/material_access.dart';
import 'package:sargow/features/study_material/data/material_access_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _note = <String, dynamic>{'id': 'n1', 'kind': 'NOTE', 'title': 'Note'};
const _sheet = <String, dynamic>{
  'id': 'r1',
  'kind': 'TOPIC_REVIEW',
  'title': 'Sheet',
};
const _quiz = <String, dynamic>{'id': 'qz1', 'title': 'Quiz'};

class _Repo implements LearnRepository {
  _Repo(this.materials, this.quizzes, {this.fail = false, this.gate});
  final Future<void>? gate;
  final List<Map<String, dynamic>> materials;
  final List<Map<String, dynamic>> quizzes;
  final bool fail;

  @override
  Future<List<Map<String, dynamic>>> chapterMaterials(String id) async {
    await gate;
    if (fail) throw Exception('offline');
    return materials;
  }

  @override
  Future<List<Map<String, dynamic>>> chapterQuizzes(String id) async => quizzes;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Premium implements MaterialAccessRepository {
  final asked = <String>[];

  @override
  Future<MaterialAccess> fetch(String id) async {
    asked.add(id);
    throw const PremiumRequiredException();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

Future<_Premium> _open(
  WidgetTester tester, {
  List<Map<String, dynamic>> materials = const [],
  List<Map<String, dynamic>> quizzes = const [],
  bool fail = false,
  bool ml = false,
  Future<void>? gate,
}) async {
  final access = _Premium();
  Widget page(String text) => Scaffold(body: Text(text));
  final router = GoRouter(routes: [
    GoRoute(
      path: '/',
      builder: (context, _) => Scaffold(
        body: TextButton(
          onPressed: () => showFixChapterSheet(context,
              trackSlug: 'class-10', topicId: 'c1', title: 'Motion'),
          child: const Text('open'),
        ),
      ),
    ),
    GoRoute(
      path: '/chapter/:slug/:id',
      builder: (_, s) => page('CHAPTER ${s.pathParameters['id']}'),
    ),
    GoRoute(
      path: '/materials/:id',
      builder: (_, s) => page('MATERIAL ${s.pathParameters['id']}'),
    ),
    GoRoute(
      path: '/quiz/:id',
      builder: (_, s) => page('QUIZ ${s.pathParameters['id']}'),
    ),
    GoRoute(path: '/premium', builder: (_, _) => page('PREMIUM PAGE')),
  ]);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      learnRepositoryProvider
          .overrideWithValue(
          _Repo(materials, quizzes, fail: fail, gate: gate)),
      materialAccessRepositoryProvider.overrideWithValue(access),
      appStringsProvider.overrideWithValue(AppStrings(ml: ml)),
    ],
    child: MaterialApp.router(routerConfig: router),
  ));
  await tester.tap(find.text('open'));
  // A held load keeps its placeholder animating, so it cannot settle.
  if (gate == null) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
  }
  return access;
}

Future<void> _tap(WidgetTester tester, String text) async {
  await tester.tap(find.text(text));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  testWidgets('Read opens the first note when there is no sheet',
      (tester) async {
    await _open(tester, materials: [_note], quizzes: [_quiz]);
    expect(find.text('Open full chapter'), findsOneWidget);
    await _tap(tester, '1. Read');
    expect(find.text('MATERIAL n1'), findsOneWidget);
  });

  testWidgets('Read prefers the revision sheet and keeps the premium lock',
      (tester) async {
    final access = await _open(tester, materials: [_note, _sheet]);
    await _tap(tester, '1. Read');
    expect(access.asked, ['r1']);
    expect(find.text('PREMIUM PAGE'), findsOneWidget);
  });

  testWidgets('Practise opens the first quiz', (tester) async {
    await _open(tester, quizzes: [_quiz]);
    expect(find.text('1. Read'), findsNothing);
    await _tap(tester, '2. Practise');
    expect(find.text('QUIZ qz1'), findsOneWidget);
  });

  testWidgets('no quiz, no second step', (tester) async {
    await _open(tester, materials: [_note]);
    expect(find.text('2. Practise'), findsNothing);
  });

  testWidgets('with neither, goes straight to the chapter', (tester) async {
    await _open(tester);
    expect(find.text('CHAPTER c1'), findsOneWidget);
  });

  testWidgets('a load error still offers the chapter', (tester) async {
    await _open(tester, fail: true);
    expect(find.text('Could not load this chapter.'), findsOneWidget);
    await _tap(tester, 'Open full chapter');
    expect(find.text('CHAPTER c1'), findsOneWidget);
  });

  testWidgets('a sheet closed while loading stays closed', (tester) async {
    final gate = Completer<void>();
    await _open(tester, gate: gate.future);
    await tester.tapAt(const Offset(10, 10));
    // One frame only: the sheet is closing but still mounted.
    await tester.pump();
    gate.complete();
    await tester.idle();
    await tester.pumpAndSettle();
    expect(find.text('open'), findsOneWidget);
    expect(find.text('CHAPTER c1'), findsNothing);
  });

  testWidgets('Malayalam labels', (tester) async {
    await _open(tester, materials: [_note], quizzes: [_quiz], ml: true);
    expect(find.text('1. വായിക്കുക'), findsOneWidget);
    expect(find.text('2. പരിശീലിക്കുക'), findsOneWidget);
    expect(find.text('അധ്യായം മുഴുവൻ തുറക്കുക'), findsOneWidget);
  });
}
