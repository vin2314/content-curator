import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';

import { createRoom, deleteRoom, listRooms } from './rooms.js';

const MAX_BODY_BYTES = 4096;
const TOKEN_TTL_SECONDS = 6 * 60 * 60;

export function createServer() {
  return http.createServer((req, res) => {
    handleRequest(req, res).catch((error) => {
      const status = Number.isInteger(error.status) ? error.status : 500;
      sendJson(res, status, { error: error.publicMessage || 'Внутренняя ошибка сервера токенов.' });
    });
  });
}

export async function handleRequest(req, res) {
  setCommonHeaders(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const url = new URL(req.url || '/', 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'GET' && url.pathname === '/rooms') {
    const rooms = await listRooms();
    const withPeople = await Promise.all(rooms.map(async (room) => ({
      ...room,
      participants: await participantsOf(room.name),
    })));
    sendJson(res, 200, { rooms: withPeople });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/rooms/delete') {
    const body = await readJson(req);
    const name = cleanText(body.name, 64);
    if (!name) {
      sendJson(res, 400, { error: 'Need a room name.' });
      return;
    }
    if (!deletePasswordOk(body.password)) {
      sendJson(res, 403, { error: 'Wrong password.' });
      return;
    }
    const removed = await deleteRoom(name);
    if (removed) {
      try {
        await roomService().deleteRoom(name);
      } catch {
        // The room list is already gone. LiveKit may not have had the room.
      }
    }
    sendJson(res, 200, { ok: true, removed });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/rooms') {
    const body = await readJson(req);
    const name = cleanText(body.name, 64);
    if (!name) {
      sendJson(res, 400, { error: 'Нужно непустое название комнаты, до 64 символов.' });
      return;
    }
    const room = await createRoom(name);
    sendJson(res, 200, { room });
    return;
  }

  if (req.method === 'POST' && url.pathname === '/token') {
    const body = await readJson(req);
    const room = cleanText(body.room, 64);
    const identity = cleanIdentity(body.identity);
    const name = cleanText(body.name, 40, { optional: true });
    if (!room || !identity) {
      sendJson(res, 400, {
        error: 'Нужны непустые поля room и identity (до 64 символов, без управляющих символов).',
      });
      return;
    }

    const token = await createJoinToken({ room, identity, name });
    sendJson(res, 200, { token, url: liveKitUrl() });
    return;
  }

  sendJson(res, 404, {
    error: 'Не найдено. Доступны GET /health, GET /rooms, POST /rooms и POST /token.',
  });
}

export async function createJoinToken({ room, identity, name }) {
  const apiKey = process.env.LIVEKIT_API_KEY || '';
  const apiSecret = process.env.LIVEKIT_API_SECRET || '';
  if (!apiKey || !apiSecret) {
    throw httpError(500, 'Сервер токенов не настроен: задайте LIVEKIT_API_KEY и LIVEKIT_API_SECRET.');
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity,
    name: name || undefined,
    ttl: TOKEN_TTL_SECONDS,
  });
  token.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
    canPublishData: false,
    canPublishSources: [
      TrackSource.CAMERA,
      TrackSource.MICROPHONE,
      TrackSource.SCREEN_SHARE,
      TrackSource.SCREEN_SHARE_AUDIO,
    ],
  });
  return token.toJwt();
}

function deletePasswordOk(password) {
  const expected = process.env.ROOM_DELETE_PASSWORD || '';
  if (!expected || typeof password !== 'string') return false;
  return password === expected;
}

function roomService() {
  const apiKey = process.env.LIVEKIT_API_KEY || '';
  const apiSecret = process.env.LIVEKIT_API_SECRET || '';
  return new RoomServiceClient(liveKitHttp(), apiKey, apiSecret);
}

function liveKitHttp() {
  if (process.env.LIVEKIT_HTTP_URL) return process.env.LIVEKIT_HTTP_URL;
  const raw = process.env.LIVEKIT_URL || 'http://127.0.0.1:7880';
  const url = new URL(raw);
  url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
  url.pathname = '';
  url.search = '';
  url.hash = '';
  return url.origin;
}

async function participantsOf(name) {
  if (!process.env.LIVEKIT_API_KEY || !process.env.LIVEKIT_API_SECRET) return [];
  try {
    const people = await Promise.race([
      roomService().listParticipants(name),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('participants timeout')), 1500);
      }),
    ]);
    return people.map((person) => ({
      identity: person.identity,
      name: person.name || person.identity,
    }));
  } catch {
    return [];
  }
}

function liveKitUrl() {
  const url = process.env.LIVEKIT_URL || 'ws://127.0.0.1:7880';
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw httpError(500, 'LIVEKIT_URL не является адресом.');
  }
  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    throw httpError(500, 'LIVEKIT_URL должен начинаться с ws:// или wss://.');
  }
  return url;
}

function cleanIdentity(value) {
  if (typeof value !== 'string') return null;
  const identity = value.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(identity)) return null;
  return identity;
}

function cleanText(value, maxLength, { optional = false } = {}) {
  if (value == null || value === '') return optional ? '' : null;
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return optional ? '' : null;
  if (text.length > maxLength) return null;
  if (/[\u0000-\u001f\u007f]/.test(text)) return null;
  return text;
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(httpError(413, 'Тело запроса больше 4 КБ.'));
        req.destroy();
      } else {
        chunks.push(chunk);
      }
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(httpError(400, 'Ожидался JSON-объект.'));
          return;
        }
        resolve(parsed);
      } catch {
        reject(httpError(400, 'Некорректный JSON.'));
      }
    });
    req.on('error', () => reject(httpError(400, 'Не удалось прочитать запрос.')));
  });
}

function httpError(status, publicMessage) {
  const error = new Error(publicMessage);
  error.status = status;
  error.publicMessage = publicMessage;
  return error;
}

function setCommonHeaders(res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  res.setHeader('cache-control', 'no-store');
}

function sendJson(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(json),
  });
  res.end(json);
}

function listen() {
  const port = Number(process.env.TOKEN_PORT || 8787);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('TOKEN_PORT должен быть портом от 1 до 65535.');
  }
  const server = createServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`vestra-call token service listening on :${port}`);
  });
}

const entry = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : '';
if (entry === import.meta.url) {
  listen();
}
