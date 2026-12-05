import 'package:material_ui/material_ui.dart';

import '../settings_store.dart';
import '../theme.dart';
import 'call_page.dart';
import 'settings_page.dart';

class JoinPage extends StatefulWidget {
  const JoinPage({super.key});

  @override
  State<JoinPage> createState() => _JoinPageState();
}

class _JoinPageState extends State<JoinPage> {
  final _store = SettingsStore();
  final _name = TextEditingController();
  final _room = TextEditingController();
  final _server = TextEditingController(text: AppSettings.defaultServerUrl);
  var _identity = '';
  var _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final settings = await _store.load();
    if (!mounted) return;
    setState(() {
      _identity = settings.identity;
      _name.text = settings.displayName;
      _room.text = settings.roomName;
      _server.text = settings.serverUrl;
    });
  }

  @override
  void dispose() {
    _name.dispose();
    _room.dispose();
    _server.dispose();
    super.dispose();
  }

  Future<void> _openSettings() async {
    final saved = await Navigator.of(context).push<AppSettings>(
      MaterialPageRoute<AppSettings>(
        builder: (context) =>
            SettingsPage(initial: _currentSettings(allowEmptyRoom: true)),
      ),
    );
    if (!mounted || saved == null) return;
    setState(() {
      _identity = saved.identity;
      _name.text = saved.displayName;
      _room.text = saved.roomName;
      _server.text = saved.serverUrl;
      _error = null;
    });
  }

  AppSettings _currentSettings({required bool allowEmptyRoom}) {
    final room = _room.text.trim();
    return AppSettings(
      displayName: _name.text.trim(),
      roomName: allowEmptyRoom ? room : (room.isEmpty ? newRoomCode() : room),
      serverUrl: _server.text.trim().isEmpty
          ? AppSettings.defaultServerUrl
          : _server.text.trim(),
      identity: _identity.isEmpty ? newIdentity() : _identity,
    );
  }

  String? _validate(AppSettings settings) {
    if (settings.displayName.isEmpty || settings.displayName.length > 40) {
      return 'Укажите имя, до 40 символов.';
    }
    if (settings.roomName.isEmpty || settings.roomName.length > 64) {
      return 'Укажите комнату или нажмите «Новый код».';
    }
    return null;
  }

  Future<void> _join() async {
    final settings = _currentSettings(allowEmptyRoom: false);
    final problem = _validate(settings);
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
      _identity = settings.identity;
      if (_room.text.trim().isEmpty) {
        _room.text = settings.roomName;
      }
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
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
              children: [
                const Text(
                  'VESTRA',
                  style: TextStyle(
                    color: VestraColors.accent,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 2.4,
                  ),
                ),
                const SizedBox(height: 8),
                Text('Звонок', style: Theme.of(context).textTheme.titleLarge),
                const SizedBox(height: 8),
                const Text(
                  'Комната на двоих, в которую можно позвать ещё людей тем же кодом. Камера, микрофон и настройки сервера.',
                  style: TextStyle(color: VestraColors.muted),
                ),
                const SizedBox(height: 28),
                TextField(
                  controller: _name,
                  textInputAction: TextInputAction.next,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(
                    labelText: 'Ваше имя',
                    hintText: 'Как вас видят в звонке',
                  ),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _room,
                  textInputAction: TextInputAction.next,
                  decoration: InputDecoration(
                    labelText: 'Комната',
                    hintText: 'Код, который вы отправите',
                    suffixIcon: IconButton(
                      tooltip: 'Новый код',
                      onPressed: _busy
                          ? null
                          : () => setState(() {
                              _room.text = newRoomCode();
                              _error = null;
                            }),
                      icon: const Icon(Icons.casino_outlined),
                    ),
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Пустое поле при входе само получит новый код.',
                  style: TextStyle(color: VestraColors.muted, fontSize: 12),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _server,
                  keyboardType: TextInputType.url,
                  autocorrect: false,
                  decoration: const InputDecoration(
                    labelText: 'Адрес сервера',
                    hintText: 'http://192.168.1.10:8787',
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 14),
                  Text(
                    _error!,
                    style: const TextStyle(color: VestraColors.danger),
                  ),
                ],
                const SizedBox(height: 22),
                FilledButton(
                  onPressed: _busy ? null : _join,
                  child: Text(_busy ? 'Сохраняем…' : 'Войти'),
                ),
                const SizedBox(height: 8),
                TextButton(
                  onPressed: _busy ? null : _openSettings,
                  child: const Text('Настройки'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
