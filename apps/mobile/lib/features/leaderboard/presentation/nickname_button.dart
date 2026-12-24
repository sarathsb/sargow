import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../data/nickname_api.dart';

import '../../../core/ui/loading.dart';
class NicknameButton extends ConsumerWidget {
  const NicknameButton({super.key, this.color, this.onSaved});

  final Color? color;
  final VoidCallback? onSaved;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return TextButton.icon(
      style: TextButton.styleFrom(foregroundColor: color),
      icon: const Icon(CupertinoIcons.pencil, size: 18),
      label: Text(s.t('My leaderboard nickname', 'എന്റെ ലീഡർബോർഡ് വിളിപ്പേര്')),
      onPressed: () async {
        final saved = await showDialog<bool>(
          context: context,
          builder: (_) => const _NicknameDialog(),
        );
        if (saved == true) onSaved?.call();
      },
    );
  }
}

class _NicknameDialog extends ConsumerStatefulWidget {
  const _NicknameDialog();

  @override
  ConsumerState<_NicknameDialog> createState() => _NicknameDialogState();
}

class _NicknameDialogState extends ConsumerState<_NicknameDialog> {
  final _text = TextEditingController();
  bool _busy = false;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    ref.read(nicknameApiProvider).load().then(
      (value) {
        if (mounted && _text.text.isEmpty) _text.text = value;
      },
      onError: (_) {},
    );
  }

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _failed = false;
    });
    try {
      await ref.read(nicknameApiProvider).save(_text.text.trim());
      if (mounted) Navigator.pop(context, true);
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = false;
          _failed = true;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return AlertDialog(
      title: Text(s.t('Leaderboard nickname', 'ലീഡർബോർഡ് വിളിപ്പേര്')),
      content: TextField(
        controller: _text,
        maxLength: 12,
        decoration: InputDecoration(
          helperText: s.t(
            'Letters only. Under 18s are shown by this name.',
            'അക്ഷരങ്ങൾ മാത്രം. 18 വയസ്സിന് താഴെയുള്ളവരെ ഈ പേരിൽ കാണിക്കും.',
          ),
          helperMaxLines: 3,
          errorText: _failed
              ? s.t(
                  'Not saved. Letters only, then try again.',
                  'സേവ് ചെയ്തില്ല. അക്ഷരങ്ങൾ മാത്രം നൽകി വീണ്ടും ശ്രമിക്കൂ.',
                )
              : null,
          errorMaxLines: 3,
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(s.t('Cancel', 'റദ്ദാക്കുക')),
        ),
        FilledButton(
          onPressed: _busy ? null : _save,
          child: VmBusy(busy: _busy, child: Text(s.t('Save', 'സേവ് ചെയ്യുക'))),
        ),
      ],
    );
  }
}
