import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;

class JoinCredentials {
  const JoinCredentials({required this.token, required this.url});

  final String token;
  final String url;
}

class TokenException implements Exception {
  TokenException(this.message);
  final String message;

  @override
  String toString() => message;
}

Uri tokenUri(String serverUrl) {
  var raw = serverUrl.trim();
  if (raw.isEmpty) {
    throw TokenException('Укажите адрес сервера.');
  }
  if (!raw.contains('://')) {
    raw = 'http://$raw';
  }
  final Uri base;
  try {
    base = Uri.parse(raw);
  } on FormatException {
    throw TokenException('Адрес сервера не разбирается.');
  }
  if (base.host.isEmpty || (base.scheme != 'http' && base.scheme != 'https')) {
    throw TokenException(
      'Адрес сервера должен начинаться с http:// или https://.',
    );
  }
  final trimmedPath = base.path.endsWith('/') && base.path.length > 1
      ? base.path.substring(0, base.path.length - 1)
      : base.path;
  final path = trimmedPath.endsWith('/token')
      ? trimmedPath
      : '${trimmedPath == '/' ? '' : trimmedPath}/token';
  return base.replace(path: path.isEmpty ? '/token' : path);
}

class TokenApi {
  TokenApi({http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;

  Future<JoinCredentials> fetch({
    required String serverUrl,
    required String room,
    required String identity,
    required String name,
  }) async {
    final uri = tokenUri(serverUrl);
    try {
      final response = await _client
          .post(
            uri,
            headers: const {'content-type': 'application/json; charset=utf-8'},
            body: jsonEncode({
              'room': room,
              'identity': identity,
              'name': name,
            }),
          )
          .timeout(const Duration(seconds: 12));
      final decoded = _decode(response.body);
      if (response.statusCode != 200) {
        final message = decoded?['error'];
        throw TokenException(
          message is String && message.isNotEmpty
              ? message
              : 'Сервер токенов ответил ${response.statusCode}.',
        );
      }
      final token = decoded?['token'];
      final url = decoded?['url'];
      if (token is! String || token.isEmpty || url is! String || url.isEmpty) {
        throw TokenException('Сервер токенов вернул ответ без token и url.');
      }
      return JoinCredentials(token: token, url: url);
    } on TokenException {
      rethrow;
    } on TimeoutException {
      throw TokenException(
        'Сервер не ответил. Проверьте адрес и что он запущен.',
      );
    } on SocketException {
      throw TokenException(
        'Нет соединения с сервером. Проверьте адрес и порт.',
      );
    } on http.ClientException catch (error) {
      throw TokenException('Нет соединения с сервером. ${error.message}');
    }
  }

  Map<String, dynamic>? _decode(String body) {
    if (body.isEmpty) return null;
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic>) return decoded;
      if (decoded is Map) {
        return decoded.map((key, value) => MapEntry(key.toString(), value));
      }
    } on FormatException {
      return null;
    }
    return null;
  }
}
