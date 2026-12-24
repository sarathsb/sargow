import '../../../core/catalog/education_catalog.dart';
import 'dart:convert';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../core/mock/learning_demo_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';

class LearnRepository {
  LearnRepository(this._api, this._isDemo);

  final ApiClient Function() _api;
  final bool _isDemo;

  /// Published classes and exams under one education level, in the order the
  /// admin panel set. Nothing is listed in the app itself.
  Future<List<Map<String, dynamic>>> examsForLevel(String level) async {
    if (_isDemo) {
      return level == 'COMPETITIVE' ? LearningDemoData.competitiveExams : const [];
    }
    final res = await _api().get('/exams', query: {'level': level, 'limit': 100});
    final data = res['data'] as Map?;
    return ((data?['items'] as List?) ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  /// Groups that have something published, with names, colours and counts.
  Future<List<Map<String, dynamic>>> levels() async {
    if (_isDemo) {
      return [
        {'level': 'COMPETITIVE', 'count': LearningDemoData.competitiveExams.length},
      ];
    }
    return _items(await _api().get('/exams/levels'));
  }

  /// Every group a teacher can pick, with or without content.
  Future<List<Map<String, dynamic>>> groups() async {
    if (_isDemo) {
      return [for (final l in educationLevels) {'code': l.code}];
    }
    return _items(await _api().get('/exams/groups'));
  }

  List<Map<String, dynamic>> _items(Map<String, dynamic> res) {
    final data = res['data'] as Map?;
    return ((data?['items'] as List?) ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  /// Track with subjects and chapters, or null when nothing is published yet.
  Future<Map<String, dynamic>?> track(String slug) async {
    if (_isDemo) return LearningDemoData.track;
    try {
      final res = await _api().get('/exams/$slug');
      final data = res['data'];
      return data is Map ? Map<String, dynamic>.from(data) : null;
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      rethrow;
    }
  }

  Future<List<Map<String, dynamic>>> chapterMaterials(String topicId) async {
    if (_isDemo) return LearningDemoData.materials;
    final res = await _api().get('/study-materials', query: {'topicId': topicId});
    final data = res['data'] as Map?;
    return ((data?['items'] as List?) ?? const [])
        .map((e) => Map<String, dynamic>.from(e as Map))
        .toList();
  }

  /// Previous-year questions tagged to this chapter.
  Future<List<Map<String, dynamic>>> chapterPyqs(String topicId) async {
    if (_isDemo) return LearningDemoData.pyqItems;
    final rows = await _api().getList('/questions/pyq', query: {'topicId': topicId});
    return rows.map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  /// All published platform quizzes (newest first), for the Practice tab.
  Future<List<Map<String, dynamic>>> allQuizzes() async {
    if (_isDemo) return const [];
    final rows = await _api().getList('/quizzes');
    return rows.map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }

  Future<List<Map<String, dynamic>>> chapterQuizzes(String topicId) async {
    if (_isDemo) return const [];
    final rows = await _api().getList('/quizzes', query: {'topicId': topicId});
    return rows.map((e) => Map<String, dynamic>.from(e as Map)).toList();
  }
}

final learnRepositoryProvider = Provider<LearnRepository>((ref) {
  return LearnRepository(
    () => ref.read(apiClientProvider),
    ref.watch(sessionProvider).isDemo,
  );
});

class LastChapter {
  const LastChapter({
    required this.trackSlug,
    required this.topicId,
    required this.title,
    required this.subject,
  });

  final String trackSlug;
  final String topicId;
  final String title;
  final String subject;

  Map<String, dynamic> toJson() => {
        'trackSlug': trackSlug,
        'topicId': topicId,
        'title': title,
        'subject': subject,
      };

  factory LastChapter.fromJson(Map<String, dynamic> json) => LastChapter(
        trackSlug: json['trackSlug'] as String,
        topicId: json['topicId'] as String,
        title: json['title'] as String,
        subject: json['subject'] as String,
      );
}

const _lastChapterKey = 'vm_last_chapter';

/// Last opened chapter, kept on this device, for "Continue learning".
class LastChapterNotifier extends StateNotifier<LastChapter?> {
  LastChapterNotifier() : super(null) {
    _load();
  }

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_lastChapterKey);
    if (raw == null || !mounted) return;
    try {
      state = LastChapter.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } on FormatException {
      await prefs.remove(_lastChapterKey);
    }
  }

  Future<void> remember(LastChapter chapter) async {
    state = chapter;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_lastChapterKey, jsonEncode(chapter.toJson()));
  }

  Future<void> clear() async {
    state = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_lastChapterKey);
  }
}

final lastChapterProvider =
    StateNotifierProvider<LastChapterNotifier, LastChapter?>((ref) {
  return LastChapterNotifier();
});

/// Groups with something published (drives Home and Learn). Raw API items, so
/// colours are resolved at build time and follow light and dark.
final levelsProvider = FutureProvider.autoDispose<List<Map<String, dynamic>>>(
  (ref) => ref.watch(learnRepositoryProvider).levels(),
);

/// Every group, for pickers.
final groupsProvider = FutureProvider.autoDispose<List<Map<String, dynamic>>>(
  (ref) => ref.watch(learnRepositoryProvider).groups(),
);

/// A group for Home and Learn, and whether it has anything published yet.
class LevelEntry {
  const LevelEntry(this.level, {required this.hasContent});
  final EducationLevel level;
  final bool hasContent;
}

/// Every active group in the admin panel's order. Groups with nothing published
/// are kept (the app shows them as "Coming soon"). If the full list cannot be
/// loaded, only the groups that have content are shown.
final levelEntriesProvider = FutureProvider.autoDispose<List<LevelEntry>>((ref) async {
  final repo = ref.watch(learnRepositoryProvider);
  final live = levelsFromApi(await repo.levels());
  final liveCodes = {for (final l in live) l.code};
  try {
    final all = levelsFromApi(await repo.groups());
    if (all.isEmpty) throw StateError('no groups');
    return [for (final l in all) LevelEntry(l, hasContent: liveCodes.contains(l.code))];
  } catch (_) {
    return [for (final l in live) LevelEntry(l, hasContent: true)];
  }
});

enum LastKind { chapter, material, quiz }

/// The last thing a learner opened: a chapter, a study material or a quiz
/// that has not been submitted.
class LastItem {
  const LastItem({
    required this.kind,
    required this.id,
    required this.title,
    required this.subject,
    this.trackSlug,
  });

