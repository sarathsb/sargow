import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sargow/features/offline/offline_store.dart';
import 'package:sargow/features/offline/offline_sync.dart';
import 'package:sargow/features/quizzes/data/quiz_models.dart';

OfflinePack pack(String packId, String quizId, {DateTime? expires}) =>
    OfflinePack(
      packId: packId,
      quizId: quizId,
      title: 'Quiz $quizId',
      questions: const [
        {
          'id': 'q1',
          'stem': {'en': 'One?'},
          'type': 'MCQ',
          'marks': 1,
          'options': [],
        },
      ],
      expiresAt: expires ?? DateTime.now().add(const Duration(days: 30)),
      downloadedAt: DateTime.now(),
    );

PendingSync pending(String packId) => PendingSync(
  packId: packId,
  quizId: 'quiz-$packId',
  title: 'Quiz $packId',
  answers: const {
    'q1': ['A'],
  },
  startedAt: DateTime.utc(2026, 12, 7, 10),
  finishedAt: DateTime.utc(2026, 12, 7, 10, 5),
  timeTakenSec: 240,
);

class _FakeApi implements OfflineQuizApi {
  _FakeApi(this.respond);
  final Future<QuizResult> Function(PendingSync item) respond;
  final sent = <String>[];

  @override
  Future<QuizResult> submit(PendingSync item) {
    sent.add(item.packId);
    return respond(item);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

QuizResult result(String id) => QuizResult.fromJson({
  'attempt': {
    'id': id,
    'status': 'SUBMITTED',
    'startedAt': '2026-12-07T10:00:00.000Z',
    'score': '3',
    'maxScore': '5',
  },
  'review': [],
});

void main() {
  late Directory tmp;
  late OfflineStore store;

  setUp(() async {
    tmp = await Directory.systemTemp.createTemp('offline_test');
    store = OfflineStore(() async => tmp);
  });

  tearDown(() async {
    if (await tmp.exists()) await tmp.delete(recursive: true);
  });

  test('a new download of the same quiz replaces the old pack', () async {
    await store.savePack(pack('p1', 'a'));
    await store.saveProgress(
      OfflineProgress(
        packId: 'p1',
        answers: const {},
        startedAt: DateTime.now(),
      ),
    );
    await store.savePack(pack('p2', 'b'));
    await store.savePack(pack('p3', 'a'));
    final ids = (await store.packs()).map((p) => p.packId);
    expect(ids, ['p3', 'p2']);
    expect(await store.progress('p1'), isNull);
  });

  test(
    'finishing moves answers to the queue and drops the questions',
    () async {
      await store.savePack(pack('p1', 'quiz-p1'));
      await store.saveProgress(
        OfflineProgress(
          packId: 'p1',
          answers: const {
            'q1': ['A'],
          },
          startedAt: DateTime.now(),
          activeSec: 40,
        ),
      );
      expect((await store.progress('p1'))!.activeSec, 40);
      await store.finish(pending('p1'));
      expect(await store.packs(), isEmpty);
      expect(await store.progress('p1'), isNull);
      final q = (await store.queue()).single;
      expect(q.toRequest()['answers'], [
        {
          'questionId': 'q1',
          'selectedKeys': ['A'],
        },
      ]);
      expect(q.toRequest()['timeTakenSec'], 240);
    },
  );

  test('prune drops expired packs and old premium PDFs only', () async {
    final now = DateTime.now();
    await store.savePack(
      pack('old', 'a', expires: now.subtract(const Duration(minutes: 1))),
    );
    await store.savePack(pack('fresh', 'b'));
    final src = File('${tmp.path}/src.pdf')..writeAsStringSync('%PDF-1.4');
    await store.savePdf(
      OfflinePdf(
        materialId: 'm-old',
        title: 'Old premium',
        savedAt: now.subtract(const Duration(days: 31)),
        premium: true,
      ),
      src,
    );
    await store.savePdf(
      OfflinePdf(
        materialId: 'm-free',
        title: 'Free',
        savedAt: now.subtract(const Duration(days: 300)),
      ),
      src,
    );
    await store.prune(now);
    expect((await store.packs()).map((p) => p.packId), ['fresh']);
    expect((await store.pdfs()).map((p) => p.materialId), ['m-free']);
    expect(await (await store.pdfFile('m-old')).exists(), isFalse);
  });

  test('keeps at most 20 PDFs, dropping the oldest saved', () async {
    final src = File('${tmp.path}/src.pdf')..writeAsStringSync('%PDF-1.4');
    for (var i = 0; i < OfflineStore.maxPdfs + 2; i++) {
      await store.savePdf(
        OfflinePdf(materialId: 'm$i', title: '$i', savedAt: DateTime.now()),
        src,
      );
    }
    final ids = (await store.pdfs()).map((p) => p.materialId).toList();
    expect(ids, hasLength(OfflineStore.maxPdfs));
    expect(ids.first, 'm21');
    expect(ids, isNot(contains('m0')));
    expect(await (await store.pdfFile('m0')).exists(), isFalse);
  });

  test('clear removes everything', () async {
    await store.savePack(pack('p1', 'a'));
    await store.finish(pending('p2'));
    await store.clear();
    expect(await store.packs(), isEmpty);
    expect(await store.queue(), isEmpty);
  });

  group('sync', () {
    test('sends each finished quiz and keeps its mark', () async {
      await store.finish(pending('p1'));
      await store.finish(pending('p2'));
      final api = _FakeApi((item) async => result('att-${item.packId}'));
      final report = await OfflineSync(store, api).syncAll();
      expect(report.synced.keys, ['p1', 'p2']);
      expect(await store.queue(), isEmpty);
      final scored = await store.scored();
      expect(scored.map((s) => s.attemptId), ['att-p2', 'att-p1']);
      expect(scored.first.score, 3);
      expect(scored.first.maxScore, 5);
    });

    test('without a network everything waits for next time', () async {
      await store.finish(pending('p1'));
      await store.finish(pending('p2'));
      final api = _FakeApi(
        (_) async => throw OfflineApiException('No connection'),
      );
      final report = await OfflineSync(store, api).syncAll();
      expect(api.sent, ['p1']);
      expect(report.waiting, 2);
      expect(await store.queue(), hasLength(2));
    });

    test('a refusal is kept with its reason and not sent again', () async {
      await store.finish(pending('p1'));
      final api = _FakeApi(
        (_) async => throw OfflineApiException(
          'This offline quiz has expired. Download it again.',
          status: 410,
        ),
      );
      final sync = OfflineSync(store, api);
      final report = await sync.syncAll();
      expect(report.failed, 1);
      expect((await store.queue()).single.error, contains('expired'));
      await sync.syncAll();
      expect(api.sent, ['p1']);
    });

    test('a server error is retried later', () async {
      await store.finish(pending('p1'));
      final api = _FakeApi(
        (_) async => throw OfflineApiException('Busy', status: 503),
      );
      final report = await OfflineSync(store, api).syncAll();
      expect(report.waiting, 1);
      expect((await store.queue()).single.error, isNull);
    });
  });
}
