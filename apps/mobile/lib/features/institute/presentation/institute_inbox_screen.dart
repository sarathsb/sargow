import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/diagnostics/crash_reporter.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/org/org_context.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../notifications/data/notifications_repository.dart';
import '../data/institute_repository.dart';

class InstituteInboxScreen extends ConsumerStatefulWidget {
  const InstituteInboxScreen({super.key});

  @override
  ConsumerState<InstituteInboxScreen> createState() =>
      _InstituteInboxScreenState();
}

class _InstituteInboxScreenState extends ConsumerState<InstituteInboxScreen> {
  List<Map<String, dynamic>> _announcements = const [];
  List<Map<String, dynamic>> _inbox = const [];
  bool _loading = true;
  bool _presentation = false;
  String? _error;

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

    if (session.isDemo) {
      _applyPresentation();
      return;
    }
    if (orgId == null) {
      if (!mounted) return;
      setState(() {
        _announcements = const [];
        _inbox = const [];
        _presentation = false;
        _loading = false;
      });
      return;
    }

    try {
      final repo = ref.read(instituteRepositoryProvider);
      final announcements = await repo.announcements(orgId);
      final inbox = await repo.inbox(orgId);
      if (!mounted) return;
      setState(() {
        _announcements = announcements;
        _inbox = inbox;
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
      _announcements = PresentationData.inbox
          .where((e) => e['kind'] == 'ANNOUNCEMENT' || e['kind'] == 'EXAM')
          .map(
            (e) => {
              'title': e['title'],
              'body': e['body'],
              'status': 'PUBLISHED',
            },
          )
          .toList();
      _inbox = PresentationData.inbox
          .map(
            (e) => {
              'id': e['id'] ?? e['title'],
              'kind': e['kind'],
              'title': e['title'],
              'body': e['body'],
              'readAt': e['unread'] == true ? null : '2026-10-01',
            },
          )
          .toList();
    });
  }

  String _text(dynamic value) {
    if (value is String) return value;
    if (value is Map && value['en'] != null) return value['en'].toString();
    return value?.toString() ?? '';
  }

  Future<void> _markRead(String id) async {
    if (_presentation || id.isEmpty) return;
    try {
      await ref.read(notificationsRepositoryProvider).markRead(id);
      await _load();
    } catch (e, st) {
      reportError(e, st, reason: 'mark notification read');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: const Text('Announcements & inbox'),
        actions: [
          IconButton(onPressed: _load, icon: const Icon(CupertinoIcons.arrow_clockwise)),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading &&
            _error == null &&
            _announcements.isEmpty &&
            _inbox.isEmpty,
        emptyTitle: 'No institute notices yet',
        emptyMessage: 'When your institute publishes updates, they appear here.',
        child: RefreshIndicator(
          onRefresh: _load,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
            children: [
              if (_presentation) const DemoBanner(),
              const VmSectionHeader(title: 'Announcements'),
              const SizedBox(height: 10),
              if (_announcements.isEmpty)
                Text(
                  'No published announcements',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ..._announcements.map(
                (a) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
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
                          _text(a['title']),
                          style: TextStyle(
                            fontWeight: FontWeight.w600,
                            color: VmColors.ink,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _text(a['body']),
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              const VmSectionHeader(title: 'Inbox'),
              const SizedBox(height: 10),
              if (_inbox.isEmpty)
                Text(
                  'Inbox is empty',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ..._inbox.map(
                (n) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: ListTile(
                    onTap: () => _markRead(n['id']?.toString() ?? ''),
                    tileColor: VmColors.card,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                      side: BorderSide(color: VmColors.line),
                    ),
                    leading: Icon(
                      n['readAt'] == null
                          ? CupertinoIcons.envelope_badge
                          : CupertinoIcons.envelope_open,
                      color: VmColors.brand,
                    ),
                    title: Text('[${n['kind']}] ${_text(n['title'])}'),
                    subtitle: Text(_text(n['body'])),
                    trailing: n['readAt'] == null
                        ? const VmChip('New', accent: true)
                        : null,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
