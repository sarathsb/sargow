import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Sargow Care: reading that is easier on a child's eyes. A warm tint (less
/// blue light) that can come on by itself in the evening, and larger text.
enum EyeCareMode { off, auto, on }

class EyeCare {
  const EyeCare({
    this.mode = EyeCareMode.auto,
    this.textScale = 1.0,
    this.breaks = true,
  });

  final EyeCareMode mode;

  /// 1.0, 1.15 or 1.3 on top of the phone's own text size.
  final double textScale;

  /// The 20-20-20 reminder while studying.
  final bool breaks;

  EyeCare copyWith({EyeCareMode? mode, double? textScale, bool? breaks}) =>
      EyeCare(
        mode: mode ?? this.mode,
        textScale: textScale ?? this.textScale,
        breaks: breaks ?? this.breaks,
      );
}

const kTextScales = [0.9, 1.0, 1.15, 1.3];

/// Layouts break past this, so the phone's font size and the app's choice together stop here.
const kMaxTextScale = 1.3;

/// "Evening" is 6 PM to 6 AM India time, wherever the phone says it is.
bool isEveningIst(DateTime now) {
  final ist = now.toUtc().add(const Duration(hours: 5, minutes: 30));
  return ist.hour >= 18 || ist.hour < 6;
}

/// Whether the warm tint is on right now.
bool eyeCareTintOn(EyeCare care, DateTime now) => switch (care.mode) {
  EyeCareMode.on => true,
  EyeCareMode.off => false,
  EyeCareMode.auto => isEveningIst(now),
};

const _kMode = 'care_eye_mode';
const _kScale = 'care_text_scale';
const _kBreaks = 'care_eye_breaks';

class EyeCareNotifier extends StateNotifier<EyeCare> {
  EyeCareNotifier() : super(const EyeCare()) {
    _load();
  }

  Future<void> _load() async {
    try {
      final p = await SharedPreferences.getInstance();
      final mode = EyeCareMode.values.firstWhere(
        (m) => m.name == p.getString(_kMode),
        orElse: () => EyeCareMode.auto,
      );
      final scale = p.getDouble(_kScale);
      state = EyeCare(
        mode: mode,
        textScale: kTextScales.contains(scale) ? scale! : 1.0,
        breaks: p.getBool(_kBreaks) ?? true,
      );
    } catch (_) {
      // Keep the defaults when storage is unavailable.
    }
  }

  Future<void> _save() async {
    try {
      final p = await SharedPreferences.getInstance();
      await p.setString(_kMode, state.mode.name);
      await p.setDouble(_kScale, state.textScale);
      await p.setBool(_kBreaks, state.breaks);
    } catch (_) {
      // A failed save only means the choice is forgotten next launch.
    }
  }

  void setMode(EyeCareMode mode) {
    state = state.copyWith(mode: mode);
    _save();
  }

  void setTextScale(double scale) {
    state = state.copyWith(textScale: scale);
    _save();
  }

  void setBreaks(bool on) {
    state = state.copyWith(breaks: on);
    _save();
  }
}

final eyeCareProvider = StateNotifierProvider<EyeCareNotifier, EyeCare>(
  (ref) => EyeCareNotifier(),
);

/// Less blue: keeps red, trims green a little and blue a lot.
const _warm = ColorFilter.matrix(<double>[
  1, 0, 0, 0, 0, //
  0, 0.94, 0, 0, 0, //
  0, 0, 0.76, 0, 0, //
  0, 0, 0, 1, 0, //
]);

/// Wraps the whole app: applies the warm tint and the larger text.
class EyeCareShell extends ConsumerWidget {
  const EyeCareShell({super.key, required this.child, this.now});

  final Widget child;

  /// For tests; defaults to the real clock.
  final DateTime? now;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final care = ref.watch(eyeCareProvider);
    var out = child;
    final mq = MediaQuery.of(context);
    final system = mq.textScaler.scale(1.0);
    final scale = math.min(system * care.textScale, kMaxTextScale);
    if (scale != system) {
      out = MediaQuery(
        data: mq.copyWith(
          textScaler: TextScaler.linear(scale),
        ),
        child: out,
      );
    }
    if (eyeCareTintOn(care, now ?? DateTime.now())) {
      out = ColorFiltered(colorFilter: _warm, child: out);
    }
    return out;
  }
}
