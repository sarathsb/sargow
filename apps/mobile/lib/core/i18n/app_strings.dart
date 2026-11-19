import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/app_config.dart';
import '../network/api_client.dart';

const kPreferMalayalamKey = 'vm_prefer_malayalam';

class AppStrings {
  const AppStrings({required this.ml});
  final bool ml;

  String t(String en, String mlText) => ml ? mlText : en;

  /// The brand name stays in Latin script in both languages.
  static const appName = 'Sargow';
  String get tagline =>
      t('Learn Today · Lead Tomorrow', 'ഇന്ന് പഠിക്കാം · നാളെ നയിക്കാം');

  String get timetable => t('Timetable', 'ടൈംടേബിൾ');
  String get timetableTitle => t("This week's classes", 'ഈ ആഴ്ചയുടെ ക്ലാസുകൾ');
  String get timetableBlurb => t(
        'Batch schedule shared with students and parents.',
        'ബാച്ച് ഷെഡ്യൂൾ — വിദ്യാർത്ഥികൾക്കും രക്ഷിതാക്കൾക്കും.',
      );
  String get timetableEmpty => t('No timetable yet', 'ഷെഡ്യൂൾ ഇന്നില്ല');
  String get timetableEmptyHint => t(
        'Ask your institute admin to publish class slots.',
        'ഇൻസ്റ്റിറ്റ്യൂട്ട് അഡ്മിൻ സ്ലോട്ടുകൾ ചേർക്കണം.',
      );

  String get parentPortal => t('Parent portal', 'രക്ഷിതാ പോർട്ടൽ');
  String get parentTitle => t("Your child's progress", 'കുട്ടിയുടെ പുരോഗതി');
  String get parentBlurb => t(
        'Attendance, fees, and upcoming exams in one place.',
        'ഹാജർ, ഫീസ്, വരാനിരിക്കുന്ന പരീക്ഷകൾ.',
      );
  String get parentEmpty => t('No linked students', 'ലിങ്ക് ചെയ്ത വിദ്യാർത്ഥികളില്ല');
  String get parentEmptyHint => t(
        'Ask the institute to link your parent account.',
        'ഇൻസ്റ്റിറ്റ്യൂട്ട് രക്ഷിതാവ് ലിങ്ക് ചെയ്യണം.',
      );

  String get attendance => t('Attendance', 'ഹാജർ');
  String get feesPending => t('Fees pending', 'ബാക്കി ഫീസ്');
  String get lowAttendance => t('Low attendance', 'ഹാജർ കുറവ്');
  String get upcomingExams => t('Upcoming exams', 'വരാനിരിക്കുന്ന പരീക്ഷകൾ');
  String get noUpcomingExams => t('No upcoming exams', 'പരീക്ഷകളില്ല');
  String get demoMode => t('Demo mode', 'ഡെമോ മോഡ്');
  String get liveMode => t('Live data', 'ലൈവ് ഡാറ്റ');
  String get language => t('Language', 'ഭാഷ');

  /// Label for a subscription plan feature flag key (`SubscriptionPlan.features`).
  /// Unknown keys are shown as readable English ("liveDoubts" → "Live doubts").
  String planFeature(String key) {
    switch (key) {
      case 'premiumQuizzes':
        return t('Premium quizzes', 'പ്രീമിയം ക്വിസുകൾ');
      case 'premiumMaterials':
        return t('Premium notes & materials', 'പ്രീമിയം നോട്ടുകളും പഠനസാമഗ്രികളും');
      case 'advancedMocks':
        return t('Advanced mock tests', 'അഡ്വാൻസ്ഡ് മോക്ക് ടെസ്റ്റുകൾ');
      case 'analytics':
        return t('Performance analytics', 'പ്രകടന വിശകലനം');
      case 'adFree':
        return t('Ad-free', 'പരസ്യങ്ങളില്ല');
    }
    final words = key
        .replaceAllMapped(RegExp(r'([a-z0-9])([A-Z])'), (m) => '${m[1]} ${m[2]}')
        .replaceAll(RegExp(r'[_\-]+'), ' ')
        .trim()
        .toLowerCase();
    if (words.isEmpty) return key;
    return words[0].toUpperCase() + words.substring(1);
  }
}

class LocaleController extends StateNotifier<bool> {
  LocaleController(this._storage)
      : super(AppConfig.forceLocale.toLowerCase() == 'ml') {
    _hydrate();
  }

  final FlutterSecureStorage _storage;

  bool get _forceLocked {
    final f = AppConfig.forceLocale.toLowerCase();
    return f == 'ml' || f == 'en';
  }

  Future<void> _hydrate() async {
    final forced = AppConfig.forceLocale.toLowerCase();
    if (forced == 'ml') {
      state = true;
      return;
    }
    if (forced == 'en') {
      state = false;
      return;
    }
    final v = await _storage.read(key: kPreferMalayalamKey);
    state = v == '1';
  }

  Future<void> setMalayalam(bool value) async {
    if (_forceLocked) return;
    state = value;
    await _storage.write(key: kPreferMalayalamKey, value: value ? '1' : '0');
  }
}

final localeControllerProvider =
    StateNotifierProvider<LocaleController, bool>((ref) {
  return LocaleController(ref.watch(secureStorageProvider));
});

final appStringsProvider = Provider<AppStrings>((ref) {
  final ml = ref.watch(localeControllerProvider);
  return AppStrings(ml: ml);
});
