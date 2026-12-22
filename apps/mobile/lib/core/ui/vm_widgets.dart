import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:flutter/material.dart';
import '../theme/app_theme.dart';
import 'motion.dart';

/// Reads a localized `{en, ml}` value; falls back to English, then any value.
String vmLocalized(dynamic value, {bool ml = false}) {
  if (value is Map) {
    final picked = ml ? (value['ml'] ?? value['en']) : value['en'];
    return (picked ?? (value.isEmpty ? '' : value.values.first) ?? '')
        .toString();
  }
  return value?.toString() ?? '';
}

/// Plain text from note HTML: block ends become line breaks, list items get a
/// bullet, other tags are dropped and common entities are decoded.
String htmlToText(String html) {
  if (!html.contains('<') && !html.contains('&')) return html;
  var t = html
      .replaceAll(RegExp(r'<(script|style)[^>]*>.*?</\1>', dotAll: true, caseSensitive: false), '')
      .replaceAll(RegExp(r'<br\s*/?>', caseSensitive: false), '\n')
      .replaceAll(RegExp(r'</(p|div|h[1-6]|ul|ol|tr)>', caseSensitive: false), '\n\n')
      .replaceAll(RegExp(r'<li[^>]*>', caseSensitive: false), '• ')
      .replaceAll(RegExp(r'</li>', caseSensitive: false), '\n')
      .replaceAll(RegExp(r'<[^>]+>'), '');
  const entities = {
    '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
    '&#39;': "'", '&apos;': "'",
  };
  entities.forEach((k, v) => t = t.replaceAll(k, v));
  return t.replaceAll(RegExp(r'\n{3,}'), '\n\n').trim();
}

/// A localized note body as plain text.
String vmNoteText(dynamic value, {bool ml = false}) =>
    htmlToText(vmLocalized(value, ml: ml));

class VmCard extends StatelessWidget {
  /// Default border: the mode's hairline. Pass null for no border.
  static const autoBorder = Color(0x00000001);

  const VmCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.color,
    this.radius = 20,
    this.borderColor = autoBorder,
    this.onTap,
    this.gradient,
    this.shadow,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color? color;
  final double radius;
  final Color? borderColor;
  final VoidCallback? onTap;
  final Gradient? gradient;

  /// Defaults to the soft card shadow on light cards, none on dark/filled ones.
  final List<BoxShadow>? shadow;

  @override
  Widget build(BuildContext context) {
    final light = borderColor != null && gradient == null;
    final r = BorderRadius.circular(radius);
    final surface = DecoratedBox(
      decoration: BoxDecoration(
        color: gradient == null ? (color ?? VmColors.card) : null,
        gradient: gradient,
        borderRadius: r,
        border: borderColor == null
            ? null
            : Border.all(
                color: (borderColor == autoBorder ? VmColors.line : borderColor!)
                    .withValues(alpha: 0.7),
              ),
        boxShadow: shadow ?? (light ? VmShadows.card : null),
      ),
      child: ClipRRect(
        borderRadius: r,
        // Transparent Material keeps ListTile/InkWell children working.
        child: Material(
          type: MaterialType.transparency,
          child: Padding(padding: padding, child: child),
        ),
      ),
    );
    if (onTap == null) return surface;
    return VmPressable(
      onTap: onTap,
      haptic: VmHaptic.light,
      scale: 0.97,
      child: surface,
    );
  }
}

class VmIconTile extends StatelessWidget {
  VmIconTile({
    super.key,
    this.icon,
    this.label,
    Color? color,
    Color? foreground,
    this.size = 44,
    this.radius = 16,
  }) : color = color ?? VmColors.accentSoft,
       foreground = foreground ?? VmColors.ink;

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
                fontWeight: FontWeight.w600,
                fontSize: size * 0.28,
              ),
            ),
    );
  }
}

class VmProgressBar extends StatelessWidget {
  VmProgressBar({
    super.key,
    required this.value,
    Color? color,
    Color? background,
    this.height = 8,
  }) : color = color ?? VmColors.teal,
       background = background ?? VmColors.sand;

  final double value;
  final Color color;
  final Color background;
  final double height;

  @override
  Widget build(BuildContext context) {
    // Animates smoothly to every new value instead of jumping.
    return ClipRRect(
      borderRadius: BorderRadius.circular(height),
      child: TweenAnimationBuilder<double>(
        tween: Tween(end: value.clamp(0.0, 1.0)),
        duration: VmMotion.enter,
        curve: VmMotion.curve,
        builder: (_, v, _) => LinearProgressIndicator(
          value: v,
          minHeight: height,
          color: color,
          backgroundColor: background,
        ),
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
              child: _pill(context, i),
            ),
        ],
      ),
    );
  }

  Widget _pill(BuildContext context, int i) {
    final active = i == selected;
    final Color bg;
    final Color fg;
    if (onDark) {
      bg = active ? VmColors.marigold : Colors.transparent;
      fg = active ? VmColors.navy : VmColors.paper;
    } else {
      bg = active ? (VmColors.isDark ? VmColors.royal : VmColors.navy) : VmColors.sand;
      fg = active ? VmColors.paper : VmColors.ink;
    }
    return Semantics(
      button: true,
      selected: active,
      child: VmPressable(
        onTap: () {
          if (!active) onSelected(i);
        },
        haptic: VmHaptic.selection,
        child: AnimatedContainer(
          duration: VmMotion.base,
          curve: VmMotion.curve,
          constraints: const BoxConstraints(minHeight: 44),
          alignment: Alignment.center,
          padding: const EdgeInsets.symmetric(horizontal: 18),
          decoration: ShapeDecoration(
            color: bg,
            shadows: active && !onDark ? VmShadows.card : null,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10),
              side: onDark && !active
                  ? const BorderSide(color: VmColors.navyLine)
                  : BorderSide.none,
            ),
          ),
          child: AnimatedDefaultTextStyle(
            duration: VmMotion.base,
            curve: VmMotion.curve,
            style: Theme.of(context).textTheme.labelLarge!.copyWith(
              color: fg,
              fontSize: 14,
              fontWeight: FontWeight.w600,
            ),
            child: Text(labels[i]),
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
          VmIconTile(icon: icon, size: 64, radius: 14),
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
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(
          color: accent ? VmColors.marigoldText : VmColors.tealText,
          fontWeight: FontWeight.w600,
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
    return VmCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: VmColors.muted,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            value,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              fontSize: 28,
              letterSpacing: -0.5,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
          if (delta != null) ...[
            const SizedBox(height: 4),
            Text(
              delta!,
              style: TextStyle(
                color: VmColors.brand,
                fontWeight: FontWeight.w600,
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
    return VmCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          VmIconTile(
            icon: icon,
            color: VmColors.brandSoft,
            foreground: VmColors.brand,
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontWeight: FontWeight.w600,
                    color: VmColors.ink,
                  ),
                ),
                const SizedBox(height: 2),
                Text(subtitle, style: Theme.of(context).textTheme.bodyMedium),
              ],
            ),
          ),
          Icon(CupertinoIcons.chevron_forward, color: VmColors.muted),
        ],
      ),
    );
  }
}
