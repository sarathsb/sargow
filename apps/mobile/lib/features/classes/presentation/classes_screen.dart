import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../../live/data/live_api.dart';
import '../../live/presentation/live_coming_soon.dart';
import '../../live/presentation/live_widgets.dart';
import 'classes_demo.dart';

/// Classes tab: live group classes and webinars, verified teachers to book for
/// 1:1 sessions, and the student's own bookings.
class ClassesScreen extends ConsumerStatefulWidget {
  const ClassesScreen({super.key});

  @override
  ConsumerState<ClassesScreen> createState() => _ClassesScreenState();
}

class _ClassesScreenState extends ConsumerState<ClassesScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    if (ref.watch(sessionProvider).isDemo) return const DemoClassesScreen();
    if (!ref.watch(liveClassesEnabledProvider)) return const LiveComingSoon();
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Online classes', 'ഓൺലൈൻ ക്ലാസുകൾ'))),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
            child: VmPillTabs(
              labels: [
                s.t('Live classes', 'ലൈവ് ക്ലാസുകൾ'),
                s.t('Teachers', 'അധ്യാപകർ'),
                s.t('My classes', 'എന്റെ ക്ലാസുകൾ'),
              ],
              selected: _tab,
              onSelected: (i) => setState(() => _tab = i),
            ),
          ),
          Expanded(
            child: IndexedStack(
              index: _tab,
              children: const [
                _LiveClassesTab(),
                _TeachersTab(),
                _MyClassesTab(),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _LiveClassesTab extends ConsumerStatefulWidget {
  const _LiveClassesTab();

  @override
  ConsumerState<_LiveClassesTab> createState() => _LiveClassesTabState();
}

class _LiveClassesTabState extends ConsumerState<_LiveClassesTab> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = _items.isEmpty;
      _error = null;
    });
    try {
      final items = await ref.read(liveApiProvider).liveClasses();
      if (mounted) setState(() => _items = items);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return AsyncStateView(
      loading: _loading,
      error: _error,
      onRetry: _load,
      isEmpty: _items.isEmpty,
      emptyTitle: s.t('No live classes scheduled', 'ലൈവ് ക്ലാസുകൾ ഇപ്പോൾ ഇല്ല'),
      emptyMessage: s.t(
        'New group classes and webinars appear here. You can also book a teacher for a 1:1 class.',
        'പുതിയ ഗ്രൂപ്പ് ക്ലാസുകളും വെബിനാറുകളും ഇവിടെ കാണാം. ഒരു അധ്യാപകനെ 1:1 ക്ലാസിനും ബുക്ക് ചെയ്യാം.',
      ),
      child: RefreshIndicator(
        onRefresh: _load,
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
          itemCount: _items.length,
          separatorBuilder: (_, _) => const SizedBox(height: 10),
          itemBuilder: (context, i) {
            final c = _items[i];
            final seats = c['seatsLeft'] as int? ?? 0;
            final mine = c['myBooking'] as Map?;
            return VmReveal(index: i, child: SessionCard(
              session: c,
              onTap: () async {
                await context.push('/classes/live/${c['id']}');
                _load();
              },
              footer: mine != null
                  ? (mine['status'] == 'CONFIRMED'
                        ? s.t("You're enrolled", 'നിങ്ങൾ ചേർന്നു')
                        : s.t('Payment pending', 'പണമടയ്ക്കാനുണ്ട്'))
                  : '${rupees(c['priceInPaise'] as num? ?? 0)} · ${seats == 0 ? s.t('Full', 'സീറ്റില്ല') : s.t('$seats seats left', '$seats സീറ്റ് ബാക്കി')}',
            ));
          },
        ),
      ),
    );
  }
}

class _TeachersTab extends ConsumerStatefulWidget {
  const _TeachersTab();

  @override
  ConsumerState<_TeachersTab> createState() => _TeachersTabState();
}

