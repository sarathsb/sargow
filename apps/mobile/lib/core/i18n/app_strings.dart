import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/app_config.dart';
import '../../features/family/data/family_api.dart' show FamilyFailure, apiErrorCode;
import '../network/api_client.dart';

const kPreferMalayalamKey = 'vm_prefer_malayalam';

class AppStrings {
  const AppStrings({required this.ml});
  final bool ml;

  String t(String en, String mlText) => ml ? mlText : en;

  /// The brand name stays in Latin script in both languages.
  static const appName = 'Sargow';
  String get tagline =>
      t('Where Minds Grow Bright', 'മനസ്സുകൾ തെളിയുന്നിടം');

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

  // Today card
  String get todayTitle => t('Today', 'ഇന്ന്');
  String todayProgress(int done, int due, int minutes) => t(
        '$done/$due tasks · $minutes min',
        '$done/$due ജോലികൾ · $minutes മിനിറ്റ്',
      );
  String get todayNothingDue => t(
        "No tasks today — here's a suggestion",
        'ഇന്ന് ജോലികളില്ല — ഒരു നിർദേശം ഇതാ',
      );
  String get todayLoadError => t(
        "Couldn't load today's tasks.",
        'ഇന്നത്തെ ജോലികൾ ലോഡ് ചെയ്യാനായില്ല.',
      );
  String get todayRetry => t('Retry', 'വീണ്ടും ശ്രമിക്കുക');
  String get taskTodo => t('To do', 'ചെയ്യാനുള്ളത്');
  String get taskInProgress => t('In progress', 'തുടരുന്നു');
  String get taskDone => t('Done', 'പൂർത്തിയായി');
  String get taskOverdue => t('Overdue', 'വൈകി');
  String get taskStuck => t('Stuck', 'കുടുങ്ങി');

  // Teacher Today, batch detail and quick quiz
  String teachCounts(int done, int notStarted, int stuck) => t(
        '$done done · $notStarted not started · $stuck stuck',
        '$done പൂർത്തിയായി · $notStarted തുടങ്ങിയില്ല · $stuck കുടുങ്ങി',
      );
  String get teachAssignQuiz => t('Assign quick quiz', 'ക്വിക്ക് ക്വിസ് നൽകുക');
  String get teachNoTasks =>
      t('No tasks for today yet', 'ഇന്നത്തേക്ക് ടാസ്കുകളൊന്നുമില്ല');
  String get teachNoBatches => t(
        'You have no batches yet. Ask your centre to add you to one.',
        'നിങ്ങൾക്ക് ബാച്ചുകളൊന്നുമില്ല. സെന്ററിനോട് ചേർക്കാൻ ആവശ്യപ്പെടുക.',
      );
  String get teachLoadError => t(
        "Couldn't load your batches.",
        'ബാച്ചുകൾ ലോഡ് ചെയ്യാനായില്ല.',
      );
  String get teachRetry => t('Try again', 'വീണ്ടും ശ്രമിക്കുക');
  String get teachNotFound =>
      t('This batch was not found', 'ഈ ബാച്ച് കണ്ടെത്തിയില്ല');
  String get teachNotFoundBody => t(
        'It may have been removed, or you may not teach it any more.',
        'ഇത് നീക്കം ചെയ്തിരിക്കാം, അല്ലെങ്കിൽ നിങ്ങൾ ഇത് പഠിപ്പിക്കുന്നില്ല.',
      );
  String teachGroup(String status, int count) {
    final label = switch (status) {
      'STUCK' => taskStuck,
      'NOT_STARTED' => t('Not started', 'തുടങ്ങിയില്ല'),
      'IN_PROGRESS' => taskInProgress,
      _ => taskDone,
    };
    return '$label ($count)';
  }

