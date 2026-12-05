import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vestra_call/main.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('экран входа показывает имя, комнату и кнопку', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const TeamApp());
    expect(find.text('Team'), findsOneWidget);
    expect(find.text('Your name'), findsOneWidget);
    expect(find.text('Rooms'), findsOneWidget);
    expect(find.byIcon(Icons.add), findsOneWidget);
  });
}
