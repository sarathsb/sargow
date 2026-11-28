import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/catalog/education_catalog.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../data/learn_repository.dart';

/// Learn tab: the education levels that have something published.
class LearnScreen extends ConsumerWidget {
  const LearnScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final counts = ref.watch(levelCountsProvider);
    final levels = levelsWithContent(counts.valueOrNull ?? const {});
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Learn', 'പഠനം'))),
      body: AsyncStateView(
        loading: counts.isLoading && !counts.hasValue,
        error: counts.hasError && !counts.hasValue
            ? s.t('Could not load classes.', 'ക്ലാസുകൾ ലോഡ് ചെയ്യാനായില്ല.')
            : null,
        onRetry: () => ref.invalidate(levelCountsProvider),
        isEmpty: levels.isEmpty,
        emptyTitle: s.t('Classes are coming soon', 'ക്ലാസുകൾ ഉടൻ വരുന്നു'),
        emptyMessage: s.t(
          'Nothing is published yet. Check back soon.',
          'ഇതുവരെ ഒന്നും പ്രസിദ്ധീകരിച്ചിട്ടില്ല. ഉടൻ വീണ്ടും നോക്കുക.',
        ),
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
          itemCount: levels.length,
          separatorBuilder: (_, _) => const SizedBox(height: 8),
          itemBuilder: (context, i) {
            final level = levels[i];
            return VmReveal(index: i, child: VmCard(
              radius: 20,
              padding: const EdgeInsets.all(14),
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
                  const Icon(Icons.chevron_right_rounded, color: VmColors.muted),
                ],
              ),
            ));
          },
        ),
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
  bool _loading = true;
  String? _error;

  EducationLevel? get _level => educationLevelByCode(widget.code);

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
      final exams = await ref
          .read(learnRepositoryProvider)
          .examsForLevel(widget.code);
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
    final rows = [
      for (final e in _exams)
        (e['slug'].toString(), vmLocalized(e['name'], ml: s.ml)),
    ];

    return Scaffold(
      appBar: AppBar(title: Text(s.t(level.en, level.ml))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        isEmpty: rows.isEmpty,
        emptyTitle: s.t('Coming soon', 'ഉടൻ വരുന്നു'),
        emptyMessage: s.t(
          'Nothing is published here yet.',
          'ഇവിടെ ഇതുവരെ ഒന്നും പ്രസിദ്ധീകരിച്ചിട്ടില്ല.',
        ),
        child: ListView.separated(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
          itemCount: rows.length,
          separatorBuilder: (_, _) => const SizedBox(height: 8),
          itemBuilder: (context, i) {
            final (slug, title) = rows[i];
            return VmReveal(index: i, child: VmCard(
              radius: 20,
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
                  const Icon(Icons.chevron_right_rounded, color: VmColors.muted),
                ],
              ),
            ));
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

  /// One class is one exam; its names come in English and Malayalam and the
  /// app shows the learner's language.
  String get _resolvedSlug => widget.slug;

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
    return DecoratedBox(
      decoration: BoxDecoration(
        color: VmColors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: VmShadows.card,
      ),
      child: ClipRRect(
      borderRadius: BorderRadius.circular(20),
      child: Material(
      color: Colors.transparent,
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
              leading: Container(
                width: 28,
                height: 28,
                alignment: Alignment.center,
                decoration: const BoxDecoration(
                  color: VmColors.sand,
                  shape: BoxShape.circle,
                ),
                child: Text(
                  '${i + 1}',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: VmColors.muted,
                  ),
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
              trailing: const Icon(Icons.chevron_right_rounded, color: VmColors.muted),
              onTap: () => context.push('/chapter/$trackSlug/${raw['id']}'),
            ),
        ],
      ),
      ),
      ),
    );
  }
}
