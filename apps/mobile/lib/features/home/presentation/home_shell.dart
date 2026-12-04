import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/ui/nav_bar.dart';
import '../../family/application/roles_provider.dart';
import '../../family/presentation/birth_year_sheet.dart';
import '../../family/presentation/role_widgets.dart';
import '../../institute/data/institute_repository.dart';

/// Branch order in the router's shell. Institute stays last and only shows
/// for users linked to an organization (SRS §4.1).
const kInstituteBranch = 5;

final hasInstituteProvider = FutureProvider<bool>((ref) async {
  final session = ref.watch(sessionProvider);
  if (session.isDemo) return true;
  if (session.status != AppSessionStatus.authenticated) return false;
  final orgs = await ref.watch(instituteRepositoryProvider).listMyOrganizations();
  return orgs.isNotEmpty;
});

class HomeShell extends ConsumerWidget {
  const HomeShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    // A failed lookup only hides the tab; the rest of the app keeps working.
    final hasInstitute = ref.watch(hasInstituteProvider).valueOrNull ?? false;

    final items = <(int, VmNavItem)>[
      (
        0,
        VmNavItem(
          icon: Icons.cottage_outlined,
          selectedIcon: Icons.cottage_rounded,
          label: s.t('Home', 'ഹോം'),
        ),
      ),
      (
        1,
        VmNavItem(
          icon: Icons.auto_stories_outlined,
          selectedIcon: Icons.auto_stories_rounded,
          label: s.t('Learn', 'പഠനം'),
        ),
      ),
      (
        2,
        VmNavItem(
          icon: Icons.quiz_outlined,
          selectedIcon: Icons.quiz_rounded,
          label: s.t('Practice', 'പരിശീലനം'),
        ),
      ),
      (
        3,
        VmNavItem(
          icon: Icons.cast_for_education_outlined,
          selectedIcon: Icons.cast_for_education_rounded,
          label: s.t('Classes', 'ക്ലാസുകൾ'),
        ),
      ),
      if (hasInstitute)
        (
          kInstituteBranch,
          VmNavItem(
            icon: Icons.apartment_outlined,
            selectedIcon: Icons.apartment_rounded,
            label: s.t('Institute', 'സ്ഥാപനം'),
          ),
        ),
      (
        4,
        VmNavItem(
          icon: Icons.account_circle_outlined,
          selectedIcon: Icons.account_circle_rounded,
          label: s.t('Me', 'ഞാൻ'),
        ),
      ),
    ];

    final selected =
        items.indexWhere((e) => e.$1 == navigationShell.currentIndex);

    // The switcher bar takes over the status-bar inset when it is shown.
    final multiRole = ref.watch(availableRolesProvider).length > 1;

    return BirthYearGate(
      child: Scaffold(
        body: Column(
          children: [
            const RoleSwitcherBar(),
            Expanded(
              child: multiRole
                  ? MediaQuery.removePadding(
                      context: context,
                      removeTop: true,
                      child: navigationShell,
                    )
                  : navigationShell,
            ),
          ],
        ),
        bottomNavigationBar: VmNavBar(
          items: [for (final item in items) item.$2],
          selected: selected < 0 ? 0 : selected,
          onSelected: (i) => navigationShell.goBranch(
            items[i].$1,
            initialLocation: items[i].$1 == navigationShell.currentIndex,
          ),
        ),
      ),
    );
  }
}
