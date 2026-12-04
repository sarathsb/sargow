import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';
import '../../../core/session/session_provider.dart';

abstract class ReportApi {
  /// Returns true when this learner had already reported the question.
  Future<bool> send(String questionId, String reason, String? details);
}

class _LiveReportApi implements ReportApi {
  _LiveReportApi(this._api);
  final ApiClient _api;

  @override
  Future<bool> send(String questionId, String reason, String? details) async {
    final res = await _api.post(
      '/questions/$questionId/reports',
      data: {'reason': reason, 'details': ?details},
    );
    return (res['data'] as Map)['alreadyReported'] == true;
  }
}

final reportApiProvider = Provider<ReportApi>(
  (ref) => _LiveReportApi(ref.watch(apiClientProvider)),
);

/// There is nothing to report to in demo mode.
final reportEnabledProvider = Provider<bool>(
  (ref) => !ref.watch(sessionProvider).isDemo,
);
