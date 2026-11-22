import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/i18n/app_strings.dart';

/// The parental-consent wording plus its checkbox, shared by the join screen
/// and the pending-confirmation card so both record consent the same way.
class ConsentBlock extends ConsumerWidget {
  const ConsentBlock({
    super.key,
    required this.checkboxKey,
    required this.checked,
    required this.onChanged,
  });

  final Key checkboxKey;
  final bool checked;

  /// Null disables the checkbox (while a request is running).
  final ValueChanged<bool>? onChanged;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final s = ref.watch(appStringsProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(s.familyConsentBody),
        const SizedBox(height: 8),
        CheckboxListTile(
          key: checkboxKey,
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          value: checked,
          onChanged: onChanged == null ? null : (v) => onChanged!(v ?? false),
          title: Text(s.familyConsentCheckbox),
        ),
      ],
    );
  }
}
