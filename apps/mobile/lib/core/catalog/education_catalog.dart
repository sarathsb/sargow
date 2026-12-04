import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// How an education level looks (name, caption, colour, icon). The levels are
/// the fixed `EducationLevel` values the API knows; this is only presentation.
///
/// Which classes and exams exist under a level is NOT listed here: the app asks
/// the API (`GET /exams/levels`, `GET /exams?level=`), and everything there is
/// created and shown or hidden in the admin panel (Content > Classes & exams).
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

/// The levels that have at least one published class or exam, in the usual
/// order. [counts] is level code to number of published exams, from the API.
List<EducationLevel> levelsWithContent(Map<String, int> counts) => [
  for (final level in educationLevels)
    if ((counts[level.code] ?? 0) > 0) level,
];
