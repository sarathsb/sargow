import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Tokens from docs/design/project/Main.dc.html.
class VmColors {
  static const navy = Color(0xFF13233A);
  static const navySoft = Color(0xFF1D3557);
  static const navyLine = Color(0xFF2A3D5C);
  static const onNavyMuted = Color(0xFFC9D3DF);
  static const paper = Color(0xFFFAF7F0);
  static const white = Color(0xFFFFFFFF);
  static const sand = Color(0xFFF1ECE0);

  /// Fill only, always with [navy] text on it.
  static const marigold = Color(0xFFF2A541);
  static const marigoldText = Color(0xFF7A4A00);
  static const teal = Color(0xFF1F7A70);
  static const tealText = Color(0xFF145C54);
  static const tealTint = Color(0xFFDCEFEC);
  static const blueTint = Color(0xFFE3E8F4);
  static const alertTint = Color(0xFFFCE4E2);

  static const ink = navy;
  static const inkSoft = Color(0xFF2B3A4F);
  static const muted = Color(0xFF5B6472);
  static const brand = teal;
  static const brandDeep = navy;
  static const brandSoft = tealTint;
  static const accent = marigold;
  static const accentSoft = Color(0xFFFDEBCF);
  static const surface = paper;
  static const line = Color(0xFFECE6D9);
  static const danger = Color(0xFFB42318);
}

ThemeData buildVidhyamithruTheme() {
  final display = GoogleFonts.domineTextTheme();
  final body = GoogleFonts.nunitoSansTextTheme().apply(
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
      titleTextStyle: GoogleFonts.domine(
        fontSize: 22,
        fontWeight: FontWeight.w700,
        color: VmColors.ink,
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      elevation: 0,
      indicatorColor: VmColors.accentSoft,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return GoogleFonts.nunitoSans(
          fontSize: 12,
          fontWeight: selected ? FontWeight.w800 : FontWeight.w600,
          color: selected ? VmColors.brandDeep : VmColors.muted,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(
          color: selected ? VmColors.navy : VmColors.muted,
          size: 22,
        );
      }),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: VmColors.marigold,
        foregroundColor: VmColors.navy,
        disabledBackgroundColor: VmColors.sand,
        disabledForegroundColor: VmColors.muted,
        elevation: 0,
        minimumSize: const Size(48, 48),
        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        textStyle: GoogleFonts.nunitoSans(fontWeight: FontWeight.w800),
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
      labelStyle: GoogleFonts.nunitoSans(color: VmColors.muted, fontWeight: FontWeight.w600),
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
      labelStyle: GoogleFonts.nunitoSans(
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
