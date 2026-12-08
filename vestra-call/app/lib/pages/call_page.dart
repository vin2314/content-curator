import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:livekit_client/livekit_client.dart';

import '../call_chat.dart';
import '../l10n.dart';
import '../session_bridge.dart';
import '../settings_store.dart';
import '../theme.dart';
import '../token_api.dart';

class CallPage extends StatefulWidget {
  const CallPage({super.key, required this.settings});

  final AppSettings settings;

  @override
  State<CallPage> createState() => _CallPageState();
}

class _CallPageState extends State<CallPage> {
  final _tokens = TokenApi();
  Room? _room;
  EventsListener<RoomEvent>? _listener;
  StreamSubscription<bool>? _pipSub;
  var _connecting = true;
  var _released = false;
  var _inPip = false;
  var _reconnecting = false;
  var _controlsBusy = false;
  var _chatOpen = false;
  String? _error;
  String? _deviceWarning;
  final _chatInput = TextEditingController();
  final _lines = <CallChatLine>[];

  @override
  void initState() {
    super.initState();
    SessionBridge.ensureHandler();
    _pipSub = SessionBridge.pipChanges.listen((inPip) {
      if (mounted && !_released) setState(() => _inPip = inPip);
    });
    unawaited(_connect());
  }

  Future<void> _connect() async {
    final permissions = await SessionBridge.requestPermissions();
    await SessionBridge.setInCall(
      active: true,
      camera: permissions.camera,
      microphone: permissions.microphone,
    );
    if (_released) return;
    try {
      final credentials = await _tokens.fetch(
        serverUrl: widget.settings.serverUrl,
        room: widget.settings.roomName,
        identity: widget.settings.identity,
        name: widget.settings.displayName,
      );
      if (_released) return;
      final room = Room(
        roomOptions: const RoomOptions(adaptiveStream: true, dynacast: true),
      );
      final listener = room.createListener()
        ..on<RoomDisconnectedEvent>((event) {
          if (!mounted ||
              _released ||
              event.reason == DisconnectReason.clientInitiated) {
            return;
          }
          setState(() => _error = _disconnectMessage(event.reason));
        })
        ..on<RoomReconnectingEvent>((_) => _markReconnecting(true))
        ..on<RoomReconnectedEvent>((_) => _markReconnecting(false))
        ..on<ParticipantConnectedEvent>((_) => _refresh())
        ..on<ParticipantDisconnectedEvent>((_) => _refresh())
        ..on<TrackPublishedEvent>((_) => _refresh())
        ..on<LocalTrackPublishedEvent>((_) => _refresh())
        ..on<LocalTrackUnpublishedEvent>((_) => _refresh())
        ..on<TrackSubscribedEvent>((_) => _refresh())
        ..on<TrackUnsubscribedEvent>((_) => _refresh())
        ..on<TrackMutedEvent>((_) => _refresh())
        ..on<TrackUnmutedEvent>((_) => _refresh())
        ..on<DataReceivedEvent>(_onChat);
      _room = room;
      _listener = listener;
      await room.connect(credentials.url, credentials.token);
      if (_released) {
        await _dropRoom(room);
        return;
      }
      if (kIsWeb) {
        // A page load is not a click, so the browser will not show the
        // permission prompt here. The mic and camera buttons do that.
        _deviceWarning = AppLang.instance.t('allowDevices');
      } else if (permissions.microphone) {
        try {
          await room.localParticipant?.setMicrophoneEnabled(true);
        } on Object {
          _deviceWarning = 'Микрофон не включился. Звонок идёт без него.';
        }
      } else {
        _deviceWarning = 'Нет доступа к микрофону.';
      }
      if (!kIsWeb && permissions.camera) {
        try {
          await room.localParticipant?.setCameraEnabled(
            true,
            cameraCaptureOptions: _cameraOptions(),
          );
        } on Object {
          _deviceWarning = _deviceWarning == null
              ? 'Камера не включилась. Собеседник вас не увидит.'
              : 'Камера и микрофон недоступны.';
        }
      } else if (!kIsWeb && _deviceWarning == null) {
        _deviceWarning = 'Нет доступа к камере.';
      } else if (!kIsWeb) {
        _deviceWarning = 'Нет доступа к камере и микрофону.';
      }
      if (!mounted || _released) return;
      setState(() => _connecting = false);
    } on TokenException catch (error) {
      await _failConnect(error.message);
    } on Object {
      await _failConnect(
        'Не удалось войти в комнату. Проверьте сервер и сеть.',
      );
    }
  }

