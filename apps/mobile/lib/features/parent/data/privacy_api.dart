import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// What Sargow holds about one child, as the parent sees it.
class PrivacySummary {
  const PrivacySummary({
    required this.childName,
    required this.consentGivenAt,
    required this.consentVersion,
    required this.attempts,
    required this.dailyLogs,
    required this.topicProgress,
    required this.plannerItems,
    required this.bookmarks,
    required this.hasPartner,
    required this.hasPromise,
    required this.diaryPages,
    this.hasStudyPlan = false,
  });

  factory PrivacySummary.fromJson(Map<String, dynamic> json) {
    final child = Map<String, dynamic>.from(json['child'] as Map? ?? const {});
    final consent = Map<String, dynamic>.from(json['consent'] as Map? ?? const {});
    final holds = Map<String, dynamic>.from(json['holds'] as Map? ?? const {});
    int n(String k) => (holds[k] as num?)?.toInt() ?? 0;
    return PrivacySummary(
      childName: child['displayName']?.toString(),
      consentGivenAt: consent['givenAt']?.toString(),
      consentVersion: consent['version']?.toString(),
      attempts: n('attempts'),
      dailyLogs: n('dailyLogs'),
      topicProgress: n('topicProgress'),
      plannerItems: n('plannerItems'),
      bookmarks: n('bookmarks'),
      hasPartner: holds['studyPartner'] == true,
      hasPromise: holds['studyPromise'] == true,
      diaryPages: n('diaryPages'),
      hasStudyPlan: holds['studyPlan'] == true,
    );
  }

  final String? childName;
  final String? consentGivenAt;
  final String? consentVersion;
  final int attempts;
  final int dailyLogs;
  final int topicProgress;
  final int plannerItems;
  final int bookmarks;
  final bool hasPartner;
  final bool hasPromise;

  /// Track, ratings, exam dates and days off.
  final bool hasStudyPlan;

  /// Only a count: a parent can never read the diary.
  final int diaryPages;
}

/// The word a parent must type to erase a child's learning history.
const kEraseWord = 'DELETE';

/// The parent privacy dashboard: see, download and erase (DPDP).
class PrivacyApi {
  PrivacyApi(this._api);
  final ApiClient _api;

  Future<PrivacySummary> summary(String childId) async {
    final res = await _api.get('/family/children/$childId/privacy');
    return PrivacySummary.fromJson(
      Map<String, dynamic>.from(res['data'] as Map? ?? const {}),
    );
  }

  /// Everything held (never the diary) as readable JSON text to save or share.
  Future<String> exportJson(String childId) async {
    final res = await _api.get('/family/children/$childId/export');
    return const JsonEncoder.withIndent('  ').convert(res['data']);
  }

  Future<void> erase(String childId) async {
    await _api.delete(
      '/family/children/$childId/data',
      data: {'confirm': kEraseWord},
    );
  }
}

final privacyApiProvider = Provider<PrivacyApi>(
  (ref) => PrivacyApi(ref.watch(apiClientProvider)),
);

final privacySummaryProvider = FutureProvider.autoDispose
    .family<PrivacySummary, String>(
      (ref, childId) => ref.watch(privacyApiProvider).summary(childId),
    );