class _TeachersTabState extends ConsumerState<_TeachersTab> {
  static const _languages = ['Malayalam', 'English', 'Hindi', 'Tamil'];
  final _search = TextEditingController();
  Timer? _debounce;
  String? _language;
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final items = await ref
          .read(liveApiProvider)
          .teachers(search: _search.text.trim(), language: _language);
      if (mounted) setState(() => _items = items);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
          child: TextField(
            controller: _search,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              prefixIcon: const Icon(CupertinoIcons.search),
              hintText: s.t(
                'Subject, class or teacher',
                'വിഷയം, ക്ലാസ് അല്ലെങ്കിൽ അധ്യാപകൻ',
              ),
            ),
            onChanged: (_) {
              _debounce?.cancel();
              _debounce = Timer(const Duration(milliseconds: 400), _load);
            },
            onSubmitted: (_) => _load(),
          ),
        ),
        SizedBox(
          height: 40,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 20),
            children: [
              for (final lang in [null, ..._languages])
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    label: Text(lang ?? s.t('Any language', 'ഏത് ഭാഷയും')),
                    selected: _language == lang,
                    onSelected: (_) {
                      setState(() => _language = lang);
                      _load();
                    },
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: AsyncStateView(
            loading: _loading,
            error: _error,
            onRetry: _load,
            isEmpty: _items.isEmpty,
            emptyTitle: s.t('No teachers found', 'അധ്യാപകരെ കണ്ടെത്തിയില്ല'),
            emptyMessage: s.t(
              'Try another subject or language.',
              'മറ്റൊരു വിഷയമോ ഭാഷയോ നോക്കൂ.',
            ),
            child: RefreshIndicator(
              onRefresh: _load,
              child: ListView.separated(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
                itemCount: _items.length,
                separatorBuilder: (_, _) => const SizedBox(height: 10),
                itemBuilder: (context, i) => VmReveal(index: i, child: TeacherCard(
                  teacher: _items[i],
                  t: s.t,
                  onTap: () =>
                      context.push('/classes/teacher/${_items[i]['id']}')),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _MyClassesTab extends ConsumerStatefulWidget {
  const _MyClassesTab();

  @override
  ConsumerState<_MyClassesTab> createState() => _MyClassesTabState();
}

class _MyClassesTabState extends ConsumerState<_MyClassesTab> {
  int _scope = 0;
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final items = await ref
          .read(liveApiProvider)
          .myBookings(_scope == 0 ? 'upcoming' : 'past');
      if (mounted) setState(() => _items = items);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 4),
          child: SegmentedButton<int>(
            segments: [
              ButtonSegment(
                value: 0,
                label: Text(s.t('Upcoming', 'വരാനിരിക്കുന്നവ')),
              ),
              ButtonSegment(value: 1, label: Text(s.t('Past', 'കഴിഞ്ഞവ'))),
            ],
            selected: {_scope},
            onSelectionChanged: (v) {
              setState(() {
                _scope = v.first;
                _loading = true;
              });
              _load();
            },
          ),
        ),
        Expanded(
          child: AsyncStateView(
            loading: _loading,
            error: _error,
            onRetry: _load,
            isEmpty: _items.isEmpty,
            emptyTitle: _scope == 0
                ? s.t('No classes booked', 'ക്ലാസുകൾ ബുക്ക് ചെയ്തിട്ടില്ല')
                : s.t('No past classes', 'കഴിഞ്ഞ ക്ലാസുകൾ ഇല്ല'),
            emptyMessage: s.t(
              'Book a teacher or join a live class to see it here.',
              'ഒരു അധ്യാപകനെ ബുക്ക് ചെയ്യൂ അല്ലെങ്കിൽ ലൈവ് ക്ലാസിൽ ചേരൂ.',
            ),
            child: RefreshIndicator(
              onRefresh: _load,
              child: ListView.separated(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
                itemCount: _items.length,
                separatorBuilder: (_, _) => const SizedBox(height: 10),
                itemBuilder: (context, i) {
                  final b = _items[i];
                  return VmReveal(index: i, child: SessionCard(
                    session: Map<String, dynamic>.from(b['session'] as Map),
                    trailing: StatusPill.forBooking(b['status'] as String, s.t),
                    onTap: () async {
                      await context.push('/classes/booking/${b['id']}');
                      _load();
                    },
                  ));
                },
              ),
            ),
          ),
        ),
      ],
    );
  }
}

/// Small helper used by detail screens for a labelled row.
class InfoLine extends StatelessWidget {
  const InfoLine(this.icon, this.text, {super.key});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: VmColors.teal),
          const SizedBox(width: 10),
          Expanded(
            child: Text(text, style: TextStyle(color: VmColors.inkSoft)),
          ),
        ],
      ),
    );
  }
}
