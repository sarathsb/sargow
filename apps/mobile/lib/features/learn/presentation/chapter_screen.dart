import 'dart:async';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../../core/ui/motion.dart';
import '../../report/presentation/report_sheet.dart';
import '../../study_material/data/material_kind.dart';
import '../../study_material/presentation/viewers/material_opener.dart';
import '../../today/application/study_time_tracker.dart';
import '../../today/data/today_api.dart';
import '../data/learn_repository.dart';
import '../../written/data/written_api.dart';
import '../../quizzes/presentation/widgets/question_provenance.dart';

class ChapterScreen extends ConsumerStatefulWidget {
  const ChapterScreen({
    super.key,
    required this.trackSlug,
    required this.topicId,
  });

  final String trackSlug;
  final String topicId;

  @override
  ConsumerState<ChapterScreen> createState() => _ChapterScreenState();
}

class _ChapterScreenState extends ConsumerState<ChapterScreen> {
  String _title = '';
  String _subject = '';
  List<Map<String, dynamic>> _materials = const [];
  List<Map<String, dynamic>> _quizzes = const [];
  List<Map<String, dynamic>> _pyqs = const [];
  List<WrittenItem> _written = const [];
  bool _loading = true;
  String? _error;
  int _tab = 0;
  late final StudyTimeTracker _tracker;

