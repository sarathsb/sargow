import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/network/api_client.dart';

/// Who the signed-in user is on Sargow: a learner, a parent of linked
/// children, a teacher at a centre, or several at once (GET /me/roles).
enum AppRole { student, parent, teacher }

class ParentOf {
  const ParentOf({
    required this.studentUserId,
    required this.displayName,
    this.className,
  });

  factory ParentOf.fromJson(Map<String, dynamic> json) => ParentOf(
    studentUserId: json['studentUserId'] as String,
    displayName: json['displayName'] as String? ?? '',
    className: json['className'] as String?,
  );

  final String studentUserId;
  final String displayName;
  final String? className;
}

class PendingConfirmation {
  const PendingConfirmation({
    required this.linkId,
    required this.studentDisplayName,
  });

  factory PendingConfirmation.fromJson(Map<String, dynamic> json) =>
      PendingConfirmation(
        linkId: json['linkId'] as String,
        studentDisplayName: json['studentDisplayName'] as String? ?? '',
      );

  final String linkId;
  final String studentDisplayName;
}

class TeacherBatch {
  const TeacherBatch({required this.id, required this.name});

  factory TeacherBatch.fromJson(Map<String, dynamic> json) =>
      TeacherBatch(id: json['id'] as String, name: json['name'] as String? ?? '');

  final String id;
  final String name;
}

class TeacherIn {
  const TeacherIn({
    required this.orgId,
    required this.orgName,
    required this.batches,
  });

  factory TeacherIn.fromJson(Map<String, dynamic> json) => TeacherIn(
    orgId: json['orgId'] as String,
    orgName: json['orgName'] as String? ?? '',
    batches: [
      for (final b in (json['batches'] as List? ?? const []))
        TeacherBatch.fromJson(Map<String, dynamic>.from(b as Map)),
    ],
  );

  final String orgId;
  final String orgName;
  final List<TeacherBatch> batches;
}

class MyRoles {
  const MyRoles({
    this.student = true,
    this.needsBirthYear = false,
    this.limited = false,
    this.managed = false,
    this.parentOf = const [],
    this.pendingConfirmations = const [],
    this.teacherIn = const [],
  });

  factory MyRoles.fromJson(Map<String, dynamic> json) => MyRoles(
    student: json['student'] as bool? ?? false,
    needsBirthYear: json['needsBirthYear'] as bool? ?? false,
    limited: json['limited'] as bool? ?? false,
    managed: json['managed'] as bool? ?? false,
    parentOf: [
      for (final p in (json['parentOf'] as List? ?? const []))
        ParentOf.fromJson(Map<String, dynamic>.from(p as Map)),
    ],
    pendingConfirmations: [
      for (final p in (json['pendingConfirmations'] as List? ?? const []))
        PendingConfirmation.fromJson(Map<String, dynamic>.from(p as Map)),
    ],
    teacherIn: [
      for (final t in (json['teacherIn'] as List? ?? const []))
        TeacherIn.fromJson(Map<String, dynamic>.from(t as Map)),
    ],
  );

  final bool student;
  final bool needsBirthYear;

  /// Under-18 without parental consent: the app runs in limited mode.
  final bool limited;

  /// A child profile run by a parent: no sign-out, a PIN leaves it.
  final bool managed;
  final List<ParentOf> parentOf;
  final List<PendingConfirmation> pendingConfirmations;
  final List<TeacherIn> teacherIn;

  List<AppRole> get availableRoles => [
    if (student) AppRole.student,
    if (parentOf.isNotEmpty || pendingConfirmations.isNotEmpty) AppRole.parent,
    if (teacherIn.isNotEmpty) AppRole.teacher,
  ];

  String homeRouteFor(AppRole role) => switch (role) {
    AppRole.student => '/home',
    AppRole.parent => '/parent',
    AppRole.teacher => '/teach-today',
  };
}

class FamilyInvite {
  const FamilyInvite({
    required this.id,
    required this.code,
    required this.expiresAt,
    this.url,
  });

  factory FamilyInvite.fromJson(Map<String, dynamic> json) => FamilyInvite(
    id: json['id'] as String,
    code: json['code'] as String,
    url: json['url'] as String?,
    expiresAt: DateTime.parse(json['expiresAt'] as String),
  );

  final String id;
  final String code;
  final String? url;
  final DateTime expiresAt;

  /// The link shared with a parent; falls back to the public join URL.
  String get shareUrl => url ?? 'https://sargow.in/join/$code';
}

class InvitePreview {
  const InvitePreview({required this.childDisplayName, this.className});

  factory InvitePreview.fromJson(Map<String, dynamic> json) => InvitePreview(
    childDisplayName: json['childDisplayName'] as String? ?? '',
    className: json['className'] as String?,
  );

  final String childDisplayName;
  final String? className;
}

