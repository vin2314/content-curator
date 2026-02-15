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
  Crosshair,
} from "lucide-react";
import type { FactionId, Building, Unit, GameState } from "@/game/types";
import { factions } from "@/game/factions";
import { createInitialState, update, dispatch, resetAI, sendWorkersToGather } from "@/game/engine";
import { Renderer3D } from "@/game/renderer3d";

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

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const state = createInitialState(playerFaction, enemyFaction);
    resetAI();
    stateRef.current = state;
    setHudState({ ...state });

    const renderer3d = new Renderer3D(container);
    rendererRef.current = renderer3d;

    renderer3d.setCameraTarget(200, state.mapHeight - 200);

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
        const bDef = factions[state.playerFaction].buildings[state.buildMode];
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
        const world = renderer3d.screenToWorld(e.clientX, e.clientY);
        if (!world) return;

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
        sendWorkersToGather(state);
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
      renderer3d.dispose();
    };
  }, [playerFaction, enemyFaction, onBack]);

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
            Attack Move (click target)
          </Badge>
        )}
      </div>

      <div className="absolute top-2 right-2 z-10">
        <Card className="p-2">
          <p className="text-xs text-muted-foreground leading-tight">
            LMB: Select | RMB: Move/Attack | Wheel: Zoom<br />
            Middle: Pan | Q/E: Rotate | A: Attack-Move | G: Gather
          </p>
        </Card>
      </div>

      <GameHUD state={hudState} onAction={handleHudAction} />

      {hudState?.gameOver && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center z-30 cursor-pointer"
          style={{ backgroundColor: "rgba(0,0,0,0.6)" }}
          onClick={onBack}
          data-testid="overlay-game-over"
        >
          <h1
            className="text-6xl font-bold mb-4"
            style={{ color: hudState.winner === "player" ? "#22c55e" : "#ef4444" }}
          >
            {hudState.winner === "player" ? "VICTORY" : "DEFEAT"}
          </h1>
          <p className="text-lg text-muted-foreground">Click anywhere to continue</p>
        </div>
      )}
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
        onSelect={(player, enemy) => {
          setPlayerFaction(player);
          setEnemyFaction(enemy);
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
