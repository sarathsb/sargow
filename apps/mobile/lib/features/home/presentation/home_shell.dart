import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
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

    final items = <(int, NavigationDestination)>[
      (
        0,
        NavigationDestination(
          icon: const Icon(Icons.home_outlined),
          selectedIcon: const Icon(Icons.home),
          label: s.t('Home', 'ഹോം'),
        ),
      ),
      (
        1,
        NavigationDestination(
          icon: const Icon(Icons.menu_book_outlined),
          selectedIcon: const Icon(Icons.menu_book),
          label: s.t('Learn', 'പഠനം'),
        ),
      ),
      (
        2,
        NavigationDestination(
          icon: const Icon(Icons.check_circle_outline),
          selectedIcon: const Icon(Icons.check_circle),
          label: s.t('Practice', 'പരിശീലനം'),
        ),
      ),
      (
        3,
        NavigationDestination(
          icon: const Icon(Icons.videocam_outlined),
          selectedIcon: const Icon(Icons.videocam),
          label: s.t('Classes', 'ക്ലാസുകൾ'),
        ),
      ),
      if (hasInstitute)
        (
          kInstituteBranch,
          NavigationDestination(
            icon: const Icon(Icons.apartment_outlined),
            selectedIcon: const Icon(Icons.apartment),
            label: s.t('Institute', 'സ്ഥാപനം'),
          ),
        ),
      (
        4,
        NavigationDestination(
          icon: const Icon(Icons.person_outline),
          selectedIcon: const Icon(Icons.person),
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
        bottomNavigationBar: NavigationBar(
          selectedIndex: selected < 0 ? 0 : selected,
          onDestinationSelected: (i) => navigationShell.goBranch(
            items[i].$1,
            initialLocation: items[i].$1 == navigationShell.currentIndex,
          ),
          destinations: [for (final item in items) item.$2],
        ),
      ),
    );
  }
}