  @override
  void initState() {
    super.initState();
    _tracker = StudyTimeTracker(
      topicId: widget.topicId,
      isEligible: () =>
          ref.read(sessionProvider).status == AppSessionStatus.authenticated &&
          isRouteCurrent(context),
      send: (seconds, topicId) => ref
          .read(todayApiProvider)
          .postStudyTime(seconds, topicId: topicId),
    )..start();
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _tracker.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final ml = ref.read(appStringsProvider).ml;
    final repo = ref.read(learnRepositoryProvider);
    try {
      final track = await repo.track(widget.trackSlug);
      var found = false;
      for (final subject in (track?['subjects'] as List?) ?? const []) {
        for (final topic in ((subject as Map)['topics'] as List?) ?? const []) {
          if ((topic as Map)['id'].toString() == widget.topicId) {
            _title = vmLocalized(topic['name'], ml: ml);
            _subject = vmLocalized(subject['name'], ml: ml);
            found = true;
          }
        }
      }
      final written = ref.read(writtenApiProvider);
      final results = await Future.wait([
        repo.chapterMaterials(widget.topicId),
        repo.chapterQuizzes(widget.topicId),
        repo.chapterPyqs(widget.topicId),
      ]);
      // Written practice is extra: a failure here leaves the tab empty.
      final writtenItems = await written
          .list(widget.topicId)
          .catchError((Object _) => const <WrittenItem>[]);
      if (!mounted) return;
      setState(() {
        _materials = results[0];
        _quizzes = results[1];
        _pyqs = results[2];
        _written = writtenItems;
        _loading = false;
      });
      if (found) {
        if (!ref.read(sessionProvider).isDemo) {
          unawaited(ref.read(lastItemProvider.notifier).remember(
                LastItem(
                  kind: LastKind.chapter,
                  id: widget.topicId,
                  title: _title,
                  subject: _subject,
                  trackSlug: widget.trackSlug,
                ),
              ));
        }
        await ref
            .read(lastChapterProvider.notifier)
            .remember(
              LastChapter(
                trackSlug: widget.trackSlug,
                topicId: widget.topicId,
                title: _title,
                subject: _subject,
              ),
            );
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t('Could not load this chapter.', 'ഈ അധ്യായം ലോഡ് ചെയ്യാനായില്ല.');
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final isDemo = ref.watch(sessionProvider).isDemo;
    final groups = groupChapterMaterials(_materials);
    final sheet = revisionSheetOf(_materials);
    final tabs = [
      s.t('Notes', 'നോട്ടുകൾ'),
      s.t('Videos', 'വീഡിയോകൾ'),
      s.t('Resources', 'പഠനസാമഗ്രികൾ'),
      s.t('PYQ', 'മുൻ ചോദ്യങ്ങൾ'),
      s.t('Quiz', 'ക്വിസ്'),
      s.t('Write', 'എഴുതാം'),
    ];

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (_subject.isNotEmpty)
              Text(
                _subject,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: VmColors.muted,
                ),
              ),
            Text(
              _title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: 17,
                fontWeight: FontWeight.w600,
                color: VmColors.ink,
              ),
            ),
          ],
        ),
      ),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (sheet != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 4),
                child: OutlinedButton.icon(
                  onPressed: () => openMaterial(
                    context,
                    ref,
                    id: sheet['id'].toString(),
                    title: vmLocalized(sheet['title'], ml: s.ml),
                  ),
                  icon: const Icon(CupertinoIcons.doc_chart),
                  label: Text(s.t('Quick revision', 'വേഗ പുനരവലോകനം')),
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
              child: VmPillTabs(
                labels: tabs,
                selected: _tab,
                onSelected: (i) => setState(() => _tab = i),
              ),
            ),
            Expanded(
              child: AnimatedSwitcher(
                duration: VmMotion.base,
                switchInCurve: VmMotion.curve,
                switchOutCurve: VmMotion.curveIn,
                transitionBuilder: (child, a) => FadeTransition(
                  opacity: a,
                  child: SlideTransition(
                    position: Tween(
                      begin: const Offset(0, 0.02),
                      end: Offset.zero,
                    ).animate(a),
                    child: child,
                  ),
                ),
                child: ListView(
                key: ValueKey(_tab),
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 20),
                children: [
                  if (isDemo) const DemoBanner(),
                  ...switch (_tab) {
                    0 => _notes(s, groups.notes, isDemo),
                    1 => _materialList(
                      s,
                      groups.videos,
                      isDemo,
                      emptyIcon: CupertinoIcons.play_rectangle,
                      emptyTitle: s.t('No videos yet', 'വീഡിയോകൾ ഇല്ല'),
                      emptyMessage: s.t(
                        'Concept videos and lab experiments will appear here.',
                        'ആശയ വീഡിയോകളും ലാബ് പരീക്ഷണങ്ങളും ഇവിടെ കാണാം.',
                      ),
                    ),
                    2 => _materialList(s, groups.resources, isDemo),
                    3 => _pyq(s),
                    4 => _quizList(s, isDemo),
                    _ => _writtenList(s, isDemo),
                  },
                ],
              ),
              ),
            ),
          ],
        ),
      ),
      bottomNavigationBar: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 12),
          decoration: BoxDecoration(
            color: VmColors.card,
            borderRadius: BorderRadius.vertical(top: Radius.circular(16)),
            boxShadow: [
              BoxShadow(
                color: Color(0x14071B35),
                blurRadius: 24,
                offset: Offset(0, -6),
              ),
            ],
          ),
          child: Row(
            children: [
              Flexible(child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  backgroundColor: VmColors.navy,
                  foregroundColor: VmColors.paper,
                ),
                onPressed: () => context.push(
                  Uri(
                    path: '/ai',
                    queryParameters: {
                      'slug': widget.trackSlug,
                      'topicId': widget.topicId,
                    },
                  ).toString(),
                ),
                icon: const Icon(CupertinoIcons.sparkles, color: VmColors.marigold),
                label: Text(
                  s.t('Ask Mithru', 'മിത്രുവിനോട്'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              )),
              const SizedBox(width: 10),
              Expanded(
                child: FilledButton(
                  onPressed: _quizzes.isEmpty
                      ? null
                      : () => context.push('/quiz/${_quizzes.first['id']}'),
                  child: Text(s.t('Take chapter quiz', 'അധ്യായ ക്വിസ്')),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _notes(
    AppStrings s,
    List<Map<String, dynamic>> notes,
    bool isDemo,
  ) {
    if (isDemo) return [_DemoNote(strings: s)];
    if (notes.isEmpty) {
      return [
        VmComingSoon(
          icon: CupertinoIcons.square_pencil,
          title: s.t('Notes are on their way', 'നോട്ടുകൾ ഉടൻ വരും'),
          message: s.t(
            'Teachers are still writing notes for this chapter.',
            'അധ്യാപകർ ഈ അധ്യായത്തിന്റെ നോട്ടുകൾ തയ്യാറാക്കുകയാണ്.',
          ),
        ),
      ];
    }
    return _materialList(s, notes, isDemo);
  }

  List<Widget> _materialList(
    AppStrings s,
    List<Map<String, dynamic>> items,
    bool isDemo, {
    IconData emptyIcon = CupertinoIcons.folder_open,
    String? emptyTitle,
    String? emptyMessage,
  }) {
    if (items.isEmpty) {
      return [
        VmComingSoon(
          icon: emptyIcon,
          title: emptyTitle ?? s.t('Nothing here yet', 'ഇതുവരെ ഒന്നുമില്ല'),
          message:
              emptyMessage ??
              s.t(
                'PDFs, diagrams, activities and concept maps will appear here.',
                'പി.ഡി.എഫ്, ചിത്രങ്ങൾ, പ്രവർത്തനങ്ങൾ, ആശയ ഭൂപടങ്ങൾ എന്നിവ ഇവിടെ കാണാം.',
              ),
        ),
      ];
    }
    return vmStagger([
      for (final m in items)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: VmCard(
            radius: 12,
            padding: const EdgeInsets.all(12),
            onTap: isDemo ? null : () => _open(m),
            child: Row(
              children: [
                VmIconTile(
                  icon: iconForKind(MaterialKind.fromJson(m)),
                  color: VmColors.blueTint,
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        vmLocalized(m['title'], ml: s.ml),
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: VmColors.ink,
                        ),
                      ),
                      Text(
                        _kindLine(m, s),
                        style: TextStyle(
                          fontSize: 12,
                          color: VmColors.muted,
                        ),
                      ),
                    ],
                  ),
                ),
                VmChip(
                  m['isPremium'] == true
                      ? s.t('Premium', 'പ്രീമിയം')
                      : s.t('Free', 'സൗജന്യം'),
                  accent: m['isPremium'] == true,
                ),
              ],
            ),
          ),
        ),
    ]);
  }

  /// Notes open in the material screen; everything else goes to its viewer.
  void _open(Map<String, dynamic> m) {
    final id = m['id'].toString();
    if (MaterialKind.fromJson(m) == MaterialKind.note) {
      context.push('/materials/$id');
      return;
    }
    openMaterial(
      context,
      ref,
      id: id,
      title: vmLocalized(m['title'], ml: ref.read(appStringsProvider).ml),
    );
  }

  String _kindLine(Map<String, dynamic> m, AppStrings s) {
    final label = labelForKind(MaterialKind.fromJson(m), s);
    final seconds = m['durationSec'];
    if (seconds is num && seconds > 0) {
      final minutes = (seconds / 60).ceil();
      return '$label · $minutes ${s.t('min', 'മിനിറ്റ്')}';
    }
    return label;
  }

  List<Widget> _pyq(AppStrings s) {
    if (_pyqs.isEmpty) {
      return [
        VmComingSoon(
          icon: CupertinoIcons.pencil_outline,
          title: s.t('No previous-year questions yet', 'മുൻവർഷ ചോദ്യങ്ങൾ ഇല്ല'),
          message: s.t(
            'Past exam questions from this chapter will appear here.',
            'ഈ അധ്യായത്തിലെ മുൻവർഷ ചോദ്യങ്ങൾ ഇവിടെ കാണാം.',
          ),
        ),
      ];
    }
    return vmStagger([
      for (final q in _pyqs)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: _PyqCard(question: q, strings: s),
        ),
    ]);
  }

  List<Widget> _writtenList(AppStrings s, bool isDemo) {
    if (_written.isEmpty) {
      return [
        VmComingSoon(
          icon: CupertinoIcons.pencil_ellipsis_rectangle,
          title: s.t('No written questions yet', 'എഴുതാനുള്ള ചോദ്യങ്ങൾ ഇല്ല'),
          message: s.t(
            isDemo
                ? 'Sign in to practise writing answers.'
                : 'Short and long answer questions for this chapter will appear here.',
            isDemo
                ? 'ഉത്തരമെഴുതി പരിശീലിക്കാൻ സൈൻ ഇൻ ചെയ്യുക.'
                : 'ഈ അധ്യായത്തിലെ ഹ്രസ്വ, ദീർഘ ഉത്തര ചോദ്യങ്ങൾ ഇവിടെ കാണാം.',
          ),
        ),
      ];
    }
    return vmStagger([
      for (final q in _written)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: VmActionTile(
            icon: q.locked
                ? CupertinoIcons.lock
                : q.checked
                ? CupertinoIcons.checkmark_seal
                : CupertinoIcons.pencil,
            title: vmLocalized(q.stem, ml: s.ml),
            subtitle: [
              q.isLong
                  ? s.t('Long answer', 'ദീർഘ ഉത്തരം')
                  : s.t('Short answer', 'ഹ്രസ്വ ഉത്തരം'),
              if (q.year != null) '${q.year}',
              if (q.locked)
                s.t('Premium', 'പ്രീമിയം')
              else if (q.checked)
                s.t(
                  '${q.pointsHit} of ${q.pointCount} points',
                  '${q.pointCount}-ൽ ${q.pointsHit} പോയിന്റ്',
                ),
            ].join(' · '),
            onTap: () async {
              await context.push(q.locked ? '/premium' : '/written/${q.id}');
              if (!mounted) return;
              final fresh = await ref
                  .read(writtenApiProvider)
                  .list(widget.topicId)
                  .catchError((Object _) => _written);
              if (mounted) setState(() => _written = fresh);
            },
          ),
        ),
    ]);
  }

  List<Widget> _quizList(AppStrings s, bool isDemo) {
    if (_quizzes.isEmpty) {
      return [
        VmComingSoon(
          icon: CupertinoIcons.question_circle,
          title: s.t('No quiz yet', 'ക്വിസ് ഇല്ല'),
          message: s.t(
            isDemo
                ? 'Sign in to attempt live quizzes.'
                : 'A quiz for this chapter has not been published yet.',
            isDemo
                ? 'ലൈവ് ക്വിസിന് സൈൻ ഇൻ ചെയ്യുക.'
                : 'ഈ അധ്യായത്തിന്റെ ക്വിസ് പ്രസിദ്ധീകരിച്ചിട്ടില്ല.',
          ),
        ),
      ];
    }
    return vmStagger([
      for (final q in _quizzes)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: VmActionTile(
            icon: CupertinoIcons.question_circle,
            title: vmLocalized(q['title'], ml: s.ml),
            subtitle: s.t(
              '${(q['_count'] as Map?)?['questions'] ?? '—'} questions',
              '${(q['_count'] as Map?)?['questions'] ?? '—'} ചോദ്യങ്ങൾ',
            ),
            onTap: () => context.push('/quiz/${q['id']}'),
          ),
        ),
    ]);
  }
}

