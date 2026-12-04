import 'dart:math';

import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/i18n/app_strings.dart';
import 'reference_data.dart';

const _pad = EdgeInsets.all(16);

/// Every study tool in one place.
class ToolsScreen extends ConsumerWidget {
  const ToolsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    Widget link(IconData icon, String label, String route) => ListTile(
      leading: Icon(icon),
      title: Text(label),
      trailing: const Icon(CupertinoIcons.chevron_forward, size: 16),
      onTap: () => context.push(route),
    );
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Study tools', 'പഠന സഹായികൾ'))),
      body: ListView(
        children: [
          link(
            CupertinoIcons.textformat,
            s.t('Word of the day', 'ഇന്നത്തെ വാക്ക്'),
            '/tools/word',
          ),
          link(
            CupertinoIcons.book,
            s.t('Dictionary', 'നിഘണ്ടു'),
            '/dictionary',
          ),
          link(
            CupertinoIcons.square_grid_3x2,
            s.t('Periodic table', 'ആവർത്തന പട്ടിക'),
            '/tools/elements',
          ),
          link(
            CupertinoIcons.function,
            s.t('Formula finder', 'സൂത്രവാക്യങ്ങൾ'),
            '/tools/formulas',
          ),
          link(
            CupertinoIcons.arrow_right_arrow_left,
            s.t('Unit converter', 'യൂണിറ്റ് മാറ്റം'),
            '/tools/units',
          ),
          link(
            CupertinoIcons.percent,
            s.t('Percentage and grade', 'ശതമാനവും ഗ്രേഡും'),
            '/tools/percentage',
          ),
          link(
            CupertinoIcons.person_badge_plus,
            s.t('Age on a date (PSC)', 'പ്രായം കണക്കാക്കാം (PSC)'),
            '/tools/age',
          ),
          link(
            CupertinoIcons.multiply_circle,
            s.t('Mental maths drill', 'മനക്കണക്ക് പരിശീലനം'),
            '/tools/drill',
          ),
          link(
            CupertinoIcons.globe,
            s.t('Kerala and India facts', 'കേരളം, ഇന്ത്യ വിവരങ്ങൾ'),
            '/feed',
          ),
          link(
            CupertinoIcons.time,
            s.t('On this day', 'ചരിത്രത്തിൽ ഇന്ന്'),
            '/tools/on-this-day',
          ),
          link(
            CupertinoIcons.lab_flask,
            s.t('Chemical compounds', 'രാസ സംയുക്തങ്ങൾ'),
            '/tools/compounds',
          ),
          link(
            CupertinoIcons.sparkles,
            s.t('Science picture of the day', 'ഇന്നത്തെ ശാസ്ത്ര ചിത്രം'),
            '/tools/picture',
          ),
          link(
            CupertinoIcons.search,
            s.t('Book finder', 'പുസ്തകം കണ്ടെത്താം'),
            '/tools/books',
          ),
          link(
            CupertinoIcons.bell,
            s.t('Scholarships and last dates', 'സ്കോളർഷിപ്പ്, അവസാന തീയതികൾ'),
            '/exam-dates',
          ),
        ],
      ),
    );
  }
}

class ElementsScreen extends ConsumerStatefulWidget {
  const ElementsScreen({super.key});

  @override
  ConsumerState<ElementsScreen> createState() => _ElementsScreenState();
}