  factory LastItem.fromChapter(LastChapter c) => LastItem(
        kind: LastKind.chapter,
        id: c.topicId,
        title: c.title,
        subject: c.subject,
        trackSlug: c.trackSlug,
      );

  factory LastItem.fromJson(Map<String, dynamic> json) => LastItem(
        kind: LastKind.values.byName(json['kind'] as String),
        id: json['id'] as String,
        title: json['title'] as String,
        subject: json['subject'] as String,
        trackSlug: json['trackSlug'] as String?,
      );

  final LastKind kind;
  final String id;
  final String title;

  /// The subject of a chapter; the kind's API name for a material.
  final String subject;
  final String? trackSlug;

  String get route => switch (kind) {
        LastKind.chapter => '/chapter/$trackSlug/$id',
        LastKind.material => '/materials/$id',
        LastKind.quiz => '/quiz/$id',
      };

  Map<String, dynamic> toJson() => {
        'kind': kind.name,
        'id': id,
        'title': title,
        'subject': subject,
        'trackSlug': trackSlug,
      };
}

const _lastItemKey = 'vm_last_item';

/// Kept on this device, for "Continue learning".
class LastItemNotifier extends StateNotifier<LastItem?> {
  LastItemNotifier() : super(null) {
    _load();
  }

  /// Set by any write, so a slow first read never undoes it.
  bool _written = false;

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_lastItemKey);
    if (raw == null || !mounted || _written) return;
    try {
      state = LastItem.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      // Damaged or from a newer build: drop it, home still loads.
      await prefs.remove(_lastItemKey);
    }
  }

  Future<void> remember(LastItem item) async {
    _written = true;
    state = item;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_lastItemKey, jsonEncode(item.toJson()));
  }

  Future<void> quizFinished(String quizId) async {
    if (state?.kind == LastKind.quiz && state?.id == quizId) await clear();
  }

  Future<void> clear() async {
    _written = true;
    state = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_lastItemKey);
  }
}

final lastItemProvider =
    StateNotifierProvider<LastItemNotifier, LastItem?>((ref) {
  return LastItemNotifier();
});
