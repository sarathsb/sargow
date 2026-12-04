import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../family/application/roles_provider.dart';
import '../data/privacy_api.dart';
import '../../../core/ui/loading.dart';

/// Parent privacy dashboard for one child: what Sargow holds, a download, and
/// an erase of the learning history. The child's diary is only ever a count.
class PrivacyScreen extends ConsumerStatefulWidget {
  const PrivacyScreen({super.key, required this.childId});
  final String childId;

  @override
  ConsumerState<PrivacyScreen> createState() => _PrivacyScreenState();
}

class _PrivacyScreenState extends ConsumerState<PrivacyScreen> {
  bool _busy = false;
  String? _message;
  bool _isError = false;

  Future<void> _download() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final text = await ref.read(privacyApiProvider).exportJson(widget.childId);
      await SharePlus.instance.share(
        ShareParams(text: text, subject: 'Sargow data export'),
      );
    } catch (_) {
      if (mounted) {
        setState(() {
          _isError = true;
          _message = s.t('Could not prepare the download. Try again.', 'ഡൗൺലോഡ് തയ്യാറാക്കാനായില്ല. വീണ്ടും ശ്രമിക്കൂ.');
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _erase() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    final sure = await showDialog<bool>(
      context: context,
      builder: (context) => _EraseDialog(s: s),
    );
    if (sure != true || !mounted) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      await ref.read(privacyApiProvider).erase(widget.childId);
      ref.invalidate(privacySummaryProvider(widget.childId));
      if (mounted) {
        setState(() {
          _isError = false;
          _message = s.t('Learning history erased.', 'പഠന ചരിത്രം മായ്ച്ചു.');
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _isError = true;
          _message = s.t('Could not erase. Nothing was deleted.', 'മായ്ക്കാനായില്ല. ഒന്നും ഇല്ലാതാക്കിയിട്ടില്ല.');
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    // Only a child this parent is linked to; anything else is "not found".
    final roles = ref.watch(rolesProvider).valueOrNull;
    final linked = roles?.parentOf.any((c) => c.studentUserId == widget.childId) ?? false;
    final summary = linked ? ref.watch(privacySummaryProvider(widget.childId)) : null;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Privacy and data', 'സ്വകാര്യതയും ഡാറ്റയും'))),
      body: SafeArea(
        child: !linked
            ? Center(
                key: const Key('privacy-not-found'),
                child: Text(s.t('This child is not linked to you.', 'ഈ കുട്ടി നിങ്ങളുമായി ബന്ധിപ്പിച്ചിട്ടില്ല.')),
              )
            : summary!.when(
                loading: () => const VmLoading(shape: VmLoadingShape.detail),
                error: (_, _) => Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(s.t('Could not load.', 'ലോഡ് ചെയ്യാനായില്ല.')),
                      TextButton(
                        key: const Key('privacy-retry'),
                        onPressed: () => ref.invalidate(privacySummaryProvider(widget.childId)),
                        child: Text(s.t('Retry', 'വീണ്ടും ശ്രമിക്കുക')),
                      ),
                    ],
                  ),
                ),
                data: (d) => _Body(
                  data: d,
                  s: s,
                  busy: _busy,
                  message: _message,
                  isError: _isError,
                  onDownload: _download,
                  onErase: _erase,
                ),
              ),
      ),
    );
  }
}

class _Body extends StatelessWidget {
  const _Body({
    required this.data,
    required this.s,
    required this.busy,
    required this.message,
    required this.isError,
    required this.onDownload,
    required this.onErase,
  });

  final PrivacySummary data;
  final AppStrings s;
  final bool busy;
  final String? message;
  final bool isError;
  final VoidCallback onDownload;
  final VoidCallback onErase;

  @override
  Widget build(BuildContext context) {
    Widget row(String label, String value) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [Expanded(child: Text(label)), Text(value, style: const TextStyle(fontWeight: FontWeight.w600))],
      ),
    );
    final given = data.consentGivenAt;
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        Text(
          data.childName ?? '',
          style: Theme.of(context).textTheme.titleLarge,
        ),
        const SizedBox(height: 4),
        Text(
          given == null
              ? s.t('Your consent is not recorded yet.', 'നിങ്ങളുടെ സമ്മതം ഇതുവരെ രേഖപ്പെടുത്തിയിട്ടില്ല.')
              : s.t(
                  'You gave consent on ${given.substring(0, 10)}.',
                  'നിങ്ങൾ ${given.substring(0, 10)}ന് സമ്മതം നൽകി.',
                ),
          key: const Key('privacy-consent'),
        ),
        if (message != null) ...[
          const SizedBox(height: 12),
          Text(
            message!,
            key: const Key('privacy-message'),
            style: TextStyle(color: isError ? VmColors.danger : VmColors.brand),
          ),
        ],
        const Divider(height: 28),
        Text(s.t('What Sargow holds', 'സർഗോയുടെ പക്കലുള്ളത്'), style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 6),
        row(s.t('Quiz and test attempts', 'ക്വിസ്, ടെസ്റ്റ് ശ്രമങ്ങൾ'), '${data.attempts}'),
        row(s.t('Daily study records', 'ദിവസേനയുള്ള പഠന രേഖകൾ'), '${data.dailyLogs}'),
        row(s.t('Chapter progress', 'അധ്യായ പുരോഗതി'), '${data.topicProgress}'),
        row(s.t('Planner items', 'പ്ലാനർ ഇനങ്ങൾ'), '${data.plannerItems}'),
        row(
          s.t('Study plan (exam dates, ratings, days off)', 'പഠന പ്ലാൻ (പരീക്ഷാ തീയതി, റേറ്റിങ്, അവധി)'),
          data.hasStudyPlan ? s.t('Yes', 'ഉണ്ട്') : s.t('No', 'ഇല്ല'),
        ),
        row(s.t('Bookmarks', 'ബുക്ക്മാർക്കുകൾ'), '${data.bookmarks}'),
        row(s.t('Study partner', 'സ്റ്റഡി പാർട്ണർ'), data.hasPartner ? s.t('Yes', 'ഉണ്ട്') : s.t('No', 'ഇല്ല')),
        row(s.t('Study promise', 'പഠന വാഗ്ദാനം'), data.hasPromise ? s.t('Yes', 'ഉണ്ട്') : s.t('No', 'ഇല്ല')),
        row(
          s.t('Diary pages (private, you cannot read them)', 'ഡയറി പേജുകൾ (സ്വകാര്യം, നിങ്ങൾക്ക് വായിക്കാനാകില്ല)'),
          '${data.diaryPages}',
        ),
        const SizedBox(height: 20),
        OutlinedButton(
          key: const Key('privacy-download'),
          onPressed: busy ? null : onDownload,
          child: Text(s.t('Download this data', 'ഈ ഡാറ്റ ഡൗൺലോഡ് ചെയ്യുക')),
        ),
        const SizedBox(height: 10),
        OutlinedButton(
          key: const Key('privacy-erase'),
          style: OutlinedButton.styleFrom(foregroundColor: VmColors.danger),
          onPressed: busy ? null : onErase,
          child: Text(s.t('Erase learning history', 'പഠന ചരിത്രം മായ്ക്കുക')),
        ),
        const SizedBox(height: 8),
        Text(
          s.t(
            'Erasing removes progress, attempts, streak, partner and diary. The account and your consent record stay. It cannot be undone.',
            'മായ്ക്കുമ്പോൾ പുരോഗതി, ശ്രമങ്ങൾ, സ്ട്രീക്ക്, പാർട്ണർ, ഡയറി എന്നിവ നീക്കം ചെയ്യും. അക്കൗണ്ടും നിങ്ങളുടെ സമ്മത രേഖയും നിലനിൽക്കും. തിരിച്ചെടുക്കാനാകില്ല.',
          ),
          style: Theme.of(context).textTheme.bodySmall,
        ),
      ],
    );
  }
}

