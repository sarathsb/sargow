import 'dart:async';

import '../../exam_prep/data/exam_prep_api.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/session/session_provider.dart';
import '../../notifications/data/notifications_repository.dart';
import '../../diary/application/diary_pin.dart';
import '../../family/application/roles_provider.dart';
import '../../more/data/recent_searches.dart';
import '../../countdown/exam_countdown.dart';
import '../../learn/data/learn_repository.dart';
import '../../offline/offline_store.dart';
import '../../offline/saved_notes.dart';
import '../../study_material/data/note_marks.dart';

/// How long sign-out waits for the server to forget this device's token.
const kUnregisterDeviceTimeout = Duration(seconds: 3);

/// What the app keeps on the phone for one learner. Phones are often shared,
/// so this runs on sign-out and when a session expires on its own.
final forgetLearnerDataProvider = Provider<void Function()>((ref) {
  return () {
    // Not awaited: signing out never waits on phone storage.
    unawaited(RecentSearches.clear());
    unawaited(SavedNotes.clear());
    // Offline quizzes, unsent offline answers and saved PDFs.
    unawaited(ref.read(offlineStoreProvider).clear());
    unawaited(NoteMarks.clear());
    unawaited(ref.read(lastItemProvider.notifier).clear());
    unawaited(ref.read(lastChapterProvider.notifier).clear());
    unawaited(clearExamGoal());
    unawaited(ref.read(prepTrackProvider.notifier).clear());
    unawaited(ref.read(targetsProvider.notifier).clear());
    ref.invalidate(examGoalsProvider);
    ref.invalidate(examGoalProvider);
    unawaited(
      ref.read(diaryPinStoreProvider).clear().catchError((Object _) {}),
    );
  };
});

/// Signs the user out. First, best effort, detaches this device's push token
/// from the account, so the next person to sign in on this phone never gets
/// the previous account's pushes; a slow or failing call never blocks
/// sign-out. Then clears the session (the active role, child and centre
/// choices reset themselves on that change).
final signOutProvider = Provider<Future<void> Function()>((ref) {
  return () async {
    if (ref.read(sessionProvider).status == AppSessionStatus.authenticated) {
      try {
        await ref
            .read(notificationsRepositoryProvider)
            .unregisterDevice()
            .timeout(kUnregisterDeviceTimeout);
      } catch (_) {
        // Best effort only.
      }
    }
    ref.read(forgetLearnerDataProvider)();
    ref.read(onboardingNeededProvider.notifier).state = false;
    await ref.read(sessionProvider.notifier).signOut();
  };
});
