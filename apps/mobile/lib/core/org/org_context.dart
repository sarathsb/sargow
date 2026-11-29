import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../network/api_client.dart';

const _orgKey = 'organization_id';

final activeOrganizationIdProvider =
    StateNotifierProvider<ActiveOrganizationNotifier, String?>((ref) {
  return ActiveOrganizationNotifier(ref.watch(secureStorageProvider));
});

class ActiveOrganizationNotifier extends StateNotifier<String?> {
  ActiveOrganizationNotifier(this._storage) : super(null) {
    _load();
  }

  final FlutterSecureStorage _storage;

  Future<void> _load() async {
    final stored = await _storage.read(key: _orgKey);
    // An organisation chosen while this read was in flight wins.
    if (state != null || !mounted) return;
    state = stored;
  }

  Future<void> setOrganizationId(String? id) async {
    if (id == null || id.isEmpty) {
      await _storage.delete(key: _orgKey);
      state = null;
      return;
    }
    await _storage.write(key: _orgKey, value: id);
    state = id;
  }
}

class OrganizationSummary {
  OrganizationSummary({
    required this.id,
    required this.name,
    required this.code,
    this.role,
  });

  final String id;
  final String name;
  final String code;
  final String? role;

  factory OrganizationSummary.fromJson(Map<String, dynamic> json) {
    return OrganizationSummary(
      id: json['id'] as String,
      name: json['name'] as String? ?? 'Institute',
      code: json['code'] as String? ?? '',
      role: json['role'] as String? ??
          (json['membership'] is Map
              ? (json['membership'] as Map)['role'] as String?
              : null),
    );
  }
}
