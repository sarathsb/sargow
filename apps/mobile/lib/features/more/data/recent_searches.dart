import 'package:shared_preferences/shared_preferences.dart';

/// Recent search terms, kept only on this phone. Newest first, 6 at most.
/// Cleared on sign-out, since phones are often shared.
class RecentSearches {
  static const _key = 'recent_searches';
  static const max = 6;

  static List<String> merge(List<String> current, String term) {
    final t = term.trim();
    if (t.isEmpty) return current;
    return [
      t,
      ...current.where((c) => c.toLowerCase() != t.toLowerCase()),
    ].take(max).toList();
  }

  static Future<List<String>> load() async {
    try {
      final p = await SharedPreferences.getInstance();
      return p.getStringList(_key) ?? const [];
    } catch (_) {
      return const [];
    }
  }

  static Future<List<String>> add(List<String> current, String term) async {
    final next = merge(current, term);
    try {
      await (await SharedPreferences.getInstance()).setStringList(_key, next);
    } catch (_) {
      // Kept for this run only.
    }
    return next;
  }

  static Future<void> clear() async {
    try {
      await (await SharedPreferences.getInstance()).remove(_key);
    } catch (_) {
      // Nothing stored to clear.
    }
  }
}
