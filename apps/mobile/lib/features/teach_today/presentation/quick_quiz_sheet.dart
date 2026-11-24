import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/catalog/education_catalog.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart' show vmLocalized;
import '../../learn/data/learn_repository.dart';
import '../application/teach_today_providers.dart';
import '../data/teach_today_api.dart';

const kMinQuizQuestions = 5;
const kMaxQuizQuestions = 20;
const kDefaultQuizQuestions = 10;
const kMaxDueDays = 14;

const _ist = Duration(hours: 5, minutes: 30);

// "Wall clock" helpers: a UTC-flagged DateTime whose fields read as India
// time. Nothing here depends on the device's own time zone.
DateTime _istWall(DateTime instant) => instant.toUtc().add(_ist);

DateTime _istInstant(int y, int m, int d, int h, int min) =>
    DateTime.utc(y, m, d, h, min).subtract(_ist);

/// 9 PM India time on the IST day that [now] falls in (may already be past).
DateTime tonightNinePm(DateTime now) {
  final w = _istWall(now);
  return _istInstant(w.year, w.month, w.day, 21, 0);
}

/// 9 AM India time on the IST day after [now]'s.
DateTime tomorrowNineAm(DateTime now) {
  final w = _istWall(now);
  return _istInstant(w.year, w.month, w.day + 1, 9, 0);
}

/// Tonight 9 PM IST, or tomorrow 9 AM IST once tonight has passed.
DateTime defaultDue(DateTime now) {
  final tonight = tonightNinePm(now);
  return tonight.isAfter(now) ? tonight : tomorrowNineAm(now);
}

enum DueProblem { past, tooFar }

/// Null when [due] is in the future and within 14 days of [now].
DueProblem? validateDue(DateTime due, DateTime now) {
  if (!due.isAfter(now)) return DueProblem.past;
  if (due.isAfter(now.add(const Duration(days: kMaxDueDays)))) {
    return DueProblem.tooFar;
  }
  return null;
}

/// "22 Nov, 9:00 PM IST" in English; Malayalam month and part of day.
String dueLabel(DateTime due, AppStrings s) {
  final w = _istWall(due);
  final minute = w.minute.toString().padLeft(2, '0');
  if (!s.ml) {
    final hour12 = w.hour % 12 == 0 ? 12 : w.hour % 12;
    final ampm = w.hour < 12 ? 'AM' : 'PM';
    return '${w.day} ${s.monthShort(w.month)}, $hour12:$minute $ampm IST';
  }
  final hour12 = w.hour % 12 == 0 ? 12 : w.hour % 12;
  final period = w.hour < 12
      ? 'രാവിലെ'
      : w.hour < 16
      ? 'ഉച്ചയ്ക്ക്'
      : w.hour < 19
      ? 'വൈകുന്നേരം'
      : 'രാത്രി';
  return '${w.day} ${s.monthShort(w.month)}, $period $hour12:$minute (IST)';
}

/// Opens the sheet; completes with true once the quiz was assigned.
Future<bool?> showQuickQuizSheet(
  BuildContext context, {
  required String orgId,
  required String batchId,
  required String batchName,
  DateTime Function()? clock,
}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    enableDrag: false,
    useSafeArea: true,
    builder: (_) => QuickQuizSheet(
      orgId: orgId,
      batchId: batchId,
      batchName: batchName,
      clock: clock ?? DateTime.now,
    ),
  );
}

class _Chapter {
  const _Chapter(this.id, this.name);
  final String id;
  final String name;
}

class QuickQuizSheet extends ConsumerStatefulWidget {
  const QuickQuizSheet({
    super.key,
    required this.orgId,
    required this.batchId,
    required this.batchName,
    required this.clock,
  });

  final String orgId;
  final String batchId;
  final String batchName;
  final DateTime Function() clock;

  @override
  ConsumerState<QuickQuizSheet> createState() => _QuickQuizSheetState();
}

