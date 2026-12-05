import 'package:material_ui/material_ui.dart';

import '../settings_store.dart';
import '../theme.dart';

class SettingsPage extends StatefulWidget {
  const SettingsPage({super.key, required this.initial});

  final AppSettings initial;

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  late final TextEditingController _name;
  late final TextEditingController _room;
  late final TextEditingController _server;
  var _saving = false;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(text: widget.initial.displayName);
    _room = TextEditingController(text: widget.initial.roomName);
    _server = TextEditingController(text: widget.initial.serverUrl);
  }

  @override
  void dispose() {
    _name.dispose();
    _room.dispose();
    _server.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    final settings = widget.initial.copyWith(
      displayName: _name.text.trim(),
      roomName: _room.text.trim(),
      serverUrl: _server.text.trim().isEmpty
          ? AppSettings.defaultServerUrl
          : _server.text.trim(),
    );
    await SettingsStore().save(settings);
    if (!mounted) return;
    Navigator.of(context).pop(settings);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: VestraColors.bg,
        foregroundColor: VestraColors.ink,
        elevation: 0,
        title: const Text('Настройки'),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
              children: [
                const Text(
                  'Адрес сервера — это HTTP-сервис токенов, не порт LiveKit. Приложение само получит адрес видеосервера в ответе на /token.',
                  style: TextStyle(color: VestraColors.muted),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Для звонка с телефона укажите LAN-адрес компьютера, например http://192.168.1.10:8787. 127.0.0.1 на телефоне — это сам телефон.',
                  style: TextStyle(color: VestraColors.muted),
                ),
                const SizedBox(height: 22),
                TextField(
                  controller: _name,
                  textCapitalization: TextCapitalization.words,
                  decoration: const InputDecoration(labelText: 'Ваше имя'),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _room,
                  decoration: const InputDecoration(labelText: 'Комната'),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _server,
                  keyboardType: TextInputType.url,
                  autocorrect: false,
                  decoration: const InputDecoration(labelText: 'Адрес сервера'),
                ),
                const SizedBox(height: 22),
                FilledButton(
                  onPressed: _saving ? null : _save,
                  child: Text(_saving ? 'Сохраняем…' : 'Сохранить'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
