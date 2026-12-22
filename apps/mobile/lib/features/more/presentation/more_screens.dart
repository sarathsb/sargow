import 'dart:async';
import 'package:flutter/cupertino.dart' show CupertinoIcons;
import '../../../core/diagnostics/crash_reporter.dart';
import '../../account_deletion/presentation/delete_account_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../leaderboard/presentation/leaderboard_screen.dart';
import '../../../core/ui/motion.dart';
import '../../../core/ads/ads.dart';
import '../../../core/demo/demo_repository.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/mock/presentation_data.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../care/care_settings.dart';
import '../../../core/theme/theme_mode.dart';
import '../../family/application/roles_provider.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/recent_searches.dart';
import '../../notifications/data/notifications_repository.dart';
import '../../../core/ui/loading.dart';

class BookmarksScreen extends ConsumerStatefulWidget {
  const BookmarksScreen({super.key});

  @override
  ConsumerState<BookmarksScreen> createState() => _BookmarksScreenState();
}

class _BookmarksScreenState extends ConsumerState<BookmarksScreen> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  String _titleOf(dynamic value) {
    if (value is Map) {
      return (value['en'] ?? value.values.first ?? '').toString();
    }
    return value?.toString() ?? 'Bookmark';
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() {
        _items = demoRepository.bookmarks();
        _loading = false;
      });
      return;
    }
    try {
      final rows = await ref.read(apiClientProvider).getList('/users/me/bookmarks');
      setState(() {
        _items = rows
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _loading = false;
      });
    } catch (_) {
      setState(() {
        _error = 'Unable to load bookmarks.';
        _loading = false;
      });
    }
  }

  Future<void> _remove(String id) async {
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() => _items = _items.where((e) => e['id'] != id).toList());
      return;
    }
    try {
      await ref.read(apiClientProvider).delete('/users/me/bookmarks/$id');
      await _load();
    } catch (e, st) {
      reportError(e, st, reason: 'remove bookmark');
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Bookmarks')),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _items.isEmpty,
        emptyTitle: 'No bookmarks yet',
        emptyMessage: 'Save materials from the Study tab.',
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (session.isDemo) const DemoBanner(),
            Text('Saved items',
                style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 12),
            ...vmStagger(_items.map((b) {
              final meta = b['meta'] as Map?;
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: ListTile(
                  tileColor: VmColors.card,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: BorderSide(color: VmColors.line),
                  ),
                  title: Text(
                    _titleOf(b['title']),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text(
                    '${b['entityType'] ?? meta?['type'] ?? 'Item'} · ${meta?['tag'] ?? ''}',
                  ),
                  trailing: IconButton(
                    onPressed: () => _remove(b['id'] as String),
                    icon: const Icon(CupertinoIcons.trash),
                  ),
                  onTap: () {
                    if (b['entityType'] == 'MATERIAL') {
                      context.push('/materials/${b['entityId']}');
                    }
                  },
                ),
              );
            })),
          ],
        ),
      ),
    );
  }
}

class PlannerScreen extends ConsumerStatefulWidget {
  const PlannerScreen({super.key});

  @override
  ConsumerState<PlannerScreen> createState() => _PlannerScreenState();
}

