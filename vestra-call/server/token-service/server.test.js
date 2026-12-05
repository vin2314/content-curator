import assert from 'node:assert/strict';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { TokenVerifier } from 'livekit-server-sdk';

import { createServer } from './server.js';

process.env.ROOMS_FILE = path.join(os.tmpdir(), `team-rooms-${process.pid}.json`);
process.env.ROOM_DELETE_PASSWORD = 'test-delete';
process.env.LIVEKIT_API_KEY = 'devkey';
process.env.LIVEKIT_API_SECRET = 'dev-only-secret-not-for-production-32';
process.env.LIVEKIT_URL = 'ws://127.0.0.1:7880';

async function withServer(run) {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

async function request(base, path, { method = 'GET', body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, json: text ? JSON.parse(text) : null };
}

test('GET /health отвечает ok', async () => {
  await withServer(async (base) => {
    const { status, json } = await request(base, '/health');
    assert.equal(status, 200);
    assert.deepEqual(json, { ok: true });
  });
});

test('POST /token выдаёт JWT, который принимает официальный TokenVerifier', async () => {
  await withServer(async (base) => {
    const { status, json } = await request(base, '/token', {
      method: 'POST',
      body: { room: 'Кухня', identity: 'user-1', name: 'Анна' },
    });
    assert.equal(status, 200);
    assert.equal(json.url, 'ws://127.0.0.1:7880');
    assert.equal(typeof json.token, 'string');

    const claims = await new TokenVerifier(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
    ).verify(json.token);

    assert.equal(claims.sub, 'user-1');
    assert.equal(claims.name, 'Анна');
    assert.equal(claims.video.room, 'Кухня');
    assert.equal(claims.video.roomJoin, true);
    assert.equal(claims.video.canPublish, true);
    assert.equal(claims.video.canSubscribe, true);
    assert.equal(claims.video.canPublishData, false);
    assert.deepEqual(claims.video.canPublishSources, [
      'camera',
      'microphone',
      'screen_share',
      'screen_share_audio',
    ]);
  });
});

test('POST /token без room возвращает 400 и не содержит токен', async () => {
  await withServer(async (base) => {
    const { status, json } = await request(base, '/token', {
      method: 'POST',
      body: { identity: 'user-1' },
    });
    assert.equal(status, 400);
    assert.equal(typeof json.error, 'string');
    assert.equal(json.token, undefined);
  });
});

test('неизвестный путь возвращает 404', async () => {
  await withServer(async (base) => {
    const { status } = await request(base, '/nope');
    assert.equal(status, 404);
  });
});

test('созданная комната видна в общем списке и не требует пароля', async () => {
  await withServer(async (base) => {
    const created = await request(base, '/rooms', {
      method: 'POST',
      body: { name: 'Кухня', password: 'не-сохранять' },
    });
    assert.equal(created.status, 200);
    assert.equal(created.json.room.name, 'Кухня');
    assert.equal(created.json.room.password, null);

    const again = await request(base, '/rooms', {
      method: 'POST',
      body: { name: 'Кухня' },
    });
    assert.equal(again.json.room.createdAt, created.json.room.createdAt);

    const list = await request(base, '/rooms');
    assert.equal(list.status, 200);
    assert.equal(list.json.rooms.length, 1);
    assert.equal(list.json.rooms[0].name, 'Кухня');
    assert.equal(list.json.rooms[0].password, null);
    assert.ok(Array.isArray(list.json.rooms[0].participants));

    const denied = await request(base, '/rooms/delete', {
      method: 'POST',
      body: { name: 'Кухня', password: 'nope' },
    });
    assert.equal(denied.status, 403);
    const still = await request(base, '/rooms');
    assert.equal(still.json.rooms.length, 1);

    const removed = await request(base, '/rooms/delete', {
      method: 'POST',
      body: { name: 'Кухня', password: 'test-delete' },
    });
    assert.equal(removed.status, 200);
    assert.equal(removed.json.removed, true);
    const after = await request(base, '/rooms');
    assert.equal(after.json.rooms.length, 0);
  });
});
