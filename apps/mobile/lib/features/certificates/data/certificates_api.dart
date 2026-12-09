import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

class Certificate {
  const Certificate({
    required this.code,
    required this.title,
    required this.detail,
    required this.issuedAt,
    required this.verifyUrl,
    required this.qrUrl,
  });

  factory Certificate.fromJson(Map<String, dynamic> json) {
    Map<String, String> text(Object? v) => {
      for (final e in ((v as Map?) ?? const {}).entries)
        e.key.toString(): e.value.toString(),
    };
    return Certificate(
      code: json['code']?.toString() ?? '',
      title: text(json['title']),
      detail: text(json['detail']),
      issuedAt:
          DateTime.tryParse(json['issuedAt']?.toString() ?? '') ??
          DateTime.now(),
      verifyUrl: json['verifyUrl']?.toString() ?? '',
      qrUrl: json['qrUrl']?.toString() ?? '',
    );
  }

  final String code;
  final Map<String, String> title;
  final Map<String, String> detail;
  final DateTime issuedAt;

  /// The page a QR scan opens.
  final String verifyUrl;
  final String qrUrl;
}

class CertificatesApi {
  CertificatesApi(this._api);
  final ApiClient _api;

  Future<List<Certificate>> list() async => [
    for (final raw in await _api.getList('/me/certificates'))
      Certificate.fromJson(Map<String, dynamic>.from(raw as Map)),
  ];
}

final certificatesApiProvider = Provider<CertificatesApi>(
  (ref) => CertificatesApi(ref.watch(apiClientProvider)),
);
