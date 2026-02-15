import type { GameState, Unit, Building, ResourceNode, FactionId, GameAction, NetworkAction } from "./types";
import { factions } from "./factions";
import { createPathGrid, PathGrid } from "./pathfinding";

let nextEntityId = 1;
let pathGrid: PathGrid | null = null;
let pathGridUpdateTimer = 0;

export function createInitialState(playerFaction: FactionId, enemyFaction: FactionId): GameState {
  nextEntityId = 1;
  pathGrid = null;
  pathGridUpdateTimer = 0;
  const mapWidth = 2400;
  const mapHeight = 1600;

  const state: GameState = {
    entities: [],
    nextId: 1,
    playerResources: { minerals: 300, gellium: 100 },
    enemyResources: { minerals: 300, gellium: 100 },
    playerFaction,
    enemyFaction,
    camera: { x: 100, y: mapHeight - 300, zoom: 1 },
    mapWidth,
    mapHeight,
    time: 0,
    gameOver: false,
    winner: null,
    selectedIds: new Set(),
    selectionBox: null,
    buildMode: null,
    buildValid: false,
    buildPreviewX: 0,
    buildPreviewY: 0,
    multiplayer: false,
    localRole: "player",
  };

  const playerBase = spawnBuilding(state, "base", playerFaction, "player", 200, mapHeight - 200);
  spawnUnit(state, "worker", playerFaction, "player", 160, mapHeight - 140);
  spawnUnit(state, "worker", playerFaction, "player", 200, mapHeight - 130);
  spawnUnit(state, "worker", playerFaction, "player", 240, mapHeight - 140);
  spawnUnit(state, "soldier", playerFaction, "player", 270, mapHeight - 200);
  spawnUnit(state, "soldier", playerFaction, "player", 290, mapHeight - 220);

  const enemyBase = spawnBuilding(state, "base", enemyFaction, "enemy", mapWidth - 200, 200);
  spawnUnit(state, "worker", enemyFaction, "enemy", mapWidth - 160, 260);
  spawnUnit(state, "worker", enemyFaction, "enemy", mapWidth - 200, 270);
  spawnUnit(state, "worker", enemyFaction, "enemy", mapWidth - 240, 260);
  spawnUnit(state, "soldier", enemyFaction, "enemy", mapWidth - 270, 200);
  spawnUnit(state, "soldier", enemyFaction, "enemy", mapWidth - 290, 180);

  const resourceClusters = [
    { x: 400, y: mapHeight - 350, type: "minerals" as const },
    { x: 350, y: mapHeight - 450, type: "gellium" as const },
    { x: mapWidth - 400, y: 350, type: "minerals" as const },
    { x: mapWidth - 350, y: 450, type: "gellium" as const },
    { x: mapWidth / 2 - 100, y: mapHeight / 2, type: "minerals" as const },
    { x: mapWidth / 2 + 100, y: mapHeight / 2 - 50, type: "minerals" as const },
    { x: mapWidth / 2, y: mapHeight / 2 + 100, type: "gellium" as const },
    { x: 800, y: mapHeight - 600, type: "minerals" as const },
    { x: mapWidth - 800, y: 600, type: "gellium" as const },
  ];

  for (const cluster of resourceClusters) {
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      const r = 25;
      spawnResource(state, cluster.type, cluster.x + Math.cos(angle) * r, cluster.y + Math.sin(angle) * r);
    }
  }

  return state;
}

function getId(state: GameState): number {
  return state.nextId++;
}

export function spawnUnit(state: GameState, unitType: string, faction: FactionId, owner: "player" | "enemy", x: number, y: number): Unit {
  const def = factions[faction].units[unitType];
  const unit: Unit = {
    id: getId(state),
    type: "unit",
    owner,
    faction,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    armor: def.armor,
    size: def.size,
    unitType,
    speed: def.speed,
    damage: def.damage,
    attackRange: def.attackRange,
    attackCooldown: def.attackCooldown,
    currentCooldown: 0,
    state: "idle",
    isWorker: def.isWorker || false,
    gatherRate: def.gatherRate || 0,
    carriedMinerals: 0,
    carriedGellium: 0,
    color: def.color,
  };
  state.entities.push(unit);
  return unit;
}

