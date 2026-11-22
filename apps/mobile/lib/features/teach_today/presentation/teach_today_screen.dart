import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/org/org_context.dart';
import '../../../core/theme/app_theme.dart';
import '../../family/application/roles_provider.dart';
import '../../family/data/family_api.dart';
import '../../family/presentation/birth_year_sheet.dart';
import '../../family/presentation/role_widgets.dart';
import '../application/teach_today_providers.dart';
import '../data/teach_today_api.dart';
import 'quick_quiz_sheet.dart';

/// What a tuition teacher opens each day: every batch they teach, today's
/// tasks with live counts, and a two-tap way to assign a quick quiz.
class TeachTodayScreen extends ConsumerStatefulWidget {
  const TeachTodayScreen({super.key});

  @override
  ConsumerState<TeachTodayScreen> createState() => _TeachTodayScreenState();
}

class _TeachTodayScreenState extends ConsumerState<TeachTodayScreen>
    with WidgetsBindingObserver {
  String? _switchingTo;
  bool _switchFailed = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.invalidate(teacherTodayProvider);
    }
  }

  /// Makes [orgId] the active organisation; data for it is only requested once
  /// it is, so a response can never be shown under the wrong centre.
  void _activate(String orgId) {
    if (_switchingTo == orgId) return;
    _switchingTo = orgId;
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      try {
        await ref
            .read(activeOrganizationIdProvider.notifier)
            .setOrganizationId(orgId);
      } catch (_) {
        if (mounted) setState(() => _switchFailed = true);
      } finally {
        if (mounted && _switchingTo == orgId) _switchingTo = null;
      }
    });
  }

  Future<void> _refresh(String orgId) async {
    ref.invalidate(rolesProvider);
    ref.invalidate(teacherTodayProvider(orgId));
    await ref
        .read(teacherTodayProvider(orgId).future)
        .then((_) {}, onError: (_) {});
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final roles = ref.watch(rolesProvider);
    final data = roles.valueOrNull;
    final centres = data?.teacherIn ?? const <TeacherIn>[];
    final centre = resolveTeachOrg(
      ref.watch(selectedTeachOrgProvider),
      centres,
    );
    final active = ref.watch(activeOrganizationIdProvider);

    Widget body;
    if (data == null && roles.isLoading) {
      body = const Center(child: CircularProgressIndicator());
    } else if (data == null) {
      body = _ErrorRow(
        message: s.teachLoadError,
        onRetry: () => ref.invalidate(rolesProvider),
      );
    } else if (centre == null) {
      body = _Message(text: s.teachNoBatches);
    } else {
      if (active != centre.orgId && !_switchFailed) _activate(centre.orgId);
      body = RefreshIndicator(
        onRefresh: () => _refresh(centre.orgId),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          children: [
            const Align(alignment: Alignment.centerLeft, child: RoleSwitcher()),
            const SizedBox(height: 12),
            if (centres.length > 1) ...[
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final c in centres)
                    ChoiceChip(
                      key: Key('teach-org-chip-${c.orgId}'),
                      label: Text(c.orgName),
                      selected: c.orgId == centre.orgId,
                      onSelected: (_) {
                        setState(() => _switchFailed = false);
                        ref.read(selectedTeachOrgProvider.notifier).state =
                            c.orgId;
                      },
                    ),
                ],
              ),
              const SizedBox(height: 12),
            ],
            if (active != centre.orgId && _switchFailed)
              _ErrorRow(
                message: s.teachLoadError,
                onRetry: () => setState(() => _switchFailed = false),
              )
            else if (active != centre.orgId)
              const Padding(
                padding: EdgeInsets.all(32),
                child: Center(child: CircularProgressIndicator()),
              )
            else
              _CentreBatches(key: ValueKey(centre.orgId), centre: centre),
          ],
        ),
      );
    }

    return BirthYearGate(
      child: Scaffold(
        backgroundColor: VmColors.paper,
        appBar: AppBar(title: Text(s.roleTeacher)),
        body: SafeArea(child: body),
      ),
    );
  }
}

class _CentreBatches extends ConsumerWidget {
  const _CentreBatches({super.key, required this.centre});
  final TeacherIn centre;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final today = ref.watch(teacherTodayProvider(centre.orgId));
    return today.when(
      loading: () => const Padding(
        padding: EdgeInsets.all(32),
        child: Center(child: CircularProgressIndicator()),
      ),
      error: (_, _) => _ErrorRow(
        message: s.teachLoadError,
        onRetry: () => ref.invalidate(teacherTodayProvider(centre.orgId)),
      ),
      data: (data) {
        if (centre.batches.isEmpty) return _Message(text: s.teachNoBatches);
        return Column(
          children: [
            for (final batch in centre.batches) ...[
              _BatchCard(
                orgId: centre.orgId,
                batch: batch,
                tasks: data.tasksOf(batch.id),
              ),
              const SizedBox(height: 12),
            ],
          ],
        );
      },
    );
  }
}

class _BatchCard extends ConsumerWidget {
  const _BatchCard({
    required this.orgId,
    required this.batch,
    required this.tasks,
  });

  final String orgId;
  final TeacherBatch batch;
  final List<TeacherTask> tasks;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Material(
      key: Key('teach-batch-${batch.id}'),
      color: VmColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: VmColors.line),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => context.push('/teach-today/$orgId/batch/${batch.id}'),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      batch.name,
                      style: const TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: VmColors.navy,
                      ),
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: VmColors.muted),
                ],
              ),
              const SizedBox(height: 8),
              if (tasks.isEmpty)
                Text(
                  s.teachNoTasks,
                  style: const TextStyle(color: VmColors.muted),
                )
              else
                for (final t in tasks)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          t.title,
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            color: VmColors.inkSoft,
                          ),
                        ),
                        Text(
                          s.teachCounts(t.finished, t.notStarted, t.stuck),
                          style: TextStyle(
                            fontSize: 13,
                            color: t.stuck > 0
                                ? VmColors.danger
                                : VmColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
              const SizedBox(height: 4),
              FilledButton.tonal(
                key: Key('teach-assign-${batch.id}'),
                onPressed: () => showQuickQuizSheet(
                  context,
                  orgId: orgId,
                  batchId: batch.id,
                  batchName: batch.name,
                ),
                child: Text(s.teachAssignQuiz),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _Message extends StatelessWidget {
  const _Message({required this.text});
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(32),
    child: Center(
      child: Text(
        text,
        textAlign: TextAlign.center,
        style: const TextStyle(color: VmColors.muted),
      ),
    ),
  );
}

class _ErrorRow extends ConsumerWidget {
  const _ErrorRow({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 12),
            OutlinedButton(
              key: const Key('teach-retry'),
              onPressed: onRetry,
              child: Text(s.teachRetry),
            ),
          ],
        ),
      ),
    );
  }
}
