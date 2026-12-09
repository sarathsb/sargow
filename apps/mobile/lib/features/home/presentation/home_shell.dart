import 'package:flutter/cupertino.dart' show CupertinoIcons;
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
import '../../offline/offline_auto_sync.dart';
import '../../partner/presentation/floating_partner.dart';

/// Branch order in the router's shell. Institute stays last and only shows
/// for users linked to an organization (SRS §4.1).
const kInstituteBranch = 5;

final hasInstituteProvider = FutureProvider<bool>((ref) async {
  final session = ref.watch(sessionProvider);
  if (session.isDemo) return true;
  if (session.status != AppSessionStatus.authenticated) return false;
  final orgs = await ref
      .watch(instituteRepositoryProvider)
      .listMyOrganizations();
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
          icon: CupertinoIcons.house,
          selectedIcon: CupertinoIcons.house_fill,
          label: s.t('Home', 'ഹോം'),
        ),
      ),
      (
        1,
        VmNavItem(
          icon: CupertinoIcons.book,
          selectedIcon: CupertinoIcons.book_fill,
          label: s.t('Learn', 'പഠനം'),
        ),
      ),
      (
        2,
        VmNavItem(
          icon: CupertinoIcons.question_circle,
          selectedIcon: CupertinoIcons.question_circle_fill,
          label: s.t('Practice', 'പരിശീലനം'),
        ),
      ),
      (
        3,
        VmNavItem(
          icon: CupertinoIcons.tv,
          selectedIcon: CupertinoIcons.tv_fill,
          label: s.t('Classes', 'ക്ലാസുകൾ'),
        ),
      ),
      if (hasInstitute)
        (
          kInstituteBranch,
          VmNavItem(
            icon: CupertinoIcons.building_2_fill,
            selectedIcon: CupertinoIcons.building_2_fill,
            label: s.t('Institute', 'സ്ഥാപനം'),
          ),
        ),
      (
        4,
        VmNavItem(
          icon: CupertinoIcons.person_crop_circle,
          selectedIcon: CupertinoIcons.person_crop_circle_fill,
          label: s.t('Me', 'ഞാൻ'),
        ),
      ),
    ];

    final selected = items.indexWhere(
      (e) => e.$1 == navigationShell.currentIndex,
    );

    // The switcher bar takes over the status-bar inset when it is shown.
    final multiRole = ref.watch(availableRolesProvider).length > 1;

    return OfflineAutoSync(
      child: BirthYearGate(
        child: Scaffold(
          body: Stack(
            children: [
              Column(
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
              // Floats above the tabs (never above the quiz player: that route
              // sits outside the shell).
              const Positioned.fill(child: SafeArea(child: FloatingPartner())),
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
      ),
    );
  }
}
