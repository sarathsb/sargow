import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';

import '../../../core/theme/app_theme.dart';
import '../../../core/ui/vm_widgets.dart';
import '../data/live_api.dart';
import '../../../core/ui/toast.dart';

String initials(String name) {
  final parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((p) => p.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  return (parts.first[0] + (parts.length > 1 ? parts.last[0] : ''))
      .toUpperCase();
}

class StatusPill extends StatelessWidget {
  StatusPill(
    this.label, {
    super.key,
    Color? tone,
    Color? text,
  }) : tone = tone ?? VmColors.tealTint,
       text = text ?? VmColors.tealText;

  factory StatusPill.forBooking(
    String status,
    String Function(String, String) t,
  ) {
    switch (status) {
      case 'CONFIRMED':
        return StatusPill(t('Booked', 'ബുക്ക് ചെയ്തു'));
      case 'HOLD':
        return StatusPill(
          t('Payment pending', 'പണമടയ്ക്കാനുണ്ട്'),
          tone: VmColors.accentSoft,
          text: VmColors.marigoldText,
        );
      case 'COMPLETED':
        return StatusPill(
          t('Attended', 'പങ്കെടുത്തു'),
          tone: VmColors.blueTint,
          text: VmColors.ink,
        );
      case 'NO_SHOW':
        return StatusPill(
          t('Missed', 'നഷ്ടമായി'),
          tone: VmColors.alertTint,
          text: VmColors.danger,
        );
      case 'CANCELLED':
        return StatusPill(
          t('Cancelled', 'റദ്ദാക്കി'),
          tone: VmColors.sand,
          text: VmColors.inkSoft,
        );
      default:
        return StatusPill(status, tone: VmColors.sand, text: VmColors.inkSoft);
    }
  }

  final String label;
  final Color tone;
  final Color text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: tone,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: text,
          fontWeight: FontWeight.w600,
          fontSize: 11,
        ),
      ),
    );
  }
}

class StarRow extends StatelessWidget {
  const StarRow({super.key, required this.rating, required this.count});
  final num rating;
  final int count;

  @override
  Widget build(BuildContext context) {
    if (count == 0) {
      return Text(
        'New teacher',
        style: TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: VmColors.tealText,
        ),
      );
    }
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(CupertinoIcons.star_fill, size: 16, color: VmColors.marigold),
        const SizedBox(width: 2),
        Text(
          '${rating.toStringAsFixed(1)} ($count)',
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: VmColors.ink,
          ),
        ),
      ],
    );
  }
}

/// A class or webinar in a list.
class SessionCard extends StatelessWidget {
  const SessionCard({
    super.key,
    required this.session,
    required this.onTap,
    this.trailing,
    this.footer,
  });

  final Map<String, dynamic> session;
  final VoidCallback onTap;
  final Widget? trailing;
  final String? footer;

  @override
  Widget build(BuildContext context) {
    final start = parseTime(session['startsAt']);
    return VmCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 56,
            padding: const EdgeInsets.symmetric(vertical: 8),
            decoration: BoxDecoration(
              color: VmColors.navy,
              borderRadius: BorderRadius.circular(14),
            ),
            child: Column(
              children: [
                Text(
                  dayLabel(start).split(' ').first,
                  style: const TextStyle(
                    color: VmColors.onNavyMuted,
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                Text(
                  '${start.day}',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                Text(
                  timeLabel(start),
                  style: const TextStyle(
                    color: VmColors.marigold,
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 4,
                  children: [
                    VmChip(kindLabels[session['kind']] ?? 'Class'),
                    if (session['subject'] != null)
                      VmChip(session['subject'] as String, accent: true),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  session['title'] as String? ?? '',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w600,
                    color: VmColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  teacherName(session),
                  style: TextStyle(fontSize: 12, color: VmColors.muted),
                ),
                if (footer != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    footer!,
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: VmColors.tealText,
                    ),
                  ),
                ],
              ],
            ),
          ),
          ?trailing,
        ],
      ),
    );
  }
}

class TeacherCard extends StatelessWidget {
  const TeacherCard({
    super.key,
    required this.teacher,
    required this.onTap,
    required this.t,
  });
  final Map<String, dynamic> teacher;
  final VoidCallback onTap;
  final String Function(String, String) t;

  @override
  Widget build(BuildContext context) {
    final name = teacher['name'] as String? ?? 'Teacher';
    final from = teacher['fromPriceInPaise'] as num?;
    final subjects = (teacher['subjects'] as List? ?? const []).cast<String>();
    final languages = (teacher['languages'] as List? ?? const [])
        .cast<String>();
    return VmCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          VmIconTile(
            label: initials(name),
            size: 52,
            radius: 12,
            color: VmColors.marigold,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        name,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                          color: VmColors.ink,
                        ),
                      ),
                    ),
                    const SizedBox(width: 4),
                    Icon(
                      CupertinoIcons.checkmark_seal_fill,
                      size: 16,
                      color: VmColors.teal,
                    ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  teacher['headline'] as String? ?? '',
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 12, color: VmColors.muted),
                ),
                const SizedBox(height: 6),
                StarRow(
                  rating: teacher['ratingAvg'] as num? ?? 0,
                  count: teacher['ratingCount'] as int? ?? 0,
                ),
                const SizedBox(height: 4),
                Text(
                  [
                    if (subjects.isNotEmpty) subjects.take(3).join(', '),
                    if (languages.isNotEmpty) languages.join(', '),
                  ].join(' · '),
                  style: TextStyle(fontSize: 12, color: VmColors.inkSoft),
                ),
                const SizedBox(height: 6),
                Wrap(
                  spacing: 6,
                  children: [
                    if (teacher['hasFreeTrial'] == true)
                      VmChip(t('Free trial', 'സൗജന്യ ട്രയൽ')),
                    if (from != null)
                      VmChip(
                        '${t('From', 'മുതൽ')} ${rupees(from)}',
                        accent: true,
                      ),
                  ],
                ),
              ],
            ),
          ),
          Icon(CupertinoIcons.chevron_forward, color: VmColors.muted),
        ],
      ),
    );
  }
}

Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  required String message,
  required String confirm,
  required String cancel,
}) async {
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: Text(message),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(ctx, false),
          child: Text(cancel),
        ),
        FilledButton(
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(confirm),
        ),
      ],
    ),
  );
  return ok ?? false;
}

void showMessage(BuildContext context, String message) {
  VmToast.show(
        context,
        message,
        type: VmToastType.info,
      );
}
