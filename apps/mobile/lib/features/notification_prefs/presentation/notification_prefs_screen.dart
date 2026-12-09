import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import '../../../core/theme/app_theme.dart';
import '../../../core/ui/async_state_view.dart';
import '../data/push_prefs_api.dart';

/// Which phone notifications to get, and personal quiet hours (FR-NTF-01).
class NotificationPrefsScreen extends ConsumerStatefulWidget {
  const NotificationPrefsScreen({super.key});

  @override
  ConsumerState<NotificationPrefsScreen> createState() =>
      _NotificationPrefsScreenState();
}

class _NotificationPrefsScreenState
    extends ConsumerState<NotificationPrefsScreen> {
  PushPrefs _prefs = const PushPrefs();
  bool _loading = true;
  String? _error;
  bool _saveFailed = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final prefs = await ref.read(pushPrefsApiProvider).load();
      if (!mounted) return;
      setState(() {
        _prefs = prefs;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = ref
            .read(appStringsProvider)
            .t(
              'Could not load your settings.',
              'ക്രമീകരണങ്ങൾ ലോഡ് ചെയ്യാനായില്ല.',
            );
        _loading = false;
      });
    }
  }

  /// Shows the change at once and puts it back if saving fails.
  Future<void> _apply(PushPrefs next, Future<void> Function() save) async {
    final before = _prefs;
    setState(() {
      _prefs = next;
      _saveFailed = false;
    });
    try {
      await save();
    } catch (_) {
      if (mounted) {
        setState(() {
          _prefs = before;
          _saveFailed = true;
        });
      }
    }
  }

  void _toggleKind(String kind, bool on) {
    final muted = {..._prefs.muted};
    on ? muted.remove(kind) : muted.add(kind);
    _apply(
      PushPrefs(
        muted: muted,
        quietFromHour: _prefs.quietFromHour,
        quietUntilHour: _prefs.quietUntilHour,
        weeklyEmailOptOut: _prefs.weeklyEmailOptOut,
      ),
      () => ref.read(pushPrefsApiProvider).saveMuted(muted),
    );
  }

  void _setWeeklyEmail(bool on) {
    _apply(
      PushPrefs(
        muted: _prefs.muted,
        quietFromHour: _prefs.quietFromHour,
        quietUntilHour: _prefs.quietUntilHour,
        weeklyEmailOptOut: !on,
      ),
      () => ref.read(pushPrefsApiProvider).saveWeeklyEmailOptOut(!on),
    );
  }

  void _setQuiet(int? from, int? until) {
    _apply(
      PushPrefs(
        muted: _prefs.muted,
        quietFromHour: from,
        quietUntilHour: until,
        weeklyEmailOptOut: _prefs.weeklyEmailOptOut,
      ),
      () => ref.read(pushPrefsApiProvider).saveQuietHours(from, until),
    );
  }

  String _kindLabel(AppStrings s, String kind) => switch (kind) {
    'EXAM_REMINDER' => s.t('Exam reminders', 'പരീക്ഷാ ഓർമ്മപ്പെടുത്തലുകൾ'),
    'RESULT' => s.t('Results', 'ഫലങ്ങൾ'),
    'ANNOUNCEMENT' => s.t('Institute announcements', 'സ്ഥാപന അറിയിപ്പുകൾ'),
    'ATTENDANCE' => s.t('Attendance', 'ഹാജർ'),
    'FEE_REMINDER' => s.t('Fee reminders', 'ഫീസ് ഓർമ്മപ്പെടുത്തലുകൾ'),
    'LIVE_CLASS' => s.t('Online classes', 'ഓൺലൈൻ ക്ലാസുകൾ'),
    _ => s.t('Study tips and news', 'പഠന നുറുങ്ങുകളും വാർത്തകളും'),
  };

  String _hour(int h) {
    final suffix = h < 12 ? 'AM' : 'PM';
    final twelve = h % 12 == 0 ? 12 : h % 12;
    return '$twelve $suffix';
  }

  Widget _hourPicker(int value, ValueChanged<int> onChanged, String label) {
    return Expanded(
      child: DropdownButtonFormField<int>(
        initialValue: value,
        decoration: InputDecoration(labelText: label),
        items: [
          for (var h = 0; h < 24; h++)
            DropdownMenuItem(value: h, child: Text(_hour(h))),
        ],
        onChanged: (v) {
          if (v != null) onChanged(v);
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    final tileShape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: BorderSide(color: VmColors.line),
    );
    final from = _prefs.quietFromHour ?? 21;
    final until = _prefs.quietUntilHour ?? 7;

    return Scaffold(
      appBar: AppBar(title: Text(s.t('Notifications', 'അറിയിപ്പുകൾ'))),
      body: AsyncStateView(
        loading: _loading,
        error: _error,
        onRetry: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Text(
              s.t(
                'Choose which phone notifications you get. Everything still shows in your inbox.',
                'ഏതൊക്കെ ഫോൺ അറിയിപ്പുകൾ വേണമെന്ന് തിരഞ്ഞെടുക്കൂ. എല്ലാം ഇൻബോക്സിൽ കാണാം.',
              ),
              style: TextStyle(color: VmColors.muted),
            ),
            if (_saveFailed) ...[
              const SizedBox(height: 8),
              Text(
                s.t(
                  'Not saved. Try again.',
                  'സേവ് ചെയ്തില്ല. വീണ്ടും ശ്രമിക്കൂ.',
                ),
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
            const SizedBox(height: 12),
            for (final kind in kMutablePushKinds) ...[
              SwitchListTile(
                key: ValueKey('push-$kind'),
                value: !_prefs.muted.contains(kind),
                onChanged: (on) => _toggleKind(kind, on),
                title: Text(_kindLabel(s, kind)),
                activeThumbColor: VmColors.brand,
                tileColor: VmColors.card,
                shape: tileShape,
              ),
              const SizedBox(height: 8),
            ],
            SwitchListTile(
              key: const ValueKey('weekly-email'),
              value: !_prefs.weeklyEmailOptOut,
              onChanged: _setWeeklyEmail,
              title: Text(
                s.t('Sunday report by email', 'ഞായറാഴ്ച റിപ്പോർട്ട് ഇമെയിലിൽ'),
              ),
              subtitle: Text(
                s.t(
                  'For parents: the week of the child you follow, sent to your verified email.',
                  'രക്ഷിതാക്കൾക്ക്: കുട്ടിയുടെ ആഴ്ച, സ്ഥിരീകരിച്ച ഇമെയിലിൽ.',
                ),
              ),
              activeThumbColor: VmColors.brand,
              tileColor: VmColors.card,
              shape: tileShape,
            ),
            const SizedBox(height: 16),
            SwitchListTile(
              key: const ValueKey('quiet-hours'),
              value: _prefs.quietOn,
              onChanged: (on) =>
                  on ? _setQuiet(from, until) : _setQuiet(null, null),
              title: Text(s.t('Quiet hours', 'നിശബ്ദ സമയം')),
              subtitle: Text(
                _prefs.quietOn
                    ? s.t(
                        'No phone notifications from ${_hour(from)} to ${_hour(until)}',
                        '${_hour(from)} മുതൽ ${_hour(until)} വരെ ഫോൺ അറിയിപ്പുകൾ ഇല്ല',
                      )
                    : s.t(
                        'Sargow never sends study nudges between 10 PM and 7 AM.',
                        'രാത്രി 10 മുതൽ രാവിലെ 7 വരെ Sargow പഠന ഓർമ്മപ്പെടുത്തലുകൾ അയയ്ക്കില്ല.',
                      ),
              ),
              activeThumbColor: VmColors.brand,
              tileColor: VmColors.card,
              shape: tileShape,
            ),
            if (_prefs.quietOn) ...[
              const SizedBox(height: 12),
              Row(
                children: [
                  _hourPicker(
                    from,
                    (v) => _setQuiet(v, until),
                    s.t('From', 'മുതൽ'),
                  ),
                  const SizedBox(width: 12),
                  _hourPicker(
                    until,
                    (v) => _setQuiet(from, v),
                    s.t('Until', 'വരെ'),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
