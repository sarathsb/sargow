import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// Published notes and past questions that match a doubt.
class DoubtResults {
  const DoubtResults({required this.materials, required this.questions});

  final List<Map<String, dynamic>> materials;
  final List<Map<String, dynamic>> questions;

  bool get isEmpty => materials.isEmpty && questions.isEmpty;
}

class DoubtApi {
  DoubtApi(this._api);

  final ApiClient Function() _api;

  Future<DoubtResults> search(String q, {String? topicId}) async {
    final res = await _api().get(
      '/search/doubt',
      query: {'q': q, 'topicId': ?topicId},
    );
    final data = res['data'] as Map;
    List<Map<String, dynamic>> list(String key) => [
          for (final e in data[key] as List) Map<String, dynamic>.from(e as Map),
        ];
    return DoubtResults(
      materials: list('materials'),
      questions: list('questions'),
    );
  }
}

final doubtApiProvider = Provider<DoubtApi>(
  (ref) => DoubtApi(() => ref.read(apiClientProvider)),
);