  String get teachNudge => t('Nudge', 'ഓർമ്മിപ്പിക്കുക');
  String teachNudgeCount(int n) =>
      t('Nudge $n selected', 'തിരഞ്ഞെടുത്ത $n പേരെ ഓർമ്മിപ്പിക്കുക');
  String teachNudgeResult(int sent, int skipped) =>
      t('Sent $sent, skipped $skipped', '$sent അയച്ചു, $skipped ഒഴിവാക്കി');
  String get teachQuietHours =>
      t('Nudges pause from 10 PM to 7 AM', 'രാത്രി 10 മുതൽ രാവിലെ 7 വരെ ഓർമ്മപ്പെടുത്തലുകൾ ഇല്ല');
  String get teachNudgeFailed => t(
        "Couldn't send nudges. Try again.",
        'ഓർമ്മപ്പെടുത്തലുകൾ അയക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
      );
  String get teachNoStudents =>
      t('No students in this batch yet', 'ഈ ബാച്ചിൽ വിദ്യാർത്ഥികളില്ല');
  String get teachNoOneToNudge =>
      t('Everyone has finished', 'എല്ലാവരും പൂർത്തിയാക്കി');
  String get quizTitle => t('Assign a quick quiz', 'ക്വിക്ക് ക്വിസ് നൽകുക');
  String get quizPickChapter => t('Pick a chapter', 'അധ്യായം തിരഞ്ഞെടുക്കുക');
  String get quizSearch => t('Search chapters', 'അധ്യായങ്ങൾ തിരയുക');
  String get quizAllChapters =>
      t('Choose from all chapters', 'എല്ലാ അധ്യായങ്ങളിൽ നിന്നും തിരഞ്ഞെടുക്കുക');
  String get quizNoMatches => t('No chapters match', 'അധ്യായങ്ങളൊന്നും കിട്ടിയില്ല');
  String get quizBack => t('Back', 'പിന്നോട്ട്');
  String get quizChapter => t('Chapter', 'അധ്യായം');
  String get quizQuestions => t('Questions', 'ചോദ്യങ്ങൾ');
  String get quizDue => t('Due', 'സമയപരിധി');
  String get quizTonight => t('Tonight 9 PM', 'ഇന്ന് രാത്രി 9');
  String get quizTomorrow => t('Tomorrow 9 AM', 'നാളെ രാവിലെ 9');
  String get quizCustom => t('Pick date and time', 'തീയതിയും സമയവും');
  String get quizAssign => t('Assign', 'നൽകുക');
  String quizAssigned(String batch) =>
      t('Quiz assigned to $batch', '$batch ബാച്ചിന് ക്വിസ് നൽകി');
  String get quizNotEnough => t(
        'This chapter does not have enough published questions yet. Choose another chapter.',
        'ഈ അധ്യായത്തിൽ ആവശ്യത്തിന് പ്രസിദ്ധീകരിച്ച ചോദ്യങ്ങളില്ല. മറ്റൊരു അധ്യായം തിരഞ്ഞെടുക്കുക.',
      );
  String get quizDuePast => t(
        'That time has passed. Pick a later time.',
        'ആ സമയം കഴിഞ്ഞു. പിന്നീടുള്ള സമയം തിരഞ്ഞെടുക്കുക.',
      );
  String get quizDueTooFar => t(
        'Pick a time within the next 14 days.',
        'അടുത്ത 14 ദിവസത്തിനുള്ളിലെ സമയം തിരഞ്ഞെടുക്കുക.',
      );
  String get quizDueRange => t(
        'Pick a time between now and 14 days from now',
        'ഇപ്പോൾ മുതൽ 14 ദിവസത്തിനുള്ളിലെ ഒരു സമയം തിരഞ്ഞെടുക്കുക',
      );
  String get quizChapterGone => t(
        "That chapter isn't available yet — pick another",
        'ആ അധ്യായം ഇതുവരെ ലഭ്യമല്ല — മറ്റൊന്ന് തിരഞ്ഞെടുക്കുക',
      );
  String get quizTrackEmpty =>
      t('No chapters in this track yet', 'ഈ ട്രാക്കിൽ ഇതുവരെ അധ്യായങ്ങളില്ല');
  String monthShort(int month) {
    const en = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mlNames = [
      'ജനു', 'ഫെബ്രു', 'മാർ', 'ഏപ്രി', 'മേയ്', 'ജൂൺ',
      'ജൂലൈ', 'ഓഗ', 'സെപ്റ്റം', 'ഒക്ടോ', 'നവം', 'ഡിസം', //
    ];
    return (ml ? mlNames : en)[month - 1];
  }
  String get quizNoAccess => t(
        "You can't assign to this batch.",
        'ഈ ബാച്ചിന് ക്വിസ് നൽകാൻ നിങ്ങൾക്ക് അനുമതിയില്ല.',
      );
  String get quizFailed => t(
        "Couldn't assign the quiz. Try again.",
        'ക്വിസ് നൽകാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
      );
  String get quizTreeError =>
      t("Couldn't load chapters.", 'അധ്യായങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.');
  String suggestedQuestions(String topic) =>
      t('10 questions: $topic', '$topic — 10 ചോദ്യങ്ങൾ');

