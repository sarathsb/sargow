import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../data/google_auth.dart';

import '../../../core/ui/loading.dart';
class GoogleButton extends ConsumerStatefulWidget {
  const GoogleButton({super.key, required this.onToken, this.enabled = true});

  /// Signs in to Sargow with the Google ID token.
  final Future<void> Function(String idToken) onToken;
  final bool enabled;

  @override
  ConsumerState<GoogleButton> createState() => _GoogleButtonState();
}

class _GoogleButtonState extends ConsumerState<GoogleButton> {
  bool _busy = false;
  String? _error;

  Future<void> _signIn(GoogleAuth google) async {
    final s = ref.read(appStringsProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final token = await google.idToken();
      if (token != null) await widget.onToken(token);
    } catch (e) {
      if (!mounted) return;
      final taken = e is DioException && e.response?.statusCode == 409;
      setState(
        () => _error = taken
            ? s.t(
                'This email already has an account. Sign in with your password.',
                'ഈ ഇമെയിലിൽ അക്കൗണ്ട് ഉണ്ട്. പാസ്‌വേഡ് ഉപയോഗിച്ച് സൈൻ ഇൻ ചെയ്യൂ.',
              )
            : s.t(
                'Google sign-in did not work. Try again.',
                'ഗൂഗിൾ സൈൻ ഇൻ നടന്നില്ല. വീണ്ടും ശ്രമിക്കൂ.',
              ),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final google = ref.watch(googleAuthProvider);
    if (google == null) return const SizedBox.shrink();
    final s = ref.watch(appStringsProvider);
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 10),
        OutlinedButton.icon(
          onPressed: _busy || !widget.enabled ? null : () => _signIn(google),
          icon: const Icon(CupertinoIcons.person_crop_circle),
          label: VmBusy(busy: _busy, child: Text(s.t('Continue with Google', 'ഗൂഗിൾ ഉപയോഗിച്ച് തുടരൂ'))),
        ),
        if (_error != null) ...[
          const SizedBox(height: 8),
          Text(_error!, style: TextStyle(color: VmColors.danger)),
        ],
      ],
    );
  }
}
