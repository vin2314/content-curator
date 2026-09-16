import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  ArrowLeft,
  Pickaxe,
  Swords,
  Factory,
  Crosshair,
  Globe,
  Monitor,
  Copy,
  Users,
  Loader2,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { FactionId, Building, Unit, GameState, NetworkAction } from "@/game/types";
import { factions } from "@/game/factions";
import { createInitialState, update, dispatch, resetAI, sendWorkersToGather, dispatchRemote } from "@/game/engine";
import { Renderer3D } from "@/game/renderer3d";
import { isStaticDemo } from "@/lib/asset";

type GameMode = "select" | "singleplayer" | "lobby" | "online";

function ModeSelect({ onMode }: { onMode: (mode: "singleplayer" | "lobby") => void }) {
  const [, navigate] = useLocation();

  return (
    <div className="min-h-screen flex items-center justify-center p-6" data-testid="section-mode-select">
      <div className="max-w-md w-full">
        <div className="mb-8">
          <Button variant="ghost" size="sm" onClick={() => navigate("/")} data-testid="button-back-home">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Home
          </Button>
        </div>

        <div className="text-center mb-10">
          <h1 className="text-4xl md:text-5xl font-bold mb-2">
            <span className="text-foreground">STAR</span>
            <span className="text-primary">LEGION</span>
          </h1>
          <p className="text-muted-foreground tracking-widest uppercase">Select Game Mode</p>
        </div>

        <div className="grid gap-4">
          <Card
            className="p-6 cursor-pointer hover-elevate"
            onClick={() => onMode("singleplayer")}
            data-testid="button-mode-singleplayer"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-md bg-blue-500/20 border border-blue-500/40 flex items-center justify-center">
                <Monitor className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <h3 className="font-bold text-lg">VS AI</h3>
                <p className="text-sm text-muted-foreground">Play against the computer</p>
              </div>
            </div>
          </Card>

          {!isStaticDemo && (
            <Card
              className="p-6 cursor-pointer hover-elevate"
              onClick={() => onMode("lobby")}
              data-testid="button-mode-online"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-md bg-green-500/20 border border-green-500/40 flex items-center justify-center">
                  <Globe className="w-6 h-6 text-green-400" />
                </div>
                <div>
                  <h3 className="font-bold text-lg">Online</h3>
                  <p className="text-sm text-muted-foreground">Play against another player</p>
                </div>
              </div>
            </Card>
          )}

          {isStaticDemo && (
            <p className="text-xs text-muted-foreground text-center">
              Online multiplayer needs a live server — not available in this static demo.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function FactionSelect({ onSelect }: { onSelect: (player: FactionId, enemy: FactionId) => void }) {
  const [playerFaction, setPlayerFaction] = useState<FactionId>("federation");

  const factionList: { id: FactionId; name: string; color: string; desc: string }[] = [
    { id: "federation", name: "Solar Federation", color: "#3b82f6", desc: "Heavy armor, strong tanks, fast builders" },
    { id: "chaos", name: "Chaos Corporation", color: "#ef4444", desc: "Fast units, stealth ops, bio-beasts" },
    { id: "cult", name: "Cult of Architects", color: "#a855f7", desc: "Psionic powers, plasma golems, warp tech" },
  ];

  const enemyOptions = factionList.filter((f) => f.id !== playerFaction);

  return (
    <div className="max-w-2xl w-full mx-auto">
      <div className="text-center mb-8">
        <p className="text-muted-foreground tracking-widest uppercase">Choose Your Faction</p>
      </div>

      <div className="grid gap-4 mb-8">
        {factionList.map((f) => (
          <div
            key={f.id}
            onClick={() => setPlayerFaction(f.id)}
            className={`p-4 rounded-md border-2 cursor-pointer transition-all duration-200 ${
              playerFaction === f.id
                ? "border-primary bg-primary/10"
                : "border-border hover-elevate"
            }`}
            data-testid={`button-select-faction-${f.id}`}
          >
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-md flex items-center justify-center"
                style={{ backgroundColor: f.color + "20", border: `2px solid ${f.color}` }}
              >
                <div className="w-4 h-4 rounded-full" style={{ backgroundColor: f.color }} />
              </div>
              <div>
                <h3 className="font-bold">{f.name}</h3>
                <p className="text-sm text-muted-foreground">{f.desc}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="text-center">
        <p className="text-sm text-muted-foreground mb-4">Your enemy will be randomly assigned</p>
        <Button
          size="lg"
          onClick={() => {
            const enemy = enemyOptions[Math.floor(Math.random() * enemyOptions.length)];
            onSelect(playerFaction, enemy.id);
          }}
          data-testid="button-start-game"
        >
          <Swords className="w-4 h-4 mr-2" />
          Start Battle
        </Button>
      </div>
    </div>
  );
}

interface LobbyState {
  connected: boolean;
  roomCode: string | null;
  role: "player" | "enemy" | null;
  playersCount: number;
  opponentFaction: string | null;
  error: string | null;
  gameStarting: boolean;
}

function OnlineLobby({
  onGameStart,
  onBack,
}: {
  onGameStart: (role: "player" | "enemy", playerFaction: FactionId, enemyFaction: FactionId, ws: WebSocket) => void;
  onBack: () => void;
}) {
  const [playerFaction, setPlayerFaction] = useState<FactionId>("federation");
  const [joinCode, setJoinCode] = useState("");
  const [lobby, setLobby] = useState<LobbyState>({
    connected: false,
    roomCode: null,
    role: null,
    playersCount: 0,
    opponentFaction: null,
    error: null,
    gameStarting: false,
  });
  const wsRef = useRef<WebSocket | null>(null);
  const lobbyRef = useRef(lobby);
  const gameStartedRef = useRef(false);
  lobbyRef.current = lobby;

  const factionList: { id: FactionId; name: string; color: string }[] = [
    { id: "federation", name: "Solar Federation", color: "#3b82f6" },
    { id: "chaos", name: "Chaos Corporation", color: "#ef4444" },
    { id: "cult", name: "Cult of Architects", color: "#a855f7" },
  ];

  useEffect(() => {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setLobby((prev) => ({ ...prev, connected: true, error: null }));
    };

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      switch (msg.type) {
        case "roomCreated":
          setLobby((prev) => ({
            ...prev,
            roomCode: msg.code,
            role: msg.role,
            playersCount: msg.playersCount,
            error: null,
          }));
          break;
        case "roomJoined":
          setLobby((prev) => ({
            ...prev,
            roomCode: msg.code,
            role: msg.role,
            playersCount: msg.playersCount,
            opponentFaction: msg.opponentFaction,
            error: null,
          }));
          break;
        case "playerJoined":
          setLobby((prev) => ({
            ...prev,
            playersCount: msg.playersCount,
            opponentFaction: msg.opponentFaction,
          }));
          break;
        case "opponentChangedFaction":
          setLobby((prev) => ({ ...prev, opponentFaction: msg.faction }));
          break;
        case "playerLeft":
          setLobby((prev) => ({
            ...prev,
            playersCount: msg.playersCount,
            opponentFaction: null,
            gameStarting: false,
          }));
          break;
        case "gameStart": {
          setLobby((prev) => ({ ...prev, gameStarting: true }));
          gameStartedRef.current = true;
          const myRole = msg.role as "player" | "enemy";
          const pFaction = msg.playerFaction as FactionId;
          const eFaction = msg.enemyFaction as FactionId;
          setTimeout(() => {
            onGameStart(myRole, pFaction, eFaction, ws);
          }, 500);
          break;
        }
        case "error":
          setLobby((prev) => ({ ...prev, error: msg.message }));
          break;
        case "leftRoom":
          setLobby((prev) => ({
            ...prev,
            roomCode: null,
            role: null,
            playersCount: 0,
            opponentFaction: null,
            gameStarting: false,
          }));
          break;
      }
    };

    ws.onclose = () => {
      setLobby((prev) => ({ ...prev, connected: false }));
    };

    ws.onerror = () => {
      setLobby((prev) => ({ ...prev, connected: false, error: "Connection failed" }));
    };

    return () => {
      if (gameStartedRef.current) {
        return;
      }
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "leaveRoom" }));
      }
      ws.close();
    };
  }, [onGameStart]);

  const sendWs = (data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  };

  const createRoom = () => {
    sendWs({ type: "createRoom", faction: playerFaction });
  };

  const joinRoom = () => {
    if (!joinCode.trim()) return;
    sendWs({ type: "joinRoom", code: joinCode.trim(), faction: playerFaction });
  };

  const startGame = () => {
    sendWs({ type: "startGame" });
  };

  const leaveRoom = () => {
    sendWs({ type: "leaveRoom" });
  };

  const copyCode = () => {
    if (lobby.roomCode) {
      navigator.clipboard.writeText(lobby.roomCode);
    }
  };

  const changeFaction = (id: FactionId) => {
    setPlayerFaction(id);
    sendWs({ type: "changeFaction", faction: id });
  };

  if (lobby.gameStarting) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" data-testid="section-game-starting">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin mx-auto mb-4 text-primary" />
          <h2 className="text-2xl font-bold mb-2">Game Starting...</h2>
          <p className="text-muted-foreground">Preparing battlefield</p>
        </div>
      </div>
    );
  }

  if (lobby.roomCode) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" data-testid="section-lobby-room">
        <div className="max-w-md w-full">
          <div className="mb-6">
            <Button variant="ghost" size="sm" onClick={leaveRoom} data-testid="button-leave-room">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Leave Room
            </Button>
          </div>

          <Card className="p-6">
            <div className="text-center mb-6">
              <div className="flex items-center justify-center gap-2 mb-1">
                {lobby.connected ? (
                  <Wifi className="w-4 h-4 text-green-400" />
                ) : (
                  <WifiOff className="w-4 h-4 text-red-400" />
                )}
                <span className="text-xs text-muted-foreground uppercase tracking-wider">
                  {lobby.role === "player" ? "Host" : "Guest"}
                </span>
              </div>
              <h2 className="text-xl font-bold mb-4">Room Code</h2>
              <div className="flex items-center justify-center gap-2 mb-4">
                <span
                  className="text-4xl font-mono font-bold tracking-[0.3em] text-primary"
                  data-testid="text-room-code"
                >
                  {lobby.roomCode}
                </span>
                <Button size="icon" variant="ghost" onClick={copyCode} data-testid="button-copy-code">
                  <Copy className="w-4 h-4" />
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">Share this code with your opponent</p>
            </div>

            <div className="border-t pt-4">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm" data-testid="text-players-count">
                    {lobby.playersCount}/2 Players
                  </span>
                </div>
                {lobby.playersCount === 2 && (
                  <Badge variant="default" data-testid="badge-ready">Ready</Badge>
                )}
              </div>

              <div className="space-y-2 mb-4">
                <div className="flex items-center gap-2 p-2 rounded-md bg-muted/30">
                  <div
                    className="w-3 h-3 rounded-full"
                    style={{ backgroundColor: factionList.find((f) => f.id === playerFaction)?.color }}
                  />
                  <span className="text-sm font-medium">You: {factionList.find((f) => f.id === playerFaction)?.name}</span>
                </div>
                {lobby.opponentFaction ? (
                  <div className="flex items-center gap-2 p-2 rounded-md bg-muted/30">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: factionList.find((f) => f.id === lobby.opponentFaction)?.color }}
                    />
                    <span className="text-sm font-medium">
                      Opponent: {factionList.find((f) => f.id === lobby.opponentFaction)?.name}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 p-2 rounded-md bg-muted/30">
                    <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">Waiting for opponent...</span>
                  </div>
                )}
              </div>

              {lobby.role === "player" && lobby.playersCount === 2 && (
                <Button className="w-full" size="lg" onClick={startGame} data-testid="button-start-online">
                  <Swords className="w-4 h-4 mr-2" />
                  Start Game
                </Button>
              )}
              {lobby.role === "enemy" && lobby.playersCount === 2 && (
                <p className="text-center text-sm text-muted-foreground">Waiting for host to start...</p>
              )}
            </div>
          </Card>

          {lobby.error && (
            <p className="text-sm text-destructive mt-3 text-center" data-testid="text-lobby-error">{lobby.error}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6" data-testid="section-online-lobby">
      <div className="max-w-md w-full">
        <div className="mb-8">
          <Button variant="ghost" size="sm" onClick={onBack} data-testid="button-back-from-lobby">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back
          </Button>
        </div>

        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold mb-2">Online Battle</h1>
          <div className="flex items-center justify-center gap-2">
            {lobby.connected ? (
              <>
                <Wifi className="w-4 h-4 text-green-400" />
                <span className="text-sm text-green-400">Connected</span>
              </>
            ) : (
              <>
                <WifiOff className="w-4 h-4 text-red-400" />
                <span className="text-sm text-red-400">Connecting...</span>
              </>
            )}
          </div>
        </div>

        <div className="mb-6">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">Your Faction</p>
          <div className="grid grid-cols-3 gap-2">
            {factionList.map((f) => (
              <div
                key={f.id}
                onClick={() => changeFaction(f.id)}
                className={`p-3 rounded-md border-2 cursor-pointer text-center transition-all ${
                  playerFaction === f.id
                    ? "border-primary bg-primary/10"
                    : "border-border hover-elevate"
                }`}
                data-testid={`button-lobby-faction-${f.id}`}
              >
                <div
                  className="w-6 h-6 rounded-full mx-auto mb-1"
                  style={{ backgroundColor: f.color }}
                />
                <span className="text-xs font-medium">{f.name.split(" ")[0]}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="grid gap-4">
          <Card className="p-4">
            <h3 className="font-bold mb-3">Create Room</h3>
            <Button
              className="w-full"
              onClick={createRoom}
              disabled={!lobby.connected}
              data-testid="button-create-room"
            >
              <Globe className="w-4 h-4 mr-2" />
              Create New Room
            </Button>
          </Card>

          <Card className="p-4">
            <h3 className="font-bold mb-3">Join Room</h3>
            <div className="flex gap-2">
              <Input
                placeholder="Enter room code"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                maxLength={5}
                className="font-mono tracking-widest uppercase"
                data-testid="input-join-code"
              />
              <Button
                onClick={joinRoom}
                disabled={!lobby.connected || !joinCode.trim()}
                data-testid="button-join-room"
              >
                Join
              </Button>
            </div>
          </Card>
        </div>

        {lobby.error && (
          <p className="text-sm text-destructive mt-3 text-center" data-testid="text-lobby-error">{lobby.error}</p>
        )}
      </div>
    </div>
  );
}

function GameHUD({
  state,
  onAction,
  isOnline,
  localRole,
}: {
  state: GameState | null;
  onAction: (action: string, data?: any) => void;
  isOnline?: boolean;
  localRole?: "player" | "enemy";
}) {
  if (!state) return null;

  const myOwner = localRole || "player";
  const myFaction = myOwner === "player" ? state.playerFaction : state.enemyFaction;
  const myResources = myOwner === "player" ? state.playerResources : state.enemyResources;

  const selectedUnits = state.entities.filter(
    (e) => e.type === "unit" && state.selectedIds.has(e.id)
  ) as Unit[];
  const selectedBuildings = state.entities.filter(
    (e) => e.type === "building" && state.selectedIds.has(e.id)
  ) as Building[];

  const playerFactionDef = factions[myFaction];
  const selectedBuilding = selectedBuildings.length > 0 ? selectedBuildings[0] : null;
  const hasWorkers = selectedUnits.some((u) => u.isWorker && u.owner === myOwner);

  return (
    <div className="absolute bottom-0 left-0 right-0 pointer-events-none" data-testid="section-game-hud">
      <div className="flex items-end gap-2 p-2 pointer-events-auto">
        <Card className="p-3 flex items-center gap-4" data-testid="card-resources">
          {isOnline && (
            <Badge variant="outline" className="text-xs mr-1">
              <Wifi className="w-3 h-3 mr-1" />
              Online
            </Badge>
          )}
          <div className="flex items-center gap-1.5">
            <Pickaxe className="w-4 h-4 text-blue-400" />
            <span className="text-sm font-mono font-bold text-blue-400" data-testid="text-minerals">
              {Math.floor(myResources.minerals)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-full bg-purple-500/30 border border-purple-400 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
            </div>
            <span className="text-sm font-mono font-bold text-purple-400" data-testid="text-gellium">
              {Math.floor(myResources.gellium)}
            </span>
          </div>
        </Card>

        <Card className="p-3 flex-1" data-testid="card-selection-info">
          {selectedBuilding && selectedBuilding.owner === myOwner && selectedBuilding.built ? (
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {playerFactionDef.buildings[selectedBuilding.buildingType]?.name || selectedBuilding.buildingType}
                </span>
                {selectedBuilding.buildQueue.length > 0 && (
                  <Badge variant="secondary" className="text-xs">
                    Queue: {selectedBuilding.buildQueue.length}
                  </Badge>
                )}
              </div>
              <div className="flex gap-1 flex-wrap">
                {selectedBuilding.produces.map((unitType) => {
                  const unitDef = playerFactionDef.units[unitType];
                  if (!unitDef) return null;
                  const canAfford =
                    myResources.minerals >= unitDef.cost.minerals &&
                    myResources.gellium >= unitDef.cost.gellium;
                  return (
                    <Button
                      key={unitType}
                      size="sm"
                      variant={canAfford ? "default" : "secondary"}
                      onClick={() => onAction("buildUnit", { buildingId: selectedBuilding.id, unitType })}
                      disabled={!canAfford}
                      data-testid={`button-train-${unitType}`}
                    >
                      <span className="mr-1">{unitDef.name}</span>
                      <span className="text-xs opacity-70">
                        ({unitDef.cost.minerals}M {unitDef.cost.gellium > 0 ? `${unitDef.cost.gellium}G` : ""})
                      </span>
                    </Button>
                  );
                })}
              </div>
            </div>
          ) : selectedUnits.length > 0 ? (
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                {selectedUnits.length} unit{selectedUnits.length > 1 ? "s" : ""} selected
              </span>
              {hasWorkers && (
                <Button size="sm" variant="secondary" onClick={() => onAction("gather")} data-testid="button-gather">
                  <Pickaxe className="w-3 h-3 mr-1" />
                  Gather
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => onAction("attackMove")} data-testid="button-attack-move">
                <Crosshair className="w-3 h-3 mr-1" />
                Attack Move (A)
              </Button>
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">Select units or buildings</span>
          )}
        </Card>

        <Card className="p-3" data-testid="card-build-menu">
          <div className="flex items-center gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground mr-2">Build</span>
            {Object.entries(playerFactionDef.buildings).map(([key, bDef]) => {
              if (key === "base") return null;
              const canAfford =
                myResources.minerals >= bDef.cost.minerals &&
                myResources.gellium >= bDef.cost.gellium;
              return (
                <Button
                  key={key}
                  size="sm"
                  variant={state.buildMode === key ? "default" : canAfford ? "outline" : "secondary"}
                  onClick={() => onAction("enterBuildMode", key)}
                  disabled={!canAfford}
                  data-testid={`button-build-${key}`}
                >
                  {key === "barracks" ? <Swords className="w-3 h-3 mr-1" /> : <Factory className="w-3 h-3 mr-1" />}
                  <span className="text-xs">
                    {bDef.name} ({bDef.cost.minerals}M {bDef.cost.gellium > 0 ? `${bDef.cost.gellium}G` : ""})
                  </span>
                </Button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

function GameCanvas({
  playerFaction,
  enemyFaction,
  onBack,
  isOnline,
  localRole,
  ws,
}: {
  playerFaction: FactionId;
  enemyFaction: FactionId;
  onBack: () => void;
  isOnline?: boolean;
  localRole?: "player" | "enemy";
  ws?: WebSocket | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<Renderer3D | null>(null);
  const stateRef = useRef<GameState | null>(null);
  const [hudState, setHudState] = useState<GameState | null>(null);
  const mouseRef = useRef({ x: 0, y: 0, worldX: 0, worldY: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const dragRef = useRef<{ startX: number; startY: number; dragging: boolean }>({
    startX: 0,
    startY: 0,
    dragging: false,
  });
  const panRef = useRef<{ panningMouse: boolean; lastX: number; lastY: number }>({
    panningMouse: false,
    lastX: 0,
    lastY: 0,
  });
  const attackMoveRef = useRef(false);
  const [, navigate] = useLocation();
  const [disconnected, setDisconnected] = useState(false);
  const myOwner = localRole || "player";
  const myFaction = myOwner === "player" ? playerFaction : enemyFaction;

  const sendNetworkAction = useCallback(
    (action: NetworkAction) => {
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "gameAction", action }));
      }
    },
    [ws]
  );

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const state = createInitialState(playerFaction, enemyFaction);
    state.multiplayer = !!isOnline;
    state.localRole = localRole || "player";

    if (localRole === "enemy") {
      state.camera = { x: state.mapWidth - 300, y: 300, zoom: 1 };
    }

    resetAI();
    stateRef.current = state;
    setHudState({ ...state });

    const renderer3d = new Renderer3D(container);
    rendererRef.current = renderer3d;

    if (localRole === "enemy") {
      renderer3d.setCameraTarget(state.mapWidth - 200, 200);
    } else {
      renderer3d.setCameraTarget(200, state.mapHeight - 200);
    }

    let wsHandler: ((event: MessageEvent) => void) | null = null;
    if (isOnline && ws) {
      wsHandler = (event: MessageEvent) => {
        const msg = JSON.parse(event.data);
        if (msg.type === "remoteAction") {
          const remoteOwner = msg.senderRole as "player" | "enemy";
          const action = msg.action as NetworkAction;
          const currentState = stateRef.current;
          if (currentState) {
            dispatchRemote(currentState, action, remoteOwner);
          }
        } else if (msg.type === "playerLeft") {
          setDisconnected(true);
        }
      };
      ws.addEventListener("message", wsHandler);
    }

    let animId: number;
    let lastTime = performance.now();
    let hudUpdateTimer = 0;

    function resize() {
      if (!container) return;
      renderer3d.resize(container.clientWidth, container.clientHeight);
    }
    window.addEventListener("resize", resize);

    function loop(now: number) {
      const rawDt = now - lastTime;
      lastTime = now;
      const dt = Math.min(rawDt, 50);
      const state = stateRef.current;
      if (!state) return;

      const edgeSpeed = 4;
      const edgeSize = 30;
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;
      if (mx < edgeSize) renderer3d.panCamera(-edgeSpeed, 0);
      if (mx > container!.clientWidth - edgeSize) renderer3d.panCamera(edgeSpeed, 0);
      if (my < edgeSize) renderer3d.panCamera(0, edgeSpeed);
      if (my > container!.clientHeight - edgeSize) renderer3d.panCamera(0, -edgeSpeed);

      const keySpeed = 5;
      if (keysRef.current.has("ArrowLeft")) renderer3d.panCamera(-keySpeed, 0);
      if (keysRef.current.has("ArrowRight")) renderer3d.panCamera(keySpeed, 0);
      if (keysRef.current.has("ArrowUp")) renderer3d.panCamera(0, keySpeed);
      if (keysRef.current.has("ArrowDown")) renderer3d.panCamera(0, -keySpeed);

      const camTarget = renderer3d.getCameraTarget();
      state.camera.x = camTarget.x;
      state.camera.y = camTarget.z;

      const worldPos = renderer3d.screenToWorld(mouseRef.current.x, mouseRef.current.y);
      if (worldPos) {
        mouseRef.current.worldX = worldPos.x;
        mouseRef.current.worldY = worldPos.y;
      }

      if (state.buildMode) {
        state.buildPreviewX = mouseRef.current.worldX;
        state.buildPreviewY = mouseRef.current.worldY;
        let blocked = false;
        const bDef = factions[myFaction].buildings[state.buildMode];
        if (bDef) {
          for (const e of state.entities) {
            if (e.type === "resource") continue;
            const dx = e.x - mouseRef.current.worldX;
            const dy = e.y - mouseRef.current.worldY;
            if (Math.sqrt(dx * dx + dy * dy) < e.size + bDef.size) {
              blocked = true;
              break;
            }
          }
        }
        state.buildValid = !blocked;
      }

      update(state, dt);

      renderer3d.render(state, mouseRef.current.worldX, mouseRef.current.worldY);

      hudUpdateTimer += dt;
      if (hudUpdateTimer > 200) {
        hudUpdateTimer = 0;
        setHudState({
          ...state,
          selectedIds: new Set(state.selectedIds),
          entities: [...state.entities],
        });
      }

      animId = requestAnimationFrame(loop);
    }
    animId = requestAnimationFrame(loop);

    const canvas = renderer3d.getCanvas();

    function handleMouseDown(e: MouseEvent) {
      const state = stateRef.current;
      if (!state) return;

      if (state.gameOver) {
        onBack();
        return;
      }

      if (e.button === 1) {
        panRef.current = { panningMouse: true, lastX: e.clientX, lastY: e.clientY };
        e.preventDefault();
        return;
      }

      if (e.button === 2) {
        e.preventDefault();

        if (state.buildMode) {
          dispatch(state, { type: "CANCEL_BUILD_MODE" });
          return;
        }

        const world = renderer3d.screenToWorld(e.clientX, e.clientY);
        if (!world) return;

        if (attackMoveRef.current) {
          const selectedIds = Array.from(state.selectedIds).filter((id) => {
            const ent = state.entities.find((e) => e.id === id);
            return ent && ent.type === "unit" && (ent as Unit).owner === myOwner;
          });
          dispatch(state, { type: "ATTACK_MOVE", x: world.x, y: world.y });
          if (isOnline) {
            sendNetworkAction({ type: "ATTACK_MOVE", x: world.x, y: world.y, unitIds: selectedIds });
          }
          attackMoveRef.current = false;
          return;
        }

        const clickedEnemy = state.entities.find((ent) => {
          if (ent.type === "resource") return false;
          const u = ent as Unit | Building;
          if (u.owner === myOwner) return false;
          if (u.owner === "neutral") return false;
          const dx = u.x - world.x;
          const dy = u.y - world.y;
          return Math.sqrt(dx * dx + dy * dy) < u.size + 10;
        });

        if (clickedEnemy) {
          const selectedIds: number[] = [];
          for (const id of Array.from(state.selectedIds)) {
            const ent = state.entities.find((e) => e.id === id);
            if (!ent || ent.type !== "unit") continue;
            const unit = ent as Unit;
            if (unit.owner !== myOwner) continue;
            unit.targetEntity = clickedEnemy.id;
            unit.state = "attacking";
            selectedIds.push(id);
          }
          if (isOnline && selectedIds.length > 0) {
            sendNetworkAction({ type: "ATTACK_TARGET", targetId: clickedEnemy.id, unitIds: selectedIds });
          }
        } else {
          const clickedResource = state.entities.find((ent) => {
            if (ent.type !== "resource") return false;
            const dx = ent.x - world.x;
            const dy = ent.y - world.y;
            return Math.sqrt(dx * dx + dy * dy) < ent.size + 10;
          });

          if (clickedResource) {
            const workerIds: number[] = [];
            for (const id of Array.from(state.selectedIds)) {
              const ent = state.entities.find((e) => e.id === id);
              if (!ent || ent.type !== "unit") continue;
              const unit = ent as Unit;
              if (unit.owner !== myOwner || !unit.isWorker) continue;
              unit.gatherTarget = clickedResource.id;
              unit.state = "gathering";
              workerIds.push(id);
            }
            if (isOnline && workerIds.length > 0) {
              sendNetworkAction({ type: "GATHER", unitIds: workerIds, resourceId: clickedResource.id });
            }
          } else {
            const selectedIds = Array.from(state.selectedIds).filter((id) => {
              const ent = state.entities.find((e) => e.id === id);
              return ent && ent.type === "unit" && (ent as Unit).owner === myOwner;
            });
            dispatch(state, { type: "MOVE", x: world.x, y: world.y });
            if (isOnline && selectedIds.length > 0) {
              sendNetworkAction({ type: "MOVE", x: world.x, y: world.y, unitIds: selectedIds });
            }
          }
        }
        return;
      }

      if (e.button === 0) {
        const world = renderer3d.screenToWorld(e.clientX, e.clientY);
        if (!world) return;

        if (state.buildMode) {
          if (state.buildValid) {
            const buildingType = state.buildMode;
            dispatch(state, { type: "PLACE_BUILDING", buildingType, x: world.x, y: world.y });
            if (isOnline) {
              sendNetworkAction({ type: "PLACE_BUILDING", buildingType, x: world.x, y: world.y });
            }
          }
          return;
        }

        dragRef.current = { startX: world.x, startY: world.y, dragging: true };
      }
    }

    function handleMouseMove(e: MouseEvent) {
      mouseRef.current.x = e.clientX;
      mouseRef.current.y = e.clientY;

      if (panRef.current.panningMouse) {
        const dx = (e.clientX - panRef.current.lastX) * 0.5;
        const dy = (e.clientY - panRef.current.lastY) * 0.5;
        renderer3d.panCamera(-dx, dy);
        panRef.current.lastX = e.clientX;
        panRef.current.lastY = e.clientY;
        return;
      }

      const state = stateRef.current;
      if (!state) return;
      const world = renderer3d.screenToWorld(e.clientX, e.clientY);
      if (!world) return;

      if (dragRef.current.dragging) {
        state.selectionBox = {
          startX: dragRef.current.startX,
          startY: dragRef.current.startY,
          endX: world.x,
          endY: world.y,
        };
      }
    }

    function handleMouseUp(e: MouseEvent) {
      if (e.button === 1) {
        panRef.current.panningMouse = false;
        return;
      }

      const state = stateRef.current;
      if (!state) return;

      if (e.button === 0 && dragRef.current.dragging) {
        const world = renderer3d.screenToWorld(e.clientX, e.clientY);
        if (!world) {
          dragRef.current.dragging = false;
          state.selectionBox = null;
          return;
        }

        const dx = Math.abs(world.x - dragRef.current.startX);
        const dy = Math.abs(world.y - dragRef.current.startY);

        if (dx < 5 && dy < 5) {
          const clicked = state.entities.find((ent) => {
            if (ent.type === "resource") return false;
            const d = Math.sqrt((ent.x - world.x) ** 2 + (ent.y - world.y) ** 2);
            return d < ent.size + 5;
          });
          if (clicked) {
            dispatch(state, { type: "SELECT", ids: [clicked.id] });
          } else {
            dispatch(state, { type: "SELECT", ids: [] });
          }
        } else {
          const box = state.selectionBox;
          if (box) {
            const minX = Math.min(box.startX, box.endX);
            const maxX = Math.max(box.startX, box.endX);
            const minY = Math.min(box.startY, box.endY);
            const maxY = Math.max(box.startY, box.endY);
            const ids = state.entities
              .filter((ent) => {
                if (ent.type !== "unit") return false;
                const u = ent as Unit;
                if (u.owner !== myOwner) return false;
                return u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY;
              })
              .map((e) => e.id);
            dispatch(state, { type: "SELECT", ids });
          }
        }

        state.selectionBox = null;
        dragRef.current.dragging = false;
      }
    }

    function handleWheel(e: WheelEvent) {
      e.preventDefault();
      renderer3d.zoomCamera(e.deltaY);
    }

    function handleKeyDown(e: KeyboardEvent) {
      keysRef.current.add(e.key);

      const state = stateRef.current;
      if (!state) return;

      if (e.key === "Escape") {
        if (state.buildMode) {
          dispatch(state, { type: "CANCEL_BUILD_MODE" });
        } else {
          dispatch(state, { type: "SELECT", ids: [] });
        }
        attackMoveRef.current = false;
      }

      if (e.key === "a" || e.key === "A") {
        if (e.ctrlKey) return;
        attackMoveRef.current = true;
      }

      if (e.key === "g" || e.key === "G") {
        const workers = state.entities.filter(
          (e) => e.type === "unit" && (e as Unit).isWorker && state.selectedIds.has(e.id) && (e as Unit).owner === myOwner
        ) as Unit[];
        sendWorkersToGather(state);
        if (isOnline && workers.length > 0) {
          for (const w of workers) {
            if (w.gatherTarget) {
              sendNetworkAction({ type: "GATHER", unitIds: [w.id], resourceId: w.gatherTarget });
            }
          }
        }
      }

      if (e.key === "q" || e.key === "Q") {
        renderer3d.rotateCamera(-0.05);
      }
      if (e.key === "e" || e.key === "E") {
        renderer3d.rotateCamera(0.05);
      }
    }

    function handleKeyUp(e: KeyboardEvent) {
      keysRef.current.delete(e.key);
    }

    function handleContextMenu(e: MouseEvent) {
      e.preventDefault();
    }

    canvas.addEventListener("mousedown", handleMouseDown);
    canvas.addEventListener("mousemove", handleMouseMove);
    canvas.addEventListener("mouseup", handleMouseUp);
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    canvas.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("mousedown", handleMouseDown);
      canvas.removeEventListener("mousemove", handleMouseMove);
      canvas.removeEventListener("mouseup", handleMouseUp);
      canvas.removeEventListener("wheel", handleWheel);
      canvas.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      if (wsHandler && ws) {
        ws.removeEventListener("message", wsHandler);
      }
      renderer3d.dispose();
    };
  }, [playerFaction, enemyFaction, onBack, isOnline, localRole, ws, myOwner, myFaction, sendNetworkAction]);

  const handleHudAction = useCallback((action: string, data?: any) => {
    const state = stateRef.current;
    if (!state) return;

    switch (action) {
      case "buildUnit":
        dispatch(state, { type: "BUILD_UNIT", buildingId: data.buildingId, unitType: data.unitType });
        if (isOnline) {
          sendNetworkAction({ type: "BUILD_UNIT", buildingId: data.buildingId, unitType: data.unitType });
        }
        break;
      case "enterBuildMode":
        dispatch(state, { type: "ENTER_BUILD_MODE", buildingType: data });
        break;
      case "gather": {
        const workers = state.entities.filter(
          (e) => e.type === "unit" && (e as Unit).isWorker && state.selectedIds.has(e.id) && (e as Unit).owner === myOwner
        ) as Unit[];
        sendWorkersToGather(state);
        if (isOnline && workers.length > 0) {
          for (const w of workers) {
            if (w.gatherTarget) {
              sendNetworkAction({ type: "GATHER", unitIds: [w.id], resourceId: w.gatherTarget });
            }
          }
        }
        break;
      }
      case "attackMove":
        attackMoveRef.current = true;
        break;
    }
  }, [isOnline, myOwner, sendNetworkAction]);

  return (
    <div className="relative w-screen h-screen overflow-hidden" data-testid="section-game-canvas">
      <div ref={containerRef} className="w-full h-full" />

      <div className="absolute top-2 left-2 flex items-center gap-2 z-10">
        <Button variant="ghost" size="sm" onClick={onBack} data-testid="button-back-from-game">
          <ArrowLeft className="w-4 h-4 mr-1" />
          Exit
        </Button>
        {hudState?.buildMode && (
          <Badge variant="secondary" className="text-xs">
            Build Mode: {hudState.buildMode} (RMB/Esc to cancel)
          </Badge>
        )}
        {attackMoveRef.current && (
          <Badge variant="destructive" className="text-xs">
            Attack Move (RMB to target)
          </Badge>
        )}
      </div>

      {disconnected && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
          <Card className="p-6 text-center">
            <WifiOff className="w-10 h-10 mx-auto mb-3 text-destructive" />
            <h3 className="text-lg font-bold mb-2">Opponent Disconnected</h3>
            <p className="text-sm text-muted-foreground mb-4">Your opponent has left the game</p>
            <Button onClick={onBack} data-testid="button-exit-disconnect">Exit</Button>
          </Card>
        </div>
      )}

      {hudState?.gameOver && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20">
          <Card className="p-8 text-center min-w-[300px]">
            <h2 className="text-3xl font-bold mb-2">
              {hudState.winner === myOwner ? "VICTORY" : "DEFEAT"}
            </h2>
            <p className="text-muted-foreground mb-4">
              {hudState.winner === myOwner
                ? "You destroyed the enemy base!"
                : "Your base was destroyed!"}
            </p>
            <Button onClick={onBack} data-testid="button-game-over-exit">
              Return to Menu
            </Button>
          </Card>
        </div>
      )}

      <GameHUD state={hudState} onAction={handleHudAction} isOnline={isOnline} localRole={localRole} />
    </div>
  );
}

export default function GamePage() {
  const [mode, setMode] = useState<GameMode>("select");
  const [factions_, setFactions] = useState<{ player: FactionId; enemy: FactionId } | null>(null);
  const [onlineConfig, setOnlineConfig] = useState<{
    role: "player" | "enemy";
    playerFaction: FactionId;
    enemyFaction: FactionId;
    ws: WebSocket;
  } | null>(null);

  const handleModeSelect = (selected: "singleplayer" | "lobby") => {
    setMode(selected === "singleplayer" ? "singleplayer" : "lobby");
  };

  const handleFactionSelect = (player: FactionId, enemy: FactionId) => {
    setFactions({ player, enemy });
  };

  const handleOnlineStart = useCallback(
    (role: "player" | "enemy", playerFaction: FactionId, enemyFaction: FactionId, ws: WebSocket) => {
      setOnlineConfig({ role, playerFaction, enemyFaction, ws });
      setMode("online");
    },
    []
  );

  const handleBack = useCallback(() => {
    if (onlineConfig?.ws) {
      try {
        if (onlineConfig.ws.readyState === WebSocket.OPEN) {
          onlineConfig.ws.send(JSON.stringify({ type: "leaveRoom" }));
        }
        onlineConfig.ws.close();
      } catch {}
    }
    setMode("select");
    setFactions(null);
    setOnlineConfig(null);
  }, [onlineConfig]);

  if (mode === "select") {
    return <ModeSelect onMode={handleModeSelect} />;
  }

  if (mode === "singleplayer") {
    if (!factions_) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6" data-testid="section-faction-select">
          <div className="max-w-2xl w-full">
            <div className="mb-8">
              <Button variant="ghost" size="sm" onClick={handleBack} data-testid="button-back-to-mode">
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back
              </Button>
            </div>
            <div className="text-center mb-10">
              <h1 className="text-4xl md:text-5xl font-bold mb-2">
                <span className="text-foreground">STAR</span>
                <span className="text-primary">LEGION</span>
              </h1>
            </div>
            <FactionSelect onSelect={handleFactionSelect} />
          </div>
        </div>
      );
    }

    return (
      <GameCanvas
        playerFaction={factions_.player}
        enemyFaction={factions_.enemy}
        onBack={handleBack}
      />
    );
  }

  if (mode === "lobby") {
    return <OnlineLobby onGameStart={handleOnlineStart} onBack={() => setMode("select")} />;
  }

  if (mode === "online" && onlineConfig) {
    return (
      <GameCanvas
        playerFaction={onlineConfig.playerFaction}
        enemyFaction={onlineConfig.enemyFaction}
        onBack={handleBack}
        isOnline
        localRole={onlineConfig.role}
        ws={onlineConfig.ws}
      />
    );
  }

  return null;
}
