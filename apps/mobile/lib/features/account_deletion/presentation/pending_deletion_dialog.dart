import 'package:flutter/material.dart';

import '../../../core/i18n/app_strings.dart';

const _months = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

String removalDay(DateTime at) {
  final local = at.toLocal();
  return '${local.day} ${_months[local.month - 1]} ${local.year}';
}

/// True keeps the account; false leaves the deletion request in place.
Future<bool> askToKeepAccount(
  BuildContext context,
  AppStrings s,
  DateTime removal,
) async {
  final day = removalDay(removal);
  final keep = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (context) => AlertDialog(
      title: Text(s.t('Account is being deleted', 'അക്കൗണ്ട് നീക്കുകയാണ്')),
      content: Text(s.t(
        'It will be removed on $day.',
        '$day-ന് ഇത് നീക്കും.',
      )),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context, false),
          child: Text(s.t('Sign out', 'സൈൻ ഔട്ട്')),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(context, true),
          child: Text(s.t('Keep my account', 'അക്കൗണ്ട് നിലനിർത്തുക')),
        ),
      ],
    ),
  );
  return keep ?? false;
}
