import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

class AppLang extends ChangeNotifier {
  AppLang._();

  static final instance = AppLang._();

  String code = 'en';

  String t(String key) {
    return _tables[code]?[key] ?? _tables['en']![key] ?? key;
  }

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString('language');
    if (saved == 'en' || saved == 'ru') code = saved!;
    notifyListeners();
  }

  Future<void> setCode(String next) async {
    if (next != 'en' && next != 'ru') return;
    code = next;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('language', next);
    notifyListeners();
  }
}

const _tables = {
  'en': {
    'yourName': 'Your name',
    'nameHint': 'How others see you',
    'rooms': 'Rooms',
    'roomsHint':
        'Everyone on this server can see them. There is no room password.',
    'noRooms': 'No rooms yet.',
    'nobody': 'No one in this room',
    'createRoom': 'New room',
    'roomName': 'Room name',
    'roomHint': 'A name everyone will see',
    'create': 'Create',
    'opening': 'Opening…',
    'settings': 'Settings',
    'save': 'Save',
    'saving': 'Saving…',
    'server': 'Server address',
    'language': 'Language',
    'delete': 'Delete',
    'deleteTitle': 'Delete room',
    'deleteHint': 'This removes the room for everyone.',
    'password': 'Password',
    'wrongPassword': 'Wrong password.',
    'needName': 'Enter a name, up to 40 characters.',
    'needRoom': 'Name the room, up to 64 characters.',
    'connecting': 'Connecting…',
    'alone':
        'You are the only one here. Share the room name so someone can join.',
    'room': 'Room',
    'invite': 'Invite',
    'copied': 'Room name copied',
    'micOn': 'Mic',
    'micOff': 'Muted',
    'cameraOn': 'Camera',
    'cameraOff': 'Camera off',
    'flip': 'Flip',
    'screenOn': 'Sharing',
    'screenOff': 'Share',
    'leave': 'Leave',
    'pip': 'Window',
    'allowDevices':
        'Tap the mic and camera. The browser will ask for permission.',
    'micDenied': 'Microphone was not allowed. Tap again and allow it.',
    'cameraDenied': 'Camera was not allowed. Tap again and allow it.',
    'micFailed': 'Could not turn the microphone on. Allow it in the prompt.',
    'cameraFailed': 'Could not turn the camera on. Allow it in the prompt.',
    'screenFailed': 'Could not share the screen.',
    'screenDenied': 'Screen sharing was not allowed. Tap again and allow it.',
    'screenMobileWeb': 'Screen share is not available in the mobile browser. Use the Android app or a desktop browser.',
    'chat': 'Chat',
    'chatHint': 'Message the room',
    'chatSend': 'Send',
    'chatEmpty': 'No messages yet.',
    'chatFailed': 'The message was not sent.',
    'back': 'Back',
    'updateTitle': 'Update Team',
    'updateBody': 'A newer version is on the server. Download it and confirm the install.',
    'updateAction': 'Download',
    'later': 'Later',
    'downloading': 'Downloading…',
  },
  'ru': {
    'yourName': 'Ваше имя',
    'nameHint': 'Как вас видят в звонке',
    'rooms': 'Комнаты',
    'roomsHint': 'Их видно всем на этом сервере. Пароля у комнаты нет.',
    'noRooms': 'Пока нет комнат.',
    'nobody': 'В комнате никого',
    'createRoom': 'Новая комната',
    'roomName': 'Название комнаты',
    'roomHint': 'Название, которое увидят все',
    'create': 'Создать',
    'opening': 'Открываем…',
    'settings': 'Настройки',
    'save': 'Сохранить',
    'saving': 'Сохраняем…',
    'server': 'Адрес сервера',
    'language': 'Язык',
    'delete': 'Удалить',
    'deleteTitle': 'Удалить комнату',
    'deleteHint': 'Комната пропадёт у всех.',
    'password': 'Пароль',
    'wrongPassword': 'Неверный пароль.',
    'needName': 'Укажите имя, до 40 символов.',
    'needRoom': 'Назовите комнату, до 64 символов.',
    'connecting': 'Подключаемся…',
    'alone': 'Пока вы один. Сообщите название комнаты, чтобы кто-то вошёл.',
    'room': 'Комната',
    'invite': 'Пригласить',
    'copied': 'Название комнаты скопировано',
    'micOn': 'Микрофон',
    'micOff': 'Без звука',
    'cameraOn': 'Камера',
    'cameraOff': 'Камера выкл',
    'flip': 'Камера',
    'screenOn': 'Экран',
    'screenOff': 'Экран',
    'leave': 'Завершить',
    'pip': 'Окно',
    'allowDevices': 'Нажмите микрофон и камеру — браузер спросит разрешение.',
    'micDenied': 'Микрофон не разрешён. Нажмите ещё раз и разрешите доступ.',
    'cameraDenied': 'Камера не разрешена. Нажмите ещё раз и разрешите доступ.',
    'micFailed': 'Не удалось включить микрофон. Разрешите доступ в запросе.',
    'cameraFailed': 'Не удалось включить камеру. Разрешите доступ в запросе.',
    'screenFailed': 'Не удалось показать экран.',
    'screenDenied': 'Показ экрана не разрешён. Нажмите ещё раз и подтвердите.',
    'screenMobileWeb': 'Показ экрана в мобильном браузере недоступен. Откройте приложение Android или браузер на компьютере.',
    'chat': 'Чат',
    'chatHint': 'Сообщение в комнату',
    'chatSend': 'Отправить',
    'chatEmpty': 'Сообщений пока нет.',
    'chatFailed': 'Сообщение не отправилось.',
    'back': 'Назад',
    'updateTitle': 'Обновить Team',
    'updateBody':
        'На сервере есть новая версия. Скачайте её и подтвердите установку.',
    'updateAction': 'Скачать',
    'later': 'Позже',
    'downloading': 'Скачиваем…',
  },
};
