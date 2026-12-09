import 'dart:convert';
import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

/// A chapter quiz downloaded to play without a network. Holds the questions
/// (never the answer key); answers are scored by the server on sync.
class OfflinePack {
  const OfflinePack({
    required this.packId,
    required this.quizId,
    required this.title,
    required this.questions,
    required this.expiresAt,
    required this.downloadedAt,
    this.totalMarks,
    this.durationSec,
  });

  final String packId;
  final String quizId;
  final String title;

  /// Raw question maps as the server sent them (id, stem, type, marks, options).
  final List<Map<String, dynamic>> questions;
  final DateTime expiresAt;
  final DateTime downloadedAt;
  final int? totalMarks;

  /// Shown as a guide only: offline play has no time limit.
  final int? durationSec;

  bool expired(DateTime now) => !now.isBefore(expiresAt);

  /// From `POST /quizzes/:id/offline`.
  factory OfflinePack.fromServer(Map<String, dynamic> json, DateTime now) {
    final quiz = Map<String, dynamic>.from(json['quiz'] as Map);
    final title = quiz['title'];
    return OfflinePack(
      packId: json['packId'].toString(),
      quizId: quiz['id'].toString(),
      title: title is Map
          ? (title['en'] ?? title.values.first).toString()
          : title.toString(),
      questions: [
        for (final q in (json['questions'] as List? ?? const []))
          Map<String, dynamic>.from(q as Map),
      ],
      expiresAt: DateTime.parse(json['expiresAt'].toString()),
      downloadedAt: now,
      totalMarks: (quiz['totalMarks'] as num?)?.toInt(),
      durationSec: (quiz['durationSec'] as num?)?.toInt(),
    );
  }

  Map<String, dynamic> toJson() => {
    'packId': packId,
    'quizId': quizId,
    'title': title,
    'questions': questions,
    'expiresAt': expiresAt.toIso8601String(),
    'downloadedAt': downloadedAt.toIso8601String(),
    'totalMarks': totalMarks,
    'durationSec': durationSec,
  };

  static OfflinePack? fromJson(Object? raw) {
    if (raw is! Map) return null;
    try {
      return OfflinePack(
        packId: raw['packId'] as String,
        quizId: raw['quizId'] as String,
        title: raw['title'] as String,
        questions: [
          for (final q in raw['questions'] as List)
            Map<String, dynamic>.from(q as Map),
        ],
        expiresAt: DateTime.parse(raw['expiresAt'] as String),
        downloadedAt: DateTime.parse(raw['downloadedAt'] as String),
        totalMarks: (raw['totalMarks'] as num?)?.toInt(),
        durationSec: (raw['durationSec'] as num?)?.toInt(),
      );
    } catch (_) {
      return null;
    }
  }
}

/// Answers given so far in an offline pack, so play can resume.
class OfflineProgress {
  const OfflineProgress({
    required this.packId,
    required this.answers,
    required this.startedAt,
    this.activeSec = 0,
  });

  final String packId;
  final Map<String, List<String>> answers;
  final DateTime startedAt;

  /// Seconds spent with the quiz open (pauses while the app is closed).
  final int activeSec;

  OfflineProgress copyWith({
    Map<String, List<String>>? answers,
    int? activeSec,
  }) => OfflineProgress(
    packId: packId,
    answers: answers ?? this.answers,
    startedAt: startedAt,
    activeSec: activeSec ?? this.activeSec,
  );

  Map<String, dynamic> toJson() => {
    'packId': packId,
    'answers': answers,
    'startedAt': startedAt.toIso8601String(),
    'activeSec': activeSec,
  };

  static OfflineProgress? fromJson(Object? raw) {
    if (raw is! Map) return null;
    try {
      return OfflineProgress(
        packId: raw['packId'] as String,
        answers: {
          for (final e in (raw['answers'] as Map).entries)
            e.key.toString(): [for (final k in e.value as List) k.toString()],
        },
        startedAt: DateTime.parse(raw['startedAt'] as String),
        activeSec: (raw['activeSec'] as num?)?.toInt() ?? 0,
      );
    } catch (_) {
      return null;
    }
  }
}

