import 'dart:convert';

import 'package:material_ui/material_ui.dart';

import 'theme.dart';

class CallChatLine {
  const CallChatLine({
    required this.name,
    required this.text,
    required this.mine,
  });

  final String name;
  final String text;
  final bool mine;
}

/// Room chat rides on a LiveKit data packet. No accounts and no extra server.
class ChatCodec {
  static const topic = 'chat';
  static const maxLength = 500;

  static String? clean(String raw) {
    final text = raw.replaceAll(RegExp(r'[\u0000-\u001f\u007f]'), ' ').trim();
    if (text.isEmpty) return null;
    final runes = text.runes.toList();
    if (runes.length <= maxLength) return text;
    return String.fromCharCodes(runes.take(maxLength));
  }

  static List<int>? encode(String raw) {
    final text = clean(raw);
    if (text == null) return null;
    return utf8.encode(jsonEncode({'text': text}));
  }

  static String? decode(List<int> data) {
    try {
      final decoded = jsonDecode(utf8.decode(data));
      if (decoded is! Map) return null;
      final text = decoded['text'];
      if (text is! String) return null;
      return clean(text);
    } on Object {
      return null;
    }
  }
}

class CallChatPanel extends StatelessWidget {
  const CallChatPanel({
    super.key,
    required this.lines,
    required this.controller,
    required this.onSend,
    required this.hint,
    required this.empty,
    required this.sendLabel,
  });

  final List<CallChatLine> lines;
  final TextEditingController controller;
  final VoidCallback onSend;
  final String hint;
  final String empty;
  final String sendLabel;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        color: TeamColors.surface,
        border: Border(top: BorderSide(color: TeamColors.line)),
      ),
      child: SizedBox(
        height: 220,
        child: Column(
          children: [
            Expanded(
              child: lines.isEmpty
                  ? Center(
                      child: Text(
                        empty,
                        style: const TextStyle(
                          color: TeamColors.muted,
                          fontSize: 13,
                        ),
                      ),
                    )
                  : ListView.builder(
                      reverse: true,
                      padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                      itemCount: lines.length,
                      itemBuilder: (context, index) {
                        final line = lines[lines.length - 1 - index];
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 6),
                          child: Align(
                            alignment: line.mine
                                ? Alignment.centerRight
                                : Alignment.centerLeft,
                            child: ConstrainedBox(
                              constraints: const BoxConstraints(maxWidth: 280),
                              child: DecoratedBox(
                                decoration: BoxDecoration(
                                  color: line.mine
                                      ? TeamColors.ink
                                      : TeamColors.sand,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 6,
                                  ),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      if (!line.mine)
                                        Text(
                                          line.name,
                                          style: const TextStyle(
                                            fontSize: 11,
                                            color: TeamColors.muted,
                                          ),
                                        ),
                                      Text(
                                        line.text,
                                        style: TextStyle(
                                          fontSize: 14,
                                          color: line.mine
                                              ? TeamColors.bg
                                              : TeamColors.ink,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ),
                        );
                      },
                    ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 0, 8, 8),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: controller,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => onSend(),
                      decoration: InputDecoration(hintText: hint),
                    ),
                  ),
                  IconButton(
                    tooltip: sendLabel,
                    onPressed: onSend,
                    icon: const Icon(Icons.send),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