class _QuickQuizSheetState extends ConsumerState<QuickQuizSheet> {
  _Chapter? _chapter;
  int _count = kDefaultQuizQuestions;
  late DateTime _due;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _due = defaultDue(widget.clock());
  }

  void _setDue(DateTime due) => setState(() {
    _due = due;
    _error = null;
  });

  Future<void> _pickCustom() async {
    final now = widget.clock();
    final today = _istWall(now);
    final current = _istWall(_due);
    final first = DateTime(today.year, today.month, today.day);
    final last = first.add(const Duration(days: kMaxDueDays));
    var initial = DateTime(current.year, current.month, current.day);
    if (initial.isBefore(first)) initial = first;
    if (initial.isAfter(last)) initial = last;
    final date = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: first,
      lastDate: last,
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: current.hour, minute: current.minute),
    );
    if (time == null || !mounted) return;
    _setDue(
      _istInstant(date.year, date.month, date.day, time.hour, time.minute),
    );
  }

  Future<void> _assign() async {
    if (_busy) return;
    final chapter = _chapter;
    if (chapter == null) return;
    final s = ref.read(appStringsProvider);
    if (validateDue(_due, widget.clock()) != null) {
      setState(() => _error = null); // the build shows the due problem
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final api = ref.read(teachTodayApiProvider);
    final container = ProviderScope.containerOf(context);
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      await api.assignQuickQuiz(
        orgId: widget.orgId,
        batchId: widget.batchId,
        topicId: chapter.id,
        questionCount: _count,
        dueAt: _due.toUtc().toIso8601String(),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = switch (teachFailureFrom(e)) {
          TeachFailure.notEnoughQuestions => s.quizNotEnough,
          TeachFailure.badDueTime => s.quizDueRange,
          TeachFailure.chapterNotFound => s.quizChapterGone,
          TeachFailure.noAccess => s.quizNoAccess,
          _ => s.quizFailed,
        };
      });
      return;
    }
    container.invalidate(teacherTodayProvider(widget.orgId));
    container.invalidate(batchRosterProvider((widget.orgId, widget.batchId)));
    messenger.showSnackBar(
      SnackBar(content: Text(s.quizAssigned(widget.batchName))),
    );
    if (mounted) navigator.pop(true);
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final height = MediaQuery.sizeOf(context).height * 0.85;
    return PopScope(
      canPop: !_busy,
      child: Padding(
        padding: EdgeInsets.only(
          bottom: MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: SizedBox(
          height: height,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 16, 12, 4),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        '${s.quizTitle} · ${widget.batchName}',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: VmColors.navy,
                        ),
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.close),
                      onPressed: _busy
                          ? null
                          : () => Navigator.of(context).pop(),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: _chapter == null
                    ? _ChapterStep(
                        orgId: widget.orgId,
                        batchId: widget.batchId,
                        onPick: (c) => setState(() => _chapter = c),
                      )
                    : _SettingsStep(
                        chapter: _chapter!,
                        count: _count,
                        due: _due,
                        now: widget.clock(),
                        busy: _busy,
                        error: _error,
                        onChangeChapter: () => setState(() {
                          _chapter = null;
                          _error = null;
                        }),
                        onCount: (n) => setState(() => _count = n),
                        onDue: _setDue,
                        onCustom: _pickCustom,
                        onAssign: _assign,
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SettingsStep extends ConsumerWidget {
  const _SettingsStep({
    required this.chapter,
    required this.count,
    required this.due,
    required this.now,
    required this.busy,
    required this.error,
    required this.onChangeChapter,
    required this.onCount,
    required this.onDue,
    required this.onCustom,
    required this.onAssign,
  });

  final _Chapter chapter;
  final int count;
  final DateTime due;
  final DateTime now;
  final bool busy;
  final String? error;
  final VoidCallback onChangeChapter;
  final ValueChanged<int> onCount;
  final ValueChanged<DateTime> onDue;
  final VoidCallback onCustom;
  final VoidCallback onAssign;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final problem = validateDue(due, now);
    final tonight = tonightNinePm(now);
    final tomorrow = tomorrowNineAm(now);
    final shownError =
        error ??
        switch (problem) {
          DueProblem.past => s.quizDuePast,
          DueProblem.tooFar => s.quizDueTooFar,
          null => null,
        };
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
      children: [
        Text(s.quizChapter, style: _label),
        const SizedBox(height: 4),
        Row(
          children: [
            Expanded(
              child: Text(
                chapter.name,
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                  color: VmColors.navy,
                ),
              ),
            ),
            TextButton(
              onPressed: busy ? null : onChangeChapter,
              child: Text(s.quizBack),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Text(s.quizQuestions, style: _label),
        const SizedBox(height: 4),
        Row(
          children: [
            IconButton.outlined(
              key: const Key('qq-minus'),
              onPressed: busy || count <= kMinQuizQuestions
                  ? null
                  : () => onCount(count - 1),
              icon: const Icon(Icons.remove),
            ),
            SizedBox(
              width: 56,
              child: Text(
                '$count',
                key: const Key('qq-count'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  color: VmColors.navy,
                ),
              ),
            ),
            IconButton.outlined(
              key: const Key('qq-plus'),
              onPressed: busy || count >= kMaxQuizQuestions
                  ? null
                  : () => onCount(count + 1),
              icon: const Icon(Icons.add),
            ),
          ],
        ),
        const SizedBox(height: 16),
        Text(s.quizDue, style: _label),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ChoiceChip(
              key: const Key('due-tonight'),
              label: Text(s.quizTonight),
              selected: due == tonight,
              onSelected: busy || !tonight.isAfter(now)
                  ? null
                  : (_) => onDue(tonight),
            ),
            ChoiceChip(
              key: const Key('due-tomorrow'),
              label: Text(s.quizTomorrow),
              selected: due == tomorrow,
              onSelected: busy ? null : (_) => onDue(tomorrow),
            ),
            ChoiceChip(
              key: const Key('due-custom'),
              label: Text(s.quizCustom),
              selected: due != tonight && due != tomorrow,
              onSelected: busy ? null : (_) => onCustom(),
            ),
          ],
        ),
        const SizedBox(height: 8),
        Text(
          dueLabel(due, s),
          key: const Key('qq-due-label'),
          style: const TextStyle(color: VmColors.muted, fontSize: 13),
        ),
        if (shownError != null) ...[
          const SizedBox(height: 12),
          Text(
            shownError,
            key: const Key('qq-error'),
            style: const TextStyle(
              color: VmColors.danger,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
        const SizedBox(height: 20),
        FilledButton(
          key: const Key('qq-assign'),
          onPressed: busy || problem != null ? null : onAssign,
          child: busy
              ? const SizedBox(
                  height: 18,
                  width: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : Text(s.quizAssign),
        ),
      ],
    );
  }

  static const _label = TextStyle(
    fontSize: 12,
    fontWeight: FontWeight.w800,
    color: VmColors.muted,
  );
}

/// Step 1: the batch's syllabus, or the whole content tree without one.
class _ChapterStep extends ConsumerWidget {
  const _ChapterStep({
    required this.orgId,
    required this.batchId,
    required this.onPick,
  });

  final String orgId;
  final String batchId;
  final ValueChanged<_Chapter> onPick;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    final syllabus = ref.watch(batchSyllabusProvider((orgId, batchId)));
    return syllabus.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (_, _) => _ErrorRetry(
        message: s.quizTreeError,
        onRetry: () => ref.invalidate(batchSyllabusProvider((orgId, batchId))),
      ),
      data: (data) => data.usable
          ? _ChapterList(
              subjects: data.subjects,
              onPick: (id, name) => onPick(_Chapter(id, name)),
            )
          : _ContentTreePicker(
              onPick: (id, name) => onPick(_Chapter(id, name)),
            ),
    );
  }
}

class _ErrorRetry extends ConsumerWidget {
  const _ErrorRetry({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message),
          TextButton(
            key: const Key('quiz-retry'),
            onPressed: onRetry,
            child: Text(s.teachRetry),
          ),
        ],
      ),
    );
  }
}

