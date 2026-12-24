import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../../auth/application/sign_out.dart';
import '../data/account_deletion_api.dart';
import 'pending_deletion_dialog.dart';

import '../../../core/ui/loading.dart';
/// The Settings row that opens [DeleteAccountScreen].
class DeleteAccountTile extends ConsumerWidget {
  const DeleteAccountTile({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.watch(accountDeletionEnabledProvider)) {
      return const SizedBox.shrink();
    }
    final s = ref.watch(appStringsProvider);
    return ListTile(
      onTap: () => context.push('/delete-account'),
      leading: Icon(CupertinoIcons.trash,
          color: Theme.of(context).colorScheme.error),
      title: Text(s.t('Delete account', 'അക്കൗണ്ട് നീക്കുക')),
      trailing: const Icon(CupertinoIcons.chevron_forward),
    );
  }
}

class DeleteAccountScreen extends ConsumerStatefulWidget {
  const DeleteAccountScreen({super.key});

  @override
  ConsumerState<DeleteAccountScreen> createState() =>
      _DeleteAccountScreenState();
}

class _DeleteAccountScreenState extends ConsumerState<DeleteAccountScreen> {
  final _proof = TextEditingController();
  bool _byCode = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _proof.dispose();
    super.dispose();
  }

  Future<void> _emailCode() async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref.read(accountDeletionApiProvider).sendCode();
      _proof.clear();
      if (mounted) setState(() => _byCode = true);
    } catch (_) {
      if (mounted) {
        setState(() => _error = s.t(
              'Could not send the code. Try again.',
              'കോഡ് അയയ്ക്കാനായില്ല. വീണ്ടും ശ്രമിക്കൂ.',
            ));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete() async {
    final s = ref.read(appStringsProvider);
    final signOut = ref.read(signOutProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final removal = await ref.read(accountDeletionApiProvider).request(
            password: _byCode ? null : _proof.text,
            code: _byCode ? _proof.text.trim() : null,
          );
      if (!mounted) return;
      final day = removalDay(removal);
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (context) => AlertDialog(
          title: Text(s.t('Request received', 'അപേക്ഷ ലഭിച്ചു')),
          content: Text(s.t(
            'Your account will be removed on $day. Sign in before then to keep it.',
            '$day-ന് അക്കൗണ്ട് നീക്കും. നിലനിർത്താൻ അതിനു മുമ്പ് സൈൻ ഇൻ ചെയ്യൂ.',
          )),
          actions: [
            FilledButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('OK'),
            ),
          ],
        ),
      );
      await signOut();
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = s.t(
            'Not done. Check what you entered and try again.',
            'നടന്നില്ല. നൽകിയത് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കൂ.',
          );
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Delete account', 'അക്കൗണ്ട് നീക്കുക'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(s.t(
            'After 30 days your name, email, phone, study history, diary and family links are removed for good. Payment records are kept without your name. Auto-pay stops now.',
            '30 ദിവസത്തിനു ശേഷം നിങ്ങളുടെ പേര്, ഇമെയിൽ, ഫോൺ, പഠന ചരിത്രം, ഡയറി, കുടുംബ ലിങ്കുകൾ എന്നിവ സ്ഥിരമായി നീക്കും. പേയ്മെന്റ് രേഖകൾ പേരില്ലാതെ സൂക്ഷിക്കും. ഓട്ടോ-പേ ഇപ്പോൾ നിർത്തും.',
          )),
          const SizedBox(height: 18),
          TextField(
            controller: _proof,
            obscureText: !_byCode,
            keyboardType: _byCode ? TextInputType.number : null,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: _byCode
                  ? s.t('6-digit code', '6 അക്ക കോഡ്')
                  : s.t('Password', 'പാസ്‌വേഡ്'),
            ),
          ),
          if (!_byCode)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: _busy ? null : _emailCode,
                child: VmBusy(busy: _busy, child: Text(s.t(
                  'No password? Email me a code',
                  'പാസ്‌വേഡ് ഇല്ലേ? കോഡ് ഇമെയിൽ ചെയ്യൂ',
                ))),
              ),
            ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: TextStyle(color: scheme.error)),
          ],
          const SizedBox(height: 18),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: scheme.error,
              foregroundColor: scheme.onError,
            ),
            onPressed: _busy || _proof.text.isEmpty ? null : _delete,
            child: VmBusy(busy: _busy, child: Text(s.t('Delete my account', 'എന്റെ അക്കൗണ്ട് നീക്കുക'))),
          ),
        ],
      ),
    );
  }
}
