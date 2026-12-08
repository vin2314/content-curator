import 'package:material_ui/material_ui.dart';

abstract final class TeamColors {
  static const bg = Color(0xFFFAFAF8);
  static const sand = Color(0xFFF3EEE6);
  static const surface = Color(0xFFFFFFFF);
  static const line = Color(0xFFE3E2DD);
  static const ink = Color(0xFF0A0A0A);
  static const muted = Color(0xFF5C5B57);
  static const navy = Color(0xFF050A28);
  static const danger = Color(0xFFB3261E);
  static const ok = Color(0xFF1F8F4E);

  /// Buttons on the paper UI are ink, with paper-colored text.
  static const accent = ink;
  static const accentInk = bg;
  static const raised = surface;
}

ThemeData teamTheme() {
  const scheme = ColorScheme.light(
    surface: TeamColors.bg,
    primary: TeamColors.ink,
    onPrimary: TeamColors.bg,
    secondary: TeamColors.ink,
    onSecondary: TeamColors.bg,
    error: TeamColors.danger,
    onSurface: TeamColors.ink,
  );
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(18),
    borderSide: const BorderSide(color: TeamColors.line),
  );
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    colorScheme: scheme,
    scaffoldBackgroundColor: TeamColors.sand,
    canvasColor: TeamColors.bg,
    dividerColor: TeamColors.line,
    fontFamily: 'Inter',
    textTheme: const TextTheme(
      bodyMedium: TextStyle(
        color: TeamColors.ink,
        height: 1.45,
        fontFamily: 'Inter',
      ),
      bodySmall: TextStyle(
        color: TeamColors.muted,
        height: 1.45,
        fontFamily: 'Inter',
      ),
      titleLarge: TextStyle(
        color: TeamColors.ink,
        fontFamily: 'Bodoni Moda',
        fontWeight: FontWeight.w500,
        letterSpacing: 4,
        height: 1.1,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: TeamColors.surface,
      labelStyle: const TextStyle(color: TeamColors.muted, fontFamily: 'Inter'),
      hintStyle: const TextStyle(color: TeamColors.muted, fontFamily: 'Inter'),
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(
        borderSide: const BorderSide(color: TeamColors.ink, width: 1.2),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: TeamColors.ink,
        foregroundColor: TeamColors.bg,
        minimumSize: const Size.fromHeight(50),
        textStyle: const TextStyle(
          fontFamily: 'Inter',
          fontWeight: FontWeight.w500,
          fontSize: 15,
        ),
        shape: const StadiumBorder(),
      ),
    ),
    snackBarTheme: const SnackBarThemeData(
      backgroundColor: TeamColors.ink,
      contentTextStyle: TextStyle(color: TeamColors.bg, fontFamily: 'Inter'),
    ),
  );
}
