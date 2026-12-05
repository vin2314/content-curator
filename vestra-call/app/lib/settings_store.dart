import 'dart:math';

import 'package:shared_preferences/shared_preferences.dart';

class AppSettings {
  const AppSettings({
    required this.displayName,
    required this.roomName,
    required this.serverUrl,
    required this.identity,
  });

  static const defaultServerUrl = String.fromEnvironment(
    'VESTRA_SERVER',
    defaultValue: 'http://127.0.0.1:8787',
  );

  final String displayName;
  final String roomName;
  final String serverUrl;
  final String identity;

  AppSettings copyWith({
    String? displayName,
    String? roomName,
    String? serverUrl,
  }) {
    return AppSettings(
      displayName: displayName ?? this.displayName,
      roomName: roomName ?? this.roomName,
      serverUrl: serverUrl ?? this.serverUrl,
      identity: identity,
    );
  }
}

class SettingsStore {
  static const _nameKey = 'display_name';
  static const _roomKey = 'room_name';
  static const _serverKey = 'server_url';
  static const _identityKey = 'identity';

  Future<AppSettings> load() async {
    final prefs = await SharedPreferences.getInstance();
    var identity = prefs.getString(_identityKey);
    if (identity == null || identity.isEmpty) {
      identity = newIdentity();
      await prefs.setString(_identityKey, identity);
    }
    final serverUrl = _serverUrl(prefs.getString(_serverKey));
    if (serverUrl != prefs.getString(_serverKey)) {
      await prefs.setString(_serverKey, serverUrl);
    }
    return AppSettings(
      displayName: prefs.getString(_nameKey) ?? '',
      roomName: prefs.getString(_roomKey) ?? '',
      serverUrl: serverUrl,
      identity: identity,
    );
  }

  static const _blockedServer = 'http://45.86.64.204:8787';

  static String _serverUrl(String? saved) {
    if (saved == null ||
        saved.isEmpty ||
        saved == _blockedServer ||
        saved.startsWith('$_blockedServer/')) {
      return AppSettings.defaultServerUrl;
    }
    return saved;
  }

  Future<void> save(AppSettings settings) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_nameKey, settings.displayName);
    await prefs.setString(_roomKey, settings.roomName);
    await prefs.setString(_serverKey, settings.serverUrl);
    await prefs.setString(_identityKey, settings.identity);
  }
}

String newRoomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  final random = Random.secure();
  return List.generate(
    6,
    (_) => alphabet[random.nextInt(alphabet.length)],
  ).join();
}

String newIdentity() {
  final random = Random.secure();
  final bytes = List<int>.generate(8, (_) => random.nextInt(256));
  return 'u${bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join()}';
}
