import 'dart:async';
import 'dart:convert';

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

Uri apiUri(String serverUrl, String endpoint) {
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
  var trimmedPath = base.path.endsWith('/') && base.path.length > 1
      ? base.path.substring(0, base.path.length - 1)
      : base.path;
  if (trimmedPath == '/') trimmedPath = '';
  if (trimmedPath.endsWith('/token')) {
    trimmedPath = trimmedPath.substring(
      0,
      trimmedPath.length - '/token'.length,
    );
  }
  final path = '$trimmedPath/$endpoint';
  return base.replace(path: path.isEmpty ? '/$endpoint' : path);
}

Uri tokenUri(String serverUrl) => apiUri(serverUrl, 'token');

class ListedRoom {
  const ListedRoom({
    required this.name,
    required this.createdAt,
    required this.participants,
    this.password,
  });

  final String name;
  final String createdAt;
  final List<String> participants;

  /// Reserved for a later slice. The server always sends null, and joining
  /// does not ask for it.
  final String? password;

  factory ListedRoom.fromJson(Map<String, dynamic> json) {
    final name = json['name'];
    if (name is! String || name.isEmpty) {
      throw TokenException('The server returned a room without a name.');
    }
    final createdAt = json['createdAt'];
    final rawPeople = json['participants'];
    final participants = <String>[];
    if (rawPeople is List) {
      for (final person in rawPeople) {
        if (person is Map) {
          final label = person['name'] ?? person['identity'];
          if (label is String && label.isNotEmpty) participants.add(label);
        } else if (person is String && person.isNotEmpty) {
          participants.add(person);
        }
      }
    }
    return ListedRoom(
      name: name,
      createdAt: createdAt is String ? createdAt : '',
      participants: participants,
      password: json['password'] is String ? json['password'] as String : null,
    );
  }
}

class TokenApi {
  TokenApi({http.Client? client}) : _client = client ?? http.Client();

  final http.Client _client;

  Future<List<ListedRoom>> listRooms(String serverUrl) async {
    final decoded = await _send(apiUri(serverUrl, 'rooms'));
    final rooms = decoded['rooms'];
    if (rooms is! List) {
      throw TokenException('Сервер вернул список комнат в неожиданном виде.');
    }
    return [
      for (final room in rooms)
        if (room is Map<String, dynamic>)
          ListedRoom.fromJson(room)
        else if (room is Map)
          ListedRoom.fromJson(
            room.map((key, value) => MapEntry('$key', value)),
          ),
    ];
  }

  Future<void> deleteRoom({
    required String serverUrl,
    required String name,
    required String password,
  }) async {
    await _send(
      apiUri(serverUrl, 'rooms/delete'),
      body: {'name': name, 'password': password},
    );
  }

  Future<ListedRoom> createRoom({
    required String serverUrl,
    required String name,
  }) async {
    final decoded = await _send(
      apiUri(serverUrl, 'rooms'),
      body: {'name': name},
    );
    final room = decoded['room'];
    if (room is Map<String, dynamic>) return ListedRoom.fromJson(room);
    if (room is Map) {
      return ListedRoom.fromJson(
        room.map((key, value) => MapEntry('$key', value)),
      );
    }
    throw TokenException('Сервер не вернул созданную комнату.');
  }

  Future<JoinCredentials> fetch({
    required String serverUrl,
    required String room,
    required String identity,
    required String name,
  }) async {
    final decoded = await _send(
      tokenUri(serverUrl),
      body: {'room': room, 'identity': identity, 'name': name},
    );
    final token = decoded['token'];
    final url = decoded['url'];
    if (token is! String || token.isEmpty || url is! String || url.isEmpty) {
      throw TokenException('Сервер токенов вернул ответ без token и url.');
    }
    return JoinCredentials(token: token, url: url);
  }

  Future<Map<String, dynamic>> _send(
    Uri uri, {
    Map<String, dynamic>? body,
  }) async {
    try {
      final response =
          await (body == null
                  ? _client.get(uri)
                  : _client.post(
                      uri,
                      headers: const {
                        'content-type': 'application/json; charset=utf-8',
                      },
                      body: jsonEncode(body),
                    ))
              .timeout(const Duration(seconds: 12));
      final decoded = _decode(response.body);
      if (response.statusCode != 200) {
        final message = decoded?['error'];
        throw TokenException(
          message is String && message.isNotEmpty
              ? message
              : 'Сервер ответил ${response.statusCode}.',
        );
      }
      if (decoded == null) {
        throw TokenException('Сервер вернул пустой ответ.');
      }
      return decoded;
    } on TokenException {
      rethrow;
    } on TimeoutException {
      throw TokenException(
        'Сервер не ответил. Проверьте адрес и что он запущен.',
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
