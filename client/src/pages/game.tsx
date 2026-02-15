import { useState, useRef, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  ArrowLeft,
  Pickaxe,
  Swords,
  Factory,
  Home,
  Crosshair,
  Hammer,
  AlertTriangle,
} from "lucide-react";
import type { FactionId, Building, Unit, GameState } from "@/game/types";
import { factions } from "@/game/factions";
import { createInitialState, update, dispatch, resetAI, sendWorkersToGather } from "@/game/engine";
import { render } from "@/game/renderer";

function FactionSelect({ onSelect }: { onSelect: (player: FactionId, enemy: FactionId) => void }) {
  const [playerFaction, setPlayerFaction] = useState<FactionId>("federation");
  const [, navigate] = useLocation();

  const factionList: { id: FactionId; name: string; color: string; desc: string }[] = [
    { id: "federation", name: "Solar Federation", color: "#3b82f6", desc: "Heavy armor, strong tanks, fast builders" },
    { id: "chaos", name: "Chaos Corporation", color: "#ef4444", desc: "Fast units, stealth ops, bio-beasts" },
    { id: "cult", name: "Cult of Architects", color: "#a855f7", desc: "Psionic powers, plasma golems, warp tech" },
  ];

  const enemyOptions = factionList.filter((f) => f.id !== playerFaction);

  return (
    <div className="min-h-screen flex items-center justify-center p-6" data-testid="section-faction-select">
      <div className="max-w-2xl w-full">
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
    </div>
  );
}

