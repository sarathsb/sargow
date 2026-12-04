import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../family/application/roles_provider.dart';
import '../../family/data/family_api.dart';
import '../../family/presentation/birth_year_sheet.dart';
import '../../family/presentation/family_screen.dart'
    show PendingConfirmationsCard;
import '../../family/presentation/role_widgets.dart';
import '../application/parent_providers.dart';
import 'child_day_card.dart';
import 'week_strip.dart';
import '../../study_plan/presentation/child_plan_card.dart';
import '../../../core/ui/loading.dart';

/// What a parent opens after the evening push: how each linked child did
/// today and this week. Read-only; every call uses an id from `parentOf`.
class ParentHomeScreen extends ConsumerStatefulWidget {
  const ParentHomeScreen({super.key, this.initialChildId});

  /// Child to focus first (route /parent/child/:id); ignored if not linked.
  final String? initialChildId;

  @override
  ConsumerState<ParentHomeScreen> createState() => _ParentHomeScreenState();
}

class _ParentHomeScreenState extends ConsumerState<ParentHomeScreen>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final id = widget.initialChildId;
    if (id != null) {
      Future.microtask(() {
        if (mounted) ref.read(selectedChildIdProvider.notifier).state = id;
      });
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _invalidateDay();
  }

  void _invalidateDay() {
    ref.invalidate(childTodayProvider);
    ref.invalidate(childWeekProvider);
  }

  Future<void> _refresh(String? childId) async {
    ref.invalidate(rolesProvider);
    if (childId == null) return;
    _invalidateDay();
    await Future.wait([
      ref
          .read(childTodayProvider(childId).future)
          .then((_) {}, onError: (_) {}),
      ref.read(childWeekProvider(childId).future).then((_) {}, onError: (_) {}),
    ]);
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final roles = ref.watch(rolesProvider);
    final data = roles.valueOrNull;
    final children = data?.parentOf ?? const <ParentOf>[];
    final selectedId = resolveSelectedChild(
      ref.watch(selectedChildIdProvider),
      [for (final c in children) c.studentUserId],
    );

    Widget body;
    if (data == null && roles.isLoading) {
      body = const VmLoading();
    } else if (data == null) {
      body = _ErrorRow(
        s: s,
        keyPrefix: 'parent',
        onRetry: () => ref.invalidate(rolesProvider),
      );
    } else {
      body = RefreshIndicator(
        onRefresh: () => _refresh(selectedId),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          children: [
            const Align(alignment: Alignment.centerLeft, child: RoleSwitcher()),
            if (data.availableRoles.length > 1) const SizedBox(height: 12),
            if (data.pendingConfirmations.isNotEmpty) ...[
              PendingConfirmationsCard(pending: data.pendingConfirmations),
              const SizedBox(height: 12),
            ],
            if (children.isEmpty && data.pendingConfirmations.isEmpty)
              _EmptyState(s: s)
            else if (selectedId != null) ...[
              if (children.length > 1) ...[
                _ChildChips(
                  children: children,
                  selectedId: selectedId,
                  onSelect: (id) =>
                      ref.read(selectedChildIdProvider.notifier).state = id,
                ),
                const SizedBox(height: 12),
              ],
              _ChildSection(
                key: ValueKey(selectedId),
                child: children.firstWhere(
                  (c) => c.studentUserId == selectedId,
                ),
              ),
            ],
          ],
        ),
      );
    }

    return BirthYearGate(
      child: Scaffold(
        backgroundColor: VmColors.surface,
        appBar: AppBar(
          title: Text(s.roleParent),
          actions: const [RoleHomeActions()],
        ),
        body: SafeArea(child: body),
      ),
    );
  }
}

class _ChildChips extends StatelessWidget {
  const _ChildChips({
    required this.children,
    required this.selectedId,
    required this.onSelect,
  });

  final List<ParentOf> children;
  final String selectedId;
  final void Function(String id) onSelect;

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      runSpacing: 4,
      children: [
        for (final c in children)
          ChoiceChip(
            key: Key('child-chip-${c.studentUserId}'),
            label: Text(c.displayName),
            selected: c.studentUserId == selectedId,
            onSelected: (_) => onSelect(c.studentUserId),
          ),
      ],
    );
  }
}

