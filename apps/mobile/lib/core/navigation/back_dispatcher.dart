import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../ui/toast.dart';
import 'back_rules.dart';

/// Android back for the whole app. Dialogs, sheets and earlier pages close
/// first (the router does that). With nothing left to close it walks up to the
/// dashboard, and only there leaves the app, on a second press.
class VmBackDispatcher extends RootBackButtonDispatcher {
  VmBackDispatcher({
    required this.router,
    required this.dashboard,
    required this.exitHint,
  });

  /// Read at press time: the router is rebuilt when the session changes.
  final GoRouter Function() router;
  final String Function() dashboard;
  final String Function() exitHint;

  /// Matches how long the toast stays.
  static const _window = Duration(seconds: 4);
  Timer? _armed;

  @override
  Future<bool> didPopRoute() async {
    if (await super.didPopRoute()) return true;
    final current = router();
    final path = current.routerDelegate.currentConfiguration.uri.path;
    final parent = parentRoute(path, dashboard: dashboard());
    if (parent != null) {
      current.go(parent);
      return true;
    }
    if (_armed?.isActive ?? false) {
      _armed!.cancel();
      // Not handled: the framework closes the app.
      return false;
    }
    _armed = Timer(_window, () {});
    final overlay = current.routerDelegate.navigatorKey.currentState?.overlay;
    if (overlay != null) VmToast.showOn(overlay, exitHint());
    return true;
  }

  void dispose() => _armed?.cancel();
}
