import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/i18n/app_strings.dart';
import '../data/password_reset_api.dart';

import '../../../core/ui/loading.dart';
/// Email, then the emailed code with a new password.
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  ConsumerState<ForgotPasswordScreen> createState() =>
      _ForgotPasswordScreenState();
}

enum _Step { email, code, done }

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _email = TextEditingController();
  final _code = TextEditingController();
  final _password = TextEditingController();
  _Step _step = _Step.email;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final s = ref.read(appStringsProvider);
    final api = ref.read(passwordResetApiProvider);
    final email = _email.text.trim();
    final asking = _step == _Step.email;
    final invalid = asking
        ? !email.contains('@')
        : _code.text.trim().length != 6 || _password.text.length < 8;
    if (invalid) {
      setState(() => _error = asking
          ? s.t('Enter your email.', 'നിങ്ങളുടെ ഇമെയിൽ നൽകൂ.')
          : s.t(
              'Enter the 6-digit code and at least 8 characters.',
              '6 അക്ക കോഡും കുറഞ്ഞത് 8 അക്ഷരങ്ങളും നൽകൂ.',
            ));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (asking) {
        await api.requestCode(email);
      } else {
        await api.reset(email, _code.text.trim(), _password.text);
      }
      if (mounted) setState(() => _step = asking ? _Step.code : _Step.done);
    } catch (e) {
      final status = e is DioException ? e.response?.statusCode : null;
      if (mounted) {
        setState(() => _error = asking && status == 503
            ? s.t(
                'Email service is not available right now. Please try again later or contact support.',
                'ഇമെയിൽ സേവനം ഇപ്പോൾ ലഭ്യമല്ല. പിന്നീട് ശ്രമിക്കൂ.',
              )
            : status == 429
                ? s.t('Too many tries. Wait a few minutes.',
                    'ഒരുപാട് ശ്രമങ്ങൾ. കുറച്ച് മിനിറ്റ് കാത്തിരിക്കൂ.')
                : asking
            ? s.t(
                'Could not send the code. Try again.',
                'കോഡ് അയയ്ക്കാനായില്ല. വീണ്ടും ശ്രമിക്കൂ.',
              )
            : s.t(
                'Could not set the password. Check the code and try again.',
                'പാസ്‌വേഡ് മാറ്റാനായില്ല. കോഡ് പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കൂ.',
              ));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Forgot password', 'പാസ്‌വേഡ് മറന്നോ')),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          if (_step == _Step.done) ...[
            Text(s.t(
              'Password changed. Sign in with the new one.',
              'പാസ്‌വേഡ് മാറ്റി. പുതിയത് ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യൂ.',
            )),
            const SizedBox(height: 16),
            FilledButton(
              onPressed: () => context.go('/login'),
              child: Text(s.t('Back to sign in', 'സൈൻ ഇന്നിലേക്ക്')),
            ),
          ] else ...[
            TextField(
              controller: _email,
              enabled: _step == _Step.email,
              keyboardType: TextInputType.emailAddress,
              decoration: InputDecoration(labelText: s.t('Email', 'ഇമെയിൽ')),
            ),
            if (_step == _Step.code) ...[
              const SizedBox(height: 12),
              Text(s.t(
                'If that email has an account, a code is on its way.',
                'ആ ഇമെയിലിൽ അക്കൗണ്ട് ഉണ്ടെങ്കിൽ ഒരു കോഡ് അയച്ചിട്ടുണ്ട്.',
              )),
              const SizedBox(height: 12),
              TextField(
                controller: _code,
                keyboardType: TextInputType.number,
                decoration: InputDecoration(
                  labelText: s.t('6-digit code', '6 അക്ക കോഡ്'),
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _password,
                obscureText: true,
                decoration: InputDecoration(
                  labelText: s.t('New password', 'പുതിയ പാസ്‌വേഡ്'),
                ),
              ),
            ],
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(
                _error!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
            const SizedBox(height: 18),
            FilledButton(
              onPressed: _busy ? null : _submit,
              child: VmBusy(busy: _busy, child: Text(_step == _Step.email
                  ? s.t('Send code', 'കോഡ് അയയ്ക്കുക')
                  : s.t('Set password', 'പാസ്‌വേഡ് സജ്ജമാക്കുക'))),
            ),
            TextButton(
              onPressed: () => context.go('/login'),
              child: Text(s.t('Back to sign in', 'സൈൻ ഇന്നിലേക്ക്')),
            ),
          ],
        ],
      ),
    );
  }
}
