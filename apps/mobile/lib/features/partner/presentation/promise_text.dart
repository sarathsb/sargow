import '../../../core/i18n/app_strings.dart';
import '../data/partner_api.dart';

/// "When I get home from school" and so on, in the learner's language.
String promiseTriggerLabel(AppStrings s, String trigger) => switch (trigger) {
  'AFTER_SCHOOL' => s.t('When I get home from school', 'സ്കൂൾ കഴിഞ്ഞ് വീട്ടിലെത്തുമ്പോൾ'),
  'AFTER_TUITION' => s.t('When I get home from tuition', 'ട്യൂഷൻ കഴിഞ്ഞ് വീട്ടിലെത്തുമ്പോൾ'),
  'AFTER_TEA' => s.t('After my evening snack', 'വൈകുന്നേരത്തെ ചായ കഴിഞ്ഞ്'),
  'BEFORE_DINNER' => s.t('Before dinner', 'അത്താഴത്തിന് മുമ്പ്'),
  _ => trigger,
};

/// The whole sentence, with the partner's name when there is one.
String promiseSentence(AppStrings s, StudyPromise p, {String? partnerName}) {
  final when = promiseTriggerLabel(s, p.trigger);
  final withName = partnerName == null || partnerName.isEmpty
      ? ''
      : s.t(' with $partnerName', ' $partnerName ഒപ്പം');
  return s.t(
    '$when, I study$withName for ${p.minutes} minutes.',
    '$when, ഞാൻ$withName ${p.minutes} മിനിറ്റ് പഠിക്കും.',
  );
}
