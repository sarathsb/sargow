import 'package:flutter/material.dart';
import 'package:flutter/cupertino.dart' show CupertinoIcons;
import 'package:google_fonts/google_fonts.dart';
import '../ui/motion.dart';

/// Sargow brand kit (docs/design/brand.md): deep navy, royal blue, sky cyan,
/// royal purple on light gray, Montserrat type.
///
/// Legacy names are kept so every screen picks up the new brand:
/// [marigold] is now the sky-cyan highlight fill (navy text on it passes 4.5:1),
/// [teal] is now royal blue (links, active states, primary buttons with white text).
class VmColors {
  /// Set by the app before it builds; every mode-aware token below follows it.
  static bool isDark = false;

  /// Card and sheet surface. [white] stays white for text on dark fills.
  static Color get card => isDark ? const Color(0xFF1A1C21) : white;

  /// Premium accent (copper-gold), used only for paid features.
  static const gold = Color(0xFF9CC1F2);
  static const goldGradient = LinearGradient(colors: [navy, navy]);

  static const navy = Color(0xFF1C2233);
  static const navySoft = Color(0xFF262D40);
  static const navyLine = Color(0xFF343B50);
  static const onNavyMuted = Color(0xFFAEB4C4);
  static const paper = Color(0xFFF6F6F7);
  static const white = Color(0xFFFFFFFF);
  static Color get sand =>
      isDark ? const Color(0xFF23262C) : const Color(0xFFECEDF0);

  static const royal = Color(0xFF1255A5);
  static const cyan = Color(0xFF9CC1F2);
  static const purple = Color(0xFF1255A5);
  static Color get purpleTint =>
      isDark ? const Color(0xFF1E2838) : const Color(0xFFE8EEF8);
  static Color get success =>
      isDark ? const Color(0xFF6FC29A) : const Color(0xFF2F7D57);

  /// Highlight fill (sky cyan), always with [navy] text on it.
  static const marigold = cyan;
  static Color get marigoldText =>
      isDark ? const Color(0xFF9CC1F2) : const Color(0xFF0D4384);
  static Color get teal =>
      isDark ? const Color(0xFF7FB0F0) : const Color(0xFF1255A5);
  static Color get tealText =>
      isDark ? const Color(0xFF9CC1F2) : const Color(0xFF0D4384);
  static Color get tealTint =>
      isDark ? const Color(0xFF1E2838) : const Color(0xFFE8EEF8);
  static Color get blueTint => purpleTint;
  static Color get alertTint =>
      isDark ? const Color(0xFF33211F) : const Color(0xFFF8E9E7);

  static Color get ink =>
      isDark ? const Color(0xFFF1F2F5) : const Color(0xFF161A26);
  static Color get inkSoft =>
      isDark ? const Color(0xFFC9CCD4) : const Color(0xFF333948);
  static Color get muted =>
      isDark ? const Color(0xFF969CA9) : const Color(0xFF5F6573);
  static Color get brand =>
      isDark ? const Color(0xFF7FB0F0) : const Color(0xFF1255A5);
  static const brandDeep = navy;
  static Color get brandSoft => tealTint;
  static const accent = cyan;
  static Color get accentSoft =>
      isDark ? const Color(0xFF1E2838) : const Color(0xFFE8EEF8);
  static Color get surface =>
      isDark ? const Color(0xFF121316) : const Color(0xFFF6F6F7);
  static Color get line =>
      isDark ? const Color(0xFF2A2D34) : const Color(0xFFE4E5E9);
  /// Loading blocks: they must show on the page and on cards, and the sweep
  /// must be lighter than the block in both modes.
  static Color get skeleton =>
      isDark ? const Color(0xFF262930) : const Color(0xFFE6E8ED);
  static Color get skeletonShine =>
      isDark ? const Color(0xFF3A3F4A) : const Color(0xFFF7F8FA);
  static Color get danger =>
      isDark ? const Color(0xFFF08C82) : const Color(0xFFB3433A);

  /// Dark premium surface used for hero cards (navy → deep royal → violet).
  static const heroGradient = LinearGradient(colors: [navy, navy]);

  /// Cyan → royal sweep for progress and highlights.
  static const glowGradient = LinearGradient(colors: [royal, royal]);

  /// Brand gradient for hero cards and the logo (royal blue → purple).
  static const brandGradient = LinearGradient(colors: [royal, royal]);
}

/// Layered soft elevation. Used instead of hard borders on cards.
class VmShadows {
  // Wide and faint: cards float rather than sit on an edge.
  static const card = [
    BoxShadow(color: Color(0x0A071B35), blurRadius: 18, offset: Offset(0, 6)),
    BoxShadow(color: Color(0x08071B35), blurRadius: 3, offset: Offset(0, 1)),
  ];
  static const lifted = [
    BoxShadow(color: Color(0x24071B35), blurRadius: 28, offset: Offset(0, 12)),
  ];

  /// Kept for call sites; nothing glows.
  static const glow = card;
}

