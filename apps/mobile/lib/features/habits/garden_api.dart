import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';

enum PlantState { healthy, thirsty, wilting }

class Plant {
  const Plant({
    required this.topicId,
    required this.examSlug,
    required this.nameEn,
    required this.nameMl,
    required this.state,
    required this.dueIn,
    required this.mastery,
  });

  factory Plant.fromJson(Map<String, dynamic> j) {
    final name = j['name'] is Map ? Map<String, dynamic>.from(j['name'] as Map) : const <String, dynamic>{};
    final en = name['en']?.toString() ?? '';
    return Plant(
      topicId: j['topicId']?.toString() ?? '',
      examSlug: j['examSlug']?.toString() ?? '',
      nameEn: en,
      nameMl: (name['ml']?.toString().isNotEmpty ?? false) ? name['ml'].toString() : en,
      state: switch (j['state']) {
        'WILTING' => PlantState.wilting,
        'THIRSTY' => PlantState.thirsty,
        _ => PlantState.healthy,
      },
      dueIn: (j['dueIn'] as num?)?.toInt() ?? 0,
      mastery: (j['mastery'] as num?)?.toInt() ?? 0,
    );
  }

  final String topicId;
  final String examSlug;
  final String nameEn;
  final String nameMl;
  final PlantState state;
  final int dueIn;
  final int mastery;

  String get emoji => switch (state) {
    PlantState.healthy => '🌱',
    PlantState.thirsty => '🌿',
    PlantState.wilting => '🥀',
  };
}

class GardenData {
  const GardenData({this.plants = const [], this.needWater = 0});
  final List<Plant> plants;
  final int needWater;
}

/// GET /me/garden: one plant per practised chapter; doing a quiz on it waters it.
class GardenApi {
  GardenApi(this._api);
  final ApiClient _api;

  Future<GardenData> get() async {
    final res = await _api.get('/me/garden');
    final data = Map<String, dynamic>.from(res['data'] as Map? ?? const {});
    final list = (data['plants'] as List? ?? const [])
        .whereType<Map>()
        .map((p) => Plant.fromJson(Map<String, dynamic>.from(p)))
        .toList();
    return GardenData(plants: list, needWater: (data['needWater'] as num?)?.toInt() ?? 0);
  }
}

final gardenProvider = FutureProvider.autoDispose<GardenData>((ref) {
  return GardenApi(ref.watch(apiClientProvider)).get();
});