class _PlannerScreenState extends ConsumerState<PlannerScreen> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() {
        _items = PresentationData.planner
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
        _loading = false;
        _error = null;
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final rows = await ref.read(apiClientProvider).getList('/planner');
      final ml = ref.read(appStringsProvider).ml;
      if (!mounted) return;
      setState(() {
        _items = rows
            .whereType<Map>()
            .map((m) {
              final map = Map<String, dynamic>.from(m);
              final status = (map['status'] ?? '').toString().toUpperCase();
              final scheduled = map['scheduledAt']?.toString();
              return {
                'id': map['id']?.toString(),
                'title': (ml ? map['titleMl'] : null)?.toString() ??
                    map['title']?.toString() ??
                    'Task',
                'when': scheduled != null && scheduled.length >= 10
                    ? scheduled.substring(0, 10)
                    : (map['notes']?.toString() ?? 'Anytime'),
                'done': status == 'DONE',
              };
            })
            .toList();
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _items = const [];
        _loading = false;
        _error = 'Could not load planner.';
      });
    }
  }

  Future<void> _toggleDone(Map<String, dynamic> item, bool done) async {
    final session = ref.read(sessionProvider);
    setState(() => item['done'] = done);
    if (session.isDemo) return;
    final id = item['id']?.toString();
    if (id == null || id.isEmpty) return;
    try {
      if (done) {
        await ref.read(apiClientProvider).patch('/planner/$id/done');
      } else {
        await ref.read(apiClientProvider).patch(
          '/planner/$id',
          data: {'status': 'PENDING'},
        );
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => item['done'] = !done);
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final done = _items.where((e) => e['done'] == true).length;
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Study planner')),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _items.isEmpty,
        emptyTitle: 'No planner tasks yet',
        emptyMessage: 'Your study plan will sync here when available.',
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (session.isDemo) const DemoBanner(),
            VmChip('$done / ${_items.length} done today'),
            const SizedBox(height: 12),
            Text('This week',
                style: Theme.of(context).textTheme.headlineMedium),
            const SizedBox(height: 6),
            Text(
              'Tick tasks as you finish — built for daily Kerala exam prep rhythm.',
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            const SizedBox(height: 16),
            ...vmStagger(_items.map((item) {
            final checked = item['done'] == true;
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Material(
                color: VmColors.card,
                borderRadius: BorderRadius.circular(12),
                child: CheckboxListTile(
                  value: checked,
                  onChanged: (v) => _toggleDone(item, v ?? false),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: BorderSide(color: VmColors.line),
                  ),
                  title: Text(
                    item['title'] as String,
                    style: TextStyle(
                      fontWeight: FontWeight.w600,
                      decoration: checked ? TextDecoration.lineThrough : null,
                      color: VmColors.ink,
                    ),
                  ),
                  subtitle: Text(item['when'] as String),
                  activeColor: VmColors.brand,
                ),
              ),
            );
          })),
          ],
        ),
      ),
    );
  }
}

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() =>
      _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;
  bool _presentation = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  String _text(dynamic value) {
    if (value is String) return value;
    if (value is Map) {
      if (value['en'] != null) return value['en'].toString();
      if (value.isNotEmpty) return value.values.first.toString();
    }
    return value?.toString() ?? '';
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() {
        _presentation = true;
        _items = PresentationData.notifications
            .map(
              (n) => {
                'id': n['id'] ?? n['title'],
                'title': n['title'],
                'body': n['body'],
                'kind': n['kind'] ?? 'GENERAL',
                'readAt': n['unread'] == true ? null : 'demo',
                'createdAt': n['time'],
              },
            )
            .toList();
        _loading = false;
      });
      return;
    }
    try {
      final repo = ref.read(notificationsRepositoryProvider);
      await repo.ensureDeviceRegistered();
      final rows = await repo.listInbox();
      if (!mounted) return;
      setState(() {
        _presentation = false;
        _items = rows;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to load notifications.';
        _loading = false;
      });
    }
  }

  Future<void> _markRead(String id) async {
    if (_presentation) {
      setState(() {
        _items = _items
            .map((n) => n['id'] == id ? {...n, 'readAt': 'now'} : n)
            .toList();
      });
      return;
    }
    try {
      await ref.read(notificationsRepositoryProvider).markRead(id);
      await _load();
    } catch (_) {
      // keep list; user can retry
    }
  }

  /// Marks it read; campaign messages with a link open it and count as a click.
  Future<void> _open(Map<String, dynamic> n) async {
    final id = n['id']?.toString() ?? '';
    final data = n['data'] is Map ? Map<String, dynamic>.from(n['data'] as Map) : const <String, dynamic>{};
    final link = data['linkUrl'] as String?;
    final campaignId = data['campaignId'] as String?;
    if (!_presentation && data['type'] == 'MARKETING_CAMPAIGN' && campaignId != null && link != null) {
      final uri = Uri.tryParse(link);
      if (uri != null && (uri.scheme == 'https' || uri.scheme == 'http')) {
        ref.read(notificationsRepositoryProvider).campaignEvent(campaignId, 'clicked').ignore();
        await launchUrl(uri, mode: LaunchMode.externalApplication);
      }
    }
    await _markRead(id);
  }

  Future<void> _markAll() async {
    if (_presentation) {
      setState(() {
        _items = _items.map((n) => {...n, 'readAt': 'now'}).toList();
      });
      return;
    }
    await ref.read(notificationsRepositoryProvider).markAllRead();
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          TextButton(onPressed: _markAll, child: const Text('Mark all')),
          IconButton(onPressed: _load, icon: const Icon(CupertinoIcons.arrow_clockwise)),
        ],
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: !_loading && _error == null && _items.isEmpty,
        emptyTitle: 'Inbox is clear',
        emptyMessage: 'Announcements and reminders will show up here.',
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            if (_presentation) const DemoBanner(),
            ...vmStagger(_items.map((n) {
              final unread = n['readAt'] == null;
              final id = n['id']?.toString() ?? '';
              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: ListTile(
                  onTap: id.isEmpty ? null : () => _open(n),
                  tileColor: VmColors.card,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                    side: BorderSide(color: VmColors.line),
                  ),
                  leading: CircleAvatar(
                    backgroundColor: VmColors.brandSoft,
                    child: Icon(
                      unread
                          ? CupertinoIcons.envelope_badge
                          : CupertinoIcons.bell,
                      color: VmColors.brand,
                    ),
                  ),
                  title: Text(
                    _text(n['title']),
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  subtitle: Text(
                    '${_text(n['body'])}\n${n['createdAt'] ?? ''}',
                  ),
                  isThreeLine: true,
                  trailing: unread ? const VmChip('New', accent: true) : null,
                ),
              );
            })),
          ],
        ),
      ),
    );
  }
}

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  bool reminders = true;
  bool malayalam = false;
  bool parentShare = false;
  String? district;
  int? birthYear;
  bool _loading = true;
  String? _message;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() => _loading = false);
      return;
    }
    try {
      final res =
          await ref.read(apiClientProvider).get('/users/me/preferences');
      final data = Map<String, dynamic>.from(res['data'] as Map? ?? {});
      setState(() {
        reminders = data['streakReminders'] != false;
        malayalam = data['preferMalayalam'] == true;
        parentShare = data['parentShareEnabled'] == true;
        birthYear = (data['birthYear'] as num?)?.toInt();
        district = data['district']?.toString();
        _loading = false;
      });
      await ref
          .read(localeControllerProvider.notifier)
          .setMalayalam(malayalam);
    } catch (_) {
      setState(() => _loading = false);
    }
  }

  Future<void> _save({
    bool? streakReminders,
    bool? preferMalayalam,
    bool? parentShareEnabled,
  }) async {
    final session = ref.read(sessionProvider);
    setState(() {
      if (streakReminders != null) reminders = streakReminders;
      if (preferMalayalam != null) malayalam = preferMalayalam;
      if (parentShareEnabled != null) parentShare = parentShareEnabled;
    });
    if (preferMalayalam != null) {
      await ref
          .read(localeControllerProvider.notifier)
          .setMalayalam(preferMalayalam);
    }
    if (session.isDemo) {
      setState(() => _message = 'Demo mode — settings are local only.');
      return;
    }
    try {
      await ref.read(apiClientProvider).patch(
        '/users/me/preferences',
        data: {
          'streakReminders': reminders,
          'preferMalayalam': malayalam,
          'parentShareEnabled': parentShare,
        },
      );
      setState(() => _message = 'Saved');
    } catch (_) {
      setState(() => _message = 'Could not save settings');
    }
  }

  Future<void> _pickDistrict() async {
    final s = ref.read(appStringsProvider);
    // An empty string stands for "not set"; null means the dialog was closed.
    final picked = await showDialog<String>(
      context: context,
      builder: (context) => SimpleDialog(
        title: Text(s.t('Your district', 'നിങ്ങളുടെ ജില്ല')),
        children: [
          for (final d in ['', ...keralaDistricts])
            SimpleDialogOption(
              onPressed: () => Navigator.pop(context, d),
              child: Text(d.isEmpty ? s.t('Not set', 'നൽകിയിട്ടില്ല') : d),
            ),
        ],
      ),
    );
    if (picked == null || ref.read(sessionProvider).isDemo) return;
    final next = picked.isEmpty ? null : picked;
    try {
      await ref.read(apiClientProvider).patch('/users/me/preferences', data: {'district': next});
      if (!mounted) return;
      setState(() {
        district = next;
        _message = s.t('Saved', 'സേവ് ചെയ്തു');
      });
    } catch (_) {
      if (mounted) setState(() => _message = s.t('Could not save', 'സേവ് ചെയ്യാനായില്ല'));
    }
  }

  Future<void> _pickBirthYear() async {
    final s = ref.read(appStringsProvider);
    // Write-once: the server refuses a different value, so do not offer one.
    if (birthYear != null) {
      setState(() => _message = s.birthYearLocked);
      return;
    }
    final now = DateTime.now().year;
    final picked = await showDialog<int>(
      context: context,
      builder: (context) => SimpleDialog(
        title: Text(s.t('Year you were born', 'ജനിച്ച വർഷം')),
        children: [
          SizedBox(
            height: 320,
            width: 280,
            child: ListView(
              children: [
                for (var y = now - 3; y >= now - 80; y--)
                  ListTile(
                    title: Text('$y'),
                    selected: y == birthYear,
                    onTap: () => Navigator.pop(context, y),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
    if (picked == null || ref.read(sessionProvider).isDemo) return;
    if (!mounted) return;
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        content: Text(s.birthYearConfirm(picked)),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(s.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(s.birthYearSave),
          ),
        ],
      ),
    );
    if (sure != true) return;
    try {
      await ref.read(apiClientProvider).patch('/users/me/preferences', data: {'birthYear': picked});
      setState(() {
        birthYear = picked;
        _message = s.t('Saved', 'സേവ് ചെയ്തു');
      });
      // Ad settings and the limited-mode banner depend on age.
      ref.invalidate(adsConfigProvider);
      ref.invalidate(rolesProvider);
    } catch (e) {
      final locked = e is DioException && e.response?.statusCode == 409;
      setState(
        () => _message = locked
            ? s.birthYearLocked
            : s.t('Could not save', 'സേവ് ചെയ്യാനായില്ല'),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    final managed = ref.watch(rolesProvider).valueOrNull?.managed ?? false;
    final s = ref.watch(appStringsProvider);
    if (_loading) {
      return const Scaffold(body: SafeArea(child: VmLoading()));
    }
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Settings')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (session.isDemo) const DemoBanner(),
          if (_message != null) ...[
            VmChip(_message!, accent: true),
            const SizedBox(height: 10),
          ],
          ListTile(
            leading: const Icon(CupertinoIcons.bell),
            title: Text(s.t('Notification settings', 'അറിയിപ്പ് ക്രമീകരണങ്ങൾ')),
            subtitle: Text(
              s.t('Choose categories and quiet hours', 'വിഭാഗങ്ങളും നിശബ്ദ സമയവും'),
            ),
            trailing: const Icon(CupertinoIcons.chevron_forward),
            onTap: () => context.push('/settings/notifications'),
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          const SizedBox(height: 10),
          SwitchListTile(
            value: reminders,
            onChanged: (v) => _save(streakReminders: v),
            title: const Text('Daily streak reminders'),
            subtitle: const Text('Push a gentle nudge each evening'),
            activeThumbColor: VmColors.brand,
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          const SizedBox(height: 10),
          ListTile(
            leading: const Icon(CupertinoIcons.arrow_down_circle),
            title: Text(s.t('Data and downloads', 'ഡാറ്റയും ഡൗൺലോഡുകളും')),
            subtitle: Text(
              s.t('Data saver and saved files', 'ഡാറ്റ സേവറും സേവ് ചെയ്ത ഫയലുകളും'),
            ),
            trailing: const Icon(CupertinoIcons.chevron_forward),
            onTap: () => context.push('/settings/data'),
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          const SizedBox(height: 10),
          SwitchListTile(
            value: malayalam,
            onChanged: (v) => _save(preferMalayalam: v),
            title: const Text('Prefer Malayalam where available'),
            subtitle: const Text('Bilingual content when published'),
            activeThumbColor: VmColors.brand,
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          const SizedBox(height: 10),
          SwitchListTile(
            value: parentShare,
            onChanged: (v) => _save(parentShareEnabled: v),
            title: const Text('Share progress with parent'),
            subtitle: const Text('Attendance, fees, weekly score'),
            activeThumbColor: VmColors.brand,
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          const SizedBox(height: 10),
          const AppearanceSettings(),
          const SizedBox(height: 12),
          const CareSettings(),
          const SizedBox(height: 10),
          ListTile(
            onTap: _pickDistrict,
            title: Text(s.t('Your district', 'നിങ്ങളുടെ ജില്ല')),
            subtitle: Text(
              district ??
                  s.t('Set it to appear on your district leaderboard.', 'ജില്ലാ ലീഡർബോർഡിൽ വരാൻ ജില്ല നൽകുക.'),
            ),
            trailing: const Icon(CupertinoIcons.chevron_forward),
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          const SizedBox(height: 10),
          if (!managed) ListTile(
            onTap: _pickBirthYear,
            title: Text(s.t('Year of birth', 'ജനിച്ച വർഷം')),
            subtitle: Text(
              birthYear == null
                  ? s.t('Not set. Learners under 18 get extra privacy protection.', 'നൽകിയിട്ടില്ല. 18 വയസ്സിൽ താഴെയുള്ളവർക്ക് അധിക സ്വകാര്യത സംരക്ഷണം.')
                  : '$birthYear',
            ),
            trailing: const Icon(CupertinoIcons.chevron_forward),
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          // A child profile has no account of its own to sign out of or delete.
          if (!managed) ...[
            const SizedBox(height: 10),
            ListTile(
              leading: const Icon(CupertinoIcons.device_phone_portrait),
              title: Text(
                ref.watch(appStringsProvider).t(
                      'Signed-in devices',
                      'സൈൻ ഇൻ ചെയ്ത ഉപകരണങ്ങൾ',
                    ),
              ),
              onTap: () => context.push('/devices'),
            ),
            const DeleteAccountTile(),
          ],
        ],
      ),
    );
  }
}

class SearchScreen extends ConsumerStatefulWidget {
  const SearchScreen({super.key});

  @override
  ConsumerState<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends ConsumerState<SearchScreen> {
  String q = '';
  List<String> _results = const [];
  // Live results keep what is needed to open them; demo results are text only.
  List<Map<String, String>> _hits = const [];
  Timer? _debounce;
  int _seq = 0;
  final _field = TextEditingController();
  List<String> _recent = const [];

  @override
  void initState() {
    super.initState();
    RecentSearches.load().then((v) {
      if (mounted) setState(() => _recent = v);
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _field.dispose();
    super.dispose();
  }

  /// The app screen for a search hit.
  String? _routeFor(Map<String, String> h) => switch (h['type']) {
        'quiz' => '/quiz/${h['id']}',
        'mock' => '/mock-test/${h['id']}',
        'material' => '/materials/${h['id']}',
        'blog' => '/blogs',
        'exam' => '/learn/track/${h['slug']}',
        _ => null,
      };

  Future<void> _remember(String term) async {
    final next = await RecentSearches.add(_recent, term);
    if (mounted) setState(() => _recent = next);
  }

  void _use(String term) {
    _field.text = term;
    setState(() => q = term);
    _remember(term);
    _search(term);
  }
  bool _loading = false;
  String? _error;

  Future<void> _search(String query) async {
    final session = ref.read(sessionProvider);
    if (session.isDemo) {
      setState(() {
        _loading = false;
        _error = null;
        _results = PresentationData.searchSuggestions
            .where((s) => s.toLowerCase().contains(query.toLowerCase()))
            .toList();
      });
      return;
    }
    if (query.trim().isEmpty) {
      _seq++;
      setState(() {
        _hits = const [];
        _results = const [];
        _loading = false;
        _error = null;
      });
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    final seq = ++_seq;
    try {
      final res = await ref.read(apiClientProvider).get(
        '/search',
        query: {'q': query.trim(), 'limit': '20'},
      );
      // A slower, older answer must not replace a newer one.
      if (!mounted || seq != _seq) return;
      final data = res['data'];
      final items = data is Map && data['items'] is List
          ? data['items'] as List
          : const [];
      final hits = <Map<String, String>>[
        for (final m in items.whereType<Map>())
          if ('${m['title'] ?? ''}'.isNotEmpty)
            {
              'title': '${m['title']}',
              'type': '${m['type'] ?? ''}',
              'id': '${m['id'] ?? ''}',
              'slug': '${m['slug'] ?? ''}',
            },
      ];
      setState(() {
        _hits = hits;
        _results = [for (final h in hits) h['title']!];
        _loading = false;
      });
    } catch (_) {
      if (!mounted || seq != _seq) return;
      setState(() {
        _hits = const [];
        _results = const [];
        _loading = false;
        _error = 'Search is unavailable right now.';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = ref.watch(sessionProvider);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(title: const Text('Search')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (session.isDemo) const DemoBanner(),
          TextField(
            controller: _field,
            autofocus: true,
            textInputAction: TextInputAction.search,
            onSubmitted: _remember,
            decoration: const InputDecoration(
              hintText: 'Topics, mocks, fees, materials…',
              prefixIcon: Icon(CupertinoIcons.search),
            ),
            onChanged: (v) {
              setState(() => q = v);
              _debounce?.cancel();
              _debounce = Timer(
                const Duration(milliseconds: 300),
                () => _search(v),
              );
            },
          ),
          const SizedBox(height: 16),
          if (q.isEmpty && _recent.isNotEmpty) ...[
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Recent searches',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                TextButton(
                  onPressed: () async {
                    await RecentSearches.clear();
                    if (mounted) setState(() => _recent = const []);
                  },
                  child: const Text('Clear'),
                ),
              ],
            ),
            for (final term in _recent)
              ListTile(
                leading: Icon(CupertinoIcons.clock, color: VmColors.muted),
                title: Text(term),
                onTap: () => _use(term),
              ),
            const SizedBox(height: 16),
          ],
          if (_loading) const VmLoading(),
          if (_error != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text(
                _error!,
                style: TextStyle(color: VmColors.danger),
              ),
            ),
          if (!_loading &&
              _error == null &&
              _results.isEmpty &&
              q.trim().isNotEmpty)
            Text(
              'No results for “$q”.',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
          if (!_loading && _error == null && _results.isEmpty && q.isEmpty)
            Text(
              session.isDemo
                  ? 'Try PSC, banking, or mock tests.'
                  : 'Search quizzes, mocks, materials, blogs, and exams.',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
          ...List.generate(_results.length, (i) {
            final s = _results[i];
            final hit = i < _hits.length ? _hits[i] : null;
            final route = hit == null ? null : _routeFor(hit);
            return ListTile(
              leading: Icon(
                route == null
                    ? CupertinoIcons.arrow_up_left
                    : CupertinoIcons.arrow_right_circle,
                color: VmColors.muted,
              ),
              title: Text(s),
              subtitle: hit == null ? null : Text(hit['type']!),
              tileColor: VmColors.card,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
                side: BorderSide(color: VmColors.line),
              ),
              onTap: () {
                _remember(q.trim().isEmpty ? s : q.trim());
                if (route != null) {
                  context.push(route);
                } else {
                  _use(s);
                }
              },
            );
          }),
        ],
      ),
    );
  }
}
