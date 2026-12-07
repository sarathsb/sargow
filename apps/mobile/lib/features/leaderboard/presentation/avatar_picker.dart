import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/avatars.dart';
import '../data/nickname_api.dart';

/// Opens the avatar grid. Returns true once a new choice is saved.
Future<bool> showAvatarPicker(BuildContext context, {String? current}) async {
  final saved = await showModalBottomSheet<bool>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    builder: (_) => _AvatarSheet(current: current),
  );
  return saved == true;
}

class AvatarButton extends ConsumerWidget {
  const AvatarButton({super.key, this.color, this.onSaved});

  final Color? color;
  final VoidCallback? onSaved;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return TextButton.icon(
      style: TextButton.styleFrom(foregroundColor: color),
      icon: const Icon(CupertinoIcons.smiley, size: 18),
      label: Text(s.t('My avatar', 'എന്റെ അവതാർ')),
      onPressed: () async {
        if (await showAvatarPicker(context)) onSaved?.call();
      },
    );
  }
}

class _AvatarSheet extends ConsumerStatefulWidget {
  const _AvatarSheet({this.current});
  final String? current;

  @override
  ConsumerState<_AvatarSheet> createState() => _AvatarSheetState();
}

class _AvatarSheetState extends ConsumerState<_AvatarSheet> {
  String? _selected;
  bool _busy = false;
  bool _failed = false;

  @override
  void initState() {
    super.initState();
    _selected = widget.current;
    if (widget.current == null) {
      ref.read(nicknameApiProvider).loadAvatar().then((value) {
        if (mounted && _selected == null) setState(() => _selected = value);
      }, onError: (_) {});
    }
  }

  Future<void> _pick(String id) async {
    setState(() {
      _selected = id;
      _busy = true;
      _failed = false;
    });
    try {
      await ref.read(nicknameApiProvider).saveAvatar(id);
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
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              s.t('Choose your avatar', 'നിങ്ങളുടെ അവതാർ തിരഞ്ഞെടുക്കൂ'),
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 4),
            Text(
              s.t(
                'Shown next to your name on leaderboards.',
                'ലീഡർബോർഡിൽ നിങ്ങളുടെ പേരിനൊപ്പം കാണിക്കും.',
              ),
              style: TextStyle(color: VmColors.muted),
            ),
            const SizedBox(height: 16),
            GridView.count(
              crossAxisCount: 4,
              shrinkWrap: true,
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                for (final (id, emoji) in kAvatars)
                  Semantics(
                    button: true,
                    selected: id == _selected,
                    label: id,
                    child: InkWell(
                      key: ValueKey('avatar-$id'),
                      borderRadius: BorderRadius.circular(16),
                      onTap: _busy ? null : () => _pick(id),
                      child: Container(
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: VmColors.sand,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            width: 2,
                            color: id == _selected
                                ? VmColors.marigold
                                : Colors.transparent,
                          ),
                        ),
                        child: Text(
                          emoji,
                          style: const TextStyle(fontSize: 34),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
            if (_failed) ...[
              const SizedBox(height: 12),
              Text(
                s.t(
                  'Not saved. Try again.',
                  'സേവ് ചെയ്തില്ല. വീണ്ടും ശ്രമിക്കൂ.',
                ),
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