class _ElementsScreenState extends ConsumerState<ElementsScreen> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final found = findElements(_query);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Periodic table', 'ആവർത്തന പട്ടിക'))),
      body: Column(
        children: [
          Padding(
            padding: _pad,
            child: TextField(
              decoration: InputDecoration(
                labelText: s.t(
                  'Name, symbol or number',
                  'പേര്, ചിഹ്നം അല്ലെങ്കിൽ നമ്പർ',
                ),
              ),
              onChanged: (v) => setState(() => _query = v),
            ),
          ),
          Expanded(
            child: ListView.builder(
              itemCount: found.length,
              itemBuilder: (context, i) {
                final e = found[i];
                return ListTile(
                  leading: CircleAvatar(child: Text(e.symbol)),
                  title: Text('${e.number}. ${e.name}'),
                  subtitle: Text(
                    [
                      s.t('Mass ${e.mass}', 'അറ്റോമിക ഭാരം ${e.mass}'),
                      if (e.valency != null)
                        s.t('Valency ${e.valency}', 'സംയോജകത ${e.valency}'),
                    ].join(' · '),
                  ),
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class FormulasScreen extends ConsumerStatefulWidget {
  const FormulasScreen({super.key});

  @override
  ConsumerState<FormulasScreen> createState() => _FormulasScreenState();
}

class _FormulasScreenState extends ConsumerState<FormulasScreen> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final q = _query.trim().toLowerCase();
    final found = formulas
        .where((f) => '${f.$1} ${f.$2}'.toLowerCase().contains(q))
        .toList();
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Formula finder', 'സൂത്രവാക്യങ്ങൾ'))),
      body: Column(
        children: [
          Padding(
            padding: _pad,
            child: TextField(
              decoration: InputDecoration(labelText: s.t('Search', 'തിരയുക')),
              onChanged: (v) => setState(() => _query = v),
            ),
          ),
          Expanded(
            child: ListView.builder(
              itemCount: found.length,
              itemBuilder: (context, i) => ListTile(
                title: Text(found[i].$3),
                subtitle: Text('${found[i].$1} · ${found[i].$2}'),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

TextField _number(
  TextEditingController controller,
  String label,
  VoidCallback changed,
) => TextField(
  controller: controller,
  keyboardType: const TextInputType.numberWithOptions(
    decimal: true,
    signed: true,
  ),
  inputFormatters: [
    FilteringTextInputFormatter.allow(RegExp(r'[0-9.\-]')),
    LengthLimitingTextInputFormatter(12),
  ],
  decoration: InputDecoration(labelText: label),
  onChanged: (_) => changed(),
);

class UnitsScreen extends ConsumerStatefulWidget {
  const UnitsScreen({super.key});

  @override
  ConsumerState<UnitsScreen> createState() => _UnitsScreenState();
}

class _UnitsScreenState extends ConsumerState<UnitsScreen> {
  final _value = TextEditingController(text: '1');
  String _group = 'Length';
  String _from = 'kilometre';
  String _to = 'metre';

  @override
  void dispose() {
    _value.dispose();
    super.dispose();
  }

  Widget _pick(
    String value,
    Iterable<String> items,
    void Function(String) on,
  ) => DropdownButton<String>(
    value: value,
    isExpanded: true,
    items: [for (final i in items) DropdownMenuItem(value: i, child: Text(i))],
    onChanged: (v) => setState(() => on(v!)),
  );

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final value = double.tryParse(_value.text);
    final units = unitGroups[_group]!.keys;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Unit converter', 'യൂണിറ്റ് മാറ്റം'))),
      body: ListView(
        padding: _pad,
        children: [
          _pick(_group, unitGroups.keys, (v) {
            _group = v;
            _from = unitGroups[v]!.keys.elementAt(0);
            _to = unitGroups[v]!.keys.elementAt(1);
          }),
          _number(_value, s.t('Value', 'മൂല്യം'), () => setState(() {})),
          _pick(_from, units, (v) => _from = v),
          _pick(_to, units, (v) => _to = v),
          const SizedBox(height: 16),
          if (value != null)
            Text(
              '${_tidy(convert(value, _group, _from, _to))} $_to',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
        ],
      ),
    );
  }

  String _tidy(double v) => v
      .toStringAsFixed(6)
      .replaceFirst(RegExp(r'0+$'), '')
      .replaceFirst(RegExp(r'\.$'), '');
}

class PercentageScreen extends ConsumerStatefulWidget {
  const PercentageScreen({super.key});

  @override
  ConsumerState<PercentageScreen> createState() => _PercentageScreenState();
}

class _PercentageScreenState extends ConsumerState<PercentageScreen> {
  final _got = TextEditingController();
  final _max = TextEditingController();

  @override
  void dispose() {
    _got.dispose();
    _max.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final got = double.tryParse(_got.text);
    final max = double.tryParse(_max.text);
    final percent =
        got != null && max != null && max > 0 && got >= 0 && got <= max
        ? got * 100 / max
        : null;
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Percentage and grade', 'ശതമാനവും ഗ്രേഡും')),
      ),
      body: ListView(
        padding: _pad,
        children: [
          _number(
            _got,
            s.t('Marks obtained', 'ലഭിച്ച മാർക്ക്'),
            () => setState(() {}),
          ),
          _number(
            _max,
            s.t('Total marks', 'ആകെ മാർക്ക്'),
            () => setState(() {}),
          ),
          const SizedBox(height: 16),
          if (percent != null)
            Text(
              '${percent.toStringAsFixed(2)}% · ${gradeFor(percent)}',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
          Text(
            s.t(
              'Grade bands are a guide. Check your board.',
              'ഗ്രേഡ് ഒരു സൂചന മാത്രം.',
            ),
          ),
        ],
      ),
    );
  }
}

class AgeScreen extends ConsumerStatefulWidget {
  const AgeScreen({super.key});

  @override
  ConsumerState<AgeScreen> createState() => _AgeScreenState();
}

class _AgeScreenState extends ConsumerState<AgeScreen> {
  DateTime? _born;
  DateTime _on = DateTime(DateTime.now().year, 1, 1);

  Future<void> _choose(DateTime initial, void Function(DateTime) on) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(1950),
      lastDate: DateTime(2100),
    );
    if (picked != null && mounted) setState(() => on(picked));
  }

  String _date(DateTime d) => '${d.day}/${d.month}/${d.year}';

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final born = _born;
    final age = born != null && !born.isAfter(_on) ? ageOn(born, _on) : null;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Age on a date', 'പ്രായം കണക്കാക്കാം'))),
      body: ListView(
        padding: _pad,
        children: [
          ListTile(
            title: Text(s.t('Date of birth', 'ജനന തീയതി')),
            subtitle: Text(born == null ? '—' : _date(born)),
            onTap: () => _choose(born ?? DateTime(2005), (d) => _born = d),
          ),
          ListTile(
            title: Text(
              s.t('Age as on (from the notice)', 'വിജ്ഞാപനത്തിലെ തീയതി'),
            ),
            subtitle: Text(_date(_on)),
            onTap: () => _choose(_on, (d) => _on = d),
          ),
          if (age != null)
            Text(
              s.t(
                '${age.years} years, ${age.months} months, ${age.days} days',
                '${age.years} വർഷം, ${age.months} മാസം, ${age.days} ദിവസം',
              ),
              style: Theme.of(context).textTheme.headlineSmall,
            ),
          const SizedBox(height: 8),
          Text(
            s.t(
              'Age limits and relaxations differ by post and category. '
                  'Check the official notification.',
              'പ്രായപരിധിയും ഇളവും തസ്തിക അനുസരിച്ച് മാറും. '
                  'ഔദ്യോഗിക വിജ്ഞാപനം നോക്കുക.',
            ),
          ),
        ],
      ),
    );
  }
}

/// A sum and its answer.
({String text, int answer}) makeSum(Random random) {
  final a = random.nextInt(11) + 2;
  final b = random.nextInt(11) + 2;
  return switch (random.nextInt(4)) {
    0 => (text: '${a * 7} + ${b * 9}', answer: a * 7 + b * 9),
    1 => (text: '${a * 9 + b * 3} − ${b * 3}', answer: a * 9),
    2 => (text: '$a × $b', answer: a * b),
    _ => (text: '${a * b} ÷ $a', answer: b),
  };
}

class DrillScreen extends ConsumerStatefulWidget {
  const DrillScreen({super.key});

  @override
  ConsumerState<DrillScreen> createState() => _DrillScreenState();
}

class _DrillScreenState extends ConsumerState<DrillScreen> {
  static const _total = 10;
  final _random = Random();
  final _text = TextEditingController();
  final _clock = Stopwatch()..start();
  late var _sum = makeSum(_random);
  int _done = 0;
  int _right = 0;
  String? _last;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  void _answer() {
    final given = int.tryParse(_text.text);
    if (given == null) return;
    final s = ref.read(appStringsProvider);
    setState(() {
      final ok = given == _sum.answer;
      if (ok) _right++;
      _last = ok ? s.t('Correct', 'ശരി') : '${_sum.text} = ${_sum.answer}';
      _done++;
      if (_done == _total) _clock.stop();
      _sum = makeSum(_random);
      _text.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final big = Theme.of(context).textTheme.headlineMedium;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Mental maths', 'മനക്കണക്ക്'))),
      body: ListView(
        padding: _pad,
        children: _done == _total
            ? [
                Text('$_right / $_total', style: big),
                Text(
                  s.t(
                    'Time: ${_clock.elapsed.inSeconds} seconds',
                    'സമയം: ${_clock.elapsed.inSeconds} സെക്കൻഡ്',
                  ),
                ),
                if (_last != null) Text(_last!),
                FilledButton(
                  onPressed: () => setState(() {
                    _done = 0;
                    _right = 0;
                    _last = null;
                    _clock
                      ..reset()
                      ..start();
                  }),
                  child: Text(s.t('Again', 'വീണ്ടും')),
                ),
              ]
            : [
                Text('${_done + 1} / $_total'),
                Text('${_sum.text} = ?', style: big),
                TextField(
                  controller: _text,
                  autofocus: true,
                  keyboardType: TextInputType.number,
                  inputFormatters: [
                    FilteringTextInputFormatter.digitsOnly,
                    LengthLimitingTextInputFormatter(6),
                  ],
                  onSubmitted: (_) => _answer(),
                ),
                FilledButton(
                  onPressed: _answer,
                  child: Text(s.t('Next', 'അടുത്തത്')),
                ),
                if (_last != null) Text(_last!),
              ],
      ),
    );
  }
}