  Future<void> _failConnect(String message) async {
    final room = _room;
    _room = null;
    final listener = _listener;
    _listener = null;
    await listener?.dispose();
    if (room != null) await _dropRoom(room);
    await SessionBridge.setInCall(active: false);
    if (!mounted || _released) return;
    setState(() {
      _connecting = false;
      _error = message;
    });
  }

  void _refresh() {
    if (mounted && !_released) setState(() {});
  }

  void _markReconnecting(bool value) {
    if (mounted && !_released) setState(() => _reconnecting = value);
  }

  Future<void> _toggleMicrophone() async {
    final participant = _room?.localParticipant;
    if (participant == null || _controlsBusy) return;
    final enable = !participant.isMicrophoneEnabled();
    setState(() => _controlsBusy = true);
    try {
      if (enable) {
        final allowed = await SessionBridge.promptForMicrophone();
        if (!allowed) {
          _deviceWarning = AppLang.instance.t('micDenied');
          return;
        }
      }
      await participant.setMicrophoneEnabled(enable);
      if (enable) _deviceWarning = null;
    } on Object {
      _deviceWarning = AppLang.instance.t('micFailed');
    } finally {
      if (mounted) setState(() => _controlsBusy = false);
    }
  }

  Future<void> _toggleCamera() async {
    final participant = _room?.localParticipant;
    if (participant == null || _controlsBusy) return;
    final enable = !participant.isCameraEnabled();
    setState(() => _controlsBusy = true);
    try {
      if (enable) {
        final allowed = await SessionBridge.promptForCamera();
        if (!allowed) {
          _deviceWarning = AppLang.instance.t('cameraDenied');
          return;
        }
      }
      await participant.setCameraEnabled(
        enable,
        cameraCaptureOptions: _cameraOptions(),
      );
      if (enable) _deviceWarning = null;
    } on Object {
      _deviceWarning = AppLang.instance.t('cameraFailed');
    } finally {
      if (mounted) setState(() => _controlsBusy = false);
    }
  }

