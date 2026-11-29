import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// One diary page: three short answers for one day.
class DiaryPage {
  const DiaryPage({required this.date, this.learned, this.hard, this.good});

  factory DiaryPage.fromJson(Map<String, dynamic> json) => DiaryPage(
    date: json['date']?.toString() ?? '',
    learned: json['learned']?.toString(),
    hard: json['hard']?.toString(),
    good: json['good']?.toString(),
  );

  /// yyyy-MM-dd, the India calendar day.
  final String date;
  final String? learned;
  final String? hard;
  final String? good;
}

const kDiaryMax = 300;

/// Today's date in India (yyyy-MM-dd), wherever the phone is.
String istDateString(DateTime now) {
  final ist = now.toUtc().add(const Duration(hours: 5, minutes: 30));
  String two(int n) => n.toString().padLeft(2, '0');
  return '${ist.year}-${two(ist.month)}-${two(ist.day)}';
}

/// The learner's own diary (GET/PUT /me/diary). Only the learner can read it.
class DiaryApi {
  DiaryApi(this._api);
  final ApiClient _api;

  Future<List<DiaryPage>> list() async {
    final res = await _api.get('/me/diary');
    final data = res['data'];
    return [
      for (final raw in (data is List ? data : const []))
        DiaryPage.fromJson(Map<String, dynamic>.from(raw as Map)),
    ];
  }

  Future<void> save(
    String date, {
    String? learned,
    String? hard,
    String? good,
  }) async {
    await _api.put(
      '/me/diary/$date',
      data: {'learned': ?learned, 'hard': ?hard, 'good': ?good},
    );
  }
}

final diaryApiProvider = Provider<DiaryApi>(
  (ref) => DiaryApi(ref.watch(apiClientProvider)),
);

final diaryPagesProvider = FutureProvider.autoDispose<List<DiaryPage>>(
  (ref) => ref.watch(diaryApiProvider).list(),
);
