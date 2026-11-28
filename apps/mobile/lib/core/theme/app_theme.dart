import 'package:flutter/material.dart';
import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:google_fonts/google_fonts.dart';

/// Sargow brand kit (docs/design/brand.md): deep navy, royal blue, sky cyan,
/// royal purple on light gray, Montserrat type.
///
/// Legacy names are kept so every screen picks up the new brand:
/// [marigold] is now the sky-cyan highlight fill (navy text on it passes 4.5:1),
/// [teal] is now royal blue (links, active states, primary buttons with white text).
class VmColors {
  static const navy = Color(0xFF071B35);
  static const navySoft = Color(0xFF0F2B55);
  static const navyLine = Color(0xFF1C3A66);
  static const onNavyMuted = Color(0xFFB4C2D8);
  static const paper = Color(0xFFF5F7FA);
  static const white = Color(0xFFFFFFFF);
  static const sand = Color(0xFFEDF1F7);

  static const royal = Color(0xFF1255A5);
  static const cyan = Color(0xFF16BDE0);
  static const purple = Color(0xFF6A2FB3);
  static const purpleTint = Color(0xFFEFE6FA);
  static const success = Color(0xFF127A4F);

  /// Highlight fill (sky cyan), always with [navy] text on it.
  static const marigold = cyan;
  static const marigoldText = Color(0xFF075E73);
  static const teal = royal;
  static const tealText = Color(0xFF0D4384);
  static const tealTint = Color(0xFFE4EEFB);
  static const blueTint = purpleTint;
  static const alertTint = Color(0xFFFCE4E2);

  static const ink = navy;
  static const inkSoft = Color(0xFF23344F);
  static const muted = Color(0xFF5A6578);
  static const brand = royal;
  static const brandDeep = navy;
  static const brandSoft = tealTint;
  static const accent = cyan;
  static const accentSoft = Color(0xFFDCF5FB);
  static const surface = paper;
  static const line = Color(0xFFE3E8F0);
  static const danger = Color(0xFFB42318);

  /// Dark premium surface used for hero cards (navy → deep royal → violet).
  static const heroGradient = LinearGradient(
    colors: [Color(0xFF0B2547), Color(0xFF123F80), Color(0xFF3F1F86)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  /// Cyan → royal sweep for progress and highlights.
  static const glowGradient = LinearGradient(
    colors: [cyan, royal],
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
  );

  /// Brand gradient for hero cards and the logo (royal blue → purple).
  static const brandGradient = LinearGradient(
    colors: [royal, purple],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}

/// Layered soft elevation. Used instead of hard borders on cards.
class VmShadows {
  static const card = [
    BoxShadow(color: Color(0x0F071B35), blurRadius: 24, offset: Offset(0, 8)),
    BoxShadow(color: Color(0x08071B35), blurRadius: 4, offset: Offset(0, 1)),
  ];
  static const lifted = [
    BoxShadow(color: Color(0x1F071B35), blurRadius: 32, offset: Offset(0, 14)),
  ];
  static const glow = [
    BoxShadow(color: Color(0x4D1255A5), blurRadius: 28, offset: Offset(0, 12)),
  ];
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
  );

  final base = ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    scaffoldBackgroundColor: VmColors.surface,
    colorScheme: ColorScheme.fromSeed(
      seedColor: VmColors.brand,
      brightness: Brightness.light,
      primary: VmColors.brand,
      secondary: VmColors.teal,
      surface: Colors.white,
      error: VmColors.danger,
    ),
  );

  return base.copyWith(
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {
        TargetPlatform.android: FadeForwardsPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      },
    ),
    splashFactory: InkSparkle.splashFactory,
    textTheme: body.copyWith(
      displayLarge: _weighted(body.displayLarge, FontWeight.w700, VmColors.ink),
      displayMedium: _weighted(body.displayMedium, FontWeight.w800, VmColors.ink),
      headlineLarge: _weighted(body.headlineLarge, FontWeight.w700, VmColors.ink),
      headlineMedium: _weighted(body.headlineMedium, FontWeight.w700, VmColors.ink),
      headlineSmall: _weighted(body.headlineSmall, FontWeight.w700, VmColors.ink),
      titleLarge: _weighted(body.titleLarge, FontWeight.w800, VmColors.ink),
      titleMedium: _weighted(body.titleMedium, FontWeight.w700, VmColors.inkSoft),
      bodyLarge: body.bodyLarge?.copyWith(color: VmColors.inkSoft, height: 1.45),
      bodyMedium: body.bodyMedium?.copyWith(color: VmColors.muted, height: 1.4),
      labelLarge: body.labelLarge?.copyWith(fontWeight: FontWeight.w700),
    ),
    appBarTheme: AppBarTheme(
      elevation: 0,
      scrolledUnderElevation: 0,
      backgroundColor: VmColors.surface,
      foregroundColor: VmColors.ink,
      titleTextStyle: GoogleFonts.montserrat(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        color: VmColors.ink,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      elevation: 0,
      indicatorColor: VmColors.tealTint,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return GoogleFonts.montserrat(
          fontSize: 12,
          fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
          color: selected ? VmColors.brandDeep : VmColors.muted,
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
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
        textStyle: GoogleFonts.montserrat(
          fontWeight: FontWeight.w800,
          letterSpacing: 0.1,
        ),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: VmColors.navy,
        minimumSize: const Size(48, 48),
        side: const BorderSide(color: VmColors.navy),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: VmColors.line),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: VmColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: VmColors.brand, width: 1.4),
      ),
      labelStyle: GoogleFonts.montserrat(color: VmColors.muted, fontWeight: FontWeight.w600),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      surfaceTintColor: Colors.transparent,
      elevation: 3,
      shadowColor: const Color(0x22071B35),
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
    ),
    listTileTheme: ListTileThemeData(
      iconColor: VmColors.royal,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: VmColors.brandSoft,
      labelStyle: GoogleFonts.montserrat(
        color: VmColors.brandDeep,
        fontWeight: FontWeight.w700,
        fontSize: 12,
      ),
      side: BorderSide.none,
      showCheckmark: false,
      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
    ),
    dividerColor: VmColors.line,
  );
}