export function spawnBuilding(state: GameState, buildingType: string, faction: FactionId, owner: "player" | "enemy", x: number, y: number): Building {
  const def = factions[faction].buildings[buildingType];
  const building: Building = {
    id: getId(state),
    type: "building",
    owner,
    faction,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    armor: def.armor,
    size: def.size,
    buildingType,
    produces: def.produces,
    buildQueue: [],
    rallyX: x + 50,
    rallyY: y + 50,
    built: buildingType === "base",
    buildProgress: buildingType === "base" ? 1 : 0,
    buildTimeTotal: def.buildTime,
    color: def.color,
  };
  state.entities.push(building);
  return building;
}

function spawnResource(state: GameState, resourceType: "minerals" | "gellium", x: number, y: number): ResourceNode {
  const node: ResourceNode = {
    id: getId(state),
    type: "resource",
    owner: "neutral",
    faction: "federation",
    x,
    y,
    hp: 999,
    maxHp: 999,
    armor: 0,
    size: 14,
    resourceType,
    amount: resourceType === "minerals" ? 1500 : 800,
    maxAmount: resourceType === "minerals" ? 1500 : 800,
  };
  state.entities.push(node);
  return node;
}

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function moveToward(unit: Unit, tx: number, ty: number, dt: number): boolean {
  if (unit.path && unit.path.length > 0 && unit.pathIndex !== undefined) {
    while (unit.pathIndex < unit.path.length) {
      const wp = unit.path[unit.pathIndex];
      const wd = dist(unit, wp);
      if (wd < 8) {
        unit.pathIndex++;
        continue;
      }
      const step = unit.speed * dt * 0.06;
      const ratio = Math.min(step / wd, 1);
      unit.x += (wp.x - unit.x) * ratio;
      unit.y += (wp.y - unit.y) * ratio;
      return false;
    }
    unit.path = undefined;
    unit.pathIndex = undefined;
    return true;
  }

  const d = dist(unit, { x: tx, y: ty });
  if (d < 3) return true;
  const step = unit.speed * dt * 0.06;
  const ratio = Math.min(step / d, 1);
  unit.x += (tx - unit.x) * ratio;
  unit.y += (ty - unit.y) * ratio;
  return false;
}

function assignPath(unit: Unit, tx: number, ty: number) {
  if (!pathGrid) return;
  const waypoints = pathGrid.findPath(unit.x, unit.y, tx, ty, unit.size);
  if (waypoints.length > 1) {
    unit.path = waypoints;
    unit.pathIndex = 0;
  } else {
    unit.path = undefined;
    unit.pathIndex = undefined;
  }
}

