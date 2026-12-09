import 'package:flutter/widgets.dart';

/// Wraps the whole app so [restart] can throw away every provider and start
/// again from what is in secure storage. Used when the person using the phone
/// changes (parent to child profile and back), so nothing from the previous
/// profile can show for the next one.
class AppRestart extends StatefulWidget {
  const AppRestart({super.key, required this.child});

  final Widget child;

  /// Rebuilds everything below. Call it as the last step of a switch.
  static void restart(BuildContext context) =>
      context.findAncestorStateOfType<_AppRestartState>()?._restart();

  @override
  State<AppRestart> createState() => _AppRestartState();
}

class _AppRestartState extends State<AppRestart> {
  Key _key = UniqueKey();

  void _restart() => setState(() => _key = UniqueKey());

  @override
  Widget build(BuildContext context) =>
      KeyedSubtree(key: _key, child: widget.child);
}
