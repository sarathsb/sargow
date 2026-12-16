import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// How a group (education level) looks: name, caption, colour, icon.
///
/// Groups are managed in the admin panel (Content > Groups) and come from the
/// API; the ten built-in ones below keep their own styling and are the fallback.
/// Which classes and exams exist under a group is NOT listed here: the app asks
/// the API (`GET /exams/levels`, `GET /exams?level=`).
class EducationLevel {
  const EducationLevel({
    required this.code,
    required this.en,
    required this.ml,
    required this.caption,
    required this.color,
    this._foreground,
    this.icon,
  });

  final String code;
  final String en;
  final String ml;
  final String caption;
  final Color color;
  final Color? _foreground;

  /// Text colour on [color]; follows light and dark unless the tile fixes it.
  Color get foreground => _foreground ?? VmColors.ink;
  final IconData? icon;

  /// Short text for the icon tile when there is no icon.
  String get badge => code.length <= 4
      ? code
      : code.split('_').where((p) => p.isNotEmpty).take(3).map((p) => p[0]).join();
}

/// Every level, in the order learners see them.
/// A getter: the colours must follow the current light or dark mode.
List<EducationLevel> get educationLevels => [
  EducationLevel(
    code: 'KG',
    en: 'Kindergarten',
    ml: 'കിന്റർഗാർട്ടൻ',
    caption: 'LKG–UKG',
    color: VmColors.accentSoft,
  ),
  EducationLevel(
    code: 'LP',
    en: 'Lower Primary',
    ml: 'ലോവർ പ്രൈമറി',
    caption: 'Class 1–4',
    color: VmColors.tealTint,
  ),
  EducationLevel(
    code: 'UP',
    en: 'Upper Primary',
    ml: 'അപ്പർ പ്രൈമറി',
    caption: 'Class 5–7',
    color: VmColors.blueTint,
  ),
  const EducationLevel(
    code: 'HS',
    en: 'High School',
    ml: 'ഹൈസ്കൂൾ',
    caption: 'Class 8–10',
    color: VmColors.marigold,
    foreground: VmColors.navy,
  ),
  EducationLevel(
    code: 'HSS',
    en: 'Higher Secondary',
    ml: 'ഹയർ സെക്കൻഡറി',
    caption: '+1 · +2',
    color: VmColors.tealTint,
  ),
  EducationLevel(
    code: 'VHSE',
    en: 'Vocational Higher Secondary',
    ml: 'വൊക്കേഷണൽ ഹയർ സെക്കൻഡറി',
    caption: 'VHSE',
    color: VmColors.blueTint,
  ),
  EducationLevel(
    code: 'UG',
    en: 'Undergraduate',
    ml: 'ബിരുദം',
    caption: 'Degree',
    color: VmColors.blueTint,
  ),
  EducationLevel(
    code: 'PG',
    en: 'Postgraduate',
    ml: 'ബിരുദാനന്തര ബിരുദം',
    caption: 'Masters',
    color: VmColors.accentSoft,
  ),
  const EducationLevel(
    code: 'COMPETITIVE',
    en: 'Competitive exams',
    ml: 'മത്സര പരീക്ഷകൾ',
    caption: 'PSC · SSC',
    color: VmColors.navy,
    foreground: VmColors.marigold,
    icon: CupertinoIcons.rosette,
  ),
  EducationLevel(
    code: 'SKILL',
    en: 'Skills & languages',
    ml: 'കഴിവുകളും ഭാഷകളും',
    caption: 'Languages',
    color: VmColors.tealTint,
    foreground: VmColors.tealText,
    icon: CupertinoIcons.chat_bubble,
  ),
];

EducationLevel? educationLevelByCode(String code) {
  for (final level in educationLevels) {
    if (level.code == code) return level;
  }
  return null;
}

/// The colour key each built-in group starts with on the server. While the key
/// is unchanged the built-in styling above is used.
const _seedColors = {
  'KG': 'orange', 'LP': 'teal', 'UP': 'blue', 'HS': 'orange', 'HSS': 'teal',
  'VHSE': 'blue', 'UG': 'blue', 'PG': 'orange', 'COMPETITIVE': 'navy', 'SKILL': 'teal',
};

(Color, Color?) _palette(String key) => switch (key) {
  'teal' => (VmColors.tealTint, VmColors.tealText),
  'orange' => (VmColors.marigold, VmColors.navy),
  'navy' => (VmColors.navy, VmColors.marigold),
  'purple' => (VmColors.accentSoft, null),
  _ => (VmColors.blueTint, null),
};

/// Groups from the API (`/exams/levels` or `/exams/groups`), in its order.
/// Items with a count of zero are left out. A group this build does not know
/// is styled from its colour key; one without a name falls back to built in.
List<EducationLevel> levelsFromApi(List<Map<String, dynamic>> items) {
  final out = <EducationLevel>[];
  for (final raw in items) {
    final code = (raw['level'] ?? raw['code'])?.toString();
    if (code == null || (raw['count'] as num?) == 0) continue;
    final builtIn = educationLevelByCode(code);
    final name = raw['name'] is Map ? raw['name'] as Map : const {};
    final en = name['en']?.toString() ?? builtIn?.en;
    if (en == null) continue;
    final ml = name['ml']?.toString() ?? builtIn?.ml ?? en;
    final apiCaption = raw['caption']?.toString() ?? '';
    final key = raw['color']?.toString();
    final keepStyle = builtIn != null && (key == null || key == _seedColors[code]);
    final (color, foreground) = keepStyle
        ? (builtIn.color, builtIn._foreground)
        : _palette(key ?? 'blue');
    out.add(EducationLevel(
      code: code,
      en: en,
      ml: ml,
      caption: apiCaption.isNotEmpty ? apiCaption : builtIn?.caption ?? en,
      color: color,
      foreground: foreground,
      icon: builtIn?.icon,
    ));
  }
  return out;
}
