import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/session/session_provider.dart';
import '../../family/data/family_api.dart';
import '../data/teach_today_api.dart';

/// The centre the teacher is looking at; null means the first one in
/// `teacherIn`. Always resolved with [resolveTeachOrg].
final selectedTeachOrgProvider = StateProvider<String?>((ref) {
  // A selection belongs to an account: forget it when the session changes.
  ref.listen(sessionProvider.select((s) => s.status), (prev, next) {
    if (prev == AppSessionStatus.authenticated &&
        next != AppSessionStatus.authenticated) {
      ref.controller.state = null;
    }
  });
  return null;
});

/// The selected centre if the teacher still teaches there, else the first.
TeacherIn? resolveTeachOrg(String? selected, List<TeacherIn> centres) {
  if (centres.isEmpty) return null;
  for (final c in centres) {
    if (c.orgId == selected) return c;
  }
  return centres.first;
}

final _uuid = RegExp(
  r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
);

bool isUuidShaped(String value) => _uuid.hasMatch(value);

/// The batch the route names, only if both ids are well formed and the user
/// teaches that batch in that centre; otherwise null (show "not found").
TeacherBatch? findTeacherBatch(
  List<TeacherIn> centres,
  String orgId,
  String batchId,
) {
  if (!isUuidShaped(orgId) || !isUuidShaped(batchId)) return null;
  for (final c in centres) {
    if (c.orgId != orgId) continue;
    for (final b in c.batches) {
      if (b.id == batchId) return b;
    }
  }
  return null;
}

// Read, not watch, the API: an organisation switch rebuilds the API client,
// and these are keyed by org already. Errors reach the screen; no mock data.
final teacherTodayProvider = FutureProvider.autoDispose
    .family<TeacherToday, String>((ref, orgId) {
      return ref.read(teachTodayApiProvider).fetchToday(orgId);
    });

final batchRosterProvider = FutureProvider.autoDispose
    .family<BatchRoster, (String, String)>((ref, key) {
      return ref.read(teachTodayApiProvider).roster(key.$1, key.$2);
    });

final batchSyllabusProvider = FutureProvider.autoDispose
    .family<Syllabus, (String, String)>((ref, key) {
      return ref.read(teachTodayApiProvider).syllabus(key.$1, key.$2);
    });
