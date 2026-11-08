import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../../core/network/api_client.dart';

/// Online classes and teacher booking (FR-LIV, FR-TCH). Thin wrapper over the
/// API; every call returns the `data` part of the response envelope.
class LiveApi {
  LiveApi(this._api);
  final ApiClient _api;

  Map<String, dynamic> _data(Map<String, dynamic> res) =>
      Map<String, dynamic>.from(res['data'] as Map? ?? const {});

  List<Map<String, dynamic>> _items(Map<String, dynamic> res) {
    final data = _data(res);
    return [
      for (final item in (data['items'] as List? ?? const []))
        Map<String, dynamic>.from(item as Map),
    ];
  }

  // Students
  Future<List<Map<String, dynamic>>> liveClasses() async =>
      _items(await _api.get('/live-classes', query: {'limit': 50}));

  Future<Map<String, dynamic>> liveClass(String id) async =>
      _data(await _api.get('/live-classes/$id'));

  Future<Map<String, dynamic>> enroll(String id) async =>
      _data(await _api.post('/live-classes/$id/enroll'));

  Future<List<Map<String, dynamic>>> teachers({
    String? search,
    String? language,
  }) async => _items(
    await _api.get(
      '/teachers',
      query: {
        'limit': 50,
        if (search != null && search.isNotEmpty) 'search': search,
        'language': ?language,
      },
    ),
  );

  Future<Map<String, dynamic>> teacher(String id) async =>
      _data(await _api.get('/teachers/$id'));

  Future<Map<String, dynamic>> slots(
    String teacherId,
    String offeringId,
  ) async => _data(
    await _api.get(
      '/teachers/$teacherId/slots',
      query: {'offeringId': offeringId},
    ),
  );

  Future<Map<String, dynamic>> book(String offeringId, String startsAt) async =>
      _data(
        await _api.post(
          '/bookings',
          data: {'offeringId': offeringId, 'startsAt': startsAt},
        ),
      );

  Future<List<Map<String, dynamic>>> myBookings(String scope) async => _items(
    await _api.get('/bookings/mine', query: {'scope': scope, 'limit': 50}),
  );

  Future<Map<String, dynamic>> booking(String id) async =>
      _data(await _api.get('/bookings/$id'));

  Future<Map<String, dynamic>> checkout(String bookingId) async =>
      _data(await _api.post('/bookings/$bookingId/checkout'));

  Future<Map<String, dynamic>> cancel(String bookingId) async =>
      _data(await _api.post('/bookings/$bookingId/cancel', data: {}));

  Future<void> review(String bookingId, int rating, String comment) =>
      _api.post(
        '/bookings/$bookingId/review',
        data: {
          'rating': rating,
          if (comment.trim().isNotEmpty) 'comment': comment.trim(),
        },
      );

  Future<Map<String, dynamic>> join(String sessionId) async =>
      _data(await _api.post('/live-sessions/$sessionId/join'));

  /// Development servers accept a `stub_` signature; production rejects it.
  Future<void> completeTestPayment(String paymentId) => _api.post(
    '/payments/verify',
    data: {
      'paymentId': paymentId,
      'providerPaymentId': 'pay_test_${DateTime.now().millisecondsSinceEpoch}',
      'providerSignature': 'stub_app',
    },
  );

  // Teachers
  Future<Map<String, dynamic>?> myTeacherProfile() async {
    final res = await _api.get('/teacher/me');
    final data = res['data'];
    return data is Map ? Map<String, dynamic>.from(data) : null;
  }

  Future<Map<String, dynamic>> saveTeacherProfile(
    Map<String, dynamic> body,
  ) async => _data(await _api.put('/teacher/me', data: body));

  Future<Map<String, dynamic>?> teacherSummary() async {
    final data = (await _api.get('/teacher/me/summary'))['data'];
    return data is Map ? Map<String, dynamic>.from(data) : null;
  }

  Future<Map<String, dynamic>> saveAvailability(
    Map<String, dynamic> body,
  ) async => _data(await _api.put('/teacher/me/availability', data: body));

  Future<void> addTimeOff(String date) =>
      _api.post('/teacher/me/time-off', data: {'date': date});

  Future<void> removeTimeOff(String id) =>
      _api.delete('/teacher/me/time-off/$id');

  Future<void> createOffering(Map<String, dynamic> body) =>
      _api.post('/teacher/me/offerings', data: body);

  Future<void> updateOffering(String id, Map<String, dynamic> body) =>
      _api.patch('/teacher/me/offerings/$id', data: body);

  Future<List<Map<String, dynamic>>> teacherSessions(String scope) async =>
      _items(
        await _api.get(
          '/teacher/me/sessions',
          query: {'scope': scope, 'limit': 50},
        ),
      );

  Future<void> scheduleClass(Map<String, dynamic> body) =>
      _api.post('/teacher/me/sessions', data: body);

  Future<void> cancelSession(String id, String reason) =>
      _api.post('/teacher/me/sessions/$id/cancel', data: {'reason': reason});
}

final liveApiProvider = Provider<LiveApi>(
  (ref) => LiveApi(ref.watch(apiClientProvider)),
);

/// The server's own message for a failed call, so students see why.
String apiMessage(
  Object error, {
  String fallback = 'Something went wrong. Please try again.',
}) {
  if (error is DioException) {
    final body = error.response?.data;
    if (body is Map && body['error'] is Map) {
      final message = (body['error'] as Map)['message'];
      if (message is String && message.isNotEmpty) return message;
    }
    if (error.type == DioExceptionType.connectionError ||
        error.type == DioExceptionType.connectionTimeout) {
      return 'No connection. Check your internet and try again.';
    }
  }
  return fallback;
}

String rupees(num paise) {
  if (paise == 0) return 'Free';
  final value = paise / 100;
  return '₹${NumberFormat.decimalPattern('en_IN').format(value % 1 == 0 ? value.toInt() : value)}';
}

DateTime parseTime(Object? iso) => DateTime.parse(iso as String).toLocal();

String dayLabel(DateTime t) => DateFormat('EEE d MMM').format(t);
String timeLabel(DateTime t) => DateFormat('h:mm a').format(t);
String whenLabel(Object? iso) {
  final t = parseTime(iso);
  return '${dayLabel(t)} · ${timeLabel(t)}';
}

/// Opens the class room in the browser or the Jitsi app.
Future<bool> openRoom(String url) =>
    launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);

String teacherName(Map<String, dynamic>? session) {
  final teacher = session?['teacher'];
  if (teacher is Map && teacher['user'] is Map) {
    return ((teacher['user'] as Map)['displayName'] as String?) ?? 'Teacher';
  }
  return 'Teacher';
}

const kindLabels = {
  'ONE_TO_ONE': '1:1',
  'GROUP': 'Group class',
  'WEBINAR': 'Webinar',
};
