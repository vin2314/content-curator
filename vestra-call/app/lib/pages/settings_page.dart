import 'package:material_ui/material_ui.dart';

import '../l10n.dart';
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
  late final TextEditingController _server;
  var _saving = false;

  @override
  void initState() {
    super.initState();
    _name = TextEditingController(text: widget.initial.displayName);
    _server = TextEditingController(text: widget.initial.serverUrl);
    AppLang.instance.addListener(_onLang);
  }

  void _onLang() {
    if (mounted) setState(() {});
  }

  @override
  void dispose() {
    AppLang.instance.removeListener(_onLang);
    _name.dispose();
    _server.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    final settings = widget.initial.copyWith(
      displayName: _name.text.trim(),
      roomName: widget.initial.roomName,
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
        backgroundColor: TeamColors.bg,
        foregroundColor: TeamColors.ink,
        elevation: 0,
        title: Text(AppLang.instance.t('settings')),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(24, 8, 24, 24),
              children: [
                Text(
                  AppLang.instance.t('language'),
                  style: const TextStyle(color: TeamColors.muted),
                ),
                const SizedBox(height: 8),
                SegmentedButton<String>(
                  segments: const [
                    ButtonSegment(value: 'en', label: Text('English')),
                    ButtonSegment(value: 'ru', label: Text('Русский')),
                  ],
                  selected: {AppLang.instance.code},
                  onSelectionChanged: (value) =>
                      AppLang.instance.setCode(value.first),
                ),
                const SizedBox(height: 22),
                TextField(
                  controller: _name,
                  textCapitalization: TextCapitalization.words,
                  decoration: InputDecoration(
                    labelText: AppLang.instance.t('yourName'),
                  ),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: _server,
                  keyboardType: TextInputType.url,
                  autocorrect: false,
                  decoration: InputDecoration(
                    labelText: AppLang.instance.t('server'),
                  ),
                ),
                const SizedBox(height: 22),
                FilledButton(
                  onPressed: _saving ? null : _save,
                  child: Text(
                    _saving
                        ? AppLang.instance.t('saving')
                        : AppLang.instance.t('save'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