/// Searchable subjects → chapters expanders.
class _ChapterList extends ConsumerStatefulWidget {
  const _ChapterList({required this.subjects, required this.onPick});
  final List<SyllabusSubject> subjects;
  final void Function(String id, String name) onPick;

  @override
  ConsumerState<_ChapterList> createState() => _ChapterListState();
}

class _ChapterListState extends ConsumerState<_ChapterList> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final q = _query.trim().toLowerCase();
    final rows = <Widget>[];
    for (final subject in widget.subjects) {
      final topics = [
        for (final t in subject.topics)
          if (q.isEmpty ||
              vmLocalized(t.name, ml: s.ml).toLowerCase().contains(q))
            t,
      ];
      if (topics.isEmpty) continue;
      rows.add(
        ExpansionTile(
          // A new key per query so a search opens the matching subjects.
          key: ValueKey('${subject.id}|$q'),
          initiallyExpanded: q.isNotEmpty,
          title: Text(
            vmLocalized(subject.name, ml: s.ml),
            style: const TextStyle(
              fontWeight: FontWeight.w800,
              color: VmColors.navy,
            ),
          ),
          children: [
            for (final t in topics)
              ListTile(
                key: Key('topic-${t.id}'),
                title: Text(vmLocalized(t.name, ml: s.ml)),
                onTap: () => widget.onPick(t.id, vmLocalized(t.name, ml: s.ml)),
              ),
          ],
        ),
      );
    }
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 4, 20, 8),
          child: TextField(
            key: const Key('quiz-search'),
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search),
              hintText: s.quizSearch,
            ),
            onChanged: (v) => setState(() => _query = v),
          ),
        ),
        Expanded(
          child: rows.isEmpty
              ? Center(
                  child: Text(
                    widget.subjects.any((x) => x.topics.isNotEmpty)
                        ? s.quizNoMatches
                        : s.quizTrackEmpty,
                  ),
                )
              : ListView(children: rows),
        ),
      ],
    );
  }
}