class FamilyLink {
  const FamilyLink({
    required this.id,
    required this.status,
    required this.parentUserId,
    required this.studentUserId,
    required this.parentName,
    required this.studentName,
  });

  factory FamilyLink.fromJson(Map<String, dynamic> json) => FamilyLink(
    id: json['id'] as String,
    status: json['status'] as String? ?? 'ACTIVE',
    parentUserId: json['parentUserId'] as String,
    studentUserId: json['studentUserId'] as String,
    parentName: (json['parentUser'] as Map?)?['displayName'] as String? ?? '',
    studentName: (json['studentUser'] as Map?)?['displayName'] as String? ?? '',
  );

  final String id;
  final String status;
  final String parentUserId;
  final String studentUserId;
  final String parentName;
  final String studentName;

  bool get isPending => status == 'PENDING';
}

/// Why a family call failed, in terms the UI can explain to a parent or child.
enum FamilyFailure {
  notFound,
  gone,
  tooManyParents,
  tooManyInvites,
  ownCode,
  birthYearLocked,
  parentMustBeAdult,
  other,
}

/// Which family call failed. A bare 409 or 400 only means something for the
/// call that can produce it; anywhere else it is the generic failure.
enum FamilyCall { createInvite, accept, confirm, other }

/// The machine-readable `error.code` the API's exception filter returns.
String? apiErrorCode(Object error) {
  if (error is! DioException) return null;
  final data = error.response?.data;
  final code = data is Map && data['error'] is Map
      ? (data['error'] as Map)['code']
      : null;
  return code is String ? code : null;
}

FamilyFailure familyFailureFrom(
  Object error, {
  FamilyCall call = FamilyCall.other,
}) {
  if (error is! DioException) return FamilyFailure.other;
  final code = apiErrorCode(error);
  if (code == 'BIRTH_YEAR_LOCKED') return FamilyFailure.birthYearLocked;
  if (code == 'PARENT_MUST_BE_ADULT') return FamilyFailure.parentMustBeAdult;
  return switch ((error.response?.statusCode, call)) {
    (404, _) => FamilyFailure.notFound,
    (410, _) => FamilyFailure.gone,
    (409, FamilyCall.createInvite) => FamilyFailure.tooManyInvites,
    (409, FamilyCall.accept || FamilyCall.confirm) =>
      FamilyFailure.tooManyParents,
    (400, FamilyCall.accept) when code != 'VALIDATION_ERROR' =>
      FamilyFailure.ownCode,
    _ => FamilyFailure.other,
  };
}

/// Thin wrapper over the roles and family endpoints; returns parsed models.
class FamilyApi {
  FamilyApi(this._api);
  final ApiClient _api;

  dynamic _data(Map<String, dynamic> res) => res['data'];

  Map<String, dynamic> _map(Map<String, dynamic> res) =>
      Map<String, dynamic>.from(_data(res) as Map? ?? const {});

  Future<MyRoles> myRoles() async => MyRoles.fromJson(_map(await _api.get('/me/roles')));

  Future<FamilyInvite> createInvite() async =>
      FamilyInvite.fromJson(_map(await _api.post('/family/invites')));

  Future<List<FamilyInvite>> listInvites() async => [
    for (final raw in await _api.getList('/family/invites'))
      FamilyInvite.fromJson(Map<String, dynamic>.from(raw as Map)),
  ];

  Future<void> deleteInvite(String id) => _api.delete('/family/invites/$id');

  Future<InvitePreview> previewInvite(String code) async =>
      InvitePreview.fromJson(_map(await _api.post('/family/invites/$code/preview')));

  Future<void> acceptInvite(String code, String consentVersion) => _api.post(
    '/family/invites/$code/accept',
    data: {'consentVersion': consentVersion},
  );

  Future<String> myUserId() async => _map(await _api.get('/users/me'))['id'] as String;

  Future<List<FamilyLink>> listLinks() async => [
    for (final raw in await _api.getList('/family/links'))
      FamilyLink.fromJson(Map<String, dynamic>.from(raw as Map)),
  ];

  Future<void> revokeLink(String id) => _api.delete('/family/links/$id');

  Future<void> confirmLink(String id, String consentVersion) => _api.post(
    '/family/links/$id/confirm',
    data: {'consentVersion': consentVersion},
  );

  Future<void> setBirthYear(int year) =>
      _api.patch('/users/me/preferences', data: {'birthYear': year});
}

final familyApiProvider = Provider<FamilyApi>((ref) {
  return FamilyApi(ref.watch(apiClientProvider));
});

const kInviteCodeLength = 8;
final _inviteCodeChars = RegExp(r'^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$');

/// The invite code in upper case if it is exactly 8 characters from the
/// server's alphabet (no I, L, O, 0, 1); otherwise null.
String? normalizeInviteCode(String raw) {
  final code = raw.trim().toUpperCase();
  return _inviteCodeChars.hasMatch(code) ? code : null;
}
