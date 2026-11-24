import 'package:dio/dio.dart';
import 'package:sargow/features/family/data/family_api.dart';

DioException dioError(int status, {String? code}) {
  final req = RequestOptions(path: '/x');
  return DioException(
    requestOptions: req,
    response: Response(
      requestOptions: req,
      statusCode: status,
      data: {
        'success': false,
        'error': {'code': code ?? 'ERR', 'message': 'm'},
      },
    ),
    type: DioExceptionType.badResponse,
  );
}

/// In-memory stand-in for [FamilyApi]; no network.
class FakeFamilyApi implements FamilyApi {
  FakeFamilyApi({
    this.roles = const MyRoles(),
    this.preview = const InvitePreview(
      childDisplayName: 'Anu',
      className: 'Class 9',
    ),
    this.acceptError,
    this.birthYearError,
    this.delay = Duration.zero,
  });

  MyRoles roles;
  InvitePreview preview;
  Object? acceptError;
  Object? birthYearError;

  /// Makes accept/confirm slow enough to double-tap.
  Duration delay;
  /// Errors thrown by the next accept/confirm calls, one per call, in order.
  final acceptFailures = <Object>[];
  final confirmFailures = <Object>[];
  Object? createInviteError;
  int acceptCalls = 0;
  int confirmCalls = 0;
  int previewCalls = 0;
  final confirmed = <(String, String)>[];
  final accepted = <(String, String)>[];
  final birthYears = <int>[];

  @override
  Future<MyRoles> myRoles() async => roles;

  @override
  Future<InvitePreview> previewInvite(String code) async {
    previewCalls++;
    return preview;
  }

  @override
  Future<void> acceptInvite(String code, String consentVersion) async {
    acceptCalls++;
    await Future<void>.delayed(delay);
    if (acceptFailures.isNotEmpty) throw acceptFailures.removeAt(0);
    if (acceptError != null) throw acceptError!;
    accepted.add((code, consentVersion));
  }

  @override
  Future<void> setBirthYear(int year) async {
    if (birthYearError != null) throw birthYearError!;
    birthYears.add(year);
  }

  @override
  Future<FamilyInvite> createInvite() async {
    if (createInviteError != null) throw createInviteError!;
    return FamilyInvite(
      id: 'i1',
      code: 'ABCD2345',
      url: 'https://sargow.in/join/ABCD2345',
      expiresAt: DateTime(2030),
    );
  }

  @override
  Future<List<FamilyInvite>> listInvites() async => const [];

  @override
  Future<void> deleteInvite(String id) async {}

  @override
  Future<String> myUserId() async => 'me';

  @override
  Future<List<FamilyLink>> listLinks() async => const [];

  @override
  Future<void> revokeLink(String id) async {}

  @override
  Future<void> confirmLink(String id, String consentVersion) async {
    confirmCalls++;
    await Future<void>.delayed(delay);
    if (confirmFailures.isNotEmpty) throw confirmFailures.removeAt(0);
    confirmed.add((id, consentVersion));
  }
}
