import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/today_api.dart';

/// The learner's Today list. Errors surface to the card (retry, no mock data).
final todayProvider = FutureProvider.autoDispose<TodayData>((ref) {
  return ref.watch(todayApiProvider).today();
});