  Future<void> _toggleScreen() async {
    final participant = _room?.localParticipant;
    if (participant == null || _controlsBusy) return;
    final webMobile =
        kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.android ||
            defaultTargetPlatform == TargetPlatform.iOS);
    if (webMobile) {
      setState(() => _deviceWarning = AppLang.instance.t('screenMobileWeb'));
      return;
    }
    final enable = !participant.isScreenShareEnabled();
    setState(() => _controlsBusy = true);
    try {
      if (enable && SessionBridge.isAndroid) {
        final problem = await SessionBridge.beginAndroidScreenShare();
        if (problem != null) {
          _deviceWarning = AppLang.instance.t(problem);
          return;
        }
      }
      await participant.setScreenShareEnabled(enable);
      if (!enable) await SessionBridge.endAndroidScreenShare();
      if (enable) _deviceWarning = null;
    } on Object {
      await SessionBridge.endAndroidScreenShare();
      _deviceWarning = AppLang.instance.t('screenFailed');
    } finally {
      if (mounted) setState(() => _controlsBusy = false);
    }
  }

  void _onChat(DataReceivedEvent event) {
    if (event.topic != ChatCodec.topic || _released) return;
    final text = ChatCodec.decode(event.data);
    if (text == null) return;
    final localId = _room?.localParticipant?.identity;
    if (localId != null &&
        localId.isNotEmpty &&
        event.participantIdentity == localId) {
      return;
    }
    final person = event.participant;
    final named = person?.name ?? '';
    final name = named.isNotEmpty
        ? named
        : (event.participantIdentity.isEmpty
              ? '…'
              : event.participantIdentity);
    _addLine(CallChatLine(name: name, text: text, mine: false));
  }

  Future<void> _sendChat() async {
    final encoded = ChatCodec.encode(_chatInput.text);
    if (encoded == null || _released) return;
    final text = ChatCodec.decode(encoded);
    final participant = _room?.localParticipant;
    if (text == null || participant == null) return;
    try {
      await participant.publishData(
        encoded,
        reliable: true,
        topic: ChatCodec.topic,
      );
    } on Object {
      if (mounted && !_released) {
        setState(() => _deviceWarning = AppLang.instance.t('chatFailed'));
      }
      return;
    }
    if (!mounted || _released) return;
    _chatInput.clear();
    final name = participant.name.isEmpty
        ? participant.identity
        : participant.name;
    _addLine(CallChatLine(name: name, text: text, mine: true));
  }

  void _addLine(CallChatLine line) {
    if (!mounted || _released) return;
    setState(() {
      _lines.add(line);
      if (_lines.length > 200) {
        _lines.removeRange(0, _lines.length - 200);
      }
    });
  }

  Future<void> _flipCamera() async {
    final participant = _room?.localParticipant;
    if (participant == null || _controlsBusy) return;
    final publication = participant.getTrackPublicationBySource(
      TrackSource.camera,
    );
    final track = publication?.track;
    if (track is! LocalVideoTrack) return;
    final options = track.currentOptions;
    final position = options is CameraCaptureOptions
        ? options.cameraPosition
        : CameraPosition.front;
    setState(() => _controlsBusy = true);
    try {
      await track.setCameraPosition(position.switched());
    } on Object {
      _deviceWarning = AppLang.instance.t('cameraFailed');
    } finally {
      if (mounted) setState(() => _controlsBusy = false);
    }
  }

  Future<void> _copyInvite() async {
    final text =
        'Team\nКомната: ${widget.settings.roomName}\nСервер: ${widget.settings.serverUrl}';
    await Clipboard.setData(ClipboardData(text: text));
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(AppLang.instance.t('copied'))));
  }

  Future<void> _leave() async {
    await _release();
    if (mounted) Navigator.of(context).pop();
  }

  Future<void> _release() async {
    if (_released) return;
    _released = true;
    final room = _room;
    _room = null;
    final listener = _listener;
    _listener = null;
    await listener?.dispose();
    if (room != null) await _dropRoom(room);
    await SessionBridge.endAndroidScreenShare();
    await SessionBridge.setInCall(active: false);
  }

  Future<void> _dropRoom(Room room) async {
    try {
      await room.disconnect();
    } on Object {
      // Комната уже могла закрыться.
    }
    try {
      await room.dispose();
    } on Object {
      // Повторный dispose не должен мешать выходу.
    }
  }

  @override
  void dispose() {
    _chatInput.dispose();
    unawaited(_pipSub?.cancel());
    unawaited(_release());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_connecting) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircularProgressIndicator(color: TeamColors.accent),
              const SizedBox(height: 16),
              Text(AppLang.instance.t('connecting')),
            ],
          ),
        ),
      );
    }
    if (_error != null && _room == null) {
      return Scaffold(
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(_error!, textAlign: TextAlign.center),
                const SizedBox(height: 20),
                FilledButton(onPressed: _leave, child: const Text('Назад')),
              ],
            ),
          ),
        ),
      );
    }

    final room = _room;
    final local = room?.localParticipant;
    final remotes =
        room?.remoteParticipants.values.toList() ?? const <RemoteParticipant>[];
    if (_inPip) {
      return Scaffold(
        backgroundColor: Colors.black,
        body: _videoOrPlaceholder(
          remotes.isNotEmpty ? remotes.first : local,
          mirror: remotes.isEmpty,
        ),
      );
    }

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            _banner(remotes.length + (local == null ? 0 : 1)),
            if (_reconnecting)
              const _Notice(
                text: 'Связь прервалась, пробуем снова…',
                color: TeamColors.accent,
              ),
            if (_error != null)
              _Notice(text: _error!, color: TeamColors.danger),
            if (_deviceWarning != null)
              _Notice(text: _deviceWarning!, color: TeamColors.accent),
            Expanded(child: _stage(local, remotes)),
            _controls(local),
            if (_chatOpen)
              CallChatPanel(
                lines: _lines,
                controller: _chatInput,
                onSend: _sendChat,
                hint: AppLang.instance.t('chatHint'),
                empty: AppLang.instance.t('chatEmpty'),
                sendLabel: AppLang.instance.t('chatSend'),
              ),
          ],
        ),
      ),
    );
  }

  Widget _banner(int count) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${AppLang.instance.t('room')} ${widget.settings.roomName}',
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(
                  count <= 1
                      ? 'Отправьте код — так можно пригласить ещё людей'
                      : 'В комнате $count',
                  style: const TextStyle(color: TeamColors.muted, fontSize: 12),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Скопировать код',
            onPressed: _copyInvite,
            icon: const Icon(Icons.link),
          ),
        ],
      ),
    );
  }

  Widget _stage(LocalParticipant? local, List<RemoteParticipant> remotes) {
    for (final person in <Participant?>[local, ...remotes]) {
      if (person == null) continue;
      final shared = _screenFrom(person);
      if (shared != null) {
        return _videoOrPlaceholder(person, mirror: false, override: shared);
      }
    }
    if (remotes.isEmpty) {
      return Stack(
        fit: StackFit.expand,
        children: [
          _videoOrPlaceholder(local, mirror: true),
          Align(
            alignment: const Alignment(0, 0.72),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Text(
                AppLang.instance.t('alone'),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  color: TeamColors.ink,
                  shadows: [Shadow(color: Colors.black, blurRadius: 8)],
                ),
              ),
            ),
          ),
        ],
      );
    }
    if (remotes.length == 1) {
      return Stack(
        fit: StackFit.expand,
        children: [
          _videoOrPlaceholder(remotes.first, mirror: false),
          Positioned(
            right: 12,
            bottom: 12,
            width: 112,
            height: 156,
            child: DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: TeamColors.line),
              ),
              child: ClipRRect(
                borderRadius: BorderRadius.circular(11),
                child: _videoOrPlaceholder(local, mirror: true),
              ),
            ),
          ),
        ],
      );
    }
    final people = <Participant>[...remotes, ?local];
    return GridView.builder(
      padding: const EdgeInsets.all(8),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        mainAxisSpacing: 8,
        crossAxisSpacing: 8,
        childAspectRatio: 3 / 4,
      ),
      itemCount: people.length,
      itemBuilder: (context, index) {
        final person = people[index];
        return ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: _videoOrPlaceholder(
            person,
            mirror: person is LocalParticipant,
          ),
        );
      },
    );
  }

  VideoTrack? _screenFrom(Participant? participant) {
    if (participant == null) return null;
    for (final publication in participant.videoTrackPublications) {
      if (publication.source != TrackSource.screenShareVideo ||
          publication.muted) {
        continue;
      }
      final track = publication.track;
      if (track is VideoTrack) return track;
    }
    return null;
  }

  Widget _videoOrPlaceholder(
    Participant? participant, {
    required bool mirror,
    VideoTrack? override,
  }) {
    if (participant == null) {
      return const ColoredBox(color: TeamColors.surface);
    }
    final track = override ?? _cameraTrack(participant);
    final label = participant.name.isEmpty
        ? participant.identity
        : participant.name;
    return Stack(
      fit: StackFit.expand,
      children: [
        if (track == null)
          ColoredBox(
            color: TeamColors.surface,
            child: Center(
              child: Text(
                _initials(label),
                style: const TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          )
        else
          ColoredBox(
            color: Colors.black,
            child: VideoTrackRenderer(
              track,
              key: ObjectKey(track),
              fit: VideoViewFit.contain,
              mirrorMode: mirror
                  ? VideoViewMirrorMode.mirror
                  : VideoViewMirrorMode.off,
            ),
          ),
        Positioned(
          left: 8,
          right: 8,
          bottom: 8,
          child: Row(
            children: [
              Flexible(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    color: const Color(0xCC101418),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 4,
                    ),
                    child: Text(
                      label,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 12),
                    ),
                  ),
                ),
              ),
              if (!participant.isMicrophoneEnabled()) ...[
                const SizedBox(width: 6),
                const DecoratedBox(
                  decoration: BoxDecoration(
                    color: Color(0xCC101418),
                    shape: BoxShape.circle,
                  ),
                  child: Padding(
                    padding: EdgeInsets.all(4),
                    child: Icon(
                      Icons.mic_off,
                      size: 14,
                      color: TeamColors.danger,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ],
    );
  }

  bool get _canFlipCamera {
    if (kIsWeb) {
      return defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS;
    }
    return defaultTargetPlatform == TargetPlatform.android ||
        defaultTargetPlatform == TargetPlatform.iOS;
  }

  Widget _controls(LocalParticipant? local) {
    final text = AppLang.instance.t;
    final micOn = local?.isMicrophoneEnabled() ?? false;
    final cameraOn = local?.isCameraEnabled() ?? false;
    final sharing = local?.isScreenShareEnabled() ?? false;
    return Padding(
      padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceEvenly,
          children: [
            _Control(
              icon: micOn ? Icons.mic : Icons.mic_off,
              label: micOn ? text('micOn') : text('micOff'),
              onPressed: _controlsBusy ? null : _toggleMicrophone,
              active: micOn,
            ),
            _Control(
              icon: cameraOn ? Icons.videocam : Icons.videocam_off,
              label: cameraOn ? text('cameraOn') : text('cameraOff'),
              onPressed: _controlsBusy ? null : _toggleCamera,
              active: cameraOn,
            ),
            if (cameraOn && _canFlipCamera)
              _Control(
                icon: Icons.cameraswitch_outlined,
                label: text('flip'),
                onPressed: _controlsBusy ? null : _flipCamera,
              ),
            _Control(
              icon: sharing
                  ? Icons.stop_screen_share_outlined
                  : Icons.screen_share_outlined,
              label: sharing ? text('screenOn') : text('screenOff'),
              onPressed: _controlsBusy ? null : _toggleScreen,
              active: sharing,
            ),
            _Control(
              icon: Icons.chat_bubble_outline,
              label: text('chat'),
              onPressed: () => setState(() => _chatOpen = !_chatOpen),
              active: _chatOpen,
            ),
            _Control(
              icon: Icons.group_add_outlined,
              label: text('invite'),
              onPressed: _copyInvite,
            ),
            if (SessionBridge.isAndroid)
              _Control(
                icon: Icons.picture_in_picture_alt_outlined,
                label: text('pip'),
                onPressed: () => SessionBridge.enterPip(),
              ),
            _Control(
              icon: Icons.call_end,
              label: text('leave'),
              onPressed: _leave,
              danger: true,
            ),
          ],
        ),
      ),
    );
  }

  CameraCaptureOptions _cameraOptions() {
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      // Portrait, so a phone camera is not center-cropped to 16:9.
      return const CameraCaptureOptions(
        params: VideoParameters(
          dimensions: VideoDimensions(720, 1280),
          encoding: VideoEncoding(maxBitrate: 1700000, maxFramerate: 30),
        ),
      );
    }
    return const CameraCaptureOptions();
  }

  VideoTrack? _cameraTrack(Participant participant) {
    for (final publication in participant.videoTrackPublications) {
      if (publication.source != TrackSource.camera || publication.muted) {
        continue;
      }
      final track = publication.track;
      if (track is VideoTrack) return track;
    }
    return null;
  }
}

class _Notice extends StatelessWidget {
  const _Notice({required this.text, required this.color});

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      color: color.withValues(alpha: 0.16),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Text(text, style: TextStyle(color: color, fontSize: 13)),
    );
  }
}