  // Parent home
  String get parentNoStudy => t('No study today', 'ഇന്ന് പഠനമില്ല');
  String parentMinutesToday(int n) => t('$n min today', 'ഇന്ന് $n മിനിറ്റ്');
  String parentTasksFraction(int done, int due) =>
      t('$done/$due tasks', '$done/$due ജോലികൾ');
  String get parentTasksTitle => t("Today's tasks", 'ഇന്നത്തെ ജോലികൾ');
  String get parentPendingHomework =>
      t('Pending homework', 'ബാക്കിയുള്ള ഹോംവർക്ക്');
  String get parentNeedsPractice =>
      t('Needs practice', 'കൂടുതൽ പരിശീലനം വേണം');
  String get parentWeekTitle => t('This week', 'ഈ ആഴ്ച');
  String get dueToday => t('due today', 'ഇന്ന് സമർപ്പിക്കണം');
  String get dueTomorrow => t('due tomorrow', 'നാളെ സമർപ്പിക്കണം');
  String dueInDays(int n) =>
      t('due in $n days', '$n ദിവസത്തിനുള്ളിൽ സമർപ്പിക്കണം');
  String overdueDays(int n) => n == 1
      ? t('overdue 1 day', '1 ദിവസം വൈകി')
      : t('overdue $n days', '$n ദിവസം വൈകി');
  String weekCellLabel(String day, int minutes) =>
      t('$day: $minutes min', '$day: $minutes മിനിറ്റ്');

  /// Weekday initial for DateTime.weekday (1 = Monday ... 7 = Sunday).
  String weekdayInitial(int weekday) {
    const enInitials = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const mlInitials = ['തി', 'ചൊ', 'ബു', 'വ്യാ', 'വെ', 'ശ', 'ഞാ'];
    return (ml ? mlInitials : enInitials)[weekday - 1];
  }

  String get parentEmptyTitle =>
      t('No child linked yet', 'ഇതുവരെ കുട്ടിയെ ലിങ്ക് ചെയ്തിട്ടില്ല');
  String get parentEmptyBody => t(
        "Enter the code from your child's Sargow app to see how they are doing.",
        'കുട്ടിയുടെ പഠന പുരോഗതി കാണാൻ അവരുടെ സർഗോ ആപ്പിലെ കോഡ് നൽകുക.',
      );
  String get parentEnterCode => t('Enter a code', 'കോഡ് നൽകുക');
  String get parentLinkRemoved =>
      t('This link was removed', 'ഈ ലിങ്ക് നീക്കം ചെയ്തു');
  String get parentLinkRemovedBody => t(
        'You can no longer see this child. Refresh to update your list.',
        'ഈ കുട്ടിയെ ഇനി കാണാനാകില്ല. പട്ടിക പുതുക്കാൻ റിഫ്രഷ് ചെയ്യുക.',
      );
  String get parentRefresh => t('Refresh', 'റിഫ്രഷ് ചെയ്യുക');
  String get parentLoadError => t(
        "Couldn't load your child's day.",
        'കുട്ടിയുടെ ഇന്നത്തെ വിവരം ലോഡ് ചെയ്യാനായില്ല.',
      );

