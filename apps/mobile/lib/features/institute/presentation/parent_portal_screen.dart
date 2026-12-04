import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/institute_repository.dart';

class ParentPortalScreen extends ConsumerStatefulWidget {
  const ParentPortalScreen({super.key});

  @override
  ConsumerState<ParentPortalScreen> createState() => _ParentPortalScreenState();
}

class _ParentPortalScreenState extends ConsumerState<ParentPortalScreen> {
  List<Map<String, dynamic>> _children = const [];
  Map<String, dynamic>? _report;
  String? _selectedId;
  bool _loading = true;
  String? _error;
  bool _presentation = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    final orgId = ref.read(activeOrganizationIdProvider);
    if (session.isDemo) {
      _applyPresentation();
      return;
    }
    if (orgId == null) {
      setState(() {
        _children = const [];
        _report = null;
        _presentation = false;
        _error = 'Select an institute from the hub.';
        _loading = false;
      });
      return;
    }
    try {
      final repo = ref.read(instituteRepositoryProvider);
      final kids = await repo.myChildren(orgId);
      Map<String, dynamic>? report;
      String? selected;
      if (kids.isNotEmpty) {
        final student = kids.first['student'] as Map?;
        selected = student?['id']?.toString();
        if (selected != null) {
          report = await repo.childReport(orgId, selected);
        }
      }
      if (!mounted) return;
      setState(() {
        _children = kids;
        _selectedId = selected;
        _report = report;
        _presentation = false;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  void _applyPresentation() {
    setState(() {
      _presentation = true;
      _loading = false;
      _error = null;
      _selectedId = 'demo-student';
      _children = [
        {
          'student': {
            'id': 'demo-student',
            'user': {'displayName': 'Demo Student'},
          },
        },
      ];
      _report = {
        'attendance': {
          'percentage': PresentationData.attendance['percentage'],
          'lowAttendance': false,
        },
        'fees': {
          'pendingInPaise': PresentationData.feeSummary['pendingInPaise'],
        },
        'upcomingExams': PresentationData.exams
            .map((e) => {'title': e['title']})
            .toList(),
      };
    });
  }

  Future<void> _selectChild(String studentProfileId) async {
    if (_presentation) return;
    final orgId = ref.read(activeOrganizationIdProvider);
    if (orgId == null) return;
    setState(() {
      _selectedId = studentProfileId;
      _loading = true;
    });
    try {
      final report = await ref
          .read(instituteRepositoryProvider)
          .childReport(orgId, studentProfileId);
      if (!mounted) return;
      setState(() {
        _report = report;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = ref.watch(appStringsProvider);
    final attendance = _report?['attendance'] as Map?;
    final fees = _report?['fees'] as Map?;
    final exams = (_report?['upcomingExams'] as List?) ?? const [];

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(t.parentPortal),
        actions: [
          IconButton(onPressed: _load, icon: const Icon(CupertinoIcons.arrow_clockwise)),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _children.isEmpty,
        emptyTitle: t.parentEmpty,
        emptyMessage: t.parentEmptyHint,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (_presentation) const DemoBanner(),
            VmChip(_presentation ? t.demoMode : t.liveMode),
            const SizedBox(height: 12),
            Text(t.parentTitle, style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 6),
            Text(t.parentBlurb, style: Theme.of(context).textTheme.bodyLarge),
            const SizedBox(height: 16),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: _children.map((link) {
                final student = Map<String, dynamic>.from(link['student'] as Map);
                final user = Map<String, dynamic>.from(student['user'] as Map);
                final id = student['id'] as String;
                final selected = id == _selectedId;
                return ChoiceChip(
                  label: Text(user['displayName']?.toString() ?? 'Student'),
                  selected: selected,
                  onSelected: (_) => _selectChild(id),
                );
              }).toList(),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: VmStatTile(
                    label: t.attendance,
                    value: attendance?['percentage'] != null
                        ? '${attendance!['percentage']}%'
                        : '—',
                    delta: attendance?['lowAttendance'] == true
                        ? t.lowAttendance
                        : null,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: VmStatTile(
                    label: t.feesPending,
                    value: fees == null
                        ? '—'
                        : '₹${(((fees['pendingInPaise'] as num?) ?? 0) / 100).toStringAsFixed(0)}',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),
            VmSectionHeader(title: t.upcomingExams),
            const SizedBox(height: 10),
            if (exams.isEmpty)
              Text(t.noUpcomingExams, style: Theme.of(context).textTheme.bodyMedium)
            else
              ...exams.map((raw) {
                final e = Map<String, dynamic>.from(raw as Map);
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: VmColors.card,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: VmColors.line.withValues(alpha: 0.6)),
                      boxShadow: VmShadows.card,
                    ),
                    child: Text(
                      e['title']?.toString() ?? 'Exam',
                      style: TextStyle(
                        fontWeight: FontWeight.w600,
                        color: VmColors.ink,
                      ),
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
