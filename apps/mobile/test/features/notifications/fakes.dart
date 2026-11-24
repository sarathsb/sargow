import 'package:sargow/features/notifications/data/notifications_repository.dart';

/// Records push-token calls; no network. [onUnregister] runs inside the
/// delete call, so a test can look at the session at that moment.
class FakeNotificationsRepository implements NotificationsRepository {
  int registerCalls = 0;
  int unregisterCalls = 0;
  Object? unregisterError;
  void Function()? onUnregister;

  @override
  Future<void> ensureDeviceRegistered() async => registerCalls++;

  @override
  Future<void> unregisterDevice() async {
    unregisterCalls++;
    onUnregister?.call();
    if (unregisterError != null) throw unregisterError!;
  }

  @override
  Future<List<Map<String, dynamic>>> listInbox({bool unreadOnly = false}) async =>
      const [];

  @override
  Future<int> unreadCount() async => 0;

  @override
  Future<void> markRead(String id) async {}

  @override
  Future<void> campaignEvent(String campaignId, String type) async {}

  @override
  Future<void> markAllRead() async {}
}
