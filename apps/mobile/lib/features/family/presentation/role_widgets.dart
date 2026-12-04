import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../auth/application/sign_out.dart';
import '../application/roles_provider.dart';

String roleLabel(AppStrings s, AppRole role) => switch (role) {
  AppRole.student => s.roleStudent,
  AppRole.parent => s.roleParent,
  AppRole.teacher => s.roleTeacher,
};

/// Compact Student / Parent / Teacher control; renders nothing unless the
/// user has more than one role.
class RoleSwitcher extends ConsumerWidget {
  const RoleSwitcher({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final available = ref.watch(availableRolesProvider);
    final active = ref.watch(effectiveRoleProvider);
    if (available.length < 2 || active == null) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    return SegmentedButton<AppRole>(
      key: const Key('role-switcher'),
      showSelectedIcon: false,
      style: const ButtonStyle(
        visualDensity: VisualDensity.compact,
        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
      ),
      segments: [
        for (final role in available)
          ButtonSegment(value: role, label: Text(roleLabel(s, role))),
      ],
      selected: {active},
      onSelectionChanged: (picked) async {
        final role = picked.first;
        if (role == active) return;
        final roles = ref.read(rolesProvider).valueOrNull;
        await ref.read(activeRoleProvider.notifier).set(role);
        if (roles != null && context.mounted) {
          context.go(roles.homeRouteFor(role));
        }
      },
    );
  }
}

/// Switcher row for the top of a role's home; zero height with one role.
class RoleSwitcherBar extends ConsumerWidget {
  const RoleSwitcherBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(availableRolesProvider).length < 2) {
      return const SizedBox.shrink();
    }
    return Material(
      color: VmColors.paper,
      child: SafeArea(
        bottom: false,
        child: const Padding(
          padding: EdgeInsets.fromLTRB(20, 8, 20, 4),
          child: Align(alignment: Alignment.centerLeft, child: RoleSwitcher()),
        ),
      ),
    );
  }
}

/// Shown at the top of the student home while a minor has no parent linked.
class LimitedModeBanner extends ConsumerWidget {
  const LimitedModeBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final limited = ref.watch(rolesProvider).valueOrNull?.limited ?? false;
    if (!limited) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Material(
        color: VmColors.accentSoft,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          key: const Key('limited-mode-banner'),
          borderRadius: BorderRadius.circular(12),
          onTap: () => context.push('/family'),
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(
              children: [
                Icon(CupertinoIcons.person_2_fill, color: VmColors.brand),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.limitedBanner,
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: VmColors.ink,
                        ),
                      ),
                      Text(
                        s.limitedBannerHint,
                        style: TextStyle(
                          fontSize: 12,
                          color: VmColors.inkSoft,
                        ),
                      ),
                    ],
                  ),
                ),
                Icon(CupertinoIcons.chevron_forward, color: VmColors.muted),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// App bar actions for the parent and teacher homes, which have no bottom
/// navigation: Family, the notification inbox, Settings (language, birth
/// year, reminders) and Sign out, so a parent- or teacher-only user is never
/// stranded.
class RoleHomeActions extends ConsumerWidget {
  const RoleHomeActions({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton(
          key: const Key('home-action-family'),
          tooltip: s.familyTitle,
          icon: const Icon(CupertinoIcons.person_2_fill),
          onPressed: () => context.push('/family'),
        ),
        IconButton(
          key: const Key('home-action-notifications'),
          tooltip: s.notificationsLabel,
          icon: const Icon(CupertinoIcons.bell),
          onPressed: () => context.push('/notifications'),
        ),
        IconButton(
          key: const Key('home-action-settings'),
          tooltip: s.settingsLabel,
          icon: const Icon(CupertinoIcons.gear),
          onPressed: () => context.push('/settings'),
        ),
        IconButton(
          key: const Key('home-action-signout'),
          tooltip: s.signOut,
          icon: const Icon(CupertinoIcons.square_arrow_right),
          onPressed: () => confirmSignOut(context, ref),
        ),
      ],
    );
  }
}

/// Asks before signing out; the router then shows the login screen.
Future<void> confirmSignOut(BuildContext context, WidgetRef ref) async {
  final s = ref.read(appStringsProvider);
  final signOut = ref.read(signOutProvider);
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(s.signOutConfirmTitle),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx, false),
          child: Text(s.cancel),
        ),
        FilledButton(
          key: const Key('sign-out-confirm'),
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(s.signOut),
        ),
      ],
    ),
  );
  if (ok == true) await signOut();
}
