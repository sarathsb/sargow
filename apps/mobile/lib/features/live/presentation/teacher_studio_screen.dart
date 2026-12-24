import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../../core/catalog/education_catalog.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../learn/data/learn_repository.dart';
import '../data/live_api.dart';
import 'live_widgets.dart';

import '../../../core/ui/loading.dart';
const _weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const _languages = [
  'Malayalam',
  'English',
  'Hindi',
  'Tamil',
  'Arabic',
  'German',
];

/// Teach on Sargow: apply, then manage schedule, hours and prices.
class TeacherStudioScreen extends ConsumerStatefulWidget {
  const TeacherStudioScreen({super.key});

  @override
  ConsumerState<TeacherStudioScreen> createState() =>
      _TeacherStudioScreenState();
}

class _TeacherStudioScreenState extends ConsumerState<TeacherStudioScreen> {
  Map<String, dynamic>? _profile;
  Map<String, dynamic>? _summary;
  bool _loading = true;
  bool _editing = false;
  String? _error;
  int _tab = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _error = null);
    try {
      final api = ref.read(liveApiProvider);
      final profile = await api.myTeacherProfile();
      final summary = profile == null ? null : await api.teacherSummary();
      if (mounted) {
        setState(() {
          _profile = profile;
          _summary = summary;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    if (ref.watch(sessionProvider).isDemo) {
      return Scaffold(
        appBar: AppBar(title: Text(s.t('Teach on Sargow', 'Sargow-ൽ പഠിപ്പിക്കുക'))),
        body: Center(
          child: VmComingSoon(
            icon: CupertinoIcons.lock,
            title: s.t('Sign in to use this', 'ഇത് ഉപയോഗിക്കാൻ സൈൻ ഇൻ ചെയ്യുക'),
            message: s.t(
              'It needs your account, so demo mode leaves it out.',
              'ഇതിന് അക്കൗണ്ട് വേണം, അതിനാൽ ഡെമോയിൽ ഇല്ല.',
            ),
          ),
        ),
      );
    }

    final p = _profile;
    final status = p?['status'] as String?;
    return Scaffold(
      appBar: AppBar(
        title: Text(
          s.t('Teach on Sargow', 'Sargow-ൽ പഠിപ്പിക്കുക'),
        ),
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: p == null || _editing
            ? _ProfileForm(
                profile: p,
                onSaved: () {
                  setState(() => _editing = false);
                  _load();
                },
                onCancel: p == null
                    ? null
                    : () => setState(() => _editing = false),
              )
            : status != 'VERIFIED'
            ? _StatusView(
                profile: p,
                onEdit: () => setState(() => _editing = true),
                onChanged: _load,
              )
            : Column(
                children: [
                  _SummaryStrip(summary: _summary, s: s),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
                    child: VmPillTabs(
                      labels: [
                        s.t('Schedule', 'ഷെഡ്യൂൾ'),
                        s.t('Hours', 'സമയം'),
                        s.t('Prices', 'നിരക്ക്'),
                      ],
                      selected: _tab,
                      onSelected: (i) => setState(() => _tab = i),
                    ),
                  ),
                  Expanded(
                    child: IndexedStack(
                      index: _tab,
                      children: [
                        const _ScheduleTab(),
                        _HoursTab(profile: p, onSaved: _load),
                        _PricesTab(profile: p, onChanged: _load),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: TextButton(
                      onPressed: () => setState(() => _editing = true),
                      child: Text(s.t('Edit profile', 'പ്രൊഫൈൽ മാറ്റുക')),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class _SummaryStrip extends StatelessWidget {
  const _SummaryStrip({required this.summary, required this.s});
  final Map<String, dynamic>? summary;
  final AppStrings s;

  @override
  Widget build(BuildContext context) {
    final m = summary ?? const {};
    Widget cell(String value, String label) => Expanded(
      child: Column(
        children: [
          Text(
            value,
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w600,
              color: Colors.white,
            ),
          ),
          Text(
            label,
            style: const TextStyle(fontSize: 11, color: VmColors.onNavyMuted),
          ),
        ],
      ),
    );
    return Container(
      margin: const EdgeInsets.fromLTRB(20, 8, 20, 8),
      padding: const EdgeInsets.symmetric(vertical: 14),
      decoration: BoxDecoration(
        color: VmColors.navy,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          cell('${m['upcomingSessions'] ?? 0}', s.t('Upcoming', 'വരാനുള്ളവ')),
          cell('${m['completedSessions'] ?? 0}', s.t('Taught', 'പഠിപ്പിച്ചവ')),
          cell(
            (m['ratingCount'] ?? 0) == 0
                ? '—'
                : '★ ${(m['ratingAvg'] as num).toStringAsFixed(1)}',
            s.t('Rating', 'റേറ്റിംഗ്'),
          ),
          cell(
            rupees(m['earningsInPaise'] as num? ?? 0).replaceAll('Free', '₹0'),
            s.t('Earned', 'വരുമാനം'),
          ),
        ],
      ),
    );
  }
}

class _StatusView extends ConsumerWidget {
  const _StatusView({
    required this.profile,
    required this.onEdit,
    required this.onChanged,
  });
  final Map<String, dynamic> profile;
  final VoidCallback onEdit;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final status = profile['status']?.toString() ?? '';
    final (title, body, icon) = switch (status) {
      'PENDING' => (
        s.t('Application under review', 'അപേക്ഷ പരിശോധനയിലാണ്'),
        s.t(
          'Our team checks every teacher before students can book them. You will get a notification when it is done. Meanwhile, set your hours and prices so you are ready.',
          'വിദ്യാർത്ഥികൾക്ക് ബുക്ക് ചെയ്യാനാകുന്നതിന് മുമ്പ് ഞങ്ങൾ ഓരോ അധ്യാപകനെയും പരിശോധിക്കും. പൂർത്തിയാകുമ്പോൾ അറിയിക്കും.',
        ),
        CupertinoIcons.hourglass,
      ),
      'REJECTED' => (
        s.t('Changes needed', 'മാറ്റങ്ങൾ ആവശ്യമാണ്'),
        '${profile['statusReason'] ?? ''}\n\n${s.t('Update your profile and it goes back for review.', 'പ്രൊഫൈൽ പുതുക്കിയാൽ വീണ്ടും പരിശോധിക്കും.')}',
        CupertinoIcons.square_pencil_fill,
      ),
      _ => (
        s.t('Profile suspended', 'പ്രൊഫൈൽ താൽക്കാലികമായി നിർത്തി'),
        '${profile['statusReason'] ?? ''}\n\n${s.t('Contact support if you think this is a mistake.', 'തെറ്റാണെന്ന് തോന്നുന്നെങ്കിൽ സപ്പോർട്ടിനെ ബന്ധപ്പെടുക.')}',
        CupertinoIcons.nosign,
      ),
    };
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
      children: [
        Icon(icon, size: 48, color: VmColors.teal),
        const SizedBox(height: 12),
        Text(
          title,
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.headlineSmall,
        ),
        const SizedBox(height: 8),
        Text(
          body,
          textAlign: TextAlign.center,
          style: TextStyle(height: 1.5, color: VmColors.inkSoft),
        ),
        const SizedBox(height: 20),
        if (status != 'SUSPENDED')
          FilledButton(
            onPressed: onEdit,
            child: Text(s.t('Edit profile', 'പ്രൊഫൈൽ മാറ്റുക')),
          ),
        if (status == 'PENDING') ...[
          const SizedBox(height: 24),
          _HoursTab(profile: profile, onSaved: onChanged, shrinkWrap: true),
          const SizedBox(height: 12),
          _PricesTab(profile: profile, onChanged: onChanged, shrinkWrap: true),
        ],
      ],
    );
  }
}

class _ProfileForm extends ConsumerStatefulWidget {
  const _ProfileForm({
    required this.profile,
    required this.onSaved,
    this.onCancel,
  });
  final Map<String, dynamic>? profile;
  final VoidCallback onSaved;
  final VoidCallback? onCancel;

  @override
  ConsumerState<_ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends ConsumerState<_ProfileForm> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController _headline;
  late final TextEditingController _bio;
  late final TextEditingController _subjects;
  late final TextEditingController _quals;
  late final TextEditingController _years;
  late Set<String> _levelSet;

  /// Codes and names of the groups a teacher can pick: the server's list, or
  /// the built-in one while it loads. A group already chosen always shows.
  List<(String, String)> _levelChoices(AppStrings s) {
    final loaded = levelsFromApi(ref.watch(groupsProvider).valueOrNull ?? const []);
    final groups = loaded.isEmpty ? educationLevels : loaded;
    final known = {for (final g in groups) g.code};
    return [
      for (final g in groups) (g.code, s.t(g.en, g.ml)),
      for (final code in _levelSet)
        if (!known.contains(code)) (code, code),
    ];
  }
  late Set<String> _langSet;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final p = widget.profile ?? const {};
    _headline = TextEditingController(text: p['headline'] as String? ?? '');
    _bio = TextEditingController(text: p['bio'] as String? ?? '');
    _subjects = TextEditingController(
      text: (p['subjects'] as List? ?? const []).join(', '),
    );
    _quals = TextEditingController(
      text: (p['qualifications'] as List? ?? const [])
          .map(
            (q) => [
              q['title'],
              q['institution'],
              q['year'],
            ].where((v) => v != null).join(', '),
          )
          .join('\n'),
    );
    _years = TextEditingController(text: '${p['experienceYears'] ?? ''}');
    _levelSet = {...(p['levels'] as List? ?? const []).cast<String>()};
    _langSet = {...(p['languages'] as List? ?? const []).cast<String>()};
  }

  @override
  void dispose() {
    for (final c in [_headline, _bio, _subjects, _quals, _years]) {
      c.dispose();
    }
    super.dispose();
  }

  List<Map<String, dynamic>> _parseQuals() {
    final out = <Map<String, dynamic>>[];
    for (final line in _quals.text.split('\n')) {
      final parts = line
          .split(',')
          .map((p) => p.trim())
          .where((p) => p.isNotEmpty)
          .toList();
      if (parts.isEmpty) continue;
      final year = int.tryParse(parts.last);
      final rest = year == null ? parts : parts.sublist(0, parts.length - 1);
      out.add({
        'title': rest.isEmpty ? parts.first : rest.first,
        if (rest.length > 1) 'institution': rest.sublist(1).join(', '),
        'year': ?year,
      });
    }
    return out;
  }

  Future<void> _save() async {
    final s = ref.read(appStringsProvider);
    if (!_form.currentState!.validate()) return;
    if (_langSet.isEmpty || _levelSet.isEmpty) {
      setState(
        () => _error = s.t(
          'Pick at least one level and one language.',
          'കുറഞ്ഞത് ഒരു ലെവലും ഒരു ഭാഷയും തിരഞ്ഞെടുക്കുക.',
        ),
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(liveApiProvider).saveTeacherProfile({
        'headline': _headline.text.trim(),
        'bio': _bio.text.trim(),
        'qualifications': _parseQuals(),
        'experienceYears': int.tryParse(_years.text.trim()) ?? 0,
        'subjects': _subjects.text
            .split(',')
            .map((x) => x.trim())
            .where((x) => x.length >= 2)
            .toList(),
        'levels': _levelSet.toList(),
        'languages': _langSet.toList(),
      });
      widget.onSaved();
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    String? required(String? v, int min) => (v ?? '').trim().length < min
        ? s.t('At least $min characters', 'കുറഞ്ഞത് $min അക്ഷരം')
        : null;
    return Form(
      key: _form,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 32),
        children: [
          if (widget.profile == null) ...[
            Text(
              s.t(
                'Teach students across Kerala',
                'കേരളത്തിലുടനീളമുള്ള വിദ്യാർത്ഥികളെ പഠിപ്പിക്കൂ',
              ),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 6),
            Text(
              s.t(
                'Tell students who you are. Our team verifies every teacher before they appear in search. Students never see your phone number or email.',
                'നിങ്ങളെക്കുറിച്ച് പറയൂ. തിരയലിൽ കാണിക്കുന്നതിന് മുമ്പ് ഓരോ അധ്യാപകനെയും ഞങ്ങൾ പരിശോധിക്കും. നിങ്ങളുടെ ഫോൺ നമ്പറോ ഇമെയിലോ വിദ്യാർത്ഥികൾ കാണില്ല.',
              ),
              style: TextStyle(color: VmColors.inkSoft, height: 1.5),
            ),
            const SizedBox(height: 16),
          ],
          TextFormField(
            controller: _headline,
            maxLength: 120,
            decoration: InputDecoration(
              labelText: s.t('Headline', 'തലക്കെട്ട്'),
              hintText: 'Physics teacher for Class 10 and Plus Two',
            ),
            validator: (v) => required(v, 5),
          ),
          TextFormField(
            controller: _bio,
            maxLength: 2000,
            maxLines: 5,
            decoration: InputDecoration(
              labelText: s.t('About you', 'നിങ്ങളെക്കുറിച്ച്'),
            ),
            validator: (v) => required(v, 20),
          ),
          TextFormField(
            controller: _subjects,
            decoration: InputDecoration(
              labelText: s.t(
                'Subjects (comma separated)',
                'വിഷയങ്ങൾ (കോമ ഇട്ട്)',
              ),
              hintText: 'Physics, Mathematics',
            ),
            validator: (v) => required(v, 2),
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _years,
            keyboardType: TextInputType.number,
            decoration: InputDecoration(
              labelText: s.t('Years of teaching', 'അധ്യാപന പരിചയം (വർഷം)'),
            ),
            validator: (v) {
              final n = int.tryParse((v ?? '').trim());
              return n == null || n < 0 || n > 60
                  ? s.t('Enter a number', 'ഒരു സംഖ്യ നൽകുക')
                  : null;
            },
          ),
          const SizedBox(height: 12),
          TextFormField(
            controller: _quals,
            maxLines: 3,
            decoration: InputDecoration(
              labelText: s.t(
                'Qualifications, one per line',
                'യോഗ്യതകൾ, ഓരോ വരിയിലും ഒന്ന്',
              ),
              hintText: 'M.Sc Physics, University of Kerala, 2014\nB.Ed',
            ),
          ),
          const SizedBox(height: 16),
          Text(
            s.t('Levels you teach', 'പഠിപ്പിക്കുന്ന ലെവലുകൾ'),
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final (l, label) in _levelChoices(s))
                FilterChip(
                  label: Text(label),
                  selected: _levelSet.contains(l),
                  onSelected: (on) => setState(
                    () => on ? _levelSet.add(l) : _levelSet.remove(l),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            s.t('Languages', 'ഭാഷകൾ'),
            style: Theme.of(context).textTheme.titleSmall,
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final l in _languages)
                FilterChip(
                  label: Text(l),
                  selected: _langSet.contains(l),
                  onSelected: (on) =>
                      setState(() => on ? _langSet.add(l) : _langSet.remove(l)),
                ),
            ],
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: VmColors.danger)),
          ],
          const SizedBox(height: 20),
          FilledButton(
            onPressed: _busy ? null : _save,
            child: VmBusy(busy: _busy, child: Text(
              _busy
                  ? s.t('Saving…', 'സേവ് ചെയ്യുന്നു…')
                  : widget.profile == null
                  ? s.t('Send for review', 'പരിശോധനയ്ക്ക് അയയ്ക്കുക')
                  : s.t('Save', 'സേവ് ചെയ്യുക'),
            )),
          ),
          if (widget.onCancel != null)
            TextButton(
              onPressed: widget.onCancel,
              child: Text(s.t('Cancel', 'റദ്ദാക്കുക')),
            ),
        ],
      ),
    );
  }
}

class _ScheduleTab extends ConsumerStatefulWidget {
  const _ScheduleTab();

  @override
  ConsumerState<_ScheduleTab> createState() => _ScheduleTabState();
}

class _ScheduleTabState extends ConsumerState<_ScheduleTab> {
  List<Map<String, dynamic>> _items = const [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final items = await ref.read(liveApiProvider).teacherSessions('upcoming');
      if (mounted) setState(() => _items = items);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _join(String id) async {
    try {
      final res = await ref.read(liveApiProvider).join(id);
      await openRoom(res['url'] as String);
    } catch (e) {
      if (mounted) showMessage(context, apiMessage(e));
    }
  }

  Future<void> _cancel(Map<String, dynamic> session) async {
    final s = ref.read(appStringsProvider);
    final ok = await confirmDialog(
      context,
      title: s.t('Cancel this session?', 'ഈ ക്ലാസ് റദ്ദാക്കണോ?'),
      message: s.t(
        'Every student is told and refunded in full.',
        'എല്ലാ വിദ്യാർത്ഥികളെയും അറിയിക്കും, മുഴുവൻ തുകയും തിരികെ നൽകും.',
      ),
      confirm: s.t('Cancel session', 'റദ്ദാക്കുക'),
      cancel: s.t('Keep it', 'വേണ്ട'),
    );
    if (!ok) return;
    try {
      await ref
          .read(liveApiProvider)
          .cancelSession(session['id'] as String, 'Cancelled by the teacher');
      await _load();
    } catch (e) {
      if (mounted) showMessage(context, apiMessage(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Stack(
      children: [
        AsyncStateView(
          loading: _loading,
          error: _error,
          onRetry: _load,
          isEmpty: _items.isEmpty,
          emptyTitle: s.t('Nothing scheduled', 'ഷെഡ്യൂൾ ഇല്ല'),
          emptyMessage: s.t(
            'Students book you from your free hours, or you can schedule a group class.',
            'നിങ്ങളുടെ ഒഴിവ് സമയത്ത് വിദ്യാർത്ഥികൾ ബുക്ക് ചെയ്യും, അല്ലെങ്കിൽ ഗ്രൂപ്പ് ക്ലാസ് ഷെഡ്യൂൾ ചെയ്യാം.',
          ),
          child: RefreshIndicator(
            onRefresh: _load,
            child: ListView.separated(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 96),
              itemCount: _items.length,
              separatorBuilder: (_, _) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final session = _items[i];
                final students = (session['students'] as List? ?? const [])
                    .cast<Map>();
                final booked = students
                    .where((b) => b['status'] == 'CONFIRMED')
                    .map((b) => b['name'])
                    .toList();
                final open = (session['join'] as Map?)?['open'] == true;
                return VmCard(
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          VmChip(kindLabels[session['kind']] ?? 'Class'),
                          const Spacer(),
                          Text(
                            whenLabel(session['startsAt']),
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: VmColors.ink,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        session['title'] as String,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        booked.isEmpty
                            ? s.t('No students yet', 'ഇതുവരെ വിദ്യാർത്ഥികളില്ല')
                            : '${booked.length}/${session['capacity']} · ${booked.take(4).join(', ')}',
                        style: TextStyle(
                          fontSize: 12,
                          color: VmColors.muted,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        children: [
                          FilledButton.icon(
                            onPressed: open
                                ? () => _join(session['id'] as String)
                                : null,
                            icon: const Icon(CupertinoIcons.videocam, size: 18),
                            label: Text(s.t('Start', 'തുടങ്ങുക')),
                          ),
                          const SizedBox(width: 8),
                          TextButton(
                            onPressed: () => _cancel(session),
                            child: Text(s.t('Cancel', 'റദ്ദാക്കുക')),
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ),
        Positioned(
          right: 20,
          bottom: 16,
          child: FloatingActionButton.extended(
            onPressed: () async {
              final created = await showModalBottomSheet<bool>(
                context: context,
                isScrollControlled: true,
                backgroundColor: VmColors.surface,
                builder: (_) => const _ScheduleClassSheet(),
              );
              if (created == true) _load();
            },
            icon: const Icon(CupertinoIcons.add),
            label: Text(s.t('Group class', 'ഗ്രൂപ്പ് ക്ലാസ്')),
          ),
        ),
      ],
    );
  }
}

class _ScheduleClassSheet extends ConsumerStatefulWidget {
  const _ScheduleClassSheet();

  @override
  ConsumerState<_ScheduleClassSheet> createState() =>
      _ScheduleClassSheetState();
}

class _ScheduleClassSheetState extends ConsumerState<_ScheduleClassSheet> {
  final _title = TextEditingController();
  final _subject = TextEditingController();
  final _seats = TextEditingController(text: '10');
  final _price = TextEditingController(text: '0');
  String _kind = 'GROUP';
  int _minutes = 60;
  DateTime? _start;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final c in [_title, _subject, _seats, _price]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _pickStart() async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      firstDate: now,
      lastDate: now.add(const Duration(days: 60)),
      initialDate: now.add(const Duration(days: 1)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: const TimeOfDay(hour: 18, minute: 0),
    );
    if (time == null) return;
    setState(
      () => _start = DateTime(
        date.year,
        date.month,
        date.day,
        time.hour,
        time.minute,
      ),
    );
  }

  Future<void> _save() async {
    final s = ref.read(appStringsProvider);
    if (_title.text.trim().length < 5 || _start == null) {
      setState(
        () => _error = s.t(
          'Add a title and a start time.',
          'തലക്കെട്ടും സമയവും നൽകുക.',
        ),
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(liveApiProvider).scheduleClass({
        'kind': _kind,
        'title': _title.text.trim(),
        if (_subject.text.trim().isNotEmpty) 'subject': _subject.text.trim(),
        'startsAt': _start!.toUtc().toIso8601String(),
        'durationMinutes': _minutes,
        'capacity': int.tryParse(_seats.text.trim()) ?? 10,
        'priceInPaise': ((double.tryParse(_price.text.trim()) ?? 0) * 100)
            .round(),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom,
      ),
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                s.t('Schedule a class', 'ക്ലാസ് ഷെഡ്യൂൾ ചെയ്യുക'),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 12),
              SegmentedButton<String>(
                segments: [
                  ButtonSegment(
                    value: 'GROUP',
                    label: Text(s.t('Group (≤10)', 'ഗ്രൂപ്പ് (≤10)')),
                  ),
                  ButtonSegment(
                    value: 'WEBINAR',
                    label: Text(s.t('Webinar (≤500)', 'വെബിനാർ (≤500)')),
                  ),
                ],
                selected: {_kind},
                onSelectionChanged: (v) => setState(() {
                  _kind = v.first;
                  _seats.text = _kind == 'GROUP' ? '10' : '200';
                }),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _title,
                maxLength: 120,
                decoration: InputDecoration(
                  labelText: s.t('Title', 'തലക്കെട്ട്'),
                ),
              ),
              TextField(
                controller: _subject,
                decoration: InputDecoration(labelText: s.t('Subject', 'വിഷയം')),
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: _pickStart,
                icon: const Icon(CupertinoIcons.calendar),
                label: Text(
                  _start == null
                      ? s.t('Pick date and time', 'തീയതിയും സമയവും')
                      : DateFormat('EEE d MMM, h:mm a').format(_start!),
                ),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<int>(
                initialValue: _minutes,
                decoration: InputDecoration(
                  labelText: s.t('Length', 'ദൈർഘ്യം'),
                ),
                items: [
                  for (final m in [30, 45, 60, 90, 120])
                    DropdownMenuItem(value: m, child: Text('$m min')),
                ],
                onChanged: (v) => setState(() => _minutes = v ?? 60),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _seats,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: s.t('Seats', 'സീറ്റുകൾ'),
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: TextField(
                      controller: _price,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        labelText: s.t(
                          'Price ₹ (0 = free)',
                          'നിരക്ക് ₹ (0 = സൗജന്യം)',
                        ),
                      ),
                    ),
                  ),
                ],
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(_error!, style: TextStyle(color: VmColors.danger)),
              ],
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy ? null : _save,
                child: VmBusy(busy: _busy, child: Text(
                  _busy
                      ? s.t('Scheduling…', 'ഷെഡ്യൂൾ ചെയ്യുന്നു…')
                      : s.t('Schedule', 'ഷെഡ്യൂൾ ചെയ്യുക'),
                )),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HoursTab extends ConsumerStatefulWidget {
  const _HoursTab({
    required this.profile,
    required this.onSaved,
    this.shrinkWrap = false,
  });
  final Map<String, dynamic> profile;
  final VoidCallback onSaved;
  final bool shrinkWrap;

  @override
  ConsumerState<_HoursTab> createState() => _HoursTabState();
}

class _HoursTabState extends ConsumerState<_HoursTab> {
  late List<Map<String, dynamic>> _rules;
  late int _buffer;
  late int _maxPerDay;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _rules = [
      for (final r in (widget.profile['availability'] as List? ?? const []))
        {'weekday': r['weekday'], 'start': r['start'], 'end': r['end']},
    ];
    _buffer = widget.profile['bufferMinutes'] as int? ?? 10;
    _maxPerDay = widget.profile['maxSessionsPerDay'] as int? ?? 6;
  }

  String _clock(TimeOfDay t) =>
      '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

  Future<void> _addRange(int weekday) async {
    final start = await showTimePicker(
      context: context,
      initialTime: const TimeOfDay(hour: 16, minute: 0),
    );
    if (start == null || !mounted) return;
    final end = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: (start.hour + 3) % 24, minute: start.minute),
    );
    if (end == null) return;
    setState(
      () => _rules.add({
        'weekday': weekday,
        'start': _clock(start),
        'end': _clock(end),
      }),
    );
  }

  Future<void> _save() async {
    final s = ref.read(appStringsProvider);
    setState(() => _busy = true);
    try {
      await ref.read(liveApiProvider).saveAvailability({
        'rules': _rules,
        'bufferMinutes': _buffer,
        'maxSessionsPerDay': _maxPerDay,
      });
      if (mounted) showMessage(context, s.t('Hours saved', 'സമയം സേവ് ചെയ്തു'));
      widget.onSaved();
    } catch (e) {
      if (mounted) showMessage(context, apiMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _addDayOff() async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      firstDate: now,
      lastDate: now.add(const Duration(days: 120)),
    );
    if (date == null) return;
    try {
      await ref
          .read(liveApiProvider)
          .addTimeOff(DateFormat('yyyy-MM-dd').format(date));
      widget.onSaved();
    } catch (e) {
      if (mounted) showMessage(context, apiMessage(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final daysOff = (widget.profile['timeOff'] as List? ?? const [])
        .cast<Map>();
    return ListView(
      shrinkWrap: widget.shrinkWrap,
      physics: widget.shrinkWrap ? const NeverScrollableScrollPhysics() : null,
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
      children: [
        Text(
          s.t(
            'When can students book you? Times are in India time.',
            'വിദ്യാർത്ഥികൾക്ക് എപ്പോൾ ബുക്ക് ചെയ്യാം? സമയം ഇന്ത്യൻ സമയത്തിൽ.',
          ),
          style: TextStyle(color: VmColors.inkSoft),
        ),
        const SizedBox(height: 10),
        for (var d = 1; d <= 7; d++)
          Builder(
            builder: (context) {
              final weekday = d % 7;
              final ranges = _rules
                  .where((r) => r['weekday'] == weekday)
                  .toList();
              return Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.center,
                  children: [
                    SizedBox(
                      width: 44,
                      child: Text(
                        _weekdays[weekday],
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                    ),
                    Expanded(
                      child: Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: [
                          for (final r in ranges)
                            InputChip(
                              label: Text('${r['start']}–${r['end']}'),
                              onDeleted: () => setState(() => _rules.remove(r)),
                            ),
                          if (ranges.isEmpty)
                            Text(
                              s.t('Not available', 'ലഭ്യമല്ല'),
                              style: TextStyle(color: VmColors.muted),
                            ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: s.t('Add hours', 'സമയം ചേർക്കുക'),
                      onPressed: () => _addRange(weekday),
                      icon: Icon(
                        CupertinoIcons.add_circled,
                        color: VmColors.teal,
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
        const SizedBox(height: 8),
        Row(
          children: [
            Expanded(
              child: DropdownButtonFormField<int>(
                initialValue: _buffer,
                decoration: InputDecoration(
                  labelText: s.t(
                    'Break between classes',
                    'ക്ലാസുകൾക്കിടയിലെ ഇടവേള',
                  ),
                ),
                items: [
                  for (final m in [0, 5, 10, 15, 30])
                    DropdownMenuItem(value: m, child: Text('$m min')),
                ],
                onChanged: (v) => setState(() => _buffer = v ?? 10),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: DropdownButtonFormField<int>(
                initialValue: _maxPerDay,
                decoration: InputDecoration(
                  labelText: s.t('Max per day', 'ദിവസം പരമാവധി'),
                ),
                items: [
                  for (var n = 1; n <= 12; n++)
                    DropdownMenuItem(value: n, child: Text('$n')),
                ],
                onChanged: (v) => setState(() => _maxPerDay = v ?? 6),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: _busy ? null : _save,
          child: VmBusy(busy: _busy, child: Text(s.t('Save hours', 'സമയം സേവ് ചെയ്യുക'))),
        ),
        const SizedBox(height: 20),
        Row(
          children: [
            Expanded(
              child: Text(
                s.t('Days off', 'അവധി ദിവസങ്ങൾ'),
                style: Theme.of(context).textTheme.titleMedium,
              ),
            ),
            TextButton.icon(
              onPressed: _addDayOff,
              icon: const Icon(CupertinoIcons.add),
              label: Text(s.t('Add', 'ചേർക്കുക')),
            ),
          ],
        ),
        if (daysOff.isEmpty)
          Text(
            s.t('None planned', 'ഒന്നുമില്ല'),
            style: TextStyle(color: VmColors.muted),
          ),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final d in daysOff)
              InputChip(
                label: Text(
                  DateFormat(
                    'EEE d MMM',
                  ).format(DateTime.parse(d['date'] as String)),
                ),
                onDeleted: () async {
                  try {
                    await ref
                        .read(liveApiProvider)
                        .removeTimeOff(d['id'] as String);
                    widget.onSaved();
                  } catch (e) {
                    if (context.mounted) showMessage(context, apiMessage(e));
                  }
                },
              ),
          ],
        ),
      ],
    );
  }
}

class _PricesTab extends ConsumerStatefulWidget {
  const _PricesTab({
    required this.profile,
    required this.onChanged,
    this.shrinkWrap = false,
  });
  final Map<String, dynamic> profile;
  final VoidCallback onChanged;
  final bool shrinkWrap;

  @override
  ConsumerState<_PricesTab> createState() => _PricesTabState();
}

class _PricesTabState extends ConsumerState<_PricesTab> {
  Future<void> _add() async {
    final created = await showModalBottomSheet<bool>(
      context: context,
      isScrollControlled: true,
      backgroundColor: VmColors.surface,
      builder: (_) => const _OfferingSheet(),
    );
    if (created == true) widget.onChanged();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final offerings = (widget.profile['offerings'] as List? ?? const [])
        .cast<Map>();
    return ListView(
      shrinkWrap: widget.shrinkWrap,
      physics: widget.shrinkWrap ? const NeverScrollableScrollPhysics() : null,
      padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
      children: [
        Text(
          s.t(
            'Session types students can book. You keep 80% of the price.',
            'വിദ്യാർത്ഥികൾക്ക് ബുക്ക് ചെയ്യാവുന്ന ക്ലാസുകൾ. നിരക്കിന്റെ 80% നിങ്ങൾക്ക്.',
          ),
          style: TextStyle(color: VmColors.inkSoft),
        ),
        const SizedBox(height: 10),
        for (final o in offerings)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: VmCard(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          o['title'] as String,
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        Text(
                          '${o['durationMinutes']} min · ${rupees(o['priceInPaise'] as num)}${o['isTrial'] == true ? ' · trial' : ''}',
                          style: TextStyle(
                            fontSize: 12,
                            color: VmColors.muted,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Switch(
                    value: o['isActive'] == true,
                    onChanged: (on) async {
                      try {
                        await ref.read(liveApiProvider).updateOffering(
                          o['id'] as String,
                          {'isActive': on},
                        );
                        widget.onChanged();
                      } catch (e) {
                        if (context.mounted) {
                          showMessage(context, apiMessage(e));
                        }
                      }
                    },
                  ),
                ],
              ),
            ),
          ),
        OutlinedButton.icon(
          onPressed: _add,
          icon: const Icon(CupertinoIcons.add),
          label: Text(s.t('Add session type', 'ക്ലാസ് തരം ചേർക്കുക')),
        ),
      ],
    );
  }
}

class _OfferingSheet extends ConsumerStatefulWidget {
  const _OfferingSheet();

  @override
  ConsumerState<_OfferingSheet> createState() => _OfferingSheetState();
}

class _OfferingSheetState extends ConsumerState<_OfferingSheet> {
  final _title = TextEditingController(text: 'Doubt clearing session');
  final _price = TextEditingController(text: '300');
  int _minutes = 60;
  bool _trial = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _title.dispose();
    _price.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(liveApiProvider).createOffering({
        'title': _title.text.trim(),
        'durationMinutes': _trial ? 30 : _minutes,
        'priceInPaise': _trial
            ? 0
            : ((double.tryParse(_price.text.trim()) ?? 0) * 100).round(),
        'isTrial': _trial,
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = apiMessage(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Padding(
      padding: EdgeInsets.only(
        bottom: MediaQuery.of(context).viewInsets.bottom,
      ),
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 18, 20, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                s.t('New session type', 'പുതിയ ക്ലാസ് തരം'),
                style: Theme.of(context).textTheme.titleLarge,
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(
                  s.t('Free 30-minute trial', 'സൗജന്യ 30 മിനിറ്റ് ട്രയൽ'),
                ),
                subtitle: Text(
                  s.t(
                    'Each student can book it once.',
                    'ഓരോ വിദ്യാർത്ഥിക്കും ഒരിക്കൽ.',
                  ),
                ),
                value: _trial,
                onChanged: (v) => setState(() {
                  _trial = v;
                  if (v) _title.text = 'Free trial class';
                }),
              ),
              TextField(
                controller: _title,
                maxLength: 80,
                decoration: InputDecoration(labelText: s.t('Name', 'പേര്')),
              ),
              if (!_trial) ...[
                DropdownButtonFormField<int>(
                  initialValue: _minutes,
                  decoration: InputDecoration(
                    labelText: s.t('Length', 'ദൈർഘ്യം'),
                  ),
                  items: [
                    for (final m in [30, 45, 60, 90])
                      DropdownMenuItem(value: m, child: Text('$m min')),
                  ],
                  onChanged: (v) => setState(() => _minutes = v ?? 60),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _price,
                  keyboardType: TextInputType.number,
                  decoration: InputDecoration(
                    labelText: s.t(
                      'Price ₹ (minimum 50)',
                      'നിരക്ക് ₹ (കുറഞ്ഞത് 50)',
                    ),
                  ),
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 10),
                Text(_error!, style: TextStyle(color: VmColors.danger)),
              ],
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy ? null : _save,
                child: VmBusy(busy: _busy, child: Text(s.t('Add', 'ചേർക്കുക'))),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
