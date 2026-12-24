import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../family/application/roles_provider.dart';
import '../../today/presentation/task_widgets.dart';
import '../../family/data/family_api.dart' show TeacherBatch;
import '../application/teach_today_providers.dart';
import '../data/teach_today_api.dart';
import 'quick_quiz_sheet.dart';
import '../../../core/ui/toast.dart';
import '../../../core/ui/loading.dart';

/// Group order on the batch page; OVERDUE sits with NOT_STARTED.
const _groupOrder = ['STUCK', 'NOT_STARTED', 'IN_PROGRESS', 'DONE'];

String _groupOf(String status) => switch (status) {
  'STUCK' => 'STUCK',
  'IN_PROGRESS' => 'IN_PROGRESS',
  'DONE' => 'DONE',
  _ => 'NOT_STARTED',
};

/// Who is stuck, who has not started and who is done, for one batch and one
/// of today's tasks, with a nudge for the ones who have not finished.
class BatchDetailScreen extends ConsumerWidget {
  const BatchDetailScreen({
    super.key,
    required this.orgId,
    required this.batchId,
  });

  final String orgId;
  final String batchId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final roles = ref.watch(rolesProvider);
    final data = roles.valueOrNull;
    if (data == null) {
      return Scaffold(
        appBar: AppBar(),
        body: roles.isLoading
            ? const VmLoading()
            : _Retry(
                message: s.teachLoadError,
                onRetry: () => ref.invalidate(rolesProvider),
              ),
      );
    }
    // Only ids from the signed-in teacher's own roles reach the API.
    final batch = findTeacherBatch(data.teacherIn, orgId, batchId);
    if (batch == null) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(
          key: const Key('teach-not-found'),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  s.teachNotFound,
                  style: const TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 8),
                Text(s.teachNotFoundBody, textAlign: TextAlign.center),
              ],
            ),
          ),
        ),
      );
    }
    return _BatchDetail(orgId: orgId, batch: batch);
  }
}

class _BatchDetail extends ConsumerStatefulWidget {
  const _BatchDetail({required this.orgId, required this.batch});
  final String orgId;
  final TeacherBatch batch;

  @override
  ConsumerState<_BatchDetail> createState() => _BatchDetailState();
}

class _BatchDetailState extends ConsumerState<_BatchDetail> {
  String? _taskId;
  final _picked = <String>{};
  bool _busy = false;
  bool _quiet = false;

  /// Task already nudged (with the result text) until the selection changes
  /// or the roster is reloaded.
  String? _nudgedTask;
  String? _nudgeResult;

  (String, String) get _key => (widget.orgId, widget.batch.id);

  Future<void> _refresh() async {
    setState(() {
      _quiet = false;
      _nudgedTask = null;
    });
    ref.invalidate(teacherTodayProvider(widget.orgId));
    ref.invalidate(batchRosterProvider(_key));
    await Future.wait([
      ref
          .read(teacherTodayProvider(widget.orgId).future)
          .then((_) {}, onError: (_) {}),
      ref.read(batchRosterProvider(_key).future).then((_) {}, onError: (_) {}),
    ]);
  }