class _PyqCard extends StatefulWidget {
  const _PyqCard({required this.question, required this.strings});
  final Map<String, dynamic> question;
  final AppStrings strings;

  @override
  State<_PyqCard> createState() => _PyqCardState();
}

class _PyqCardState extends State<_PyqCard> {
  bool _showAnswer = false;

  @override
  Widget build(BuildContext context) {
    final s = widget.strings;
    final q = widget.question;
    final answer = vmLocalized(q['explanation'], ml: s.ml);
    final locked = q['locked'] == true;
    final source = q['source']?.toString();
    // Source and year are already shown as chips.
    final paper = Map<String, dynamic>.from(q)
      ..remove('source')
      ..remove('year');
    return VmCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              VmChip('${q['year']}'),
              if (source != null && source.isNotEmpty)
                VmChip(source, accent: true),
            ],
          ),
          QuestionProvenance(data: paper),
          const SizedBox(height: 8),
          Text(
            vmLocalized(q['stem'], ml: s.ml),
            style: TextStyle(
              fontSize: 14,
              height: 1.45,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
            ),
          ),
          if (locked) ...[
            const SizedBox(height: 8),
            Text(
              s.t('Answer available with Premium', 'ഉത്തരം പ്രീമിയത്തിൽ ലഭ്യം'),
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: VmColors.marigoldText,
              ),
            ),
          ] else if (answer.isNotEmpty) ...[
            if (_showAnswer) ...[
              const SizedBox(height: 8),
              Text(
                answer,
                style: TextStyle(
                  fontSize: 14,
                  height: 1.5,
                  color: VmColors.inkSoft,
                ),
              ),
            ],
            TextButton(
              style: TextButton.styleFrom(
                foregroundColor: VmColors.teal,
                padding: EdgeInsets.zero,
                minimumSize: const Size(48, 44),
              ),
              onPressed: () => setState(() => _showAnswer = !_showAnswer),
              child: Text(
                _showAnswer
                    ? s.t('Hide answer', 'ഉത്തരം മറയ്ക്കുക')
                    : s.t('Show answer', 'ഉത്തരം കാണിക്കുക'),
              ),
            ),
          ],
          if (q['id'] != null) ReportQuestionButton(questionId: '${q['id']}'),
        ],
      ),
    );
  }
}

