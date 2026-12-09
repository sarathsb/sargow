import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/theme/app_theme.dart';
import '../../core/ui/toast.dart';
import '../../core/ui/vm_widgets.dart';
import '../offline/offline_store.dart';
import 'data_settings.dart';

/// "5.2 MB", "340 KB".
String formatBytes(int bytes) {
  if (bytes < 1024) return '$bytes B';
  if (bytes < 1024 * 1024) return '${(bytes / 1024).round()} KB';
  final mb = bytes / (1024 * 1024);
  return '${mb.toStringAsFixed(mb < 10 ? 1 : 0)} MB';
}

/// Settings → Data and downloads.
class DataSettingsScreen extends ConsumerStatefulWidget {
  const DataSettingsScreen({super.key});

  @override
  ConsumerState<DataSettingsScreen> createState() => _DataSettingsScreenState();
}

class _DataSettingsScreenState extends ConsumerState<DataSettingsScreen> {
  int? _used;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_measure);
  }

  Future<void> _measure() async {
    final bytes = await ref.read(offlineStoreProvider).usedBytes();
    if (mounted) setState(() => _used = bytes);
  }

  Future<void> _clear() async {
    final s = ref.read(appStringsProvider);
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(s.t('Remove downloads?', 'ഡൗൺലോഡുകൾ നീക്കണോ?')),
        content: Text(
          s.t(
            'Saved quizzes and PDFs are removed from this phone. Answers waiting to be sent and your scores are kept.',
            'സേവ് ചെയ്ത ക്വിസുകളും PDF-കളും ഫോണിൽ നിന്ന് നീക്കും. അയക്കാനുള്ള ഉത്തരങ്ങളും സ്കോറുകളും നിലനിൽക്കും.',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(s.t('Cancel', 'റദ്ദാക്കുക')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(s.t('Remove', 'നീക്കുക')),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy = true);
    await ref.read(offlineStoreProvider).clearDownloads();
    await _measure();
    if (!mounted) return;
    setState(() => _busy = false);
    VmToast.show(
      context,
      s.t('Downloads removed.', 'ഡൗൺലോഡുകൾ നീക്കി.'),
      type: VmToastType.success,
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final saver = ref.watch(dataSettingsProvider).dataSaver;
    final used = _used;
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Data and downloads', 'ഡാറ്റയും ഡൗൺലോഡുകളും')),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          SwitchListTile(
            key: const ValueKey('data-saver'),
            value: saver,
            onChanged: (v) =>
                ref.read(dataSettingsProvider.notifier).setDataSaver(v),
            title: Text(s.t('Data saver', 'ഡാറ്റ സേവർ')),
            subtitle: Text(
              s.t(
                'Videos wait for you to press play instead of starting on their own.',
                'വീഡിയോകൾ തനിയെ തുടങ്ങാതെ പ്ലേ അമർത്തുമ്പോൾ മാത്രം തുടങ്ങും.',
              ),
            ),
            activeThumbColor: VmColors.brand,
            tileColor: VmColors.card,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
              side: BorderSide(color: VmColors.line),
            ),
          ),
          const SizedBox(height: 16),
          VmCard(
            child: Row(
              children: [
                Icon(CupertinoIcons.arrow_down_circle, color: VmColors.brand),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.t('Saved on this phone', 'ഈ ഫോണിൽ സേവ് ചെയ്തത്'),
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                      Text(
                        key: const ValueKey('downloads-size'),
                        used == null ? '…' : formatBytes(used),
                        style: TextStyle(color: VmColors.muted),
                      ),
                    ],
                  ),
                ),
                OutlinedButton(
                  key: const ValueKey('clear-downloads'),
                  onPressed: _busy || (used ?? 0) == 0 ? null : _clear,
                  child: Text(s.t('Remove', 'നീക്കുക')),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          Text(
            s.t(
              'Downloads are kept inside Sargow, private to the app, and are removed when you sign out.',
              'ഡൗൺലോഡുകൾ Sargow-നുള്ളിൽ, ആപ്പിന് മാത്രമായി സൂക്ഷിക്കുന്നു; സൈൻ ഔട്ട് ചെയ്യുമ്പോൾ നീക്കും.',
            ),
            style: TextStyle(color: VmColors.muted, fontSize: 12),
          ),
        ],
      ),
    );
  }
}
