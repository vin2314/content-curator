import 'package:material_ui/material_ui.dart';

import 'l10n.dart';
import 'pages/join_page.dart';
import 'session_bridge.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SessionBridge.ensureHandler();
  await AppLang.instance.load();
  runApp(const TeamApp());
}

class TeamApp extends StatelessWidget {
  const TeamApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: AppLang.instance,
      builder: (context, _) {
        return MaterialApp(
          title: 'Team',
          debugShowCheckedModeBanner: false,
          theme: teamTheme(),
          home: const JoinPage(),
        );
      },
    );
  }
}
