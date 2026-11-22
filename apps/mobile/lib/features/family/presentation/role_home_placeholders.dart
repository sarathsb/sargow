import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';
import 'role_widgets.dart';

/// TEMPORARY: stand-ins for the parent home (/parent, Task 13) and teacher
/// Today (/teach-today, Task 14) so role switching has somewhere to land.
/// Delete this file when those screens replace the routes.
class RoleHomePlaceholder extends ConsumerWidget {
  const RoleHomePlaceholder({super.key, required this.title});
  final String title;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: SafeArea(
        child: Column(
          children: [
            const Padding(
              padding: EdgeInsets.all(16),
              child: RoleSwitcher(),
            ),
            Expanded(child: Center(child: Text(s.comingInThisBuild))),
          ],
        ),
      ),
    );
  }
}
