import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sargow/core/i18n/app_strings.dart';
import 'package:sargow/features/offline/downloads_screen.dart';
import 'package:sargow/features/offline/offline_quiz_screen.dart';
import 'package:sargow/features/offline/offline_store.dart';
import 'package:sargow/features/offline/offline_sync.dart';

/// Keeps everything in memory: real file IO never settles in testWidgets.
class _MemoryStore extends OfflineStore {
  final packList = <OfflinePack>[];
  final progressById = <String, OfflineProgress>{};
  final queued = <PendingSync>[];
  final scoredList = <OfflineScored>[];

  @override
  Future<List<OfflinePack>> packs() async => [...packList];
  @override
  Future<OfflinePack?> pack(String packId) async =>
      packList.where((p) => p.packId == packId).firstOrNull;
  @override
  Future<OfflineProgress?> progress(String packId) async =>
      progressById[packId];
  @override
  Future<void> saveProgress(OfflineProgress p) async =>
      progressById[p.packId] = p;
  @override
  Future<void> finish(PendingSync item) async {
    packList.removeWhere((p) => p.packId == item.packId);
    progressById.remove(item.packId);
    queued.add(item);
  }

  @override
  Future<List<PendingSync>> queue() async => [...queued];
  @override
  Future<List<OfflineScored>> scored() async => [...scoredList];
  @override
  Future<List<OfflinePdf>> pdfs() async => const [];
  @override
  Future<void> prune(DateTime now) async {}
}

class _OfflineSync implements OfflineSync {
  int calls = 0;
  @override
  Future<SyncReport> syncAll() async {
    calls++;
    return const SyncReport(waiting: 1);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

OfflinePack _pack() => OfflinePack(
  packId: 'p1',
  quizId: 'quiz-1',
  title: 'Rivers of Kerala',
  questions: const [
    {
      'id': 'q1',
      'type': 'MCQ',
      'stem': {'en': 'Longest river?'},
      'options': [
        {
          'key': 'A',
          'text': {'en': 'Periyar'},
        },
        {
          'key': 'B',
          'text': {'en': 'Pamba'},
        },
      ],
    },
    {
      'id': 'q2',
      'type': 'NUMERIC',
      'stem': {'en': 'How many rivers?'},
    },
  ],
  expiresAt: DateTime.now().add(const Duration(days: 30)),
  downloadedAt: DateTime.now(),
);

Future<void> _pump(
  WidgetTester tester,
  _MemoryStore store,
  _OfflineSync sync,
  String start,
) async {
  final router = GoRouter(
    initialLocation: start,
    routes: [
      GoRoute(path: '/downloads', builder: (_, _) => const DownloadsScreen()),
      GoRoute(
        path: '/downloads/quiz/:packId',
        builder: (_, st) =>
            OfflineQuizScreen(packId: st.pathParameters['packId']!),
      ),
    ],
  );
  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        offlineStoreProvider.overrideWithValue(store),
        offlineSyncProvider.overrideWithValue(sync),
        appStringsProvider.overrideWithValue(const AppStrings(ml: false)),
      ],
      child: MaterialApp.router(routerConfig: router),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('answers offline, finishes, and keeps answers in the queue', (
    tester,
  ) async {
    final store = _MemoryStore()..packList.add(_pack());
    final sync = _OfflineSync();
    await _pump(tester, store, sync, '/downloads/quiz/p1');

    expect(find.text('Question 1 of 2'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('offline-option-A')));
    await tester.pumpAndSettle();
    expect(store.progressById['p1']!.answers['q1'], ['A']);

    await tester.tap(find.text('Next'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('offline-typed-q2')),
      ' 44 ',
    );
    await tester.tap(find.byKey(const ValueKey('offline-finish')));
    await tester.pumpAndSettle();
    expect(find.text('Finish this quiz?'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Finish').last);
    await tester.pumpAndSettle();

    expect(sync.calls, 1);
    expect(find.text('Answers saved on this phone'), findsOneWidget);
    final item = store.queued.single;
    expect(item.answers, {
      'q1': ['A'],
      'q2': ['44'],
    });
    expect(store.packList, isEmpty);
  });

  testWidgets('a missing pack says to download again', (tester) async {
    await _pump(tester, _MemoryStore(), _OfflineSync(), '/downloads/quiz/nope');
    expect(
      find.text('This quiz is no longer on this phone. Download it again.'),
      findsOneWidget,
    );
  });

  testWidgets('Downloads lists quizzes and answers waiting to be sent', (
    tester,
  ) async {
    final store = _MemoryStore()..packList.add(_pack());
    store.queued.add(
      PendingSync(
        packId: 'p0',
        quizId: 'quiz-0',
        title: 'Earlier quiz',
        answers: const {},
        startedAt: DateTime.now(),
        finishedAt: DateTime.now(),
        timeTakenSec: 10,
      ),
    );
    final sync = _OfflineSync();
    await _pump(tester, store, sync, '/downloads');

    expect(sync.calls, 1); // quiet sync on open
    expect(find.byKey(const ValueKey('queued-p0')), findsOneWidget);
    expect(find.byKey(const ValueKey('pack-p1')), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('offline-sync-now')));
    await tester.pumpAndSettle();
    expect(sync.calls, 2);
    expect(
      find.text('Still offline. Answers stay saved on this phone.'),
      findsOneWidget,
    );
  });

  testWidgets('Downloads is empty when nothing is saved', (tester) async {
    await _pump(tester, _MemoryStore(), _OfflineSync(), '/downloads');
    expect(find.text('Nothing downloaded'), findsOneWidget);
  });
}
