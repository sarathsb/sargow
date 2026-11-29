import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path_provider/path_provider.dart';

import '../../../core/network/api_client.dart';

/// What a plan unlocks (server feature flags) in English and Malayalam.
const planFeatureLabels = <String, (String, String)>{
  'premiumQuizzes': ('Premium quizzes', 'പ്രീമിയം ക്വിസുകൾ'),
  'premiumMaterials': ('Premium notes and PDFs', 'പ്രീമിയം നോട്ടുകളും PDF-കളും'),
  'advancedMocks': ('Full mock tests', 'മുഴുവൻ മോക്ക് ടെസ്റ്റുകൾ'),
  'analytics': ('Detailed progress reports', 'വിശദമായ പുരോഗതി റിപ്പോർട്ടുകൾ'),
  'adFree': ('No ads', 'പരസ്യങ്ങളില്ല'),
};

/// Feature lines for a plan. Plans send flags (`{adFree: true}`); older or
/// demo data may send a plain list of lines.
List<String> planFeatures(Object? features, {required bool ml}) {
  if (features is List) {
    return features
        .map(
          (f) => f is Map
              ? (((ml ? f['ml'] : null) ?? f['en']) ?? '').toString()
              : '$f',
        )
        .toList();
  }
  if (features is Map) {
    return planFeatureLabels.entries
        .where((e) => features[e.key] == true)
        .map((e) => ml ? e.value.$2 : e.value.$1)
        .toList();
  }
  return const [];
}

class BillingApi {
  BillingApi(this._api, this._dio);
  final ApiClient _api;
  final Dio _dio;

  Map<String, dynamic> _data(Map<String, dynamic> res) =>
      Map<String, dynamic>.from(res['data'] as Map? ?? {});

  Future<List<Map<String, dynamic>>> plans() async => (await _api.getList('/subscription/plans'))
      .whereType<Map>()
      .map((e) => Map<String, dynamic>.from(e))
      .toList();

  Future<Map<String, dynamic>?> mine() async {
    final data = (await _api.get('/subscription'))['data'];
    return data is Map ? Map<String, dynamic>.from(data) : null;
  }

  /// `ONE_TIME` returns a payment to complete; `AUTOPAY` returns a Razorpay
  /// subscription with a link where the learner approves the mandate.
  Future<Map<String, dynamic>> checkout(String planCode, {required bool autopay, String? coupon}) async => _data(
        await _api.post('/subscription/create', data: {
          'planCode': planCode,
          'mode': autopay ? 'AUTOPAY' : 'ONE_TIME',
          if (coupon != null && coupon.trim().isNotEmpty) 'couponCode': coupon.trim(),
        }),
      );

  /// Test servers only: the server accepts a stub signature.
  Future<void> completeTestPayment(String paymentId) => _api.post('/payments/verify', data: {
        'paymentId': paymentId,
        'providerPaymentId': 'pay_test_${DateTime.now().millisecondsSinceEpoch}',
        'providerSignature': 'stub_app',
      });

  Future<void> stopAutopay() => _api.post('/subscription/autopay/cancel');

  Future<List<Map<String, dynamic>>> myPayments() async => (await _api.getList('/payments/mine'))
      .whereType<Map>()
      .map((e) => Map<String, dynamic>.from(e))
      .toList();

  /// Downloads a receipt PDF into the app's temp folder.
  Future<File> downloadReceipt(String paymentId, String receiptNumber) async {
    final dir = await getTemporaryDirectory();
    final file = File('${dir.path}/$receiptNumber.pdf');
    final res = await _dio.get<List<int>>(
      '/payments/$paymentId/receipt.pdf',
      options: Options(responseType: ResponseType.bytes),
    );
    await file.writeAsBytes(res.data ?? const [], flush: true);
    return file;
  }
}

final billingApiProvider = Provider<BillingApi>(
  (ref) => BillingApi(ref.watch(apiClientProvider), ref.watch(dioProvider)),
);
