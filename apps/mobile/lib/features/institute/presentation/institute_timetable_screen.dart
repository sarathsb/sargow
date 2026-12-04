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

const _days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

class InstituteTimetableScreen extends ConsumerStatefulWidget {
  const InstituteTimetableScreen({super.key});

  @override
  ConsumerState<InstituteTimetableScreen> createState() =>
      _InstituteTimetableScreenState();
}

class _InstituteTimetableScreenState
    extends ConsumerState<InstituteTimetableScreen> {
  List<Map<String, dynamic>> _slots = const [];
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
      setState(() {
        _presentation = true;
        _slots = PresentationData.timetable
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _loading = false;
      });
      return;
    }
    if (orgId == null) {
      if (!mounted) return;
      setState(() {
        _presentation = false;
        _slots = const [];
        _loading = false;
      });
      return;
    }
    try {
      final rows =
          await ref.read(instituteRepositoryProvider).timetable(orgId);
      if (!mounted) return;
      setState(() {
        _presentation = false;
        _slots = rows;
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
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(t.timetable),
        actions: [
          IconButton(onPressed: _load, icon: const Icon(CupertinoIcons.arrow_clockwise)),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _slots.isEmpty,
        emptyTitle: t.timetableEmpty,
        emptyMessage: t.timetableEmptyHint,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (_presentation) const DemoBanner(),
            VmChip(_presentation ? t.demoMode : t.liveMode),
            const SizedBox(height: 12),
            Text(t.timetableTitle, style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 6),
            Text(t.timetableBlurb, style: Theme.of(context).textTheme.bodyLarge),
            const SizedBox(height: 16),
            ...List.generate(7, (day) {
              final daySlots = _slots.where((s) {
                final d = s['dayOfWeek'];
                if (d is int) return d == day;
                return s['day'] == _days[day];
              }).toList();
              if (daySlots.isEmpty) return const SizedBox.shrink();
              return Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: VmColors.card,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: VmColors.line.withValues(alpha: 0.6)),
                    boxShadow: VmShadows.card,
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _days[day],
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: VmColors.ink,
                        ),
                      ),
                      const SizedBox(height: 8),
                      ...daySlots.map((s) {
                        final start = s['startTime']?.toString() ?? '';
                        final end = s['endTime']?.toString() ?? '';
                        final title = s['title']?.toString() ?? '';
                        final subject = s['subject']?.toString();
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Text(
                            [
                              if (start.isNotEmpty) '$start–$end',
                              title,
                              if (subject != null && subject.isNotEmpty) subject,
                            ].join(' · '),
                            style: Theme.of(context).textTheme.bodyMedium,
                          ),
                        );
                      }),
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
