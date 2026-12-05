import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../l10n.dart';
import '../settings_store.dart';
import '../theme.dart';
import '../token_api.dart';
import '../update_check.dart';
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
    AppLang.instance.addListener(_onLang);
    _load();
  }

  void _onLang() {
    if (mounted) setState(() {});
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
    if (mounted) await offerAppUpdate(context);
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
    AppLang.instance.removeListener(_onLang);
    _name.dispose();
    super.dispose();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _poll ??= Timer.periodic(
      const Duration(seconds: 4),
      (_) => _refreshRooms(),
    );
  }

  String? _nameProblem() {
    final name = _name.text.trim();
    if (name.isEmpty || name.length > 40) return AppLang.instance.t('needName');
    return null;
  }

  Future<void> _openSettings() async {
    final saved = await Navigator.of(context).push<AppSettings>(
      MaterialPageRoute<AppSettings>(
        builder: (context) => SettingsPage(
          initial: AppSettings(
            displayName: _name.text.trim(),
            roomName: '',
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

  Future<void> _create() async {
    final problem = _nameProblem();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    final title = await Navigator.of(context).push<String>(
      MaterialPageRoute<String>(builder: (context) => const CreateRoomPage()),
    );
    if (!mounted || title == null || title.isEmpty) return;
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

  Future<void> _delete(ListedRoom room) async {
    final text = AppLang.instance.t;
    final password = TextEditingController();
    final confirmed = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(text('deleteTitle')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(room.name),
            const SizedBox(height: 8),
            Text(
              text('deleteHint'),
              style: const TextStyle(color: TeamColors.muted),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: password,
              obscureText: true,
              decoration: InputDecoration(labelText: text('password')),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(text('later')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, password.text),
            child: Text(text('delete')),
          ),
        ],
      ),
    );
    password.dispose();
    if (confirmed == null || !mounted) return;
    try {
      await _api.deleteRoom(
        serverUrl: _server,
        name: room.name,
        password: confirmed,
      );
      await _refreshRooms();
    } on TokenException catch (error) {
      if (!mounted) return;
      setState(() {
        _error =
            error.message.toLowerCase().contains('password') ||
                error.message.contains('403')
            ? text('wrongPassword')
            : error.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = AppLang.instance.t;
    return Scaffold(
      floatingActionButton: FloatingActionButton(
        tooltip: text('createRoom'),
        backgroundColor: TeamColors.ink,
        foregroundColor: TeamColors.bg,
        onPressed: _busy ? null : _create,
        child: const Icon(Icons.add),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: RefreshIndicator(
              color: TeamColors.ink,
              onRefresh: _refreshRooms,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 18, 20, 88),
                children: [
                  Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: Image.asset(
                          'assets/team_mark.png',
                          width: 36,
                          height: 36,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Text(
                        'Team',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const Spacer(),
                      IconButton(
                        tooltip: text('settings'),
                        onPressed: _busy ? null : _openSettings,
                        icon: const Icon(Icons.tune, color: TeamColors.ink),
                      ),
                    ],
                  ),
                  const SizedBox(height: 22),
                  Text(
                    text('yourName'),
                    style: const TextStyle(
                      color: TeamColors.muted,
                      fontSize: 13,
                    ),
                  ),
                  const SizedBox(height: 8),
                  TextField(
                    controller: _name,
                    textCapitalization: TextCapitalization.words,
                    decoration: InputDecoration(hintText: text('nameHint')),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    Text(
                      _error!,
                      style: const TextStyle(color: TeamColors.danger),
                    ),
                  ],
                  const SizedBox(height: 26),
                  Text(
                    text('rooms'),
                    style: const TextStyle(
                      fontWeight: FontWeight.w600,
                      fontSize: 16,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    text('roomsHint'),
                    style: const TextStyle(
                      color: TeamColors.muted,
                      fontSize: 13,
                    ),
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
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      child: Text(text('noRooms')),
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
                              padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          room.name,
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w600,
                                            fontSize: 16,
                                          ),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          room.participants.isEmpty
                                              ? text('nobody')
                                              : room.participants.join(', '),
                                          style: const TextStyle(
                                            color: TeamColors.muted,
                                            fontSize: 13,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  IconButton(
                                    tooltip: text('delete'),
                                    onPressed: _busy
                                        ? null
                                        : () => _delete(room),
                                    icon: const Icon(
                                      Icons.delete_outline,
                                      color: TeamColors.muted,
                                    ),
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

class CreateRoomPage extends StatefulWidget {
  const CreateRoomPage({super.key});

  @override
  State<CreateRoomPage> createState() => _CreateRoomPageState();
}

class _CreateRoomPageState extends State<CreateRoomPage> {
  final _room = TextEditingController();

  @override
  void dispose() {
    _room.dispose();
    super.dispose();
  }

  void _submit() {
    final title = _room.text.trim();
    if (title.isEmpty || title.length > 64) return;
    Navigator.of(context).pop(title);
  }

  @override
  Widget build(BuildContext context) {
    final text = AppLang.instance.t;
    return Scaffold(
      appBar: AppBar(
        backgroundColor: TeamColors.bg,
        foregroundColor: TeamColors.ink,
        elevation: 0,
        title: Text(text('createRoom')),
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(24),
          children: [
            TextField(
              controller: _room,
              autofocus: true,
              textCapitalization: TextCapitalization.sentences,
              decoration: InputDecoration(
                labelText: text('roomName'),
                hintText: text('roomHint'),
              ),
              onSubmitted: (_) => _submit(),
            ),
            const SizedBox(height: 18),
            FilledButton(onPressed: _submit, child: Text(text('create'))),
          ],
        ),
      ),
    );
  }
}
