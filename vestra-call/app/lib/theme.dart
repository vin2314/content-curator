import 'package:material_ui/material_ui.dart';

abstract final class VestraColors {
  static const bg = Color(0xFF101418);
  static const surface = Color(0xFF1C2329);
  static const raised = Color(0xFF273037);
  static const line = Color(0xFF3C4851);
  static const ink = Color(0xFFE7EEF2);
  static const muted = Color(0xFF93A1AB);
  static const accent = Color(0xFFD7A15F);
  static const accentInk = Color(0xFF1C1408);
  static const danger = Color(0xFFE15D4A);
  static const ok = Color(0xFF7DCEA0);
}

ThemeData vestraTheme() {
  const scheme = ColorScheme.dark(
    surface: VestraColors.bg,
    primary: VestraColors.accent,
    onPrimary: VestraColors.accentInk,
    secondary: VestraColors.accent,
    onSecondary: VestraColors.accentInk,
    error: VestraColors.danger,
    onSurface: VestraColors.ink,
  );
  final border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(12),
    borderSide: const BorderSide(color: VestraColors.line),
  );
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: scheme,
    scaffoldBackgroundColor: VestraColors.bg,
    canvasColor: VestraColors.bg,
    dividerColor: VestraColors.line,
    textTheme: const TextTheme(
      bodyMedium: TextStyle(color: VestraColors.ink, height: 1.35),
      bodySmall: TextStyle(color: VestraColors.muted, height: 1.35),
      titleLarge: TextStyle(
        color: VestraColors.ink,
        fontWeight: FontWeight.w600,
        letterSpacing: -0.3,
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: VestraColors.surface,
      labelStyle: const TextStyle(color: VestraColors.muted),
      hintStyle: const TextStyle(color: VestraColors.muted),
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(
        borderSide: const BorderSide(color: VestraColors.accent, width: 1.4),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: VestraColors.accent,
        foregroundColor: VestraColors.accentInk,
        minimumSize: const Size.fromHeight(48),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
      ),
    ),
    snackBarTheme: const SnackBarThemeData(
      backgroundColor: VestraColors.raised,
      contentTextStyle: TextStyle(color: VestraColors.ink),
    ),
  );
}
