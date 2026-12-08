import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';
import 'package:open_filex/open_filex.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:path_provider/path_provider.dart';

import 'l10n.dart';
import 'settings_store.dart';
import 'token_api.dart';

Future<void> offerAppUpdate(BuildContext context) async {
  if (!Platform.isAndroid) return;
  final info = await PackageInfo.fromPlatform();
  final current = int.tryParse(info.buildNumber) ?? 0;
  final settings = await SettingsStore().load();
  final uri = apiUri(settings.serverUrl, 'version.json');
  http.Response response;
  try {
    response = await http.get(uri).timeout(const Duration(seconds: 8));
  } on Object {
    return;
  }
  if (response.statusCode != 200) return;
  final match = RegExp('"build"\\s*:\\s*(\\d+)').firstMatch(response.body);
  final remote = int.tryParse(match?.group(1) ?? '') ?? 0;
  if (remote <= current || !context.mounted) return;
  final download = await showDialog<bool>(
    context: context,
    builder: (context) {
      final text = AppLang.instance.t;
      return AlertDialog(
        title: Text(text('updateTitle')),
        content: Text(text('updateBody')),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(text('later')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(text('updateAction')),
          ),
        ],
      );
    },
  );
  if (download != true || !context.mounted) return;
  final apkUri = apiUri(settings.serverUrl, 'team.apk');
  final bytes = await http
      .readBytes(apkUri)
      .timeout(const Duration(minutes: 2));
  final file = File('${(await getTemporaryDirectory()).path}/team-update.apk');
  await file.writeAsBytes(bytes, flush: true);
  await OpenFilex.open(
    file.path,
    type: 'application/vnd.android.package-archive',
  );
}