/// level → track → subject → chapter drill-down over the learner content tree
/// (the same catalog and repository the Learn tab uses).
class _ContentTreePicker extends ConsumerStatefulWidget {
  const _ContentTreePicker({required this.onPick});
  final void Function(String id, String name) onPick;

  @override
  ConsumerState<_ContentTreePicker> createState() => _ContentTreePickerState();
}

class _ContentTreePickerState extends ConsumerState<_ContentTreePicker> {
  EducationLevel? _level;
  List<(String, String)>? _tracks; // slug, name
  List<SyllabusSubject>? _subjects;
  bool _loading = false;
  bool _failed = false;

  void _back() => setState(() {
    _failed = false;
    if (_subjects != null) {
      _subjects = null;
    } else {
      _level = null;
      _tracks = null;
    }
  });

  Future<void> _openLevel(EducationLevel level) async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _level = level;
      _failed = false;
    });
    if (!level.dynamicExams) {
      setState(
        () =>
            _tracks = [for (final t in level.tracks) (t.slug, s.t(t.en, t.ml))],
      );
      return;
    }
    setState(() => _loading = true);
    try {
      final exams = await ref.read(learnRepositoryProvider).competitiveExams();
      if (!mounted) return;
      setState(() {
        _tracks = [
          for (final e in exams)
            (e['slug'].toString(), vmLocalized(e['name'], ml: s.ml)),
        ];
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failed = true;
      });
    }
  }

  Future<void> _openTrack(String slug) async {
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final track = await ref.read(learnRepositoryProvider).track(slug);
      if (!mounted) return;
      final syllabus = Syllabus.fromJson({
        'examId': slug,
        'subjects': (track?['subjects'] as List?) ?? const [],
      });
      setState(() {
        _subjects = syllabus.subjects;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _failed = true;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    Widget body;
    if (_loading) {
      body = const Center(child: CircularProgressIndicator());
    } else if (_failed) {
      body = _ErrorRetry(message: s.quizTreeError, onRetry: _back);
    } else if (_subjects != null) {
      body = _ChapterList(subjects: _subjects!, onPick: widget.onPick);
    } else if (_tracks != null) {
      body = ListView(
        children: [
          for (final (slug, name) in _tracks!)
            ListTile(
              key: Key('track-$slug'),
              title: Text(name),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _openTrack(slug),
            ),
        ],
      );
    } else {
      body = ListView(
        children: [
          for (final level in educationLevels)
            ListTile(
              key: Key('level-${level.code}'),
              title: Text(s.t(level.en, level.ml)),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => _openLevel(level),
            ),
        ],
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 4),
          child: Row(
            children: [
              if (_level != null)
                IconButton(
                  key: const Key('quiz-tree-back'),
                  tooltip: s.quizBack,
                  icon: const Icon(Icons.arrow_back),
                  onPressed: _back,
                ),
              Expanded(
                child: Text(
                  s.quizAllChapters,
                  style: const TextStyle(
                    fontWeight: FontWeight.w800,
                    color: VmColors.muted,
                  ),
                ),
              ),
            ],
          ),
        ),
        Expanded(child: body),
      ],
    );
  }
}