/// Sample rich note showing the design's blocks in demo mode.
class _DemoNote extends StatelessWidget {
  const _DemoNote({required this.strings});
  final AppStrings strings;

  @override
  Widget build(BuildContext context) {
    return VmCard(
      radius: 14,
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '3.1 What is electromagnetic induction?',
            style: TextStyle(
              fontSize: 17,
              fontWeight: FontWeight.w600,
              color: VmColors.ink,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'When the magnetic flux linked with a coil changes, an emf is induced in it. If the circuit is closed, this emf drives an induced current.',
            style: TextStyle(
              fontSize: 15,
              height: 1.55,
              color: VmColors.inkSoft,
            ),
          ),
          const SizedBox(height: 12),
          VmCard(
            color: VmColors.navy,
            borderColor: null,
            radius: 14,
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'FARADAY’S LAW',
                  style: TextStyle(
                    color: VmColors.marigold,
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    letterSpacing: 1,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  'ε = − N · dΦ / dt',
                  style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                    color: VmColors.paper,
                    fontSize: 22,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          VmCard(
            color: VmColors.accentSoft,
            borderColor: null,
            radius: 14,
            padding: const EdgeInsets.all(12),
            child: Text(
              strings.t(
                'Exam tip: practise labelling the AC generator diagram.',
                'പരീക്ഷാ ടിപ്പ്: എ.സി ജനറേറ്റർ ഡയഗ്രം ലേബൽ ചെയ്ത് പരിശീലിക്കുക.',
              ),
              style: TextStyle(
                fontSize: 13,
                height: 1.45,
                fontWeight: FontWeight.w600,
                color: VmColors.ink,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
