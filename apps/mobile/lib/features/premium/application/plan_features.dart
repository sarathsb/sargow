import '../../../core/i18n/app_strings.dart';

/// Picks the right language from a localized `{ "en": ..., "ml": ... }` value.
/// Plain strings pass through; anything else falls back to [fallback].
String localizedText(dynamic value, AppStrings s, {String fallback = ''}) {
  if (value is String) return value;
  if (value is Map) {
    final picked = s.ml ? (value['ml'] ?? value['en']) : value['en'];
    final text = picked ?? value.values.firstWhere(
          (v) => v is String && v.isNotEmpty,
          orElse: () => null,
        );
    if (text is String && text.isNotEmpty) return text;
  }
  return value == null || value is Map || value is List
      ? fallback
      : value.toString();
}

/// Turns a plan's `features` JSON into display labels in the user's language.
///
/// The API stores `SubscriptionPlan.features` as free-form JSON. Shapes seen:
/// - flags (seed): `{ "premiumQuizzes": true, "adFree": false }`
/// - localized lists: `{ "en": ["..."], "ml": ["..."] }`
/// - plain lists of strings or localized strings (demo data)
/// Unknown shapes yield an empty list instead of throwing.
List<String> planFeatureLabels(dynamic features, AppStrings s) {
  if (features is List) {
    return features
        .map((f) => localizedText(f, s))
        .where((label) => label.isNotEmpty)
        .toList();
  }
  if (features is! Map) return const [];

  if (features.containsKey('en') || features.containsKey('ml')) {
    final picked = s.ml ? (features['ml'] ?? features['en']) : features['en'];
    if (picked is List) return planFeatureLabels(picked, s);
    if (picked is String && picked.isNotEmpty) return [picked];
    return const [];
  }

  final labels = <String>[];
  features.forEach((key, value) {
    if (value == null || value == false) return;
    final label = s.planFeature(key.toString());
    if (value == true) {
      labels.add(label);
    } else if (value is num || value is String) {
      labels.add('$label: $value');
    }
  });
  return labels;
}