/// The parent must type the word before the erase button works.
class _EraseDialog extends StatefulWidget {
  const _EraseDialog({required this.s});
  final AppStrings s;

  @override
  State<_EraseDialog> createState() => _EraseDialogState();
}

class _EraseDialogState extends State<_EraseDialog> {
  final _word = TextEditingController();

  @override
  void dispose() {
    _word.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.s;
    return AlertDialog(
      title: Text(s.t('Erase learning history?', 'പഠന ചരിത്രം മായ്ക്കണോ?')),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(s.t('Type $kEraseWord to confirm. This cannot be undone.', 'സ്ഥിരീകരിക്കാൻ $kEraseWord എന്ന് ടൈപ്പ് ചെയ്യൂ. ഇത് തിരിച്ചെടുക്കാനാകില്ല.')),
          TextField(
            key: const Key('erase-word'),
            controller: _word,
            autofocus: true,
            onChanged: (_) => setState(() {}),
          ),
        ],
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context, false), child: Text(s.cancel)),
        TextButton(
          key: const Key('erase-confirm'),
          onPressed: _word.text.trim() == kEraseWord ? () => Navigator.pop(context, true) : null,
          child: Text(s.t('Erase', 'മായ്ക്കുക'), style: TextStyle(color: VmColors.danger)),
        ),
      ],
    );
  }
}
