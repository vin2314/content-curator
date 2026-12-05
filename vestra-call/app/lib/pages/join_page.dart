import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../settings_store.dart';
import '../theme.dart';
import '../token_api.dart';
import 'call_page.dart';
import 'settings_page.dart';

class JoinPage extends StatefulWidget {
  const JoinPage({super.key});

  @override
  State<JoinPage> createState() => _JoinPageState();
}

class _JoinPageState extends State<JoinPage> {
  final _store = SettingsStore();
  final _api = TokenApi();
  final _name = TextEditingController();
  final _room = TextEditingController();
  var _server = AppSettings.defaultServerUrl;
  var _identity = '';
  var _busy = false;
  var _rooms = const <ListedRoom>[];
  String? _error;
  String? _listNote;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _load();
    _poll = Timer.periodic(const Duration(seconds: 4), (_) => _refreshRooms());
  }

  Future<void> _load() async {
    final settings = await _store.load();
    if (!mounted) return;
    setState(() {
      _identity = settings.identity;
      _name.text = settings.displayName;
      _server = settings.serverUrl;
    });
    await _refreshRooms();
  }

  Future<void> _refreshRooms() async {
    try {
      final rooms = await _api.listRooms(_server);
      if (!mounted) return;
      setState(() {
        _rooms = rooms;
        _listNote = null;
      });
    } on TokenException catch (error) {
      if (!mounted) return;
      setState(() => _listNote = error.message);
    }
  }

  @override
  void dispose() {
    _poll?.cancel();
    _name.dispose();
    _room.dispose();
    super.dispose();
  }

  Future<void> _openSettings() async {
    final saved = await Navigator.of(context).push<AppSettings>(
      MaterialPageRoute<AppSettings>(
        builder: (context) => SettingsPage(
          initial: AppSettings(
            displayName: _name.text.trim(),
            roomName: _room.text.trim(),
            serverUrl: _server,
            identity: _identity.isEmpty ? newIdentity() : _identity,
          ),
        ),
      ),
    );
    if (!mounted || saved == null) return;
    setState(() {
      _identity = saved.identity;
      _name.text = saved.displayName;
      _server = saved.serverUrl;
      _error = null;
    });
    await _refreshRooms();
  }

  String? _nameProblem() {
    final name = _name.text.trim();
    if (name.isEmpty || name.length > 40) {
      return 'Укажите имя, до 40 символов.';
    }
    return null;
  }

  Future<void> _create() async {
    final problem = _nameProblem();
    final title = _room.text.trim();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    if (title.isEmpty || title.length > 64) {
      setState(() => _error = 'Назовите комнату, до 64 символов.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final room = await _api.createRoom(serverUrl: _server, name: title);
      if (!mounted) return;
      await _enter(room.name);
    } on TokenException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _enter(String roomName) async {
    final problem = _nameProblem();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    final settings = AppSettings(
      displayName: _name.text.trim(),
      roomName: roomName,
      serverUrl: _server,
      identity: _identity.isEmpty ? newIdentity() : _identity,
    );
    setState(() {
      _busy = true;
      _identity = settings.identity;
      _error = null;
    });
    try {
      await _store.save(settings);
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (context) => CallPage(settings: settings),
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _busy = false);
        await _refreshRooms();
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: RefreshIndicator(
              color: TeamColors.ink,
              onRefresh: _refreshRooms,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 28),
                children: [
                  Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: Image.asset(
                          'assets/team_mark.png',
                          width: 36,
                          height: 36,
                          filterQuality: FilterQuality.medium,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Text(
                        'Team',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const Spacer(),
                      IconButton(
                        tooltip: 'Настройки',
                        onPressed: _busy ? null : _openSettings,
                        icon: const Icon(Icons.tune, color: TeamColors.ink),
                      ),
                    ],
                  ),
                  const SizedBox(height: 22),
                  DecoratedBox(
                    decoration: BoxDecoration(
                      color: TeamColors.surface,
                      borderRadius: BorderRadius.circular(28),
                      border: Border.all(color: TeamColors.line),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(22, 22, 22, 18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Text(
                            'Ваше имя',
                            style: TextStyle(
                              color: TeamColors.muted,
                              fontSize: 13,
                            ),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _name,
                            textCapitalization: TextCapitalization.words,
                            decoration: const InputDecoration(
                              hintText: 'Как вас видят в звонке',
                            ),
                          ),
                          const SizedBox(height: 16),
                          const Text(
                            'Новая комната',
                            style: TextStyle(
                              color: TeamColors.muted,
                              fontSize: 13,
                            ),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _room,
                            textCapitalization: TextCapitalization.sentences,
                            decoration: const InputDecoration(
                              hintText: 'Название, которое увидят все',
                            ),
                            onSubmitted: (_) {
                              if (!_busy) _create();
                            },
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 12),
                            Text(
                              _error!,
                              style: const TextStyle(color: TeamColors.danger),
                            ),
                          ],
                          const SizedBox(height: 18),
                          FilledButton(
                            onPressed: _busy ? null : _create,
                            child: Text(_busy ? 'Открываем…' : 'Создать'),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 26),
                  const Text(
                    'Комнаты',
                    style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Их видно всем, кто смотрит этот сервер. Пароля нет.',
                    style: TextStyle(color: TeamColors.muted, fontSize: 13),
                  ),
                  if (_listNote != null) ...[
                    const SizedBox(height: 10),
                    Text(
                      _listNote!,
                      style: const TextStyle(
                        color: TeamColors.danger,
                        fontSize: 13,
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  if (_rooms.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 12),
                      child: Text('Пока никто не создал комнату.'),
                    )
                  else
                    for (final room in _rooms)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Material(
                          color: TeamColors.surface,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(22),
                            side: const BorderSide(color: TeamColors.line),
                          ),
                          child: InkWell(
                            borderRadius: BorderRadius.circular(22),
                            onTap: _busy ? null : () => _enter(room.name),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 16,
                                vertical: 14,
                              ),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      room.name,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w600,
                                        fontSize: 16,
                                      ),
                                    ),
                                  ),
                                  const Icon(
                                    Icons.arrow_forward,
                                    size: 18,
                                    color: TeamColors.muted,
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
