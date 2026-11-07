import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

/// Reads a localized `{en, ml}` value; falls back to English, then any value.
String vmLocalized(dynamic value, {bool ml = false}) {
  if (value is Map) {
    final picked = ml ? (value['ml'] ?? value['en']) : value['en'];
    return (picked ?? (value.isEmpty ? '' : value.values.first) ?? '')
        .toString();
  }
  return value?.toString() ?? '';
}

class VmCard extends StatelessWidget {
  const VmCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.color = VmColors.white,
    this.radius = 18,
    this.borderColor = VmColors.line,
    this.onTap,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color color;
  final double radius;
  final Color? borderColor;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(radius),
        side: borderColor == null
            ? BorderSide.none
            : BorderSide(color: borderColor!),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(padding: padding, child: child),
      ),
    );
  }
}

class VmIconTile extends StatelessWidget {
  const VmIconTile({
    super.key,
    this.icon,
    this.label,
    this.color = VmColors.accentSoft,
    this.foreground = VmColors.navy,
    this.size = 44,
    this.radius = 14,
  });

  final IconData? icon;
  final String? label;
  final Color color;
  final Color foreground;
  final double size;
  final double radius;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(radius),
      ),
      child: icon != null
          ? Icon(icon, color: foreground, size: size * 0.5)
          : Text(
              label ?? '',
              style: TextStyle(
                color: foreground,
                fontWeight: FontWeight.w800,
                fontSize: size * 0.28,
              ),
            ),
    );
  }
}

class VmProgressBar extends StatelessWidget {
  const VmProgressBar({
    super.key,
    required this.value,
    this.color = VmColors.teal,
    this.background = VmColors.sand,
    this.height = 8,
  });

  final double value;
  final Color color;
  final Color background;
  final double height;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(height),
      child: LinearProgressIndicator(
        value: value.clamp(0.0, 1.0),
        minHeight: height,
        color: color,
        backgroundColor: background,
      ),
    );
  }
}

/// Horizontally scrolling single-select pills.
class VmPillTabs extends StatelessWidget {
  const VmPillTabs({
    super.key,
    required this.labels,
    required this.selected,
    required this.onSelected,
    this.onDark = false,
  });

  final List<String> labels;
  final int selected;
  final ValueChanged<int> onSelected;
  final bool onDark;

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (var i = 0; i < labels.length; i++)
            Padding(
              padding: const EdgeInsets.only(right: 6),
              child: _pill(i),
            ),
        ],
      ),
    );
  }

  Widget _pill(int i) {
    final active = i == selected;
    final Color bg;
    final Color fg;
    if (onDark) {
      bg = active ? VmColors.marigold : Colors.transparent;
      fg = active ? VmColors.navy : VmColors.paper;
    } else {
      bg = active ? VmColors.navy : VmColors.sand;
      fg = active ? VmColors.paper : VmColors.navy;
    }
    return Semantics(
      button: true,
      selected: active,
      child: Material(
        color: bg,
        shape: StadiumBorder(
          side: onDark && !active
              ? const BorderSide(color: VmColors.navyLine)
              : BorderSide.none,
        ),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => onSelected(i),
          child: Container(
            constraints: const BoxConstraints(minHeight: 44),
            alignment: Alignment.center,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Text(
              labels[i],
              style: TextStyle(
                color: fg,
                fontSize: 14,
                fontWeight: active ? FontWeight.w800 : FontWeight.w700,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Honest state for a feature whose backend has not shipped yet.
class VmComingSoon extends StatelessWidget {
  const VmComingSoon({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
  });

  final IconData icon;
  final String title;
  final String message;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(28),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          VmIconTile(icon: icon, size: 64, radius: 20),
          const SizedBox(height: 16),
          Text(
            title,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleLarge,
          ),
          const SizedBox(height: 8),
          Text(
            message,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodyMedium,
          ),
        ],
      ),
    );
  }
}

class VmChip extends StatelessWidget {
  const VmChip(this.label, {super.key, this.accent = false});
  final String label;
  final bool accent;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: accent ? VmColors.accentSoft : VmColors.brandSoft,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: accent ? VmColors.marigoldText : VmColors.tealText,
          fontWeight: FontWeight.w800,
          fontSize: 11,
        ),
      ),
    );
  }
}

class VmSectionHeader extends StatelessWidget {
  const VmSectionHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.trailing,
  });

  final String title;
  final String? subtitle;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.end,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: Theme.of(context).textTheme.headlineSmall),
              if (subtitle != null) ...[
                const SizedBox(height: 4),
                Text(subtitle!, style: Theme.of(context).textTheme.bodyMedium),
              ],
            ],
          ),
        ),
        ?trailing,
      ],
    );
  }
}

class VmStatTile extends StatelessWidget {
  const VmStatTile({
    super.key,
    required this.label,
    required this.value,
    this.delta,
  });

  final String label;
  final String value;
  final String? delta;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: VmColors.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label.toUpperCase(),
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.6,
              color: VmColors.muted,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            value,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  fontSize: 26,
                ),
          ),
          if (delta != null) ...[
            const SizedBox(height: 4),
            Text(
              delta!,
              style: const TextStyle(
                color: VmColors.brand,
                fontWeight: FontWeight.w700,
                fontSize: 12,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class VmActionTile extends StatelessWidget {
  const VmActionTile({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: VmColors.line),
          ),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: VmColors.brandSoft,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(icon, color: VmColors.brand),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontWeight: FontWeight.w800,
                        color: VmColors.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(subtitle, style: Theme.of(context).textTheme.bodyMedium),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: VmColors.muted),
            ],
          ),
        ),
      ),
    );
  }
}