/// Spacing scale (4pt half-step on an 8pt grid). Avoid raw paddings.
class VmSpace {
  static const xs = 4.0, sm = 8.0, md = 12.0, lg = 16.0, xl = 24.0, xxl = 32.0;
}

/// google_fonts ships one file per weight, so a heading must ask for its weight
/// here; copyWith(fontWeight) would keep the Regular file and render thin.
TextStyle _weighted(TextStyle? base, FontWeight weight, Color color) =>
    GoogleFonts.montserrat(textStyle: base, fontWeight: weight, color: color);

ThemeData buildSargowTheme() {

  final body = GoogleFonts.montserratTextTheme().apply(
    fontFamilyFallback: [GoogleFonts.notoSansMalayalam().fontFamily!],
  ).apply(bodyColor: VmColors.ink, displayColor: VmColors.ink);

  final base = ThemeData(
    useMaterial3: true,
    brightness: VmColors.isDark ? Brightness.dark : Brightness.light,
    scaffoldBackgroundColor: VmColors.surface,
    colorScheme: ColorScheme.fromSeed(
      seedColor: VmColors.brand,
      brightness: VmColors.isDark ? Brightness.dark : Brightness.light,
      primary: VmColors.brand,
      secondary: VmColors.teal,
      surface: VmColors.card,
      onSurface: VmColors.ink,
      error: VmColors.danger,
    ),
  );

  return base.copyWith(
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: vmPageTransitions,
    ),
    splashFactory: InkSparkle.splashFactory,
    actionIconTheme: ActionIconThemeData(
      backButtonIconBuilder: (_) => const Icon(CupertinoIcons.back),
      closeButtonIconBuilder: (_) => const Icon(CupertinoIcons.xmark),
    ),
    textTheme: body.copyWith(
      displayLarge: _weighted(body.displayLarge, FontWeight.w600, VmColors.ink),
      displayMedium: _weighted(body.displayMedium, FontWeight.w600, VmColors.ink),
      headlineLarge: _weighted(body.headlineLarge, FontWeight.w600, VmColors.ink),
      headlineMedium: _weighted(body.headlineMedium, FontWeight.w600, VmColors.ink),
      headlineSmall: _weighted(body.headlineSmall, FontWeight.w600, VmColors.ink),
      titleLarge: _weighted(body.titleLarge, FontWeight.w600, VmColors.ink),
      titleMedium: _weighted(body.titleMedium, FontWeight.w600, VmColors.inkSoft),
      bodyLarge: body.bodyLarge?.copyWith(color: VmColors.inkSoft, height: 1.45),
      bodyMedium: body.bodyMedium?.copyWith(color: VmColors.muted, height: 1.4),
      labelLarge: body.labelLarge?.copyWith(fontWeight: FontWeight.w600),
    ),
    appBarTheme: AppBarTheme(
      elevation: 0,
      scrolledUnderElevation: 0,
      backgroundColor: VmColors.surface,
      foregroundColor: VmColors.ink,
      titleTextStyle: GoogleFonts.montserrat(
        fontSize: 22,
        fontWeight: FontWeight.w600,
        color: VmColors.ink,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: VmColors.card,
      elevation: 0,
      indicatorColor: VmColors.tealTint,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return GoogleFonts.montserrat(
          fontSize: 12,
          fontWeight: selected ? FontWeight.w600 : FontWeight.w600,
          color: selected ? VmColors.ink : VmColors.muted,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(
          color: selected ? VmColors.royal : VmColors.muted,
          size: 22,
        );
      }),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: VmColors.royal,
        foregroundColor: VmColors.white,
        disabledBackgroundColor: VmColors.sand,
        disabledForegroundColor: VmColors.muted,
        elevation: 0,
        minimumSize: const Size(48, 54),
        padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 15),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: GoogleFonts.montserrat(
          fontWeight: FontWeight.w600,
          letterSpacing: 0.1,
        ),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: VmColors.ink,
        minimumSize: const Size(48, 48),
        side: BorderSide(color: VmColors.line, width: 1.5),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: VmColors.card,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: VmColors.line),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: VmColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: VmColors.brand, width: 1.4),
      ),
      labelStyle: GoogleFonts.montserrat(color: VmColors.muted, fontWeight: FontWeight.w600),
    ),
    cardTheme: CardThemeData(
      color: VmColors.card,
      surfaceTintColor: Colors.transparent,
      elevation: 3,
      shadowColor: const Color(0x22071B35),
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
    ),
    listTileTheme: ListTileThemeData(
      iconColor: VmColors.royal,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: VmColors.brandSoft,
      // A picked chip is solid blue with white text and a tick: a tint was too close to
      // the unpicked colour to be seen.
      labelStyle: GoogleFonts.montserrat(fontWeight: FontWeight.w600, fontSize: 12).copyWith(
        color: WidgetStateColor.resolveWith(
          (states) => states.contains(WidgetState.selected) ? VmColors.white : VmColors.ink,
        ),
      ),
      side: BorderSide.none,
      showCheckmark: true,
      checkmarkColor: VmColors.white,
      selectedColor: VmColors.royal,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
    ),
    dividerColor: VmColors.line,
  );
}
