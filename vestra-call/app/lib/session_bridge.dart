import 'dart:async';
import 'dart:io';

import 'package:flutter/services.dart';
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
    if (!Platform.isAndroid && !Platform.isWindows) {
      return const CallPermissions(camera: true, microphone: true);
    }
    try {
      final statuses = await [
        Permission.camera,
        Permission.microphone,
        if (Platform.isAndroid) Permission.notification,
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

  static Future<void> enterPip() async {
    if (!Platform.isAndroid) return;
    try {
      await _channel.invokeMethod<void>('enterPip');
    } on MissingPluginException {
      return;
    } on PlatformException {
      return;
    }
  }
}