function GameHUD({
  state,
  onAction,
}: {
  state: GameState | null;
  onAction: (action: string, data?: any) => void;
}) {
  if (!state) return null;

  const selectedUnits = state.entities.filter(
    (e) => e.type === "unit" && state.selectedIds.has(e.id)
  ) as Unit[];
  const selectedBuildings = state.entities.filter(
    (e) => e.type === "building" && state.selectedIds.has(e.id)
  ) as Building[];

  const playerFactionDef = factions[state.playerFaction];
  const selectedBuilding = selectedBuildings.length > 0 ? selectedBuildings[0] : null;
  const hasWorkers = selectedUnits.some((u) => u.isWorker && u.owner === "player");

  return (
    <div className="absolute bottom-0 left-0 right-0 pointer-events-none" data-testid="section-game-hud">
      <div className="flex items-end gap-2 p-2 pointer-events-auto">
        <Card className="p-3 flex items-center gap-4" data-testid="card-resources">
          <div className="flex items-center gap-1.5">
            <Pickaxe className="w-4 h-4 text-blue-400" />
            <span className="text-sm font-mono font-bold text-blue-400" data-testid="text-minerals">
              {Math.floor(state.playerResources.minerals)}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-4 rounded-full bg-purple-500/30 border border-purple-400 flex items-center justify-center">
              <div className="w-1.5 h-1.5 rounded-full bg-purple-400" />
            </div>
            <span className="text-sm font-mono font-bold text-purple-400" data-testid="text-gellium">
              {Math.floor(state.playerResources.gellium)}
            </span>
          </div>
        </Card>

        <Card className="p-3 flex-1" data-testid="card-selection-info">
          {selectedBuilding && selectedBuilding.owner === "player" && selectedBuilding.built ? (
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
                    state.playerResources.minerals >= unitDef.cost.minerals &&
                    state.playerResources.gellium >= unitDef.cost.gellium;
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
                state.playerResources.minerals >= bDef.cost.minerals &&
                state.playerResources.gellium >= bDef.cost.gellium;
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
}: {
  playerFaction: FactionId;
  enemyFaction: FactionId;
  onBack: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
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

  const screenToWorld = useCallback((sx: number, sy: number, camera: { x: number; y: number; zoom: number }) => {
    return {
      x: sx / camera.zoom + camera.x,
      y: sy / camera.zoom + camera.y,
    };
  }, []);

  useEffect(() => {
    const state = createInitialState(playerFaction, enemyFaction);
    resetAI();
    stateRef.current = state;
    setHudState({ ...state });

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let lastTime = performance.now();
    let hudUpdateTimer = 0;

    function resize() {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener("resize", resize);

    function loop(now: number) {
      const rawDt = now - lastTime;
      lastTime = now;
      const dt = Math.min(rawDt, 50);
      const state = stateRef.current;
      if (!state || !ctx || !canvas) return;

      const edgeSpeed = 5;
      const edgeSize = 30;
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;
      if (mx < edgeSize) state.camera.x -= edgeSpeed;
      if (mx > canvas.width - edgeSize) state.camera.x += edgeSpeed;
      if (my < edgeSize) state.camera.y -= edgeSpeed;
      if (my > canvas.height - edgeSize) state.camera.y += edgeSpeed;

      const keySpeed = 6;
      if (keysRef.current.has("ArrowLeft") || keysRef.current.has("a")) state.camera.x -= keySpeed;
      if (keysRef.current.has("ArrowRight") || keysRef.current.has("d")) state.camera.x += keySpeed;
      if (keysRef.current.has("ArrowUp") || keysRef.current.has("w")) state.camera.y -= keySpeed;
      if (keysRef.current.has("ArrowDown") || keysRef.current.has("s")) state.camera.y += keySpeed;

      const viewW = canvas.width / state.camera.zoom;
      const viewH = canvas.height / state.camera.zoom;
      state.camera.x = Math.max(0, Math.min(state.mapWidth - viewW, state.camera.x));
      state.camera.y = Math.max(0, Math.min(state.mapHeight - viewH, state.camera.y));

      const world = screenToWorld(mouseRef.current.x, mouseRef.current.y, state.camera);
      mouseRef.current.worldX = world.x;
      mouseRef.current.worldY = world.y;

      if (state.buildMode) {
        state.buildPreviewX = world.x;
        state.buildPreviewY = world.y;
        let blocked = false;
        const bDef = factions[state.playerFaction].buildings[state.buildMode];
        if (bDef) {
          for (const e of state.entities) {
            if (e.type === "resource") continue;
            const dx = e.x - world.x;
            const dy = e.y - world.y;
            if (Math.sqrt(dx * dx + dy * dy) < e.size + bDef.size) {
              blocked = true;
              break;
            }
          }
        }
        state.buildValid = !blocked;
      }

      update(state, dt);

      render(ctx, state, canvas.width, canvas.height, mouseRef.current.worldX, mouseRef.current.worldY);

      if (state.gameOver) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = state.winner === "player" ? "#22c55e" : "#ef4444";
        ctx.font = "bold 64px Oxanium, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          state.winner === "player" ? "VICTORY" : "DEFEAT",
          canvas.width / 2,
          canvas.height / 2 - 20
        );
        ctx.fillStyle = "#94a3b8";
        ctx.font = "20px Oxanium, sans-serif";
        ctx.fillText("Click anywhere to continue", canvas.width / 2, canvas.height / 2 + 30);
      }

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

        const world = screenToWorld(e.clientX, e.clientY, state.camera);

        if (attackMoveRef.current) {
          dispatch(state, { type: "ATTACK_MOVE", x: world.x, y: world.y });
          attackMoveRef.current = false;
          return;
        }

        const clickedEnemy = state.entities.find((ent) => {
          if (ent.type === "resource") return false;
          const u = ent as Unit | Building;
          if (u.owner === "player") return false;
          if (u.owner === "neutral") return false;
          const dx = u.x - world.x;
          const dy = u.y - world.y;
          return Math.sqrt(dx * dx + dy * dy) < u.size + 10;
        });

        if (clickedEnemy) {
          for (const id of Array.from(state.selectedIds)) {
            const ent = state.entities.find((e) => e.id === id);
            if (!ent || ent.type !== "unit") continue;
            const unit = ent as Unit;
            if (unit.owner !== "player") continue;
            unit.targetEntity = clickedEnemy.id;
            unit.state = "attacking";
          }
        } else {
          const clickedResource = state.entities.find((ent) => {
            if (ent.type !== "resource") return false;
            const dx = ent.x - world.x;
            const dy = ent.y - world.y;
            return Math.sqrt(dx * dx + dy * dy) < ent.size + 10;
          });

          if (clickedResource) {
            for (const id of Array.from(state.selectedIds)) {
              const ent = state.entities.find((e) => e.id === id);
              if (!ent || ent.type !== "unit") continue;
              const unit = ent as Unit;
              if (unit.owner !== "player" || !unit.isWorker) continue;
              unit.gatherTarget = clickedResource.id;
              unit.state = "gathering";
            }
          } else {
            dispatch(state, { type: "MOVE", x: world.x, y: world.y });
          }
        }
        return;
      }

      if (e.button === 0) {
        const world = screenToWorld(e.clientX, e.clientY, state.camera);

        if (state.buildMode) {
          if (state.buildValid) {
            dispatch(state, { type: "PLACE_BUILDING", buildingType: state.buildMode, x: world.x, y: world.y });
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
        const state = stateRef.current;
        if (state) {
          state.camera.x -= (e.clientX - panRef.current.lastX) / state.camera.zoom;
          state.camera.y -= (e.clientY - panRef.current.lastY) / state.camera.zoom;
          panRef.current.lastX = e.clientX;
          panRef.current.lastY = e.clientY;
        }
        return;
      }

      const state = stateRef.current;
      if (!state) return;
      const world = screenToWorld(e.clientX, e.clientY, state.camera);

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
        const world = screenToWorld(e.clientX, e.clientY, state.camera);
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
                if (u.owner !== "player") return false;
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
      const state = stateRef.current;
      if (!state) return;
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      state.camera.zoom = Math.max(0.4, Math.min(2, state.camera.zoom * delta));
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
        sendWorkersToGather(state);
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
    canvas.addEventListener("wheel", handleWheel);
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
    };
  }, [playerFaction, enemyFaction, screenToWorld, onBack]);

  const handleHudAction = useCallback((action: string, data?: any) => {
    const state = stateRef.current;
    if (!state) return;

    switch (action) {
      case "buildUnit":
        dispatch(state, { type: "BUILD_UNIT", buildingId: data.buildingId, unitType: data.unitType });
        break;
      case "enterBuildMode":
        dispatch(state, { type: "ENTER_BUILD_MODE", buildingType: data });
        break;
      case "gather":
        sendWorkersToGather(state);
        break;
      case "attackMove":
        attackMoveRef.current = true;
        break;
    }
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden" data-testid="section-game-canvas">
      <canvas ref={canvasRef} className="absolute inset-0 block cursor-crosshair" data-testid="canvas-game" />

      <div className="absolute top-2 left-2 z-10">
        <Button variant="ghost" size="sm" onClick={onBack} data-testid="button-back-select">
          <ArrowLeft className="w-4 h-4 mr-1" />
          Menu
        </Button>
      </div>

      <div className="absolute top-2 right-2 z-10">
        <Card className="p-2">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span>LMB: Select</span>
            <span>RMB: Move/Attack</span>
            <span>A: Attack Move</span>
            <span>G: Gather</span>
            <span>Scroll: Zoom</span>
          </div>
        </Card>
      </div>

      <GameHUD state={hudState} onAction={handleHudAction} />
    </div>
  );
}

export default function GamePage() {
  const [gameStarted, setGameStarted] = useState(false);
  const [playerFaction, setPlayerFaction] = useState<FactionId>("federation");
  const [enemyFaction, setEnemyFaction] = useState<FactionId>("chaos");

  if (!gameStarted) {
    return (
      <FactionSelect
        onSelect={(p, e) => {
          setPlayerFaction(p);
          setEnemyFaction(e);
          setGameStarted(true);
        }}
      />
    );
  }

  return (
    <GameCanvas
      playerFaction={playerFaction}
      enemyFaction={enemyFaction}
      onBack={() => setGameStarted(false)}
    />
  );
}