class _Control extends StatelessWidget {
  const _Control({
    required this.icon,
    required this.label,
    required this.onPressed,
    this.active = true,
    this.danger = false,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;
  final bool active;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final color = danger
        ? TeamColors.danger
        : active
        ? TeamColors.ink
        : TeamColors.muted;
    return InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 4),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, color: color),
            const SizedBox(height: 4),
            Text(label, style: TextStyle(color: color, fontSize: 11)),
          ],
        ),
      ),
    );
  }
}

String _initials(String name) {
  final parts = name
      .trim()
      .split(RegExp(r'\s+'))
      .where((part) => part.isNotEmpty)
      .toList();
  if (parts.isEmpty) return '?';
  if (parts.length == 1) return parts.first.characters.first.toUpperCase();
  return '${parts.first.characters.first}${parts.last.characters.first}'
      .toUpperCase();
}

String _disconnectMessage(DisconnectReason? reason) {
  return switch (reason) {
    DisconnectReason.duplicateIdentity =>
      'Подключение закрыто: этот участник уже в комнате.',
    DisconnectReason.serverShutdown => 'Сервер LiveKit остановился.',
    DisconnectReason.participantRemoved => 'Вас удалили из комнаты.',
    DisconnectReason.roomDeleted ||
    DisconnectReason.roomClosed => 'Комната закрыта.',
    DisconnectReason.reconnectAttemptsExceeded ||
    DisconnectReason.signalingConnectionFailure ||
    DisconnectReason.signalClose ||
    DisconnectReason.disconnected ||
    DisconnectReason.mediaFailure ||
    DisconnectReason.connectionTimeout => 'Связь с сервером прервалась.',
    DisconnectReason.clientInitiated ||
    DisconnectReason.joinFailure ||
    DisconnectReason.stateMismatch ||
    DisconnectReason.migration ||
    DisconnectReason.userUnavailable ||
    DisconnectReason.userRejected ||
    DisconnectReason.sipTrunkFailure ||
    DisconnectReason.agentError ||
    DisconnectReason.unknown ||
    null => 'Звонок завершён.',
  };
}