class _ChildSection extends ConsumerWidget {
  const _ChildSection({super.key, required this.child});
  final ParentOf child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final id = child.studentUserId;
    final today = ref.watch(childTodayProvider(id));
    return today.when(
      loading: () => const VmLoading(),
      error: (e, _) => familyFailureFrom(e) == FamilyFailure.notFound
          ? _LinkRemoved(s: s)
          : _ErrorRow(
              s: s,
              keyPrefix: 'parent',
              onRetry: () => ref.invalidate(childTodayProvider(id)),
            ),
      data: (data) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ChildDayCard(data: data, s: s, fallbackName: child.displayName),
          const SizedBox(height: 12),
          ChildPlanCard(childId: id),
          _WeekSection(childId: id, s: s),
          const SizedBox(height: 8),
          TextButton.icon(
            onPressed: () => context.push('/exam-dates'),
            icon: const Icon(CupertinoIcons.bell),
            label: Text(
              s.t('Scholarships and last dates', 'സ്കോളർഷിപ്പ്, അവസാന തീയതികൾ'),
            ),
          ),
          TextButton.icon(
            key: const Key('parent-privacy'),
            onPressed: () => context.push('/parent/privacy/$id'),
            icon: const Icon(CupertinoIcons.lock),
            label: Text(s.t('Privacy and data', 'സ്വകാര്യതയും ഡാറ്റയും')),
          ),
        ],
      ),
    );
  }
}

class _WeekSection extends ConsumerWidget {
  const _WeekSection({required this.childId, required this.s});
  final String childId;
  final AppStrings s;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final week = ref.watch(childWeekProvider(childId));
    return VmCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            s.parentWeekTitle,
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
            ),
          ),
          const SizedBox(height: 12),
          week.when(
            loading: () => const SizedBox(height: 90, child: VmLoading()),
            error: (_, _) => _ErrorRow(
              s: s,
              keyPrefix: 'week',
              onRetry: () => ref.invalidate(childWeekProvider(childId)),
            ),
            data: (days) {
              final minutes = days.fold(0, (sum, d) => sum + d.activeMinutes);
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  WeekStrip(days: days, s: s),
                  Text(
                    s.t(
                      'This week: $minutes minutes of study',
                      'ഈ ആഴ്ച: $minutes മിനിറ്റ് പഠനം',
                    ),
                  ),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _LinkRemoved extends ConsumerWidget {
  const _LinkRemoved({required this.s});
  final AppStrings s;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return VmCard(
      key: const Key('link-removed'),
      child: Column(
        children: [
          Icon(CupertinoIcons.xmark_circle, size: 32, color: VmColors.muted),
          const SizedBox(height: 8),
          Text(
            s.parentLinkRemoved,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            s.parentLinkRemovedBody,
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 13, color: VmColors.muted),
          ),
          const SizedBox(height: 12),
          OutlinedButton(
            key: const Key('link-removed-refresh'),
            onPressed: () => ref.invalidate(rolesProvider),
            child: Text(s.parentRefresh),
          ),
        ],
      ),
    );
  }
}

class _ErrorRow extends StatelessWidget {
  const _ErrorRow({
    required this.s,
    required this.onRetry,
    required this.keyPrefix,
  });
  final AppStrings s;
  final VoidCallback onRetry;
  final String keyPrefix;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(8),
      child: Row(
        key: Key('$keyPrefix-error'),
        children: [
          Icon(CupertinoIcons.wifi_slash, color: VmColors.muted, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              s.parentLoadError,
              style: TextStyle(fontSize: 13, color: VmColors.muted),
            ),
          ),
          TextButton(
            key: Key('$keyPrefix-retry'),
            onPressed: onRetry,
            child: Text(s.todayRetry),
          ),
        ],
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.s});
  final AppStrings s;

  @override
  Widget build(BuildContext context) {
    return Padding(
      key: const Key('parent-empty'),
      padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 8),
      child: Column(
        children: [
          Icon(CupertinoIcons.person_2_fill, size: 48, color: VmColors.brand),
          const SizedBox(height: 12),
          Text(
            s.parentEmptyTitle,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            s.parentEmptyBody,
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 14, color: VmColors.muted),
          ),
          const SizedBox(height: 16),
          FilledButton(
            onPressed: () => context.push('/family'),
            child: Text(s.parentEnterCode),
          ),
        ],
      ),
    );
  }
}