/// A finished offline quiz waiting to reach the server.
class PendingSync {
  const PendingSync({
    required this.packId,
    required this.quizId,
    required this.title,
    required this.answers,
    required this.startedAt,
    required this.finishedAt,
    required this.timeTakenSec,
    this.error,
  });

  final String packId;
  final String quizId;
  final String title;
  final Map<String, List<String>> answers;
  final DateTime startedAt;
  final DateTime finishedAt;
  final int timeTakenSec;

  /// Set when the server refused it for good (expired, removed, limit).
  final String? error;

  PendingSync withError(String message) => PendingSync(
    packId: packId,
    quizId: quizId,
    title: title,
    answers: answers,
    startedAt: startedAt,
    finishedAt: finishedAt,
    timeTakenSec: timeTakenSec,
    error: message,
  );

  /// The body of `POST /quizzes/offline/:packId/submit`.
  Map<String, dynamic> toRequest() => {
    'answers': [
      for (final e in answers.entries)
        {'questionId': e.key, 'selectedKeys': e.value},
    ],
    'startedAt': startedAt.toUtc().toIso8601String(),
    'finishedAt': finishedAt.toUtc().toIso8601String(),
    'timeTakenSec': timeTakenSec,
  };

  Map<String, dynamic> toJson() => {
    'packId': packId,
    'quizId': quizId,
    'title': title,
    'answers': answers,
    'startedAt': startedAt.toIso8601String(),
    'finishedAt': finishedAt.toIso8601String(),
    'timeTakenSec': timeTakenSec,
    'error': error,
  };

  static PendingSync? fromJson(Object? raw) {
    if (raw is! Map) return null;
    try {
      return PendingSync(
        packId: raw['packId'] as String,
        quizId: raw['quizId'] as String,
        title: raw['title'] as String,
        answers: {
          for (final e in (raw['answers'] as Map).entries)
            e.key.toString(): [for (final k in e.value as List) k.toString()],
        },
        startedAt: DateTime.parse(raw['startedAt'] as String),
        finishedAt: DateTime.parse(raw['finishedAt'] as String),
        timeTakenSec: (raw['timeTakenSec'] as num).toInt(),
        error: raw['error'] as String?,
      );
    } catch (_) {
      return null;
    }
  }
}

/// An offline quiz the server has marked, kept so Downloads can show it.
class OfflineScored {
  const OfflineScored({
    required this.packId,
    required this.quizId,
    required this.attemptId,
    required this.title,
    required this.markedAt,
    this.score,
    this.maxScore,
  });

  final String packId;
  final String quizId;
  final String attemptId;
  final String title;
  final DateTime markedAt;
  final double? score;
  final double? maxScore;

  Map<String, dynamic> toJson() => {
    'packId': packId,
    'quizId': quizId,
    'attemptId': attemptId,
    'title': title,
    'markedAt': markedAt.toIso8601String(),
    'score': score,
    'maxScore': maxScore,
  };

  static OfflineScored? fromJson(Object? raw) {
    if (raw is! Map) return null;
    try {
      return OfflineScored(
        packId: raw['packId'] as String,
        quizId: raw['quizId'] as String,
        attemptId: raw['attemptId'] as String,
        title: raw['title'] as String,
        markedAt: DateTime.parse(raw['markedAt'] as String),
        score: (raw['score'] as num?)?.toDouble(),
        maxScore: (raw['maxScore'] as num?)?.toDouble(),
      );
    } catch (_) {
      return null;
    }
  }
}

/// A PDF kept on the phone.
class OfflinePdf {
  const OfflinePdf({
    required this.materialId,
    required this.title,
    required this.savedAt,
    this.premium = false,
  });

  final String materialId;
  final String title;
  final DateTime savedAt;

  /// Premium PDFs carry the learner's watermark and expire after
  /// [OfflineStore.premiumPdfDays], so access ends with the plan.
  final bool premium;

  bool expired(DateTime now) =>
      premium &&
      now.difference(savedAt) >
          const Duration(days: OfflineStore.premiumPdfDays);

  Map<String, dynamic> toJson() => {
    'materialId': materialId,
    'title': title,
    'savedAt': savedAt.toIso8601String(),
    'premium': premium,
  };

