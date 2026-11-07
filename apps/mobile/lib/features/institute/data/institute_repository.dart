import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/network/api_client.dart';
import '../../../core/org/org_context.dart';

class InstituteApiException implements Exception {
  InstituteApiException(this.message);
  final String message;
  @override
  String toString() => message;
}

class InstituteRepository {
  InstituteRepository(this._api);
  final ApiClient _api;

  Future<List<OrganizationSummary>> listMyOrganizations() async {
    try {
      final rows = await _api.getList('/organizations/mine');
      return rows
          .whereType<Map>()
          .map((e) => OrganizationSummary.fromJson(Map<String, dynamic>.from(e)))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<Map<String, dynamic>?> myStudentProfile(String orgId) async {
    try {
      final res = await _api.get('/organizations/$orgId/students/me');
      final data = res['data'];
      if (data == null) return null;
      return Map<String, dynamic>.from(data as Map);
    } on DioException catch (e) {
      if (e.response?.statusCode == 403 || e.response?.statusCode == 404) {
        return null;
      }
      throw InstituteApiException(_map(e));
    }
  }

  Future<List<Map<String, dynamic>>> feeAssignments(String orgId) async {
    try {
      final rows = await _api.getList('/organizations/$orgId/fees/assignments');
      return rows
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<Map<String, dynamic>> feeLedger(
    String orgId,
    String studentProfileId,
  ) async {
    try {
      final res = await _api.get(
        '/organizations/$orgId/fees/students/$studentProfileId/ledger',
      );
      return Map<String, dynamic>.from(res['data'] as Map);
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<Map<String, dynamic>> checkout(
    String orgId,
    String installmentId,
  ) async {
    try {
      final res = await _api.post(
        '/organizations/$orgId/fees/installments/$installmentId/checkout',
        data: {},
      );
      return Map<String, dynamic>.from(res['data'] as Map);
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<List<Map<String, dynamic>>> receipts(String orgId) async {
    try {
      final rows = await _api.getList('/organizations/$orgId/fees/receipts');
      return rows
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<Map<String, dynamic>?> attendanceSummary(
    String orgId,
    String studentProfileId,
  ) async {
    try {
      final res = await _api.get(
        '/organizations/$orgId/attendance/students/$studentProfileId/summary',
      );
      final data = res['data'];
      if (data == null) return null;
      return Map<String, dynamic>.from(data as Map);
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<List<Map<String, dynamic>>> announcements(String orgId) async {
    try {
      final rows = await _api.getList('/organizations/$orgId/announcements');
      return rows
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<List<Map<String, dynamic>>> inbox(String orgId) async {
    try {
      final rows =
          await _api.getList('/organizations/$orgId/notifications/inbox');
      return rows
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<List<Map<String, dynamic>>> scheduledAssessments(String orgId) async {
    try {
      final rows =
          await _api.getList('/organizations/$orgId/scheduled-assessments');
      return rows
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<Map<String, dynamic>> startAssessment(
    String orgId,
    String assessmentId,
  ) async {
    try {
      final res = await _api.post(
        '/organizations/$orgId/scheduled-assessments/$assessmentId/start',
        data: {},
      );
      return Map<String, dynamic>.from(res['data'] as Map);
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<List<Map<String, dynamic>>> timetable(String orgId) async {
    try {
      final rows = await _api.getList('/organizations/$orgId/timetable');
      return rows
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<List<Map<String, dynamic>>> myChildren(String orgId) async {
    try {
      final rows =
          await _api.getList('/organizations/$orgId/parents/me/children');
      return rows
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  Future<Map<String, dynamic>> childReport(
    String orgId,
    String studentProfileId,
  ) async {
    try {
      final res = await _api.get(
        '/organizations/$orgId/parents/me/children/$studentProfileId/report',
      );
      return Map<String, dynamic>.from(res['data'] as Map);
    } on DioException catch (e) {
      throw InstituteApiException(_map(e));
    }
  }

  String _map(DioException e) {
    final data = e.response?.data;
    if (data is Map && data['error'] is Map) {
      return (data['error'] as Map)['message']?.toString() ?? 'Request failed';
    }
    return e.message ?? 'Request failed';
  }
}

final instituteRepositoryProvider = Provider<InstituteRepository>((ref) {
  return InstituteRepository(ref.watch(apiClientProvider));
});
