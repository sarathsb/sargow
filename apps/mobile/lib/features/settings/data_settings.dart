import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Phone-only choices about data use. Saved on this device, never sent.
class DataSettings {
  const DataSettings({this.dataSaver = false});

  /// Videos wait for a tap instead of starting by themselves.
  final bool dataSaver;
}

final dataSettingsProvider =
    StateNotifierProvider<DataSettingsNotifier, DataSettings>(
      (ref) => DataSettingsNotifier(),
    );

class DataSettingsNotifier extends StateNotifier<DataSettings> {
  DataSettingsNotifier() : super(const DataSettings()) {
    _load();
  }

  static const _saverKey = 'data_saver';
  bool _chosen = false;

  Future<void> _load() async {
    try {
      final saved = (await SharedPreferences.getInstance()).getBool(_saverKey);
      if (!mounted || _chosen || saved == null) return;
      state = DataSettings(dataSaver: saved);
    } catch (_) {
      // No storage: keep the default.
    }
  }

  Future<void> setDataSaver(bool on) async {
    _chosen = true;
    state = DataSettings(dataSaver: on);
    try {
      await (await SharedPreferences.getInstance()).setBool(_saverKey, on);
    } catch (_) {
      // The choice still applies for this run.
    }
  }
}
