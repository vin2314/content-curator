import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import { log } from "./index";

interface Player {
  ws: WebSocket;
  faction: string;
  role: "player" | "enemy";
  ready: boolean;
}

interface Room {
  code: string;
  players: Player[];
  started: boolean;
  createdAt: number;
}

const rooms = new Map<string, Room>();

function generateRoomCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function sendJson(ws: WebSocket, data: any) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

function broadcastToRoom(room: Room, data: any) {
  for (const p of room.players) {
    sendJson(p.ws, data);
  }
}

function removePlayerFromRoom(ws: WebSocket) {
  const entries = Array.from(rooms.entries());
  for (const [code, room] of entries) {
    const idx = room.players.findIndex((p: Player) => p.ws === ws);
    if (idx !== -1) {
      room.players.splice(idx, 1);
      if (room.players.length === 0) {
        rooms.delete(code);
        log(`Room ${code} deleted (empty)`, "ws");
      } else {
        broadcastToRoom(room, {
          type: "playerLeft",
          playersCount: room.players.length,
        });
        room.started = false;
        log(`Player left room ${code}`, "ws");
      }
      return;
    }
  }
}

function cleanupStaleRooms() {
  const now = Date.now();
  const entries = Array.from(rooms.entries());
  for (const [code, room] of entries) {
    if (now - room.createdAt > 30 * 60 * 1000) {
      room.players.forEach((p: Player) => {
        sendJson(p.ws, { type: "error", message: "Room expired" });
      });
      rooms.delete(code);
    }
  }
}

setInterval(cleanupStaleRooms, 60000);

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws) => {
    log("WebSocket client connected", "ws");

    ws.on("message", (raw) => {
      let msg: any;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      switch (msg.type) {
        case "createRoom": {
          removePlayerFromRoom(ws);
          let code = generateRoomCode();
          while (rooms.has(code)) code = generateRoomCode();

          const room: Room = {
            code,
            players: [
              {
                ws,
                faction: msg.faction || "federation",
                role: "player",
                ready: true,
              },
            ],
            started: false,
            createdAt: Date.now(),
          };
          rooms.set(code, room);
          log(`Room ${code} created`, "ws");
          sendJson(ws, {
            type: "roomCreated",
            code,
            role: "player",
            playersCount: 1,
          });
          break;
        }

        case "joinRoom": {
          const code = (msg.code || "").toUpperCase().trim();
          const room = rooms.get(code);
          if (!room) {
            sendJson(ws, { type: "error", message: "Room not found" });
            return;
          }
          if (room.players.length >= 2) {
            sendJson(ws, { type: "error", message: "Room is full" });
            return;
          }
          if (room.started) {
            sendJson(ws, { type: "error", message: "Game already started" });
            return;
          }

          removePlayerFromRoom(ws);
          room.players.push({
            ws,
            faction: msg.faction || "chaos",
            role: "enemy",
            ready: true,
          });

          log(`Player joined room ${code}`, "ws");

          sendJson(ws, {
            type: "roomJoined",
            code,
            role: "enemy",
            playersCount: 2,
            opponentFaction: room.players[0].faction,
          });

          sendJson(room.players[0].ws, {
            type: "playerJoined",
            playersCount: 2,
            opponentFaction: room.players[1].faction,
          });
          break;
        }

        case "changeFaction": {
          const allRooms1 = Array.from(rooms.values());
          for (const room of allRooms1) {
            const player = room.players.find((p: Player) => p.ws === ws);
            if (player) {
              player.faction = msg.faction;
              room.players.forEach((p: Player) => {
                if (p.ws !== ws) {
                  sendJson(p.ws, {
                    type: "opponentChangedFaction",
                    faction: msg.faction,
                  });
                }
              });
              break;
            }
          }
          break;
        }

        case "startGame": {
          const allRooms2 = Array.from(rooms.values());
          for (const room of allRooms2) {
            const player = room.players.find((p: Player) => p.ws === ws);
            if (player && room.players.length === 2 && !room.started) {
              room.started = true;
              const p1 = room.players[0];
              const p2 = room.players[1];
              log(`Game started in room ${room.code}`, "ws");

              sendJson(p1.ws, {
                type: "gameStart",
                role: "player",
                playerFaction: p1.faction,
                enemyFaction: p2.faction,
              });
              sendJson(p2.ws, {
                type: "gameStart",
                role: "enemy",
                playerFaction: p1.faction,
                enemyFaction: p2.faction,
              });
              break;
            }
          }
          break;
        }

        case "gameAction": {
          const allRooms3 = Array.from(rooms.values());
          for (const room of allRooms3) {
            const player = room.players.find((p: Player) => p.ws === ws);
            if (player && room.started) {
              room.players.forEach((p: Player) => {
                if (p.ws !== ws) {
                  sendJson(p.ws, {
                    type: "remoteAction",
                    action: msg.action,
                    senderRole: player.role,
                  });
                }
              });
              break;
            }
          }
          break;
        }

        case "leaveRoom": {
          removePlayerFromRoom(ws);
          sendJson(ws, { type: "leftRoom" });
          break;
        }
      }
    });

    ws.on("close", () => {
      log("WebSocket client disconnected", "ws");
      removePlayerFromRoom(ws);
    });

    ws.on("error", () => {
      removePlayerFromRoom(ws);
    });
  });

  app.get("/api/rooms/count", (_req, res) => {
    let activeRooms = 0;
    let waitingRooms = 0;
    const allRoomsArr = Array.from(rooms.values());
    for (const room of allRoomsArr) {
      activeRooms++;
      if (room.players.length === 1 && !room.started) waitingRooms++;
    }
    res.json({ activeRooms, waitingRooms });
  });

  return httpServer;
}
