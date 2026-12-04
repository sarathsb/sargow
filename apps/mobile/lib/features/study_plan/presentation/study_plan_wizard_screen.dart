import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../../countdown/exam_countdown.dart';
import '../data/study_plan_api.dart';

String _day(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

DateTime? _parse(String? s) => s == null ? null : DateTime.tryParse(s);

/// 0 = Sunday.
String weekdayName(AppStrings s, int day) => s.t(
  const ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][day],
  const ['ഞായർ', 'തിങ്കൾ', 'ചൊവ്വ', 'ബുധൻ', 'വ്യാഴം', 'വെള്ളി', 'ശനി'][day],
);

const _breakKinds = ['PRACTICAL', 'MODEL_EXAM', 'STUDY_LEAVE', 'VACATION'];

String _breakLabel(AppStrings s, String kind) => switch (kind) {
  'PRACTICAL' => s.t('Practicals', 'പ്രാക്ടിക്കൽ'),
  'MODEL_EXAM' => s.t('Model exams', 'മോഡൽ പരീക്ഷ'),
  'STUDY_LEAVE' => s.t('Study leave', 'പഠന അവധി'),
  _ => s.t('Vacation', 'വെക്കേഷൻ'),
};

class _SubjectDraft {
  _SubjectDraft(this.id, this.name, this.topicCount);
  final String id;
  final dynamic name;
  final int topicCount;
  bool picked = false;
  int confidence = 3;
  DateTime? examDate;
}

/// Set up a plan, or change the one the learner has ([existing]).
class StudyPlanWizardScreen extends ConsumerStatefulWidget {
  const StudyPlanWizardScreen({super.key, this.existing});

  final StudyPlan? existing;

  @override
  ConsumerState<StudyPlanWizardScreen> createState() => _WizardState();
}

class _WizardState extends ConsumerState<StudyPlanWizardScreen> {
  List<TrackOption> _tracks = const [];
  TrackOption? _track;
  List<_SubjectDraft> _subjects = const [];
  double _weekday = 2;
  double _holiday = 4;
  bool _saturday = false;
  int? _restDay;
  final List<PlanBreak> _breaks = [];

  bool _loading = true;
  bool _loadingSubjects = false;
  bool _saving = false;
  String? _error;

  bool get _editing => widget.existing != null;

  @override
  void initState() {
    super.initState();
    // Starts loading the saved exam date before a class is picked.
    ref.read(examGoalProvider);
    final plan = widget.existing;
    if (plan != null) {
      _weekday = plan.weekdayHours;
      _holiday = plan.holidayHours;
      _saturday = plan.saturdayHoliday;
      _restDay = plan.restDay;
      _breaks.addAll(plan.breaks);
    }
    Future.microtask(_loadTracks);
  }