  static OfflinePdf? fromJson(Object? raw) {
    if (raw is! Map) return null;
    try {
      return OfflinePdf(
        materialId: raw['materialId'] as String,
        title: raw['title'] as String,
        savedAt: DateTime.parse(raw['savedAt'] as String),
        premium: raw['premium'] == true,
      );
    } catch (_) {
      return null;
    }
  }
}

/// Offline quizzes, answers waiting to sync and saved PDFs, as small JSON
/// files under the app's support folder. Cleared on sign-out.
class OfflineStore {
  OfflineStore([Future<Directory> Function()? root]) : _root = root;

  final Future<Directory> Function()? _root;

  static const maxPacks = 30;
  static const maxPdfs = 20;
  static const premiumPdfDays = 30;

  /// Writes run one after another so two saves never interleave.
  Future<void> _lock = Future.value();

  Future<T> _serial<T>(Future<T> Function() run) {
    final next = _lock.then((_) => run());
    _lock = next.then((_) {}, onError: (_) {});
    return next;
  }

  Future<Directory> _dir() async {
    final base = _root != null
        ? await _root()
        : await getApplicationSupportDirectory();
    final dir = Directory('${base.path}/offline');
    await dir.create(recursive: true);
    return dir;
  }

  Future<File> _file(String name) async => File('${(await _dir()).path}/$name');

  Future<List<Object?>> _readList(String name) async {
    try {
      final f = await _file(name);
      if (!await f.exists()) return const [];
      final raw = jsonDecode(await f.readAsString());
      return raw is List ? raw : const [];
    } catch (_) {
      return const [];
    }
  }

  Future<void> _writeList(String name, List<Object?> rows) async {
    final f = await _file(name);
    final tmp = File('${f.path}.tmp');
    await tmp.writeAsString(jsonEncode(rows), flush: true);
    await tmp.rename(f.path);
  }

  // Packs

  Future<List<OfflinePack>> packs() async => [
    for (final r in await _readList('packs.json')) ?OfflinePack.fromJson(r),
  ];

  Future<OfflinePack?> pack(String packId) async {
    for (final p in await packs()) {
      if (p.packId == packId) return p;
    }
    return null;
  }

  /// Keeps one pack per quiz; a new download replaces an unplayed older one.
  Future<void> savePack(OfflinePack pack) => _serial(() async {
    final current = await packs();
    final replaced = current.where((p) => p.quizId == pack.quizId).toList();
    for (final old in replaced) {
      await _deleteProgress(old.packId);
    }
    final rest = current.where((p) => p.quizId != pack.quizId);
    await _writeList('packs.json', [
      pack.toJson(),
      for (final p in rest.take(maxPacks - 1)) p.toJson(),
    ]);
  });

  Future<void> removePack(String packId) => _serial(() async {
    await _writeList('packs.json', [
      for (final p in await packs())
        if (p.packId != packId) p.toJson(),
    ]);
    await _deleteProgress(packId);
  });

  // Progress

  Future<OfflineProgress?> progress(String packId) async {
    try {
      final f = await _file('progress_$packId.json');
      if (!await f.exists()) return null;
      return OfflineProgress.fromJson(jsonDecode(await f.readAsString()));
    } catch (_) {
      return null;
    }
  }

  Future<void> saveProgress(OfflineProgress p) => _serial(() async {
    final f = await _file('progress_${p.packId}.json');
    await f.writeAsString(jsonEncode(p.toJson()), flush: true);
  });

  Future<void> _deleteProgress(String packId) async {
    final f = await _file('progress_$packId.json');
    if (await f.exists()) await f.delete();
  }

  // Sync queue

  Future<List<PendingSync>> queue() async => [
    for (final r in await _readList('queue.json')) ?PendingSync.fromJson(r),
  ];

  /// Moves a finished pack to the queue: the questions are no longer needed.
  Future<void> finish(PendingSync item) => _serial(() async {
    await _writeList('queue.json', [
      for (final q in await queue())
        if (q.packId != item.packId) q.toJson(),
      item.toJson(),
    ]);
    await _writeList('packs.json', [
      for (final p in await packs())
        if (p.packId != item.packId) p.toJson(),
    ]);
    await _deleteProgress(item.packId);
  });

