import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// A learnable unit under a level. [slug] is the `Exam.slug` the API serves it
/// under, so publishing an exam with this slug in the admin makes it live.
class TrackRef {
  const TrackRef(this.slug, this.en, this.ml);
  final String slug;
  final String en;
  final String ml;
}

class EducationLevel {
  const EducationLevel({
    required this.code,
    required this.en,
    required this.ml,
    required this.caption,
    required this.color,
    this.foreground = VmColors.navy,
    this.icon,
    this.tracks = const [],
    this.dynamicExams = false,
  });

  final String code;
  final String en;
  final String ml;
  final String caption;
  final Color color;
  final Color foreground;
  final IconData? icon;
  final List<TrackRef> tracks;

  /// Lists published exams from the API instead of [tracks].
  final bool dynamicExams;
}

TrackRef _kerala(String classCode, String en, String ml) =>
    TrackRef('ker-scert-$classCode', en, ml);

TrackRef _hse(String year, String stream, String en, String ml) =>
    TrackRef('ker-hse-$year-$stream', en, ml);

const _classWord = 'ക്ലാസ്';

final List<EducationLevel> educationLevels = [
  EducationLevel(
    code: 'KG',
    en: 'Kindergarten',
    ml: 'കിന്റർഗാർട്ടൻ',
    caption: 'LKG–UKG',
    color: VmColors.accentSoft,
    tracks: [
      _kerala('lkg', 'LKG', 'എൽ.കെ.ജി'),
      _kerala('ukg', 'UKG', 'യു.കെ.ജി'),
    ],
  ),
  EducationLevel(
    code: 'LP',
    en: 'Lower Primary',
    ml: 'ലോവർ പ്രൈമറി',
    caption: 'Class 1–4',
    color: VmColors.tealTint,
    tracks: [
      for (final n in [1, 2, 3, 4]) _kerala('$n', 'Class $n', '$_classWord $n'),
    ],
  ),
  EducationLevel(
    code: 'UP',
    en: 'Upper Primary',
    ml: 'അപ്പർ പ്രൈമറി',
    caption: 'Class 5–7',
    color: VmColors.blueTint,
    tracks: [
      for (final n in [5, 6, 7]) _kerala('$n', 'Class $n', '$_classWord $n'),
    ],
  ),
  EducationLevel(
    code: 'HS',
    en: 'High School',
    ml: 'ഹൈസ്കൂൾ',
    caption: 'Class 8–10',
    color: VmColors.marigold,
    tracks: [
      for (final n in [8, 9, 10]) _kerala('$n', 'Class $n', '$_classWord $n'),
    ],
  ),
  EducationLevel(
    code: 'HSS',
    en: 'Higher Secondary',
    ml: 'ഹയർ സെക്കൻഡറി',
    caption: '+1 · +2',
    color: VmColors.tealTint,
    tracks: [
      _hse('1', 'science', 'Plus One Science', 'പ്ലസ് വൺ സയൻസ്'),
      _hse('1', 'commerce', 'Plus One Commerce', 'പ്ലസ് വൺ കൊമേഴ്സ്'),
      _hse('1', 'humanities', 'Plus One Humanities', 'പ്ലസ് വൺ ഹ്യുമാനിറ്റീസ്'),
      _hse('2', 'science', 'Plus Two Science', 'പ്ലസ് ടു സയൻസ്'),
      _hse('2', 'commerce', 'Plus Two Commerce', 'പ്ലസ് ടു കൊമേഴ്സ്'),
      _hse('2', 'humanities', 'Plus Two Humanities', 'പ്ലസ് ടു ഹ്യുമാനിറ്റീസ്'),
    ],
  ),
  const EducationLevel(
    code: 'UG',
    en: 'Undergraduate',
    ml: 'ബിരുദം',
    caption: 'Degree',
    color: VmColors.blueTint,
    tracks: [
      TrackRef('ug-ba', 'B.A.', 'ബി.എ'),
      TrackRef('ug-bsc', 'B.Sc.', 'ബി.എസ്‌സി'),
      TrackRef('ug-bcom', 'B.Com.', 'ബി.കോം'),
      TrackRef('ug-bba', 'BBA', 'ബി.ബി.എ'),
      TrackRef('ug-bca', 'BCA', 'ബി.സി.എ'),
      TrackRef('ug-btech', 'B.Tech', 'ബി.ടെക്'),
    ],
  ),
  const EducationLevel(
    code: 'PG',
    en: 'Postgraduate',
    ml: 'ബിരുദാനന്തര ബിരുദം',
    caption: 'Masters',
    color: VmColors.accentSoft,
    tracks: [
      TrackRef('pg-ma', 'M.A.', 'എം.എ'),
      TrackRef('pg-msc', 'M.Sc.', 'എം.എസ്‌സി'),
      TrackRef('pg-mcom', 'M.Com.', 'എം.കോം'),
      TrackRef('pg-mba', 'MBA', 'എം.ബി.എ'),
      TrackRef('pg-mca', 'MCA', 'എം.സി.എ'),
    ],
  ),
  const EducationLevel(
    code: 'COMPETITIVE',
    en: 'Competitive exams',
    ml: 'മത്സര പരീക്ഷകൾ',
    caption: 'PSC · SSC',
    color: VmColors.navy,
    foreground: VmColors.marigold,
    icon: Icons.emoji_events_outlined,
    dynamicExams: true,
  ),
  const EducationLevel(
    code: 'SKILL',
    en: 'Skills & languages',
    ml: 'കഴിവുകളും ഭാഷകളും',
    caption: 'Languages',
    color: VmColors.tealTint,
    foreground: VmColors.tealText,
    icon: Icons.chat_bubble_outline,
    tracks: [
      TrackRef('skill-english-grammar', 'English grammar', 'ഇംഗ്ലീഷ് വ്യാകരണം'),
      TrackRef('skill-spoken-english', 'Spoken English', 'സ്പോക്കൺ ഇംഗ്ലീഷ്'),
      TrackRef('skill-german-a1', 'German A1', 'ജർമ്മൻ A1'),
    ],
  ),
];

EducationLevel? educationLevelByCode(String code) {
  for (final level in educationLevels) {
    if (level.code == code) return level;
  }
  return null;
}

/// School tracks exist per medium; other tracks ignore it.
String trackSlugForMedium(String slug, {required bool malayalamMedium}) {
  if (!slug.startsWith('ker-')) return slug;
  return '$slug-${malayalamMedium ? 'ml' : 'en'}';
}

bool trackHasMedium(String slug) => slug.startsWith('ker-');