  Future<void> _loadTracks() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final s = ref.read(appStringsProvider);
    try {
      final api = ref.read(studyPlanApiProvider);
      final tracks = await api.tracks();
      if (!mounted) return;
      setState(() {
        _tracks = tracks;
        _loading = false;
      });
      final plan = widget.existing;
      if (plan != null) {
        final match = tracks.where((t) => t.id == plan.examId);
        if (match.isNotEmpty) await _pickTrack(match.first, plan);
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = s.t('Could not load classes.', 'ക്ലാസുകൾ ലോഡ് ചെയ്യാനായില്ല.');
      });
    }
  }

  Future<void> _pickTrack(TrackOption track, [StudyPlan? from]) async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _track = track;
      _subjects = const [];
      _loadingSubjects = true;
      _error = null;
    });
    try {
      final subjects = await ref.read(studyPlanApiProvider).subjectsOf(track.slug);
      if (!mounted) return;
      final drafts = [
        for (final t in subjects) _SubjectDraft(t.id, t.name, t.topicCount),
      ];
      // A new plan starts from the exam date saved on this phone, if it is still ahead.
      final goal = from == null ? ref.read(examGoalProvider) : null;
      if (goal != null && goal.daysLeft(DateTime.now()) > 0) {
        for (final d in drafts) {
          d.examDate = goal.date;
        }
      }
      if (from != null) {
        for (final d in drafts) {
          final old = from.subjects.where((x) => x.subjectId == d.id);
          if (old.isEmpty) continue;
          d.picked = true;
          d.confidence = old.first.confidence;
          d.examDate = _parse(old.first.examDate);
        }
      }
      setState(() {
        _subjects = drafts;
        _loadingSubjects = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _loadingSubjects = false;
        _error = s.t('Could not load subjects.', 'വിഷയങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.');
      });
    }
  }

  Future<DateTime?> _pickDate(DateTime? initial, {DateTime? first}) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    return showDatePicker(
      context: context,
      initialDate: initial ?? today.add(const Duration(days: 30)),
      firstDate: first ?? today,
      lastDate: today.add(const Duration(days: 365 * 2)),
    );
  }

  Future<void> _addBreak() async {
    final s = ref.read(appStringsProvider);
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final range = await showDateRangePicker(
      context: context,
      firstDate: today,
      lastDate: today.add(const Duration(days: 365 * 2)),
      helpText: s.t('Dates with no school study time', 'പഠന സമയം ഇല്ലാത്ത ദിവസങ്ങൾ'),
    );
    if (range == null || !mounted) return;
    final kind = await showModalBottomSheet<String>(
      context: context,
      builder: (c) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            for (final k in _breakKinds)
              ListTile(
                title: Text(_breakLabel(s, k)),
                onTap: () => Navigator.pop(c, k),
              ),
          ],
        ),
      ),
    );
    if (kind == null) return;
    setState(() => _breaks.add(
      PlanBreak(kind: kind, fromDate: _day(range.start), toDate: _day(range.end)),
    ));
  }

  String? _problem(AppStrings s) {
    if (_track == null) return s.t('Pick your class or exam.', 'ക്ലാസ് / പരീക്ഷ തിരഞ്ഞെടുക്കുക.');
    final picked = _subjects.where((d) => d.picked).toList();
    if (picked.isEmpty) return s.t('Pick at least one subject.', 'ഒരു വിഷയമെങ്കിലും തിരഞ്ഞെടുക്കുക.');
    if (picked.every((d) => d.examDate == null)) {
      return s.t('Add an exam date for at least one subject.', 'ഒരു വിഷയത്തിനെങ്കിലും പരീക്ഷാ തീയതി ചേർക്കുക.');
    }
    return null;
  }

  Future<void> _save() async {
    final s = ref.read(appStringsProvider);
    final problem = _problem(s);
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final subjects = [
      for (final d in _subjects)
        if (d.picked)
          {
            'subjectId': d.id,
            'confidence': d.confidence,
            if (d.examDate != null) 'examDate': _day(d.examDate!),
          },
    ];
    final body = <String, dynamic>{
      'subjects': subjects,
      'weekdayHours': _weekday,
      'holidayHours': _holiday,
      'saturdayHoliday': _saturday,
      // Sent as null on edit to remove the rest day.
      'restDay': _restDay,
      'breaks': [for (final b in _breaks) b.toJson()],
    };
    try {
      final api = ref.read(studyPlanApiProvider);
      final (_, warnings) = _editing
          ? await api.update(body)
          : await api.create({'examId': _track!.id, ...body});
      ref.invalidate(studyPlanProvider);
      if (!mounted) return;
      if (warnings.any) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text(s.t(
            'Some chapters are not published yet or do not fit in your time. Add hours to cover more.',
            'ചില അധ്യായങ്ങൾ പ്രസിദ്ധീകരിച്ചിട്ടില്ല, അല്ലെങ്കിൽ സമയത്തിൽ ഒതുങ്ങുന്നില്ല. കൂടുതൽ മണിക്കൂർ നൽകുക.',
          )),
        ));
      }
      context.go('/study-plan');
    } on DioException catch (e) {
      if (!mounted) return;
      final body = e.response?.data;
      final err = body is Map ? body['error'] : null;
      final message = err is Map ? err['message'] : null;
      setState(() {
        _saving = false;
        _error = message is String
            ? message
            : s.t('Could not save the plan. Try again.', 'പ്ലാൻ സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.');
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = s.t('Could not save the plan. Try again.', 'പ്ലാൻ സേവ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final theme = Theme.of(context);
    final mat = MaterialLocalizations.of(context);
    return Scaffold(
      backgroundColor: VmColors.surface,
      appBar: AppBar(
        title: Text(_editing
            ? s.t('Change your plan', 'പ്ലാൻ മാറ്റുക')
            : s.t('Make your study plan', 'പഠന പ്ലാൻ ഉണ്ടാക്കുക')),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
              children: [
                _Step(1, s.t('Your class or exam', 'നിന്റെ ക്ലാസ് / പരീക്ഷ')),
                if (_editing)
                  Text(vmLocalized(_track?.name, ml: s.ml), style: theme.textTheme.titleMedium)
                else
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final t in _tracks)
                        ChoiceChip(
                          label: Text(vmLocalized(t.name, ml: s.ml)),
                          selected: _track?.id == t.id,
                          onSelected: (_) => _pickTrack(t),
                        ),
                    ],
                  ),
                if (_tracks.isEmpty && _error == null)
                  Text(s.t('No classes are published yet.', 'ക്ലാസുകൾ ഒന്നും പ്രസിദ്ധീകരിച്ചിട്ടില്ല.')),
                const SizedBox(height: 20),
                if (_track != null) ...[
                  _Step(2, s.t('Subjects, how sure you are, exam dates', 'വിഷയങ്ങൾ, ആത്മവിശ്വാസം, പരീക്ഷാ തീയതി')),
                  if (_loadingSubjects)
                    const Padding(
                      padding: EdgeInsets.all(16),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                  for (final d in _subjects) _subjectCard(d, s, mat),
                  if (!_loadingSubjects && _subjects.isEmpty)
                    Text(s.t('No subjects are published for this yet.', 'ഇതിന് വിഷയങ്ങൾ പ്രസിദ്ധീകരിച്ചിട്ടില്ല.')),
                  const SizedBox(height: 20),
                  _Step(3, s.t('Your study hours', 'പഠന സമയം')),
                  _hours(
                    s.t('School days', 'സ്കൂൾ ദിവസങ്ങൾ'),
                    _weekday,
                    (v) => setState(() => _weekday = v),
                  ),
                  _hours(
                    s.t('Holidays and Sundays', 'അവധി ദിവസങ്ങളും ഞായറും'),
                    _holiday,
                    (v) => setState(() => _holiday = v),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    value: _saturday,
                    onChanged: (v) => setState(() => _saturday = v),
                    title: Text(s.t('Saturday is a holiday', 'ശനി അവധിയാണ്')),
                  ),
                  DropdownButtonFormField<int?>(
                    initialValue: _restDay,
                    decoration: InputDecoration(
                      labelText: s.t('Weekly rest day', 'ആഴ്ചയിലെ വിശ്രമ ദിവസം'),
                    ),
                    items: [
                      DropdownMenuItem(value: null, child: Text(s.t('None', 'ഇല്ല'))),
                      for (var d = 0; d < 7; d++)
                        DropdownMenuItem(value: d, child: Text(weekdayName(s, d))),
                    ],
                    onChanged: (v) => setState(() => _restDay = v),
                  ),
                  const SizedBox(height: 12),
                  _Step(4, s.t('Days off (optional)', 'പഠനമില്ലാത്ത ദിവസങ്ങൾ (വേണമെങ്കിൽ)')),
                  Text(
                    s.t(
                      'Practicals, model exams and vacation get no study time. Study leave counts as a holiday.',
                      'പ്രാക്ടിക്കൽ, മോഡൽ പരീക്ഷ, വെക്കേഷൻ എന്നിവയ്ക്ക് പഠന സമയം ഇല്ല. പഠന അവധി അവധി ദിവസം പോലെ.',
                    ),
                    style: theme.textTheme.bodyMedium,
                  ),
                  for (var i = 0; i < _breaks.length; i++)
                    ListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(_breakLabel(s, _breaks[i].kind)),
                      subtitle: Text('${_breaks[i].fromDate} → ${_breaks[i].toDate}'),
                      trailing: IconButton(
                        icon: const Icon(Icons.close),
                        tooltip: s.t('Remove', 'നീക്കുക'),
                        onPressed: () => setState(() => _breaks.removeAt(i)),
                      ),
                    ),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: TextButton.icon(
                      onPressed: _addBreak,
                      icon: const Icon(Icons.add),
                      label: Text(s.t('Add days off', 'ദിവസങ്ങൾ ചേർക്കുക')),
                    ),
                  ),
                ],
                if (_error != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(_error!, style: TextStyle(color: theme.colorScheme.error)),
                  ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: _saving || _track == null ? null : _save,
                  child: _saving
                      ? const SizedBox(
                          height: 20,
                          width: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : Text(_editing
                          ? s.t('Update my plan', 'പ്ലാൻ പുതുക്കുക')
                          : s.t('Make my plan', 'എന്റെ പ്ലാൻ ഉണ്ടാക്കുക')),
                ),
                const SizedBox(height: 8),
                Text(
                  s.t(
                    'Exam dates change. Check with your school and the official site.',
                    'പരീക്ഷാ തീയതികൾ മാറാം. സ്കൂളിലും ഔദ്യോഗിക സൈറ്റിലും ഉറപ്പാക്കുക.',
                  ),
                  style: theme.textTheme.bodySmall,
                ),
              ],
            ),
    );
  }

  Widget _hours(String label, double value, ValueChanged<double> onChanged) {
    final s = ref.watch(appStringsProvider);
    final text = value == value.roundToDouble()
        ? value.toInt().toString()
        : value.toStringAsFixed(1);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('$label: $text ${s.t('h', 'മ.')}'),
        Slider(
          value: value,
          min: 0.5,
          max: 12,
          divisions: 23,
          label: text,
          onChanged: onChanged,
        ),
      ],
    );
  }

  Widget _subjectCard(_SubjectDraft d, AppStrings s, MaterialLocalizations mat) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: VmCard(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: d.picked,
              onChanged: (v) => setState(() => d.picked = v ?? false),
              title: Text(vmLocalized(d.name, ml: s.ml)),
              subtitle: Text(s.t('${d.topicCount} chapters', '${d.topicCount} അധ്യായങ്ങൾ')),
            ),
            if (d.picked) ...[
              Text(s.t('How sure are you?', 'എത്ര ഉറപ്പുണ്ട്?'), style: Theme.of(context).textTheme.bodySmall),
              Wrap(
                spacing: 6,
                children: [
                  for (var c = 1; c <= 5; c++)
                    ChoiceChip(
                      label: Text('$c'),
                      selected: d.confidence == c,
                      onSelected: (_) => setState(() => d.confidence = c),
                    ),
                ],
              ),
              Text(
                s.t('1 = need lots of time, 5 = confident', '1 = ഒരുപാട് സമയം വേണം, 5 = ആത്മവിശ്വാസം'),
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 4),
              TextButton.icon(
                onPressed: () async {
                  final date = await _pickDate(d.examDate);
                  if (date != null) setState(() => d.examDate = date);
                },
                icon: const Icon(Icons.event_outlined),
                label: Text(d.examDate == null
                    ? s.t('Exam date', 'പരീക്ഷാ തീയതി')
                    : mat.formatMediumDate(d.examDate!)),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Step extends StatelessWidget {
  const _Step(this.n, this.title);
  final int n;
  final String title;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text('$n. $title', style: Theme.of(context).textTheme.titleMedium),
  );
}
