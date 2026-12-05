import 'package:material_ui/material_ui.dart';

import 'pages/join_page.dart';
import 'session_bridge.dart';
import 'theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SessionBridge.ensureHandler();
  runApp(const VestraApp());
}

class VestraApp extends StatelessWidget {
  const VestraApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Vestra Call',
      debugShowCheckedModeBanner: false,
      theme: vestraTheme(),
      home: const JoinPage(),
    );
  }
}
