import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:vestra_call/call_chat.dart';

void main() {
  test('чат кодирует текст и отбрасывает пустое', () {
    final encoded = ChatCodec.encode('  Привет  ');
    expect(encoded, isNotNull);
    expect(ChatCodec.decode(encoded!), 'Привет');
    expect(ChatCodec.encode('   '), isNull);
    expect(ChatCodec.decode([0xff, 0xfe]), isNull);
  });

  test('чат обрезает сообщение до 500 символов', () {
    final long = 'я' * 600;
    expect(ChatCodec.decode(ChatCodec.encode(long)!)!.runes.length, 500);
  });

  testWidgets('поле чата отправляет введённый текст', (tester) async {
    final controller = TextEditingController();
    String? sent;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CallChatPanel(
            lines: const [
              CallChatLine(name: 'Ann', text: 'Hello', mine: false),
            ],
            controller: controller,
            onSend: () => sent = controller.text,
            hint: 'Message the room',
            empty: 'No messages yet.',
            sendLabel: 'Send',
          ),
        ),
      ),
    );
    expect(find.text('Hello'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'On my way');
    await tester.tap(find.byIcon(Icons.send));
    expect(sent, 'On my way');
    controller.dispose();
  });
}