function resolveCollisions(state: GameState) {
  const units = state.entities.filter((e) => e.type === "unit" && e.hp > 0) as Unit[];
  const buildings = state.entities.filter((e) => e.type === "building" && e.hp > 0) as Building[];
  const resources = state.entities.filter((e) => e.type === "resource") as ResourceNode[];

  const pushStrength = 0.4;

  for (let i = 0; i < units.length; i++) {
    const a = units[i];

    for (let j = i + 1; j < units.length; j++) {
      const b = units[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const minDist = a.size + b.size;
      if (d < minDist && d > 0.01) {
        const overlap = (minDist - d) * pushStrength;
        const nx = dx / d;
        const ny = dy / d;
        const aMoving = a.state === "moving" || a.state === "idle";
        const bMoving = b.state === "moving" || b.state === "idle";
        if (aMoving && bMoving) {
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        } else if (aMoving) {
          a.x -= nx * overlap * 2;
          a.y -= ny * overlap * 2;
        } else if (bMoving) {
          b.x += nx * overlap * 2;
          b.y += ny * overlap * 2;
        } else {
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;
        }
      } else if (d <= 0.01) {
        a.x -= 1;
        b.x += 1;
      }
    }

    for (const bldg of buildings) {
      if (a.state === "returning" || a.state === "gathering") {
        const target = a.state === "returning"
          ? state.entities.find((e) => e.id === a.gatherTarget || (e.type === "building" && (e as Building).buildingType === "base" && (e as Building).owner === a.owner))
          : state.entities.find((e) => e.id === a.gatherTarget);
        if (target && target.id === bldg.id) continue;
      }
      const dx = a.x - bldg.x;
      const dy = a.y - bldg.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const minDist = a.size + bldg.size;
      if (d < minDist && d > 0.01) {
        const overlap = minDist - d;
        const nx = dx / d;
        const ny = dy / d;
        a.x += nx * overlap * pushStrength;
        a.y += ny * overlap * pushStrength;
      }
    }

    for (const res of resources) {
      if (a.state === "gathering" && a.gatherTarget === res.id) continue;
      const dx = a.x - res.x;
      const dy = a.y - res.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const minDist = a.size + res.size;
      if (d < minDist && d > 0.01) {
        const overlap = minDist - d;
        const nx = dx / d;
        const ny = dy / d;
        a.x += nx * overlap * pushStrength;
        a.y += ny * overlap * pushStrength;
      }
    }

    a.x = Math.max(a.size, Math.min(state.mapWidth - a.size, a.x));
    a.y = Math.max(a.size, Math.min(state.mapHeight - a.size, a.y));
  }
}

function findNearestResource(state: GameState, unit: Unit): ResourceNode | null {
  let best: ResourceNode | null = null;
  let bestDist = Infinity;
  for (const e of state.entities) {
    if (e.type !== "resource") continue;
    const r = e as ResourceNode;
    if (r.amount <= 0) continue;
    const d = dist(unit, r);
    if (d < bestDist) {
      bestDist = d;
      best = r;
    }
  }
  return best;
}

function findNearestBase(state: GameState, unit: Unit): Building | null {
  let best: Building | null = null;
  let bestDist = Infinity;
  for (const e of state.entities) {
    if (e.type !== "building") continue;
    const b = e as Building;
    if (b.owner !== unit.owner || b.buildingType !== "base" || !b.built) continue;
    const d = dist(unit, b);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

function findNearestEnemy(state: GameState, unit: Unit, range: number): (Unit | Building) | null {
  let best: (Unit | Building) | null = null;
  let bestDist = Infinity;
  for (const e of state.entities) {
    if (e.type === "resource") continue;
    if ((e as Unit | Building).owner === unit.owner) continue;
    if ((e as Unit | Building).owner === "neutral") continue;
    const d = dist(unit, e);
    if (d < range && d < bestDist) {
      bestDist = d;
      best = e as Unit | Building;
    }
  }
  return best;
}

function updateUnit(state: GameState, unit: Unit, dt: number) {
  if (unit.hp <= 0) return;
  unit.currentCooldown = Math.max(0, unit.currentCooldown - dt);

  if (unit.state === "gathering") {
    const target = state.entities.find((e) => e.id === unit.gatherTarget) as ResourceNode | undefined;
    if (!target || target.amount <= 0) {
      const nearest = findNearestResource(state, unit);
      if (nearest) {
        unit.gatherTarget = nearest.id;
      } else {
        unit.state = "idle";
        return;
      }
    }
    const res = state.entities.find((e) => e.id === unit.gatherTarget) as ResourceNode;
    if (!res) { unit.state = "idle"; return; }

    const d = dist(unit, res);
    if (d > res.size + unit.size + 5) {
      moveToward(unit, res.x, res.y, dt);
    } else {
      const gather = unit.gatherRate * dt * 0.01;
      const taken = Math.min(gather, res.amount);
      res.amount -= taken;
      if (res.resourceType === "minerals") unit.carriedMinerals += taken;
      else unit.carriedGellium += taken;

      if (unit.carriedMinerals + unit.carriedGellium >= 20 || res.amount <= 0) {
        unit.state = "returning";
      }
    }
    return;
  }

  if (unit.state === "returning") {
    const base = findNearestBase(state, unit);
    if (!base) { unit.state = "idle"; return; }
    const d = dist(unit, base);
    if (d > base.size + unit.size) {
      moveToward(unit, base.x, base.y, dt);
    } else {
      const res = unit.owner === "player" ? state.playerResources : state.enemyResources;
      res.minerals += Math.floor(unit.carriedMinerals);
      res.gellium += Math.floor(unit.carriedGellium);
      unit.carriedMinerals = 0;
      unit.carriedGellium = 0;
      unit.state = "gathering";
    }
    return;
  }

  if (unit.state === "attacking") {
    const target = state.entities.find((e) => e.id === unit.targetEntity) as (Unit | Building) | undefined;
    if (!target || target.hp <= 0) {
      unit.state = "idle";
      unit.targetEntity = undefined;
      return;
    }
    const d = dist(unit, target);
    if (d > unit.attackRange) {
      moveToward(unit, target.x, target.y, dt);
    } else if (unit.currentCooldown <= 0) {
      const dmg = Math.max(1, unit.damage - target.armor);
      target.hp -= dmg;
      unit.currentCooldown = unit.attackCooldown;
    }
    return;
  }

  if (unit.state === "moving") {
    if (unit.targetX !== undefined && unit.targetY !== undefined) {
      const arrived = moveToward(unit, unit.targetX, unit.targetY, dt);
      if (arrived) {
        unit.state = "idle";
        unit.targetX = undefined;
        unit.targetY = undefined;
      }
    } else {
      unit.state = "idle";
    }

    const enemy = findNearestEnemy(state, unit, unit.attackRange * 0.8);
    if (enemy && !unit.isWorker) {
      unit.targetEntity = enemy.id;
      unit.state = "attacking";
    }
    return;
  }

  if (unit.state === "idle" && !unit.isWorker) {
    const enemy = findNearestEnemy(state, unit, unit.attackRange * 1.2);
    if (enemy) {
      unit.targetEntity = enemy.id;
      unit.state = "attacking";
    }
  }
}

function updateBuilding(state: GameState, building: Building, dt: number) {
  if (building.hp <= 0) return;

  if (!building.built) {
    building.buildProgress += dt;
    if (building.buildProgress >= building.buildTimeTotal) {
      building.built = true;
      building.buildProgress = building.buildTimeTotal;
    }
    return;
  }

  if (building.buildQueue.length > 0) {
    const item = building.buildQueue[0];
    item.progress += dt;
    if (item.progress >= item.buildTime) {
      building.buildQueue.shift();
      const angle = Math.random() * Math.PI * 2;
      const spawnDist = building.size + 20;
      spawnUnit(
        state,
        item.unitType,
        building.faction,
        building.owner as "player" | "enemy",
        building.x + Math.cos(angle) * spawnDist,
        building.y + Math.sin(angle) * spawnDist
      );
    }
  }
}

let aiTimer = 0;
let aiWaveTimer = 0;
let aiBarracksBuilt = false;
let aiFactoryBuilt = false;

export function resetAI() {
  aiTimer = 0;
  aiWaveTimer = 0;
  aiBarracksBuilt = false;
  aiFactoryBuilt = false;
}

function updateAI(state: GameState, dt: number) {
  aiTimer += dt;
  aiWaveTimer += dt;
  const res = state.enemyResources;
  const enemyFaction = factions[state.enemyFaction];

  const enemyWorkers = state.entities.filter((e) => e.type === "unit" && (e as Unit).owner === "enemy" && (e as Unit).isWorker) as Unit[];
  const enemyBase = state.entities.find((e) => e.type === "building" && (e as Building).owner === "enemy" && (e as Building).buildingType === "base") as Building | undefined;

  if (!enemyBase || enemyBase.hp <= 0) return;

  for (const w of enemyWorkers) {
    if (w.state === "idle") {
      const resource = findNearestResource(state, w);
      if (resource) {
        w.gatherTarget = resource.id;
        w.state = "gathering";
      }
    }
  }

  if (aiTimer > 200 && enemyWorkers.length < 4 && res.minerals >= 50) {
    if (enemyBase.buildQueue.length === 0) {
      res.minerals -= 50;
      const workerDef = enemyFaction.units.worker;
      enemyBase.buildQueue.push({
        unitType: "worker",
        progress: 0,
        buildTime: workerDef.buildTime,
      });
    }
  }

  if (!aiBarracksBuilt && aiTimer > 500 && res.minerals >= 150) {
    const bDef = enemyFaction.buildings.barracks;
    if (res.minerals >= bDef.cost.minerals && res.gellium >= bDef.cost.gellium) {
      res.minerals -= bDef.cost.minerals;
      res.gellium -= bDef.cost.gellium;
      spawnBuilding(state, "barracks", state.enemyFaction, "enemy", enemyBase.x - 80, enemyBase.y + 70);
      aiBarracksBuilt = true;
    }
  }

  if (!aiFactoryBuilt && aiTimer > 1500 && aiBarracksBuilt) {
    const fDef = enemyFaction.buildings.factory;
    if (res.minerals >= fDef.cost.minerals && res.gellium >= fDef.cost.gellium) {
      res.minerals -= fDef.cost.minerals;
      res.gellium -= fDef.cost.gellium;
      spawnBuilding(state, "factory", state.enemyFaction, "enemy", enemyBase.x + 80, enemyBase.y + 70);
      aiFactoryBuilt = true;
    }
  }

  const enemyBarracks = state.entities.find((e) => e.type === "building" && (e as Building).owner === "enemy" && (e as Building).buildingType === "barracks" && (e as Building).built) as Building | undefined;
  if (enemyBarracks && enemyBarracks.buildQueue.length < 2) {
    const sDef = enemyFaction.units.soldier;
    if (res.minerals >= sDef.cost.minerals && res.gellium >= sDef.cost.gellium) {
      res.minerals -= sDef.cost.minerals;
      res.gellium -= sDef.cost.gellium;
      enemyBarracks.buildQueue.push({
        unitType: "soldier",
        progress: 0,
        buildTime: sDef.buildTime,
      });
    }
  }

  const enemyFactory = state.entities.find((e) => e.type === "building" && (e as Building).owner === "enemy" && (e as Building).buildingType === "factory" && (e as Building).built) as Building | undefined;
  if (enemyFactory && enemyFactory.buildQueue.length < 1 && aiTimer > 2000) {
    const hDef = enemyFaction.units.heavy;
    if (res.minerals >= hDef.cost.minerals && res.gellium >= hDef.cost.gellium) {
      res.minerals -= hDef.cost.minerals;
      res.gellium -= hDef.cost.gellium;
      enemyFactory.buildQueue.push({
        unitType: "heavy",
        progress: 0,
        buildTime: hDef.buildTime,
      });
    }
  }

  if (aiWaveTimer > 2500) {
    aiWaveTimer = 0;
    const soldiers = state.entities.filter((e) => e.type === "unit" && (e as Unit).owner === "enemy" && !(e as Unit).isWorker) as Unit[];
    if (soldiers.length >= 4) {
      const playerBase = state.entities.find((e) => e.type === "building" && (e as Building).owner === "player" && (e as Building).buildingType === "base") as Building | undefined;
      if (playerBase) {
        for (const s of soldiers) {
          if (s.state === "idle") {
            const tx = playerBase.x + (Math.random() - 0.5) * 60;
            const ty = playerBase.y + (Math.random() - 0.5) * 60;
            s.targetX = tx;
            s.targetY = ty;
            s.state = "moving";
            assignPath(s, tx, ty);
          }
        }
      }
    }
  }
}

export function update(state: GameState, dt: number) {
  if (state.gameOver) return;
  state.time += dt;

  if (!pathGrid) {
    pathGrid = createPathGrid(state.mapWidth, state.mapHeight);
  }
  pathGridUpdateTimer += dt;
  if (pathGridUpdateTimer > 500) {
    pathGridUpdateTimer = 0;
    pathGrid.updateObstacles(state.entities);
  }

  for (const e of state.entities) {
    if (e.type === "unit") updateUnit(state, e as Unit, dt);
    else if (e.type === "building") updateBuilding(state, e as Building, dt);
  }

  resolveCollisions(state);

  if (!state.multiplayer) {
    updateAI(state, dt);
  }

  state.entities = state.entities.filter((e) => {
    if (e.type === "resource") return (e as ResourceNode).amount > 0;
    return e.hp > 0;
  });

  const playerBases = state.entities.filter((e) => e.type === "building" && (e as Building).owner === "player" && (e as Building).buildingType === "base");
  const enemyBases = state.entities.filter((e) => e.type === "building" && (e as Building).owner === "enemy" && (e as Building).buildingType === "base");

  if (playerBases.length === 0) {
    state.gameOver = true;
    state.winner = "enemy";
  } else if (enemyBases.length === 0) {
    state.gameOver = true;
    state.winner = "player";
  }
}

export function dispatch(state: GameState, action: GameAction) {
  const myOwner = state.localRole;
  const myFaction = myOwner === "player" ? state.playerFaction : state.enemyFaction;
  const myResources = myOwner === "player" ? state.playerResources : state.enemyResources;

  switch (action.type) {
    case "SELECT": {
      state.selectedIds = new Set(action.ids);
      break;
    }
    case "MOVE": {
      for (const id of Array.from(state.selectedIds)) {
        const e = state.entities.find((e) => e.id === id);
        if (!e || e.type !== "unit") continue;
        const unit = e as Unit;
        if (unit.owner !== myOwner) continue;
        unit.targetX = action.x;
        unit.targetY = action.y;
        unit.state = "moving";
        unit.targetEntity = undefined;
        assignPath(unit, action.x, action.y);
      }
      break;
    }
    case "ATTACK_MOVE": {
      for (const id of Array.from(state.selectedIds)) {
        const e = state.entities.find((e) => e.id === id);
        if (!e || e.type !== "unit") continue;
        const unit = e as Unit;
        if (unit.owner !== myOwner) continue;

        const target = findNearestEnemy(state, unit, 300);
        if (target) {
          unit.targetEntity = target.id;
          unit.state = "attacking";
        } else {
          unit.targetX = action.x;
          unit.targetY = action.y;
          unit.state = "moving";
          assignPath(unit, action.x, action.y);
        }
      }
      break;
    }
    case "BUILD_UNIT": {
      const building = state.entities.find((e) => e.id === action.buildingId) as Building | undefined;
      if (!building || building.type !== "building" || building.owner !== myOwner || !building.built) break;
      const unitDef = factions[myFaction].units[action.unitType];
      if (!unitDef) break;
      if (myResources.minerals < unitDef.cost.minerals || myResources.gellium < unitDef.cost.gellium) break;
      if (building.buildQueue.length >= 5) break;
      myResources.minerals -= unitDef.cost.minerals;
      myResources.gellium -= unitDef.cost.gellium;
      building.buildQueue.push({
        unitType: action.unitType,
        progress: 0,
        buildTime: unitDef.buildTime,
      });
      break;
    }
    case "PLACE_BUILDING": {
      const bDef = factions[myFaction].buildings[action.buildingType];
      if (!bDef) break;
      if (myResources.minerals < bDef.cost.minerals || myResources.gellium < bDef.cost.gellium) break;

      let blocked = false;
      for (const e of state.entities) {
        if (e.type === "resource") continue;
        const d = dist(e, { x: action.x, y: action.y });
        if (d < e.size + bDef.size) { blocked = true; break; }
      }
      if (blocked) break;

      myResources.minerals -= bDef.cost.minerals;
      myResources.gellium -= bDef.cost.gellium;
      const b = spawnBuilding(state, action.buildingType, myFaction, myOwner, action.x, action.y);
      b.built = false;
      b.buildProgress = 0;

      for (const id of Array.from(state.selectedIds)) {
        const e = state.entities.find((e) => e.id === id);
        if (!e || e.type !== "unit") continue;
        const unit = e as Unit;
        if (unit.isWorker && unit.owner === myOwner) {
          unit.targetX = action.x;
          unit.targetY = action.y;
          unit.state = "moving";
        }
      }
      state.buildMode = null;
      break;
    }
    case "ENTER_BUILD_MODE": {
      state.buildMode = action.buildingType;
      break;
    }
    case "CANCEL_BUILD_MODE": {
      state.buildMode = null;
      break;
    }
  }
}

export function dispatchRemote(state: GameState, action: NetworkAction, owner: "player" | "enemy") {
  const faction = owner === "player" ? state.playerFaction : state.enemyFaction;
  const resources = owner === "player" ? state.playerResources : state.enemyResources;
  const factionDef = factions[faction];

  switch (action.type) {
    case "MOVE": {
      for (const id of action.unitIds) {
        const e = state.entities.find((e) => e.id === id);
        if (!e || e.type !== "unit") continue;
        const unit = e as Unit;
        if (unit.owner !== owner) continue;
        unit.targetX = action.x;
        unit.targetY = action.y;
        unit.state = "moving";
        unit.targetEntity = undefined;
      }
      break;
    }
    case "ATTACK_MOVE": {
      for (const id of action.unitIds) {
        const e = state.entities.find((e) => e.id === id);
        if (!e || e.type !== "unit") continue;
        const unit = e as Unit;
        if (unit.owner !== owner) continue;
        const target = findNearestEnemy(state, unit, 300);
        if (target) {
          unit.targetEntity = target.id;
          unit.state = "attacking";
        } else {
          unit.targetX = action.x;
          unit.targetY = action.y;
          unit.state = "moving";
        }
      }
      break;
    }
    case "ATTACK_TARGET": {
      for (const id of action.unitIds) {
        const e = state.entities.find((e) => e.id === id);
        if (!e || e.type !== "unit") continue;
        const unit = e as Unit;
        if (unit.owner !== owner) continue;
        unit.targetEntity = action.targetId;
        unit.state = "attacking";
      }
      break;
    }
    case "GATHER": {
      for (const id of action.unitIds) {
        const e = state.entities.find((e) => e.id === id);
        if (!e || e.type !== "unit") continue;
        const unit = e as Unit;
        if (unit.owner !== owner || !unit.isWorker) continue;
        unit.gatherTarget = action.resourceId;
        unit.state = "gathering";
      }
      break;
    }
    case "BUILD_UNIT": {
      const building = state.entities.find((e) => e.id === action.buildingId) as Building | undefined;
      if (!building || building.type !== "building" || building.owner !== owner || !building.built) break;
      const unitDef = factionDef.units[action.unitType];
      if (!unitDef) break;
      if (resources.minerals < unitDef.cost.minerals || resources.gellium < unitDef.cost.gellium) break;
      if (building.buildQueue.length >= 5) break;
      resources.minerals -= unitDef.cost.minerals;
      resources.gellium -= unitDef.cost.gellium;
      building.buildQueue.push({
        unitType: action.unitType,
        progress: 0,
        buildTime: unitDef.buildTime,
      });
      break;
    }
    case "PLACE_BUILDING": {
      const bDef = factionDef.buildings[action.buildingType];
      if (!bDef) break;
      if (resources.minerals < bDef.cost.minerals || resources.gellium < bDef.cost.gellium) break;
      let blocked = false;
      for (const e of state.entities) {
        if (e.type === "resource") continue;
        const d = dist(e, { x: action.x, y: action.y });
        if (d < e.size + bDef.size) { blocked = true; break; }
      }
      if (blocked) break;
      resources.minerals -= bDef.cost.minerals;
      resources.gellium -= bDef.cost.gellium;
      const b = spawnBuilding(state, action.buildingType, faction, owner, action.x, action.y);
      b.built = false;
      b.buildProgress = 0;
      break;
    }
  }
}

export function sendWorkersToGather(state: GameState) {
  const myOwner = state.localRole;
  const workers = state.entities.filter(
    (e) => e.type === "unit" && (e as Unit).isWorker && state.selectedIds.has(e.id) && (e as Unit).owner === myOwner
  ) as Unit[];

  for (const w of workers) {
    const resource = findNearestResource(state, w);
    if (resource) {
      w.gatherTarget = resource.id;
      w.state = "gathering";
    }
  }
}