  // Roles, onboarding and the role switcher
  String get roleStudent => t('Student', 'വിദ്യാർത്ഥി');
  String get roleParent => t('Parent', 'രക്ഷിതാവ്');
  String get roleTeacher => t('Teacher', 'അധ്യാപകൻ');
  String get onboardingRoleTitle => t('I am a…', 'ഞാൻ ഒരു…');
  String get teacherNeedsCentreNotice => t(
        'Ask your centre to add you as a teacher. For now you will continue as a student.',
        'അധ്യാപകനായി ചേർക്കാൻ നിങ്ങളുടെ സെന്ററിനോട് ആവശ്യപ്പെടുക. തൽക്കാലം വിദ്യാർത്ഥിയായി തുടരാം.',
      );
  String get ok => t('OK', 'ശരി');
  String get settingsLabel => t('Settings', 'ക്രമീകരണങ്ങൾ');
  String get notificationsLabel => t('Notifications', 'അറിയിപ്പുകൾ');
  String get signOut => t('Sign out', 'സൈൻ ഔട്ട്');
  String get signOutConfirmTitle =>
      t('Sign out of Sargow?', 'Sargow-ൽ നിന്ന് സൈൻ ഔട്ട് ചെയ്യണോ?');
  String get comingInThisBuild =>
      t('Coming in this build', 'ഈ പതിപ്പിൽ ഉടൻ വരുന്നു');

  // Birth year sheet
  String get birthYearTitle =>
      t('When were you born?', 'നിങ്ങൾ ജനിച്ച വർഷം ഏതാണ്?');
  String get birthYearLabel => t('Birth year', 'ജനന വർഷം');
  String get birthYearWhy => t(
        'Why we ask: it keeps children safe. Under-18s need a parent to join before they can use everything.',
        'എന്തിനാണ് ചോദിക്കുന്നത്: കുട്ടികളുടെ സുരക്ഷയ്ക്കായി. 18 വയസ്സിൽ താഴെയുള്ളവർക്ക് എല്ലാം ഉപയോഗിക്കാൻ രക്ഷിതാവ് ചേരണം.',
      );
  String birthYearInvalid(int min, int max) => t(
        'Enter a year between $min and $max.',
        '$min നും $max നും ഇടയിലുള്ള വർഷം നൽകുക.',
      );
  String get birthYearSave => t('Save', 'സേവ് ചെയ്യുക');

  String get examOpenFailed => t(
        'Could not open this exam. Please try again.',
        'ഈ പരീക്ഷ തുറക്കാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
      );

  /// Plain words for the age and consent blocks the server reports by code;
  /// null for any other error, so the caller keeps its normal message.
  String? ageBlockMessage(Object error) => switch (apiErrorCode(error)) {
        'MINOR_PURCHASE_BLOCKED' => t(
            'Purchases need a parent or an adult account. Ask a parent to buy this for you, or set your year of birth in Settings if you are 18 or older.',
            'വാങ്ങലുകൾക്ക് രക്ഷിതാവോ മുതിർന്നവരുടെ അക്കൗണ്ടോ വേണം. രക്ഷിതാവിനോട് വാങ്ങാൻ പറയുക, അല്ലെങ്കിൽ 18 വയസ്സായെങ്കിൽ ക്രമീകരണത്തിൽ ജനന വർഷം നൽകുക.',
          ),
        'PARENTAL_CONSENT_REQUIRED' => t(
            'A parent needs to join you first. Open Me → Family and share an invite.',
            'ആദ്യം ഒരു രക്ഷിതാവ് ചേരണം. Me → Family തുറന്ന് ക്ഷണം പങ്കിടുക.',
          ),
        _ => null,
      };
  String birthYearConfirm(int year) => t(
        'Save $year as your birth year? You cannot change it later.',
        '$year നിങ്ങളുടെ ജനന വർഷമായി സേവ് ചെയ്യട്ടെ? പിന്നീട് മാറ്റാനാകില്ല.',
      );
  String get birthYearLocked => t(
        'Your birth year is already saved and cannot be changed here.',
        'നിങ്ങളുടെ ജനന വർഷം നേരത്തേ സേവ് ചെയ്തിട്ടുണ്ട്; ഇവിടെ മാറ്റാനാകില്ല.',
      );

