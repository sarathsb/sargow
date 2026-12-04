import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/i18n/app_strings.dart';
import '../../core/network/api_client.dart';
import '../../core/ui/loading.dart';

class DeviceSession {
  const DeviceSession({
    required this.id,
    required this.lastUsed,
    required this.name,
    required this.current,
  });
  final String id;
  final DateTime lastUsed;
  final String name;
  final bool current;
}

abstract class DevicesApi {
  Future<List<DeviceSession>> list();
  Future<void> signOut(String id);
}

class _LiveDevicesApi implements DevicesApi {
  _LiveDevicesApi(this._api);
  final ApiClient _api;

  @override
  Future<List<DeviceSession>> list() async {
    final rows = await _api.getList('/auth/sessions');
    return [
      for (final row in rows.cast<Map<dynamic, dynamic>>())
        DeviceSession(
          id: row['id'] as String,
          lastUsed: DateTime.parse(row['lastUsedAt'] as String).toLocal(),
          name: _name(row['userAgent'] as String?),
          current: row['current'] == true,
        ),
    ];
  }

  @override
  Future<void> signOut(String id) => _api.delete('/auth/sessions/$id');
}

/// A readable name for a user agent.
String _name(String? agent) {
  final value = agent ?? '';
  if (value.contains('Dart')) return 'Sargow app';
  for (final browser in const ['Edg', 'Chrome', 'Firefox', 'Safari']) {
    if (value.contains(browser)) return browser == 'Edg' ? 'Edge' : browser;
  }
  return value.isEmpty ? 'Unknown device' : value;
}

final devicesApiProvider = Provider<DevicesApi>(
  (ref) => _LiveDevicesApi(ref.watch(apiClientProvider)),
);

/// Settings → Signed-in devices (FR-AUTH-02).
class DevicesScreen extends ConsumerStatefulWidget {
  const DevicesScreen({super.key});

  @override
  ConsumerState<DevicesScreen> createState() => _DevicesScreenState();
}

class _DevicesScreenState extends ConsumerState<DevicesScreen> {
  late Future<List<DeviceSession>> _rows = _load();

  Future<List<DeviceSession>> _load() => ref.read(devicesApiProvider).list();

  void _reload() => setState(() {
        _rows = _load();
      });

  Future<void> _signOut(String id) async {
    final strings = ref.read(appStringsProvider);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(devicesApiProvider).signOut(id);
      if (mounted) _reload();
    } catch (_) {
      messenger.showSnackBar(
        SnackBar(
          content: Text(strings.t('Could not sign out', 'സൈൻ ഔട്ട് ചെയ്യാനായില്ല')),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Signed-in devices', 'സൈൻ ഇൻ ചെയ്ത ഉപകരണങ്ങൾ')),
      ),
      body: FutureBuilder<List<DeviceSession>>(
        future: _rows,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const VmLoading(shape: VmLoadingShape.detail);
          }
          if (snapshot.hasError) {
            return Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(s.t('Could not load your devices', 'ഉപകരണങ്ങൾ ലോഡ് ചെയ്യാനായില്ല')),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: _reload,
                    child: Text(s.t('Try again', 'വീണ്ടും ശ്രമിക്കുക')),
                  ),
                ],
              ),
            );
          }
          return ListView(
            children: [
              for (final device in snapshot.data!)
                ListTile(
                  leading: const Icon(CupertinoIcons.device_phone_portrait),
                  title: Text(device.name),
                  subtitle: Text(
                    MaterialLocalizations.of(context).formatMediumDate(device.lastUsed),
                  ),
                  trailing: device.current
                      ? Text(s.t('This device', 'ഈ ഉപകരണം'))
                      : TextButton(
                          onPressed: () => _signOut(device.id),
                          child: Text(s.t('Sign out', 'സൈൻ ഔട്ട്')),
                        ),
                ),
            ],
          );
        },
      ),
    );
  }
}
