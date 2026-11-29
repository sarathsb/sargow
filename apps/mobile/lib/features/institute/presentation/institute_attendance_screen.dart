import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/institute_repository.dart';
import '../../../core/ui/loading.dart';

class InstituteAttendanceScreen extends ConsumerStatefulWidget {
  const InstituteAttendanceScreen({super.key});

  @override
  ConsumerState<InstituteAttendanceScreen> createState() =>
      _InstituteAttendanceScreenState();
}

class _InstituteAttendanceScreenState
    extends ConsumerState<InstituteAttendanceScreen> {
  Map<String, dynamic>? _summary;
  String? _error;
  bool _loading = true;
  bool _presentation = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final session = ref.read(sessionProvider);
    final orgId = ref.read(activeOrganizationIdProvider);
    setState(() {
      _loading = true;
      _error = null;
    });
    if (orgId == null || orgId == 'demo-org') {
      if (session.isDemo) {
        _applyPresentation();
      } else {
        if (!mounted) return;
        setState(() {
          _summary = null;
          _presentation = false;
          _loading = false;
          _error = orgId == null
              ? 'Select an institute from the hub.'
              : 'No attendance data for this institute.';
        });
      }
      return;
    }
    try {
      final repo = ref.read(instituteRepositoryProvider);
      final me = await repo.myStudentProfile(orgId);
      if (me == null) {
        if (!mounted) return;
        if (session.isDemo) {
          _applyPresentation();
        } else {
          setState(() {
            _summary = null;
            _presentation = false;
            _loading = false;
            _error = 'No student profile linked to your account.';
          });
        }
        return;
      }
      final summary = await repo.attendanceSummary(orgId, me['id'] as String);
      if (!mounted) return;
      setState(() {
        _summary = summary;
        _presentation = false;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      if (session.isDemo) {
        _applyPresentation();
      } else {
        setState(() {
          _summary = null;
          _presentation = false;
          _loading = false;
          _error = e.toString();
        });
      }
    }
  }

  void _applyPresentation() {
    final a = PresentationData.attendance;
    setState(() {
      _presentation = true;
      _loading = false;
      _summary = {
        'percentage': a['percentage'],
        'totalSessions': (a['present'] as int) + (a['absent'] as int) + (a['late'] as int),
        'presentCount': a['present'],
        'absentCount': a['absent'],
        'lateCount': a['late'],
      };
    });
  }

  @override
  Widget build(BuildContext context) {
    final pct = (_summary?['percentage'] as num?)?.toDouble() ?? 0;
    final present = (_summary?['presentCount'] as num?)?.toInt() ?? 0;
    final absent = (_summary?['absentCount'] as num?)?.toInt() ?? 0;
    final late = (_summary?['lateCount'] as num?)?.toInt() ?? 0;
    final total = (_summary?['totalSessions'] as num?)?.toInt() ?? 0;
    final low = total > 0 && pct < 75;

    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Attendance')),
      body: _loading
          ? const VmLoading()
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
                children: [
                  if (_presentation)
                    const Padding(
                      padding: EdgeInsets.only(bottom: 12),
                      child: VmChip('Presentation mode · sample attendance',
                          accent: true),
                    ),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        _error!,
                        style: TextStyle(color: VmColors.danger),
                      ),
                    ),
                  if (_summary == null && !_presentation && _error == null)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: Text(
                        'No attendance summary yet.',
                        style: Theme.of(context).textTheme.bodyMedium,
                      ),
                    ),
                  Text(
                    'Classroom presence',
                    style: Theme.of(context).textTheme.headlineMedium,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    low
                        ? 'Attendance is below 75% — catch up before term reviews.'
                        : 'You’re on track. Keep showing up for batch sessions.',
                    style: Theme.of(context).textTheme.bodyLarge,
                  ),
                  const SizedBox(height: 16),
                  VmStatTile(
                    label: 'Attendance',
                    value: '${pct.toStringAsFixed(1)}%',
                    delta: '$total sessions tracked',
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(child: VmStatTile(label: 'Present', value: '$present')),
                      const SizedBox(width: 10),
                      Expanded(child: VmStatTile(label: 'Absent', value: '$absent')),
                      const SizedBox(width: 10),
                      Expanded(child: VmStatTile(label: 'Late', value: '$late')),
                    ],
                  ),
                ],
              ),
            ),
    );
  }
}
