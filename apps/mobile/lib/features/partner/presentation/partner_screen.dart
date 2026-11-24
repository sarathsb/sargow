import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/partner_api.dart';

const kNicknameMax = 12;

/// Pick a study partner and name it. Names are 1 to 12 letters (English or
/// Malayalam); the server checks them again and may refuse rude words.
class PartnerScreen extends ConsumerStatefulWidget {
  const PartnerScreen({super.key});

  @override
  ConsumerState<PartnerScreen> createState() => _PartnerScreenState();
}

class _PartnerScreenState extends ConsumerState<PartnerScreen> {
  final _name = TextEditingController();
  PartnerKind? _kind;
  bool _loadedCurrent = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  String _problemText(AppStrings s, NicknameProblem p) => switch (p) {
    NicknameProblem.empty => s.t('Give your partner a name.', 'പാർട്ണർക്ക് ഒരു പേര് നൽകൂ.'),
    NicknameProblem.tooLong => s.t(
      'Names can have up to $kNicknameMax letters.',
      'പേരിൽ പരമാവധി $kNicknameMax അക്ഷരങ്ങൾ മാത്രം.',
    ),
    NicknameProblem.badCharacters => s.t(
      'Use letters only, no numbers or symbols.',
      'അക്ഷരങ്ങൾ മാത്രം ഉപയോഗിക്കുക; അക്കങ്ങളോ ചിഹ്നങ്ങളോ വേണ്ട.',
    ),
    NicknameProblem.notAllowed => s.t(
      'That name cannot be used. Try a kind one.',
      'ആ പേര് ഉപയോഗിക്കാനാകില്ല. നല്ല ഒരു പേര് നോക്കൂ.',
    ),
    NicknameProblem.other => s.t(
      'Could not save. Check your connection and try again.',
      'സേവ് ചെയ്യാനായില്ല. കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
    ),
  };

  Future<void> _save() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    final kind = _kind;
    final name = _name.text.trim();
    if (kind == null) {
      setState(() => _error = s.t('Pick a partner first.', 'ആദ്യം ഒരു പാർട്ണറെ തിരഞ്ഞെടുക്കൂ.'));
      return;
    }
    if (name.isEmpty) {
      setState(() => _error = _problemText(s, NicknameProblem.empty));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(partnerApiProvider).save(kind, name);
      ref.invalidate(partnerProvider);
      if (mounted) context.pop();
    } catch (e) {
      if (!mounted) return;
      setState(
        () => _error = _problemText(s, nicknameProblemFrom(e) ?? NicknameProblem.other),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final current = ref.watch(partnerProvider);
    // Start from the current partner once, so renaming keeps the choice.
    final loaded = current.valueOrNull?.partner;
    if (!_loadedCurrent && loaded != null) {
      _loadedCurrent = true;
      _kind = loaded.kind;
      _name.text = loaded.nickname;
    }
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Your study partner', 'നിങ്ങളുടെ സ്റ്റഡി പാർട്ണർ'))),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              s.t(
                'Choose a partner. It grows as you keep your streak going.',
                'ഒരു പാർട്ണറെ തിരഞ്ഞെടുക്കൂ. നിങ്ങളുടെ സ്ട്രീക്ക് തുടരുമ്പോൾ അത് വളരും.',
              ),
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                for (final k in PartnerKind.values)
                  ChoiceChip(
                    key: Key('partner-kind-${k.code}'),
                    selected: _kind == k,
                    onSelected: _busy ? null : (_) => setState(() => _kind = k),
                    label: Text('${k.emoji}  ${s.ml ? k.nameMl : k.nameEn}'),
                  ),
              ],
            ),
            const SizedBox(height: 18),
            TextField(
              key: const Key('partner-name'),
              controller: _name,
              enabled: !_busy,
              maxLength: kNicknameMax,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(
                labelText: s.t('Name your partner', 'പാർട്ണർക്ക് പേരിടൂ'),
                helperText: s.t(
                  'Only you and your squad can see it.',
                  'നിങ്ങൾക്കും നിങ്ങളുടെ സ്ക്വാഡിനും മാത്രമേ ഇത് കാണാനാകൂ.',
                ),
              ),
            ),
            const SizedBox(height: 12),
            FilledButton(
              key: const Key('partner-save'),
              onPressed: _busy ? null : _save,
              child: Text(_busy ? s.t('Saving…', 'സേവ് ചെയ്യുന്നു…') : s.t('Save', 'സേവ് ചെയ്യുക')),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: const TextStyle(color: VmColors.danger)),
            ],
          ],
        ),
      ),
    );
  }
}
