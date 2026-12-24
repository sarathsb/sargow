import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../../core/i18n/app_strings.dart';
import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/motion.dart';
import '../../family/application/roles_provider.dart';

import '../../../core/ui/loading.dart';
/// Creates an account with email and password (POST /auth/register), so a
/// parent who follows a family invite can get in without a centre creating
/// the account for them. The account is signed in straight away and sent
/// through onboarding (the router does that: see onboardingNeededProvider).
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy) return;
    final s = ref.read(appStringsProvider);
    final name = _name.text.trim();
    final email = _email.text.trim();
    final password = _password.text;
    final problem = registerProblem(
      s,
      name: name,
      email: email,
      password: password,
      confirm: _confirm.text,
    );
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final api = ref.read(apiClientProvider);
      // Signing in rebuilds the router and unmounts this screen, so keep what
      // is needed afterwards instead of reading `ref` again.
      final onboarding = ref.read(onboardingNeededProvider.notifier);
      final session = ref.read(sessionProvider.notifier);
      await ref
          .read(secureStorageProvider)
          .delete(key: kPresentationModeKey);
      final res = await api.post(
        '/auth/register',
        data: {'displayName': name, 'email': email, 'password': password},
      );
      final data = Map<String, dynamic>.from(res['data'] as Map);
      // New accounts always onboard (role choice); set before the session so
      // the router's first redirect already knows.
      onboarding.state = true;
      await session.setAuthenticated(
        accessToken: data['accessToken'] as String,
        refreshToken: data['refreshToken'] as String,
      );
    } catch (e) {
      if (!mounted) return;
      final exists = e is DioException && e.response?.statusCode == 400;
      setState(() {
        _error = exists
            ? s.t(
                'We could not create this account. If you already have one, sign in instead.',
                'ഈ അക്കൗണ്ട് ഉണ്ടാക്കാനായില്ല. നിങ്ങൾക്ക് ഇതിനകം അക്കൗണ്ട് ഉണ്ടെങ്കിൽ സൈൻ ഇൻ ചെയ്യുക.',
              )
            : s.t(
                'Something went wrong. Check your connection and try again.',
                'എന്തോ പിഴവുണ്ടായി. കണക്ഷൻ പരിശോധിച്ച് വീണ്ടും ശ്രമിക്കുക.',
              );
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Create your account', 'അക്കൗണ്ട് ഉണ്ടാക്കുക')),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Text(
              s.t(
                'Parents, students and teachers all start here.',
                'രക്ഷിതാക്കൾ, വിദ്യാർത്ഥികൾ, അധ്യാപകർ എല്ലാവരും ഇവിടെ തുടങ്ങുന്നു.',
              ),
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: 18),
            VmReveal(index: 1, child: TextField(
              key: const Key('register-name'),
              controller: _name,
              textCapitalization: TextCapitalization.words,
              decoration: InputDecoration(labelText: s.t('Your name', 'നിങ്ങളുടെ പേര്')),
            )),
            const SizedBox(height: 12),
            VmReveal(index: 2, child: TextField(
              key: const Key('register-email'),
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              decoration: InputDecoration(labelText: s.t('Email', 'ഇമെയിൽ')),
            )),
            const SizedBox(height: 12),
            VmReveal(index: 3, child: TextField(
              key: const Key('register-password'),
              controller: _password,
              obscureText: true,
              decoration: InputDecoration(
                labelText: s.t('Password (8 or more characters)', 'പാസ്‌വേഡ് (8 അക്ഷരമോ കൂടുതലോ)'),
              ),
            )),
            const SizedBox(height: 12),
            VmReveal(index: 4, child: TextField(
              key: const Key('register-confirm'),
              controller: _confirm,
              obscureText: true,
              decoration: InputDecoration(labelText: s.t('Repeat password', 'പാസ്‌വേഡ് ആവർത്തിക്കുക')),
            )),
            const SizedBox(height: 18),
            FilledButton(
              key: const Key('register-submit'),
              onPressed: _busy ? null : _submit,
              child: VmBusy(busy: _busy, child: Text(
                _busy
                    ? s.t('Creating…', 'ഉണ്ടാക്കുന്നു…')
                    : s.t('Create account', 'അക്കൗണ്ട് ഉണ്ടാക്കുക'),
              )),
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(_error!, style: TextStyle(color: VmColors.danger)),
            ],
            const SizedBox(height: 12),
            TextButton(
              onPressed: _busy ? null : () => context.go('/login'),
              child: VmBusy(busy: _busy, child: Text(s.t('I already have an account', 'എനിക്ക് അക്കൗണ്ട് ഉണ്ട്'))),
            ),
          ],
        ),
      ),
    );
  }
}

/// The first thing wrong with the form, in the user's language, or null.
String? registerProblem(
  AppStrings s, {
  required String name,
  required String email,
  required String password,
  required String confirm,
}) {
  if (name.isEmpty) {
    return s.t('Enter your name.', 'നിങ്ങളുടെ പേര് നൽകുക.');
  }
  if (!RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) {
    return s.t('Enter a valid email.', 'ശരിയായ ഇമെയിൽ നൽകുക.');
  }
  if (password.length < 8) {
    return s.t(
      'Use a password of at least 8 characters.',
      'കുറഞ്ഞത് 8 അക്ഷരമുള്ള പാസ്‌വേഡ് ഉപയോഗിക്കുക.',
    );
  }
  if (password != confirm) {
    return s.t('The two passwords do not match.', 'രണ്ട് പാസ്‌വേഡുകളും ഒന്നല്ല.');
  }
  return null;
}
