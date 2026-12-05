import fs from 'node:fs';
import path from 'node:path';

let queue = Promise.resolve();

function roomsPath() {
  return process.env.ROOMS_FILE || path.join(process.cwd(), 'data', 'rooms.json');
}

function enqueue(task) {
  const run = queue.then(task, task);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function listRooms() {
  return enqueue(async () => {
    const rooms = await readRooms();
    return rooms.slice().reverse();
  });
}

export function deleteRoom(name) {
  return enqueue(async () => {
    const rooms = await readRooms();
    const next = rooms.filter((room) => room.name !== name);
    if (next.length === rooms.length) return false;
    await writeRooms(next);
    return true;
  });
}

export function createRoom(name) {
  return enqueue(async () => {
    const rooms = await readRooms();
    const existing = rooms.find((room) => room.name === name);
    if (existing) return existing;
    const room = {
      name,
      createdAt: new Date().toISOString(),
      // Reserved for a later slice. Joining never checks this, and it stays null.
      password: null,
    };
    rooms.push(room);
    await writeRooms(rooms);
    return room;
  });
}

async function readRooms() {
  try {
    const raw = await fs.promises.readFile(roomsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((room) => room && typeof room.name === 'string');
  } catch (error) {
    if (error && error.code === 'ENOENT') return [];
    throw error;
  }
}

async function writeRooms(rooms) {
  const file = roomsPath();
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.promises.writeFile(temporary, JSON.stringify(rooms));
  await fs.promises.rename(temporary, file);
}
