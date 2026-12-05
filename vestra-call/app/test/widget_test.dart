import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vestra_call/main.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('экран входа показывает имя, комнату и кнопку', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const TeamApp());
    expect(find.text('Team'), findsOneWidget);
    expect(find.text('Создать'), findsOneWidget);
    expect(find.text('Ваше имя'), findsOneWidget);
    expect(find.text('Комнаты'), findsOneWidget);
  });
}