  // Family: invite, join, links
  String get familyTitle => t('Family', 'കുടുംബം');
  String get shareWithParent => t('Share with a parent', 'രക്ഷിതാവിനോട് പങ്കിടുക');
  String get shareWithParentHint => t(
        'Create a code and send it to your parent. They open it in Sargow to join you.',
        'ഒരു കോഡ് ഉണ്ടാക്കി രക്ഷിതാവിന് അയയ്ക്കുക. Sargow-ൽ തുറന്ന് അവർക്ക് ചേരാം.',
      );
  String get createInvite => t('Create invite code', 'ക്ഷണ കോഡ് ഉണ്ടാക്കുക');
  String get shareInvite => t('Share', 'പങ്കിടുക');
  String inviteShareMessage(String url) => t(
        'Join me on Sargow so you can follow my learning: $url',
        'എന്റെ പഠനം അറിയാൻ Sargow-ൽ എന്നോടൊപ്പം ചേരൂ: $url',
      );
  String get openInvites => t('Open invites', 'തുറന്ന ക്ഷണങ്ങൾ');
  String get noOpenInvites => t('No open invites', 'തുറന്ന ക്ഷണങ്ങളില്ല');
  String get deleteInvite => t('Delete invite', 'ക്ഷണം ഒഴിവാക്കുക');
  String get linkedParents => t('Linked parents', 'ബന്ധിപ്പിച്ച രക്ഷിതാക്കൾ');
  String get noLinkedParents =>
      t('No parent has joined yet', 'ഇതുവരെ രക്ഷിതാവ് ചേർന്നിട്ടില്ല');
  String get linkedChildren => t('Your children', 'നിങ്ങളുടെ കുട്ടികൾ');
  String get revoke => t('Remove', 'നീക്കം ചെയ്യുക');
  String get revokeTitle => t('Remove this link?', 'ഈ ബന്ധം നീക്കം ചെയ്യണോ?');
  String get revokeBody => t(
        'They will stop seeing the learner\'s progress. You can invite them again later.',
        'അവർക്ക് ഇനി പഠിതാവിന്റെ പുരോഗതി കാണാനാകില്ല. പിന്നീട് വീണ്ടും ക്ഷണിക്കാം.',
      );
  String get cancel => t('Cancel', 'റദ്ദാക്കുക');
  String get retry => t('Retry', 'വീണ്ടും ശ്രമിക്കുക');
  String get familyLoadError =>
      t('Could not load family details.', 'കുടുംബ വിവരങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.');
  String get haveACode => t('Have a code?', 'കോഡ് ഉണ്ടോ?');
  String get enterCodeHint => t(
        'Parents: enter the 8-character code your child shared.',
        'രക്ഷിതാക്കൾ: കുട്ടി പങ്കിട്ട 8 അക്ഷര കോഡ് നൽകുക.',
      );
  String get codeLabel => t('Invite code', 'ക്ഷണ കോഡ്');
  String get continueLabel => t('Continue', 'തുടരുക');
  String get pendingConfirmationsTitle =>
      t('Waiting for your confirmation', 'നിങ്ങളുടെ സ്ഥിരീകരണത്തിന് കാത്തിരിക്കുന്നു');
  String pendingConfirmationFor(String name) => t(
        'Confirm you are the parent of $name',
        '$name-ന്റെ രക്ഷിതാവ് നിങ്ങളാണെന്ന് സ്ഥിരീകരിക്കുക',
      );
  String get confirmLink => t('Confirm', 'സ്ഥിരീകരിക്കുക');
  String get limitedBanner => t('Ask a parent to join', 'രക്ഷിതാവിനോട് ചേരാൻ പറയൂ');
  String get limitedBannerHint => t(
        'Some features unlock once a parent joins you.',
        'രക്ഷിതാവ് ചേർന്നാൽ ചില സവിശേഷതകൾ തുറക്കും.',
      );

  // Join flow
  String get joinTitle => t('Join your child on Sargow', 'Sargow-ൽ കുട്ടിയോടൊപ്പം ചേരുക');
  String joinSummary(String child, String? className) => className == null
      ? t('$child invited you.', '$child നിങ്ങളെ ക്ഷണിച്ചു.')
      : t('$child ($className) invited you.', '$child ($className) നിങ്ങളെ ക്ഷണിച്ചു.');
  String get joinAccept => t('Accept and join', 'സ്വീകരിച്ച് ചേരുക');
  String get joinChecking => t('Checking the code…', 'കോഡ് പരിശോധിക്കുന്നു…');
  String get joinSignInFirst => t(
        'Sign in with your Sargow account to join.',
        'ചേരാൻ നിങ്ങളുടെ Sargow അക്കൗണ്ട് ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യുക.',
      );