  Future<void> updateQueued(PendingSync item) => _serial(() async {
    await _writeList('queue.json', [
      for (final q in await queue())
        (q.packId == item.packId ? item : q).toJson(),
    ]);
  });

  Future<void> removeQueued(String packId) => _serial(() async {
    await _writeList('queue.json', [
      for (final q in await queue())
        if (q.packId != packId) q.toJson(),
    ]);
  });

  // Marked results

  static const maxScored = 20;

  Future<List<OfflineScored>> scored() async => [
    for (final r in await _readList('scored.json')) ?OfflineScored.fromJson(r),
  ];

  /// Takes a synced quiz off the queue and remembers its mark.
  Future<void> markSynced(OfflineScored item) => _serial(() async {
    await _writeList('queue.json', [
      for (final q in await queue())
        if (q.packId != item.packId) q.toJson(),
    ]);
    final rest = (await scored()).where((r) => r.packId != item.packId);
    await _writeList('scored.json', [
      item.toJson(),
      for (final r in rest.take(maxScored - 1)) r.toJson(),
    ]);
  });

  Future<void> removeScored(String packId) => _serial(() async {
    await _writeList('scored.json', [
      for (final r in await scored())
        if (r.packId != packId) r.toJson(),
    ]);
  });

  // PDFs

  Future<List<OfflinePdf>> pdfs() async => [
    for (final r in await _readList('pdfs.json')) ?OfflinePdf.fromJson(r),
  ];

  Future<File> pdfFile(String materialId) async {
    final dir = Directory('${(await _dir()).path}/pdfs');
    await dir.create(recursive: true);
    return File('${dir.path}/$materialId.pdf');
  }

  /// Copies a downloaded PDF in; the oldest drops off past [maxPdfs].
  Future<void> savePdf(OfflinePdf pdf, File source) => _serial(() async {
    await source.copy((await pdfFile(pdf.materialId)).path);
    final rest = (await pdfs()).where((p) => p.materialId != pdf.materialId);
    final keep = [pdf, ...rest];
    for (final dropped in keep.skip(maxPdfs)) {
      final f = await pdfFile(dropped.materialId);
      if (await f.exists()) await f.delete();
    }
    await _writeList('pdfs.json', [
      for (final p in keep.take(maxPdfs)) p.toJson(),
    ]);
  });

  Future<void> removePdf(String materialId) => _serial(() async {
    final f = await pdfFile(materialId);
    if (await f.exists()) await f.delete();
    await _writeList('pdfs.json', [
      for (final p in await pdfs())
        if (p.materialId != materialId) p.toJson(),
    ]);
  });

  /// Drops expired packs and premium PDFs.
  Future<void> prune(DateTime now) async {
    for (final p in await packs()) {
      if (p.expired(now)) await removePack(p.packId);
    }
    for (final p in await pdfs()) {
      if (p.expired(now)) await removePdf(p.materialId);
    }
  }

  /// Bytes taken by saved quizzes, progress and PDFs. Answers waiting to be
  /// sent and scores are not counted: they can't be removed from Settings.
  Future<int> usedBytes() async {
    try {
      final dir = await _dir();
      var total = 0;
      await for (final e in dir.list(recursive: true)) {
        if (e is! File) continue;
        final name = e.uri.pathSegments.last;
        if (name == 'queue.json' || name == 'scored.json') continue;
        total += await e.length();
      }
      return total;
    } catch (_) {
      return 0;
    }
  }

  /// Removes saved quizzes and PDFs. Unsent answers and scores stay.
  Future<void> clearDownloads() async {
    for (final p in await packs()) {
      await removePack(p.packId);
    }
    for (final p in await pdfs()) {
      await removePdf(p.materialId);
    }
  }

  /// Everything, for sign-out (phones are often shared).
  Future<void> clear() => _serial(() async {
    try {
      final dir = await _dir();
      if (await dir.exists()) await dir.delete(recursive: true);
    } catch (_) {
      // Nothing stored to clear.
    }
  });
}

final offlineStoreProvider = Provider<OfflineStore>((ref) => OfflineStore());
