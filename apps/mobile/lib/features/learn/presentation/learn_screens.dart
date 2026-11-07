import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/catalog/education_catalog.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/learn_repository.dart';

/// Learn tab: every education level.
class LearnScreen extends ConsumerWidget {
  const LearnScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Learn', 'പഠനം'))),
      body: ListView.separated(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
        itemCount: educationLevels.length,
        separatorBuilder: (_, _) => const SizedBox(height: 8),
        itemBuilder: (context, i) {
          final level = educationLevels[i];
          return VmCard(
            radius: 16,
            padding: const EdgeInsets.all(12),
            onTap: () => context.go('/learn/level/${level.code}'),
            child: Row(
              children: [
                VmIconTile(
                  icon: level.icon,
                  label: level.icon == null ? level.code : null,
                  color: level.color,
                  foreground: level.foreground,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.t(level.en, level.ml),
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: VmColors.navy,
                        ),
                      ),
                      Text(
                        level.caption,
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: VmColors.muted,
                        ),
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right, color: VmColors.muted),
              ],
            ),
          );
        },
      ),
    );
  }
}

/// A level's classes, programmes, exams or courses.
class LevelScreen extends ConsumerStatefulWidget {
  const LevelScreen({super.key, required this.code});
  final String code;

  @override
  ConsumerState<LevelScreen> createState() => _LevelScreenState();
}

class _LevelScreenState extends ConsumerState<LevelScreen> {
  List<Map<String, dynamic>> _exams = const [];
  bool _loading = false;
  String? _error;

  EducationLevel? get _level => educationLevelByCode(widget.code);

  @override
  void initState() {
    super.initState();
    if (_level?.dynamicExams ?? false) Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final exams = await ref.read(learnRepositoryProvider).competitiveExams();
      if (!mounted) return;
      setState(() {
        _exams = exams;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load exams.', 'പരീക്ഷകൾ ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final level = _level;
    if (level == null) {
      return Scaffold(
        appBar: AppBar(),
        body: Center(child: Text(s.t('Not found', 'കണ്ടെത്തിയില്ല'))),
      );
    }
    final rows = level.dynamicExams
        ? [
            for (final e in _exams)
              (e['slug'].toString(), vmLocalized(e['name'], ml: s.ml)),
          ]
        : [for (final t in level.tracks) (t.slug, s.t(t.en, t.ml))];

    return Scaffold(
      appBar: AppBar(title: Text(s.t(level.en, level.ml))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: rows.isEmpty,
        emptyTitle: s.t('Coming soon', 'ഉടൻ വരുന്നു'),
        emptyMessage: s.t(
          'No exams are published yet.',
          'പരീക്ഷകൾ പ്രസിദ്ധീകരിച്ചിട്ടില്ല.',
        ),
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
          itemCount: rows.length,
          separatorBuilder: (_, _) => const SizedBox(height: 8),
          itemBuilder: (context, i) {
            final (slug, title) = rows[i];
            return VmCard(
              radius: 16,
              padding: const EdgeInsets.all(14),
              onTap: () => context.push(
                '/learn/track/$slug?title=${Uri.encodeQueryComponent(title)}',
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      title,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: VmColors.navy,
                      ),
                    ),
                  ),
                  const Icon(Icons.chevron_right, color: VmColors.muted),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

/// A class, exam or course: subjects, each with its chapters.
class TrackScreen extends ConsumerStatefulWidget {
  const TrackScreen({super.key, required this.slug, this.title});
  final String slug;
  final String? title;

  @override
  ConsumerState<TrackScreen> createState() => _TrackScreenState();
}

class _TrackScreenState extends ConsumerState<TrackScreen> {
  Map<String, dynamic>? _track;
  bool _loading = true;
  String? _error;
  bool _malayalamMedium = false;

  bool get _hasMedium => trackHasMedium(widget.slug);
  String get _resolvedSlug =>
      trackSlugForMedium(widget.slug, malayalamMedium: _malayalamMedium);

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final track = await ref.read(learnRepositoryProvider).track(_resolvedSlug);
      if (!mounted) return;
      setState(() {
        _track = track;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load subjects.', 'വിഷയങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final session = ref.watch(sessionProvider);
    final subjects = (_track?['subjects'] as List?) ?? const [];
    final title = widget.title ?? vmLocalized(_track?['name'], ml: s.ml);

    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_hasMedium)
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
              child: VmPillTabs(
                labels: [
                  s.t('English medium', 'ഇംഗ്ലീഷ് മീഡിയം'),
                  s.t('Malayalam medium', 'മലയാളം മീഡിയം'),
                ],
                selected: _malayalamMedium ? 1 : 0,
                onSelected: (i) {
                  setState(() => _malayalamMedium = i == 1);
                  _load();
                },
              ),
            ),
          Expanded(
            child: AsyncStateView(
              loading: _loading,
              error: _error,
              onRetry: _load,
              isEmpty: subjects.isEmpty,
              emptyTitle: s.t('Content is on its way', 'ഉള്ളടക്കം ഉടൻ വരും'),
              emptyMessage: s.t(
                'Our teachers are still preparing this. Check back soon.',
                'അധ്യാപകർ ഇത് തയ്യാറാക്കുകയാണ്. ഉടൻ വീണ്ടും നോക്കുക.',
              ),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 24),
                children: [
                  if (session.isDemo) const DemoBanner(),
                  for (final raw in subjects) ...[
                    _SubjectCard(
                      subject: Map<String, dynamic>.from(raw as Map),
                      trackSlug: _resolvedSlug,
                    ),
                    const SizedBox(height: 8),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _SubjectCard extends ConsumerWidget {
  const _SubjectCard({required this.subject, required this.trackSlug});
  final Map<String, dynamic> subject;
  final String trackSlug;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final name = vmLocalized(subject['name'], ml: s.ml);
    final topics = (subject['topics'] as List?) ?? const [];
    final initials = name.length >= 2 ? name.substring(0, 2) : name;
    return Material(
      color: VmColors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: VmColors.line),
      ),
      clipBehavior: Clip.antiAlias,
      child: ExpansionTile(
        shape: const Border(),
        leading: VmIconTile(
          label: initials,
          size: 40,
          radius: 12,
          color: VmColors.blueTint,
        ),
        title: Text(
          name,
          style: const TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w800,
            color: VmColors.navy,
          ),
        ),
        subtitle: Text(
          s.t('${topics.length} chapters', '${topics.length} അധ്യായങ്ങൾ'),
          style: const TextStyle(fontSize: 12, color: VmColors.muted),
        ),
        children: [
          for (final (i, raw) in topics.indexed)
            ListTile(
              minTileHeight: 48,
              leading: Text(
                '${i + 1}',
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  color: VmColors.muted,
                ),
              ),
              title: Text(
                vmLocalized((raw as Map)['name'], ml: s.ml),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: VmColors.navy,
                ),
              ),
              trailing: const Icon(Icons.chevron_right, color: VmColors.muted),
              onTap: () => context.push('/chapter/$trackSlug/${raw['id']}'),
            ),
        ],
      ),
    );
  }
}
