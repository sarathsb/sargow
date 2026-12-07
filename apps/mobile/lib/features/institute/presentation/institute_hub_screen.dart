import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/diagnostics/crash_reporter.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/institute_repository.dart';

class InstituteHubScreen extends ConsumerStatefulWidget {
  const InstituteHubScreen({super.key});

  @override
  ConsumerState<InstituteHubScreen> createState() => _InstituteHubScreenState();
}

class _InstituteHubScreenState extends ConsumerState<InstituteHubScreen> {
  List<OrganizationSummary> _orgs = const [];
  bool _loading = true;
  bool _presentation = false;

  int? _pendingInPaise;
  String? _feePlanName;
  double? _attendancePct;
  int? _attendancePresent;
  List<Map<String, dynamic>> _upcomingExams = const [];
  bool _metricsLoading = false;

  @override
  void initState() {
    super.initState();
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    setState(() => _loading = true);
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      final mock = PresentationData.orgs
          .map(
            (o) => OrganizationSummary(
              id: o['id']!,
              name: o['name']!,
              code: o['code']!,
            ),
          )
          .toList();
      await ref
          .read(activeOrganizationIdProvider.notifier)
          .setOrganizationId(mock.first.id);
      if (!mounted) return;
      setState(() {
        _orgs = mock;
        _presentation = true;
        _loading = false;
        _pendingInPaise = null;
        _feePlanName = null;
        _attendancePct = null;
        _attendancePresent = null;
        _upcomingExams = const [];
      });
      return;
    }
    try {
      final repo = ref.read(instituteRepositoryProvider);
      final orgs = await repo.listMyOrganizations();
      final active = ref.read(activeOrganizationIdProvider);
      final selected = (active != null && orgs.any((o) => o.id == active))
          ? active
          : (orgs.isNotEmpty ? orgs.first.id : null);
      if (selected != null) {
        await ref
            .read(activeOrganizationIdProvider.notifier)
            .setOrganizationId(selected);
      }
      if (!mounted) return;
      setState(() {
        _orgs = orgs;
        _presentation = false;
        _loading = false;
      });
      await _loadLiveMetrics(selected);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _orgs = const [];
        _presentation = false;
        _loading = false;
        _pendingInPaise = null;
        _feePlanName = null;
        _attendancePct = null;
        _attendancePresent = null;
        _upcomingExams = const [];
      });
    }
  }

  Future<void> _loadLiveMetrics(String? orgId) async {
    if (_presentation || orgId == null) {
      if (!mounted) return;
      setState(() {
        _pendingInPaise = null;
        _feePlanName = null;
        _attendancePct = null;
        _attendancePresent = null;
        _upcomingExams = const [];
        _metricsLoading = false;
      });
      return;
    }
    setState(() => _metricsLoading = true);
    try {
      final repo = ref.read(instituteRepositoryProvider);

      var pending = 0;
      String? planName;
      try {
        final assignments = await repo.feeAssignments(orgId);
        for (final a in assignments) {
          planName ??= (a['feePlan'] as Map?)?['name']?.toString();
          final installments =
              (a['installments'] as List?)?.whereType<Map>() ?? const [];
          for (final i in installments) {
            final remaining =
                (i['amountInPaise'] as num? ?? 0) -
                (i['paidAmountInPaise'] as num? ?? 0);
            if (remaining > 0) pending += remaining.round();
          }
        }
      } catch (e, st) {
        reportError(e, st, reason: 'institute fees');
      }

      double? pct;
      int? present;
      try {
        final me = await repo.myStudentProfile(orgId);
        if (me != null) {
          final summary = await repo.attendanceSummary(
            orgId,
            me['id'] as String,
          );
          if (summary != null) {
            pct = (summary['percentage'] as num?)?.toDouble();
            present = (summary['presentCount'] as num?)?.toInt();
          }
        }
      } catch (e, st) {
        reportError(e, st, reason: 'institute attendance');
      }

      List<Map<String, dynamic>> exams = const [];
      try {
        final rows = await repo.scheduledAssessments(orgId);
        exams = rows.take(5).toList();
      } catch (e, st) {
        reportError(e, st, reason: 'institute exams');
      }

      if (!mounted) return;
      setState(() {
        _pendingInPaise = pending;
        _feePlanName = planName;
        _attendancePct = pct;
        _attendancePresent = present;
        _upcomingExams = exams;
        _metricsLoading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _pendingInPaise = null;
        _feePlanName = null;
        _attendancePct = null;
        _attendancePresent = null;
        _upcomingExams = const [];
        _metricsLoading = false;
      });
    }
  }

  String _inrFromPaise(int paise) => '₹${(paise / 100).toStringAsFixed(0)}';

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final orgId = ref.watch(activeOrganizationIdProvider);
    final fee = PresentationData.feeSummary;
    final attendance = PresentationData.attendance;

    final pendingLabel = _presentation
        ? _inrFromPaise(fee['pendingInPaise'] as int)
        : _metricsLoading
        ? '…'
        : _pendingInPaise != null
        ? _inrFromPaise(_pendingInPaise!)
        : '—';
    final feeDelta = _presentation ? fee['planName'] as String? : _feePlanName;
    final attendanceLabel = _presentation
        ? '${attendance['percentage']}%'
        : _metricsLoading
        ? '…'
        : _attendancePct != null
        ? '${_attendancePct!.toStringAsFixed(1)}%'
        : '—';
    final attendanceDelta = _presentation
        ? '${attendance['present']} present'
        : _attendancePresent != null
        ? '$_attendancePresent present'
        : null;

    final examTiles = _presentation
        ? PresentationData.exams
        : _upcomingExams.map((e) {
            final batch = e['batch'] as Map?;
            return {
              'title': e['title']?.toString() ?? 'Exam',
              'batch': batch?['name']?.toString() ?? 'Batch',
              'startsAt':
                  e['startsAt']?.toString() ?? e['status']?.toString() ?? '',
            };
          }).toList();

    return Scaffold(
      backgroundColor: Colors.transparent,
      appBar: AppBar(
        title: const Text('Institute'),
        actions: [
          IconButton(
            onPressed: _bootstrap,
            icon: const Icon(CupertinoIcons.arrow_clockwise),
          ),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        isEmpty: !_loading && _orgs.isEmpty,
        emptyTitle: 'No institute membership',
        emptyMessage: 'Ask your institute admin to add you, or use Demo mode.',
        onRetry: _bootstrap,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (_presentation) const DemoBanner(),
            VmChip(
              _presentation
                  ? 'Demo institute workspace'
                  : 'Live institute workspace',
              accent: _presentation,
            ),
            const SizedBox(height: 12),
            Text(
              'Your institute',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 6),
            Text(
              'Fees, attendance, exams, and announcements in one place.',
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            const SizedBox(height: 16),
            if (_orgs.isNotEmpty) ...[
              Text(
                'Active institute',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: 8),
              DropdownMenu<String>(
                key: ValueKey(orgId ?? 'none'),
                initialSelection: orgId,
                expandedInsets: EdgeInsets.zero,
                dropdownMenuEntries: _orgs
                    .map(
                      (o) => DropdownMenuEntry(
                        value: o.id,
                        label: '${o.name} (${o.code})',
                      ),
                    )
                    .toList(),
                onSelected: (id) async {
                  await ref
                      .read(activeOrganizationIdProvider.notifier)
                      .setOrganizationId(id);
                  await _loadLiveMetrics(id);
                },
              ),
            ],
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: VmStatTile(
                    label: 'Pending fees',
                    value: pendingLabel,
                    delta: feeDelta,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: VmStatTile(
                    label: 'Attendance',
                    value: attendanceLabel,
                    delta: attendanceDelta,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),
            const VmSectionHeader(
              title: 'Shortcuts',
              subtitle: 'Jump into institute workflows.',
            ),
            const SizedBox(height: 12),
            VmActionTile(
              icon: CupertinoIcons.creditcard,
              title: 'Fees & receipts',
              subtitle: 'Balances, installments, checkout',
              onTap: () => context.push('/institute/fees'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.checkmark_seal,
              title: 'Attendance',
              subtitle: 'Your attendance summary',
              onTap: () => context.push('/institute/attendance'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.pencil_outline,
              title: s.t('Homework', 'ഹോംവർക്ക്'),
              subtitle: s.t(
                'Hand in answers, see your marks',
                'ഉത്തരം സമർപ്പിക്കാം, മാർക്ക് കാണാം',
              ),
              onTap: () => context.push('/institute/homework'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.book_circle,
              title: 'Institute exams',
              subtitle: 'Scheduled classroom assessments',
              onTap: () => context.push('/institute/exams'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.speaker_1,
              title: 'Announcements & inbox',
              subtitle: 'Institute notices and reminders',
              onTap: () => context.push('/institute/inbox'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.calendar_today,
              title: 'Timetable',
              subtitle: 'Weekly class schedule',
              onTap: () => context.push('/institute/timetable'),
            ),
            const SizedBox(height: 10),
            VmActionTile(
              icon: CupertinoIcons.person_2,
              title: 'Parent portal',
              subtitle: 'Linked child attendance & fees',
              onTap: () => context.push('/institute/parent'),
            ),
            const SizedBox(height: 18),
            const VmSectionHeader(title: 'Upcoming exams'),
            const SizedBox(height: 10),
            if (examTiles.isEmpty && !_presentation && !_metricsLoading)
              Text(
                'No upcoming exams.',
                style: Theme.of(context).textTheme.bodyMedium,
              ),
            ...examTiles.map((e) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: VmColors.card,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: VmColors.line.withValues(alpha: 0.6),
                    ),
                    boxShadow: VmShadows.card,
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              e['title']!.toString(),
                              style: TextStyle(
                                fontWeight: FontWeight.w600,
                                color: VmColors.ink,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              '${e['batch']} · ${e['startsAt']}',
                              style: Theme.of(context).textTheme.bodyMedium,
                            ),
                          ],
                        ),
                      ),
                      const VmChip('Soon', accent: true),
                    ],
                  ),
                ),
              );
            }),
          ],
        ),
      ),
    );
  }
}