  /// PLACEHOLDER consent text (version [familyConsentVersion]). The owner
  /// supplies the final legal wording; replace these two getters and bump
  /// the version constant, nothing else.
  String get familyConsentCheckbox => t(
        'I am this child\'s parent or guardian and I agree to the terms below.',
        'ഞാൻ ഈ കുട്ടിയുടെ രക്ഷിതാവാണ്; താഴെയുള്ള വ്യവസ്ഥകൾ ഞാൻ അംഗീകരിക്കുന്നു.',
      );
  String get familyConsentBody => t(
        '[Placeholder text] As parent or guardian I allow my child to use Sargow, '
            'and I understand that I can see my child\'s learning progress and can '
            'remove this link at any time.',
        '[താൽക്കാലിക വാചകം] രക്ഷിതാവ് എന്ന നിലയിൽ എന്റെ കുട്ടി Sargow ഉപയോഗിക്കുന്നതിന് '
            'ഞാൻ അനുമതി നൽകുന്നു; കുട്ടിയുടെ പഠന പുരോഗതി എനിക്ക് കാണാമെന്നും ഈ ബന്ധം '
            'എപ്പോൾ വേണമെങ്കിലും നീക്കം ചെയ്യാമെന്നും ഞാൻ മനസ്സിലാക്കുന്നു.',
      );

  String familyFailure(FamilyFailure failure) => switch (failure) {
        FamilyFailure.notFound => t(
            'We could not find that code. Check it and try again.',
            'ആ കോഡ് കണ്ടെത്താനായില്ല. പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
          ),
        FamilyFailure.gone => t(
            'This invite has expired or was already used. Ask for a new one.',
            'ഈ ക്ഷണം കാലഹരണപ്പെട്ടു അല്ലെങ്കിൽ ഉപയോഗിച്ചുകഴിഞ്ഞു. പുതിയത് ചോദിക്കുക.',
          ),
        FamilyFailure.tooManyParents => t(
            'This child already has the maximum number of parents linked.',
            'ഈ കുട്ടിക്ക് അനുവദനീയമായ രക്ഷിതാക്കളുടെ എണ്ണം ഇതിനകം ബന്ധിപ്പിച്ചിട്ടുണ്ട്.',
          ),
        FamilyFailure.tooManyInvites => t(
            'You already have 3 open invites — delete one first',
            'നിങ്ങൾക്ക് ഇപ്പോൾ തന്നെ 3 തുറന്ന ക്ഷണങ്ങളുണ്ട് — ആദ്യം ഒന്ന് ഒഴിവാക്കുക',
          ),
        FamilyFailure.ownCode => t(
            'You cannot use your own invite code. Share it with a parent.',
            'സ്വന്തം ക്ഷണ കോഡ് ഉപയോഗിക്കാനാകില്ല. രക്ഷിതാവിന് പങ്കിടുക.',
          ),
        FamilyFailure.birthYearLocked => birthYearLocked,
        FamilyFailure.parentMustBeAdult => t(
            'Please set your year of birth first so we can confirm you are an adult',
            'നിങ്ങൾ മുതിർന്നയാളാണെന്ന് ഉറപ്പാക്കാൻ ആദ്യം നിങ്ങളുടെ ജനന വർഷം നൽകുക',
          ),
        FamilyFailure.other => t(
            'Something went wrong. Please try again.',
            'എന്തോ പിഴവ് സംഭവിച്ചു. വീണ്ടും ശ്രമിക്കുക.',
          ),
      };
}

/// Version recorded with every parental consent. Bump it when the consent
/// text in [AppStrings.familyConsentBody] changes.
const familyConsentVersion = '2026-11-draft';

class LocaleController extends StateNotifier<bool> {
  LocaleController(this._storage)
      : super(AppConfig.forceLocale.toLowerCase() == 'ml') {
    _hydrate();
  }

  final FlutterSecureStorage _storage;

  /// Set by a choice made now, which a slower storage read must not undo.
  bool _chosen = false;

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
    if (!_chosen && mounted) state = v == '1';
  }

  Future<void> setMalayalam(bool value) async {
    if (_forceLocked) return;
    _chosen = true;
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
