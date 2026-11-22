import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/parent_api.dart';

/// The child the parent is looking at; null means the first linked child.
/// Always resolved against `parentOf` (see [resolveSelectedChild]).
final selectedChildIdProvider = StateProvider<String?>((ref) => null);

/// The selected id if that child is still linked, else the first child.
String? resolveSelectedChild(String? selected, List<String> childIds) {
  if (childIds.isEmpty) return null;
  if (selected != null && childIds.contains(selected)) return selected;
  return childIds.first;
}

/// Errors surface to the screen (retry or "link removed"); no mock data.
final childTodayProvider = FutureProvider.autoDispose
    .family<ChildToday, String>((ref, studentUserId) {
      return ref.watch(parentApiProvider).childToday(studentUserId);
    });

final childWeekProvider = FutureProvider.autoDispose
    .family<List<DayLog>, String>((ref, studentUserId) {
      return ref.watch(parentApiProvider).childWeek(studentUserId);
    });
