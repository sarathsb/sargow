import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../data/family_api.dart';

export '../data/family_api.dart' show AppRole;

const kActiveRoleKey = 'active_role';

/// Roles of the signed-in user. Rebuilt on login and logout (it watches the
/// session status); call `ref.invalidate(rolesProvider)` after accept, confirm
/// or revoke. Demo and signed-out sessions never call the API.
final rolesProvider = FutureProvider<MyRoles>((ref) async {
  final status = ref.watch(sessionProvider.select((s) => s.status));
  if (status != AppSessionStatus.authenticated) return const MyRoles();
  // Read, not watch: /me/roles is platform-level, so switching the active
  // organisation (which rebuilds the API client) must not reload roles and
  // push the router back onto the splash. Session changes and invalidate()
  // still rebuild this provider with the current client.
  return ref.read(familyApiProvider).myRoles();
});

final availableRolesProvider = Provider<List<AppRole>>((ref) {
  return ref.watch(rolesProvider).valueOrNull?.availableRoles ?? const [];
});

/// The role the user last chose (onboarding or the switcher), persisted.
/// Null until they choose; use [effectiveRoleProvider] for what to show.
class ActiveRoleNotifier extends StateNotifier<AppRole?> {
  ActiveRoleNotifier(this._storage) : super(null) {
    _hydrate();
  }

  final FlutterSecureStorage _storage;

  Future<void> _hydrate() async {
    final stored = await _storage.read(key: kActiveRoleKey);
    // A role chosen before hydration finished wins over the stored one.
    if (state != null) return;
    for (final role in AppRole.values) {
      if (role.name == stored) {
        state = role;
        return;
      }
    }
  }

  Future<void> clear() async {
    state = null;
    await _storage.delete(key: kActiveRoleKey);
  }

  Future<void> set(AppRole role) async {
    state = role;
    await _storage.write(key: kActiveRoleKey, value: role.name);
  }
}

final activeRoleProvider =
    StateNotifierProvider<ActiveRoleNotifier, AppRole?>((ref) {
  final notifier = ActiveRoleNotifier(ref.watch(secureStorageProvider));
  // Roles belong to an account: forget the choice when the user signs out.
  ref.listen(sessionProvider.select((s) => s.status), (prev, next) {
    if (prev == AppSessionStatus.authenticated &&
        next != AppSessionStatus.authenticated) {
      notifier.clear();
    }
  });
  return notifier;
});

/// The stored choice if the user still has that role, else the first role
/// they have; null while roles are loading or when they have none.
AppRole? resolveActiveRole(AppRole? stored, List<AppRole> available) {
  if (available.isEmpty) return null;
  if (stored != null && available.contains(stored)) return stored;
  return available.first;
}

final effectiveRoleProvider = Provider<AppRole?>((ref) {
  return resolveActiveRole(
    ref.watch(activeRoleProvider),
    ref.watch(availableRolesProvider),
  );
});

/// Invite code from a deep link opened while signed out; resumed after login.
final pendingJoinCodeProvider = StateProvider<String?>((ref) => null);

/// Set at sign-in when the account has not finished onboarding. Signing in
/// rebuilds the router and unmounts the login screen, so the login screen
/// cannot navigate itself; the router sends the user to /onboarding instead.
final onboardingNeededProvider = StateProvider<bool>((ref) => false);

/// True once the birth-year sheet has been offered in this session; reset
/// when the user signs out so the next sign-in is prompted again.
final birthYearPromptedProvider = StateProvider<bool>((ref) {
  ref.listen(sessionProvider.select((s) => s.status), (prev, next) {
    if (prev == AppSessionStatus.authenticated &&
        next != AppSessionStatus.authenticated) {
      ref.controller.state = false;
    }
  });
  return false;
});
