import 'package:flutter/material.dart';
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

  /// Brand gradient for hero cards and the logo (royal blue → purple).
  static const brandGradient = LinearGradient(
    colors: [royal, purple],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
}

ThemeData buildSargowTheme() {
  final display = GoogleFonts.montserratTextTheme();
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
    textTheme: body.copyWith(
      displayLarge: display.displayLarge?.copyWith(
        color: VmColors.ink,
        fontWeight: FontWeight.w700,
      ),
      displayMedium: display.displayMedium?.copyWith(
        color: VmColors.ink,
        fontWeight: FontWeight.w700,
      ),
      headlineLarge: display.headlineLarge?.copyWith(
        color: VmColors.ink,
        fontWeight: FontWeight.w700,
      ),
      headlineMedium: display.headlineMedium?.copyWith(
        color: VmColors.ink,
        fontWeight: FontWeight.w700,
      ),
      headlineSmall: display.headlineSmall?.copyWith(
        color: VmColors.ink,
        fontWeight: FontWeight.w700,
      ),
      titleLarge: body.titleLarge?.copyWith(
        color: VmColors.ink,
        fontWeight: FontWeight.w800,
      ),
      titleMedium: body.titleMedium?.copyWith(
        color: VmColors.inkSoft,
        fontWeight: FontWeight.w700,
      ),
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
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        textStyle: GoogleFonts.montserrat(fontWeight: FontWeight.w800),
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
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: VmColors.line),
      ),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: VmColors.brandSoft,
      labelStyle: GoogleFonts.montserrat(
        color: VmColors.brandDeep,
        fontWeight: FontWeight.w700,
        fontSize: 12,
      ),
      side: BorderSide.none,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
    ),
    dividerColor: VmColors.line,
  );
}
