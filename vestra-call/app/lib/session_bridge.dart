import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:permission_handler/permission_handler.dart';

class CallPermissions {
  const CallPermissions({required this.camera, required this.microphone});

  final bool camera;
  final bool microphone;
}

class SessionBridge {
  SessionBridge._();

  static const _channel = MethodChannel('vestra_call/session');
  static final _pip = StreamController<bool>.broadcast();
  static var _handlerReady = false;

  static Stream<bool> get pipChanges => _pip.stream;

  static bool get isAndroid =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.android;

  static bool get isWindows =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.windows;

  static void ensureHandler() {
    if (_handlerReady) return;
    _handlerReady = true;
    _channel.setMethodCallHandler((call) async {
      if (call.method == 'onPipChanged') {
        _pip.add(call.arguments == true);
      }
    });
  }

  static Future<CallPermissions> requestPermissions() async {
    if (!isAndroid && !isWindows) {
      return const CallPermissions(camera: true, microphone: true);
    }
    try {
      final statuses = await [
        Permission.camera,
        Permission.microphone,
        if (isAndroid) Permission.notification,
      ].request();
      return CallPermissions(
        camera: _allowed(statuses[Permission.camera]),
        microphone: _allowed(statuses[Permission.microphone]),
      );
    } on PlatformException {
      return const CallPermissions(camera: false, microphone: false);
    }
  }

  static bool _allowed(PermissionStatus? status) {
    return status == PermissionStatus.granted ||
        status == PermissionStatus.limited;
  }

  /// Must run from a button press. On the web this calls getUserMedia so the
  /// browser shows its permission prompt. On Android, microphone maps to
  /// RECORD_AUDIO and camera to CAMERA.
  static Future<bool> promptForMicrophone() {
    return _prompt(audio: true, video: false);
  }

  static Future<bool> promptForCamera() {
    return _prompt(audio: false, video: true);
  }

  static Future<bool> _prompt({
    required bool audio,
    required bool video,
  }) async {
    if (kIsWeb) {
      final stream = await navigator.mediaDevices.getUserMedia({
        'audio': audio,
        'video': video,
      });
      for (final track in stream.getTracks()) {
        await track.stop();
      }
      await stream.dispose();
      return true;
    }
    if (isAndroid || isWindows) {
      final statuses = await [
        if (audio) Permission.microphone,
        if (video) Permission.camera,
      ].request();
      if (audio && !_allowed(statuses[Permission.microphone])) return false;
      if (video && !_allowed(statuses[Permission.camera])) return false;
      return true;
    }
    return true;
  }

  static Future<void> setInCall({
    required bool active,
    bool camera = false,
    bool microphone = false,
  }) async {
    try {
      await _channel.invokeMethod<void>('setInCall', {
        'active': active,
        'camera': camera,
        'microphone': microphone,
      });
    } on MissingPluginException {
      // Нет нативного обработчика: звонок всё равно идёт в этом процессе.
    } on PlatformException {
      // Окно или служба не переключились. Соединение LiveKit от этого не зависит.
    }
  }

  /// Android screen share: ask for media projection, then start the
  /// projection foreground service. Returns a localization key on failure.
  static Future<String?> beginAndroidScreenShare() async {
    if (!isAndroid) return null;
    await _setSuppressPip(true);
    try {
      final granted = await Helper.requestCapturePermission();
      if (!granted) {
        await _setSuppressPip(false);
        return 'screenDenied';
      }
      final started = await _channel.invokeMethod<bool>('startScreenShare');
      if (started != true) {
        await _setSuppressPip(false);
        return 'screenFailed';
      }
      return null;
    } on Object {
      await _setSuppressPip(false);
      return 'screenFailed';
    }
  }

  static Future<void> endAndroidScreenShare() async {
    if (!isAndroid) return;
    try {
      await _channel.invokeMethod<void>('stopScreenShare');
    } on MissingPluginException {
      return;
    } on PlatformException {
      return;
    }
  }

  static Future<void> _setSuppressPip(bool suppress) async {
    if (!isAndroid) return;
    try {
      await _channel.invokeMethod<void>('setSuppressPip', suppress);
    } on MissingPluginException {
      return;
    } on PlatformException {
      return;
    }
  }

  static Future<void> enterPip() async {
    if (!isAndroid) return;
    try {
      await _channel.invokeMethod<void>('enterPip');
    } on MissingPluginException {
      return;
    } on PlatformException {
      return;
    }
  }
}
