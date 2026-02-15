export type FactionId = "federation" | "chaos" | "cult";

export interface Position {
  x: number;
  y: number;
}

export interface UnitDef {
  type: string;
  name: string;
  hp: number;
  armor: number;
  speed: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  buildTime: number;
  cost: { minerals: number; gellium: number };
  size: number;
  isWorker?: boolean;
  gatherRate?: number;
  color: string;
}

export interface BuildingDef {
  type: string;
  name: string;
  hp: number;
  armor: number;
  size: number;
  cost: { minerals: number; gellium: number };
  buildTime: number;
  produces: string[];
  color: string;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  units: Record<string, UnitDef>;
  buildings: Record<string, BuildingDef>;
}

export interface Entity {
  id: number;
  type: "unit" | "building" | "resource";
  owner: "player" | "enemy" | "neutral";
  faction: FactionId;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  armor: number;
  size: number;
  selected?: boolean;
}

export interface Unit extends Entity {
  type: "unit";
  unitType: string;
  speed: number;
  damage: number;
  attackRange: number;
  attackCooldown: number;
  currentCooldown: number;
  targetX?: number;
  targetY?: number;
  targetEntity?: number;
  state: "idle" | "moving" | "attacking" | "gathering" | "returning";
  isWorker: boolean;
  gatherRate: number;
  carriedMinerals: number;
  carriedGellium: number;
  gatherTarget?: number;
  color: string;
  path?: { x: number; y: number }[];
  pathIndex?: number;
}

export interface Building extends Entity {
  type: "building";
  buildingType: string;
  produces: string[];
  buildQueue: { unitType: string; progress: number; buildTime: number }[];
  rallyX: number;
  rallyY: number;
  built: boolean;
  buildProgress: number;
  buildTimeTotal: number;
  color: string;
}

export interface ResourceNode extends Entity {
  type: "resource";
  resourceType: "minerals" | "gellium";
  amount: number;
  maxAmount: number;
}

export interface GameState {
  entities: (Unit | Building | ResourceNode)[];
  nextId: number;
  playerResources: { minerals: number; gellium: number };
  enemyResources: { minerals: number; gellium: number };
  playerFaction: FactionId;
  enemyFaction: FactionId;
  camera: { x: number; y: number; zoom: number };
  mapWidth: number;
  mapHeight: number;
  time: number;
  gameOver: boolean;
  winner: "player" | "enemy" | null;
  selectedIds: Set<number>;
  selectionBox: { startX: number; startY: number; endX: number; endY: number } | null;
  buildMode: string | null;
  buildValid: boolean;
  buildPreviewX: number;
  buildPreviewY: number;
  multiplayer: boolean;
  localRole: "player" | "enemy";
}

export type GameAction =
  | { type: "SELECT"; ids: number[] }
  | { type: "MOVE"; x: number; y: number }
  | { type: "ATTACK_MOVE"; x: number; y: number }
  | { type: "BUILD_UNIT"; buildingId: number; unitType: string }
  | { type: "PLACE_BUILDING"; buildingType: string; x: number; y: number }
  | { type: "ENTER_BUILD_MODE"; buildingType: string }
  | { type: "CANCEL_BUILD_MODE" };

export type NetworkAction =
  | { type: "MOVE"; x: number; y: number; unitIds: number[] }
  | { type: "ATTACK_MOVE"; x: number; y: number; unitIds: number[] }
  | { type: "ATTACK_TARGET"; targetId: number; unitIds: number[] }
  | { type: "GATHER"; unitIds: number[]; resourceId: number }
  | { type: "BUILD_UNIT"; buildingId: number; unitType: string }
  | { type: "PLACE_BUILDING"; buildingType: string; x: number; y: number };