  Future<void> _nudge(String taskId, List<String> targets) async {
    if (_busy || _quiet) return;
    setState(() => _busy = true);
    final s = ref.read(appStringsProvider);
    final overlay = Overlay.of(context, rootOverlay: true);
    try {
      final result = await ref
          .read(teachTodayApiProvider)
          .nudge(
            widget.orgId,
            taskId,
            studentProfileIds: targets.isEmpty ? null : targets,
          );
      if (mounted) {
        setState(() {
          _nudgedTask = taskId;
          _nudgeResult = s.teachNudgeResult(result.sent, result.skipped);
        });
      }
      VmToast.showOn(
        overlay,
        s.teachNudgeResult(result.sent, result.skipped),
        type: VmToastType.success,
      );
    } catch (e) {
      if (teachFailureFrom(e) == TeachFailure.quietHours) {
        if (mounted) setState(() => _quiet = true);
        VmToast.showOn(overlay, s.teachQuietHours, type: VmToastType.error);
      } else {
        VmToast.showOn(overlay, s.teachNudgeFailed, type: VmToastType.error);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final today = ref.watch(teacherTodayProvider(widget.orgId));
    final roster = ref.watch(batchRosterProvider(_key));

    Widget body;
    final failed = today.hasError || roster.hasError;
    final todayData = today.valueOrNull;
    final rosterData = roster.valueOrNull;
    if (failed && (todayData == null || rosterData == null)) {
      body = _Retry(
        message: s.teachLoadError,
        onRetry: () {
          ref.invalidate(teacherTodayProvider(widget.orgId));
          ref.invalidate(batchRosterProvider(_key));
        },
      );
    } else if (todayData == null || rosterData == null) {
      body = const VmLoading();
    } else {
      final tasks = todayData.tasksOf(widget.batch.id);
      final selected = tasks.any((t) => t.id == _taskId)
          ? _taskId
          : (tasks.isEmpty ? null : tasks.first.id);
      final list = RefreshIndicator(
        onRefresh: _refresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          children: [
            if (tasks.length > 1) ...[
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final t in tasks)
                    ChoiceChip(
                      key: Key('task-chip-${t.id}'),
                      label: Text(t.title),
                      selected: t.id == selected,
                      onSelected: (_) {
                        if (t.id == selected) return;
                        setState(() {
                          _taskId = t.id;
                          _picked.clear();
                          _nudgedTask = null;
                        });
                      },
                    ),
                ],
              ),
              const SizedBox(height: 12),
            ] else if (tasks.length == 1)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Text(
                  tasks.first.title,
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w600,
                    color: VmColors.ink,
                  ),
                ),
              ),
            if (selected != null && selected.startsWith('HOMEWORK:'))
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  key: const Key('mark-homework'),
                  onPressed: () => context.push(
                    '/teach-today/${widget.orgId}/homework/${selected.split(':')[1]}',
                  ),
                  icon: const Icon(Icons.rate_review_outlined),
                  label: Text(s.t('Mark answers', 'ഉത്തരങ്ങൾക്ക് മാർക്കിടൂ')),
                ),
              ),
            if (selected == null)
              Text(s.teachNoTasks, style: TextStyle(color: VmColors.muted))
            else
              ..._students(s, rosterData, selected),
          ],
        ),
      );
      // The actions stay pinned below the list so they are always reachable.
      body = Column(
        children: [
          Expanded(child: list),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Row(
              children: [
                if (selected != null) ...[
                  Expanded(child: _nudgeButton(s, rosterData, selected)),
                  const SizedBox(width: 12),
                ],
                Expanded(
                  child: OutlinedButton(
                    key: const Key('batch-assign-quiz'),
                    onPressed: () => showQuickQuizSheet(
                      context,
                      orgId: widget.orgId,
                      batchId: widget.batch.id,
                      batchName: widget.batch.name,
                    ),
                    child: Text(s.teachAssignQuiz),
                  ),
                ),
              ],
            ),
          ),
        ],
      );
    }

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: Text(widget.batch.name)),
      body: SafeArea(child: body),
    );
  }

  List<RosterStudent> _notDone(BatchRoster roster, String taskId) => [
    for (final st in roster.students)
      if ((st.on(taskId)?.status ?? 'NOT_STARTED') != 'DONE') st,
  ];

  Widget _nudgeButton(AppStrings s, BatchRoster roster, String taskId) {
    final pending = _notDone(roster, taskId);
    final ids = {for (final st in pending) st.studentProfileId};
    final targets = [
      for (final id in _picked)
        if (ids.contains(id)) id,
    ];
    final nudged = _nudgedTask == taskId;
    final label = _quiet
        ? s.teachQuietHours
        : nudged
        ? (_nudgeResult ?? s.teachNudge)
        : pending.isEmpty
        ? s.teachNoOneToNudge
        : targets.isEmpty
        ? s.teachNudge
        : s.teachNudgeCount(targets.length);
    return FilledButton(
      key: const Key('nudge-button'),
      onPressed: _busy || _quiet || nudged || pending.isEmpty
          ? null
          : () => _nudge(taskId, targets),
      child: VmBusy(busy: _busy, child: Text(label)),
    );
  }

  List<Widget> _students(AppStrings s, BatchRoster roster, String taskId) {
    if (roster.students.isEmpty) {
      return [Text(s.teachNoStudents, style: TextStyle(color: VmColors.muted))];
    }
    final byGroup = {for (final g in _groupOrder) g: <RosterStudent>[]};
    for (final st in roster.students) {
      byGroup[_groupOf(st.on(taskId)?.status ?? 'NOT_STARTED')]!.add(st);
    }
    return [
      for (final g in _groupOrder)
        if (byGroup[g]!.isNotEmpty) ...[
          Padding(
            key: Key('group-$g'),
            padding: const EdgeInsets.only(top: 8, bottom: 4),
            child: Text(
              s.teachGroup(g, byGroup[g]!.length),
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: g == 'STUCK' ? VmColors.danger : VmColors.ink,
              ),
            ),
          ),
          for (final st in byGroup[g]!) _studentRow(s, st, taskId),
        ],
    ];
  }

  Widget _studentRow(AppStrings s, RosterStudent st, String taskId) {
    final entry = st.on(taskId);
    final status = entry?.status ?? 'NOT_STARTED';
    final done = status == 'DONE';
    final score = entry?.scorePct;
    return Container(
      key: Key('student-${st.studentProfileId}'),
      margin: const EdgeInsets.only(bottom: 6),
      decoration: BoxDecoration(
        color: VmColors.card,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: VmColors.line.withValues(alpha: 0.6)),
        boxShadow: VmShadows.card,
      ),
      child: Row(
        children: [
          if (done)
            const SizedBox(width: 12)
          else
            Checkbox(
              key: Key('check-${st.studentProfileId}'),
              value: _picked.contains(st.studentProfileId),
              onChanged: _busy
                  ? null
                  : (v) => setState(() {
                      if (v == true) {
                        _picked.add(st.studentProfileId);
                      } else {
                        _picked.remove(st.studentProfileId);
                      }
                    }),
            ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Text(
                st.name,
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  color: VmColors.inkSoft,
                ),
              ),
            ),
          ),
          if (score != null)
            Padding(
              padding: const EdgeInsets.only(right: 8),
              child: Text(
                '$score%',
                style: TextStyle(
                  fontWeight: FontWeight.w600,
                  color: VmColors.ink,
                ),
              ),
            ),
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: TaskStatusChip(status: status, s: s),
          ),
        ],
      ),
    );
  }
}

class _Retry extends ConsumerWidget {
  const _Retry({required this.message, required this.onRetry});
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
