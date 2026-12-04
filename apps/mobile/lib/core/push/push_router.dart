import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';

const _allowedPrefixes = [
  '/home',
  '/family',
  '/parent',
  '/teach-today',
  '/exam-dates',
  '/study-plan',
  '/revision',
  '/quiz/',
];

/// Maps a push payload's `route` to an in-app location, or null when the
/// route is missing or not on the allow-list (never follow arbitrary links).
String? pushRouteFor(Map<String, dynamic> data) {
  final route = data['route'];
  if (route is! String || !route.startsWith('/') || route.startsWith('//')) {
    return null;
  }
  for (final prefix in _allowedPrefixes) {
    if (prefix.endsWith('/')) {
      if (route.startsWith(prefix)) return route;
    } else if (route == prefix ||
        route.startsWith('$prefix/') ||
        route.startsWith('$prefix?')) {
      return route;
    }
  }
  return null;
}

/// Initialises Firebase. Returns false (instead of throwing) when
/// google-services.json is missing, so dev builds without it still run.
Future<bool> initFirebase() async {
  try {
    await Firebase.initializeApp();
    return true;
  } catch (e) {
    debugPrint('Firebase not initialised, push disabled: $e');
    return false;
  }
}

/// Asks for notification permission (Android 13+). Call after login.
Future<void> requestPushPermission() async {
  if (Firebase.apps.isEmpty) return;
  try {
    await FirebaseMessaging.instance.requestPermission();
  } catch (e) {
    debugPrint('Push permission request failed: $e');
  }
}

/// Opens the screen named by a tapped push, both from background and from a
/// cold start. No-op when Firebase is not initialised.
StreamSubscription<String>? _tokenRefreshSub;

/// Calls [onRefresh] whenever Firebase rotates this device's token, so the
/// server never keeps pushing to a dead token. Replaces any earlier listener.
Future<void> listenForTokenRefresh(void Function() onRefresh) async {
  if (Firebase.apps.isEmpty) return;
  await _tokenRefreshSub?.cancel();
  // ignore: deprecated_member_use -- onRegistered yields a FID, not the FCM registration token the API sends to.
  _tokenRefreshSub = FirebaseMessaging.instance.onTokenRefresh.listen(
    (_) => onRefresh(),
  );
}

Future<void> listenForPushTaps(void Function(String route) go) async {
  if (Firebase.apps.isEmpty) return;
  void open(RemoteMessage m) {
    final route = pushRouteFor(m.data);
    if (route != null) go(route);
  }

  FirebaseMessaging.onMessageOpenedApp.listen(open);
  final initial = await FirebaseMessaging.instance.getInitialMessage();
  if (initial != null) open(initial);
}
