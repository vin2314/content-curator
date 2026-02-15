interface PathEntity {
  x: number;
  y: number;
  size: number;
  type: string;
  id: number;
}

interface Waypoint {
  x: number;
  y: number;
}

interface AStarNode {
  x: number;
  y: number;
  g: number;
  h: number;
  f: number;
  parent: AStarNode | null;
}

const DIRECTIONS = [
  { dx: 1, dy: 0, cost: 1 },
  { dx: -1, dy: 0, cost: 1 },
  { dx: 0, dy: 1, cost: 1 },
  { dx: 0, dy: -1, cost: 1 },
  { dx: 1, dy: 1, cost: 1.414 },
  { dx: -1, dy: 1, cost: 1.414 },
  { dx: 1, dy: -1, cost: 1.414 },
  { dx: -1, dy: -1, cost: 1.414 },
];

export class PathGrid {
  private gridWidth: number;
  private gridHeight: number;
  private cellSize: number;
  private mapWidth: number;
  private mapHeight: number;
  private blocked: Uint8Array;

  constructor(mapWidth: number, mapHeight: number, cellSize: number) {
    this.mapWidth = mapWidth;
    this.mapHeight = mapHeight;
    this.cellSize = cellSize;
    this.gridWidth = Math.ceil(mapWidth / cellSize);
    this.gridHeight = Math.ceil(mapHeight / cellSize);
    this.blocked = new Uint8Array(this.gridWidth * this.gridHeight);
  }

  updateObstacles(entities: PathEntity[]): void {
    this.blocked.fill(0);

    for (const entity of entities) {
      if (entity.type !== "building" && entity.type !== "resource") continue;

      const radius = entity.size;
      const minCX = Math.max(0, Math.floor((entity.x - radius) / this.cellSize));
      const maxCX = Math.min(this.gridWidth - 1, Math.floor((entity.x + radius) / this.cellSize));
      const minCY = Math.max(0, Math.floor((entity.y - radius) / this.cellSize));
      const maxCY = Math.min(this.gridHeight - 1, Math.floor((entity.y + radius) / this.cellSize));

      for (let cy = minCY; cy <= maxCY; cy++) {
        for (let cx = minCX; cx <= maxCX; cx++) {
          const cellCenterX = cx * this.cellSize + this.cellSize * 0.5;
          const cellCenterY = cy * this.cellSize + this.cellSize * 0.5;
          const dx = cellCenterX - entity.x;
          const dy = cellCenterY - entity.y;
          if (dx * dx + dy * dy <= radius * radius) {
            this.blocked[cy * this.gridWidth + cx] = 1;
          }
        }
      }
    }
  }

  findPath(startX: number, startY: number, endX: number, endY: number, unitSize: number): Waypoint[] {
    const startCX = Math.max(0, Math.min(this.gridWidth - 1, Math.floor(startX / this.cellSize)));
    const startCY = Math.max(0, Math.min(this.gridHeight - 1, Math.floor(startY / this.cellSize)));
    let endCX = Math.max(0, Math.min(this.gridWidth - 1, Math.floor(endX / this.cellSize)));
    let endCY = Math.max(0, Math.min(this.gridHeight - 1, Math.floor(endY / this.cellSize)));

    if (this.isBlocked(endCX, endCY)) {
      const nearest = this.findNearestUnblocked(endCX, endCY);
      if (nearest) {
        endCX = nearest.x;
        endCY = nearest.y;
      } else {
        return [{ x: endX, y: endY }];
      }
    }

    if (startCX === endCX && startCY === endCY) {
      return [{ x: endX, y: endY }];
    }

    const padding = Math.ceil(unitSize / this.cellSize);

    const path = this.astar(startCX, startCY, endCX, endCY, padding);

    if (!path) {
      return [{ x: endX, y: endY }];
    }

    const worldPath: Waypoint[] = path.map((p) => ({
      x: p.x * this.cellSize + this.cellSize * 0.5,
      y: p.y * this.cellSize + this.cellSize * 0.5,
    }));

    if (worldPath.length > 0) {
      worldPath[worldPath.length - 1] = { x: endX, y: endY };
    }

    return this.smoothPath(worldPath);
  }

  private isBlocked(cx: number, cy: number): boolean {
    if (cx < 0 || cy < 0 || cx >= this.gridWidth || cy >= this.gridHeight) return true;
    return this.blocked[cy * this.gridWidth + cx] === 1;
  }

  private isBlockedWithPadding(cx: number, cy: number, padding: number): boolean {
    if (padding <= 0) return this.isBlocked(cx, cy);
    for (let dy = -padding; dy <= padding; dy++) {
      for (let dx = -padding; dx <= padding; dx++) {
        if (this.isBlocked(cx + dx, cy + dy)) return true;
      }
    }
    return false;
  }

  private findNearestUnblocked(cx: number, cy: number): Waypoint | null {
    for (let r = 1; r <= 20; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (!this.isBlocked(nx, ny)) {
            return { x: nx, y: ny };
          }
        }
      }
    }
    return null;
  }

  private astar(startX: number, startY: number, endX: number, endY: number, padding: number): Waypoint[] | null {
    const open: AStarNode[] = [];
    const closedSet = new Set<number>();
    const key = (x: number, y: number) => y * this.gridWidth + x;

    const heuristic = (x: number, y: number) => {
      const dx = Math.abs(x - endX);
      const dy = Math.abs(y - endY);
      return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy);
    };

    const startNode: AStarNode = {
      x: startX,
      y: startY,
      g: 0,
      h: heuristic(startX, startY),
      f: heuristic(startX, startY),
      parent: null,
    };

    open.push(startNode);
    const gScores = new Map<number, number>();
    gScores.set(key(startX, startY), 0);

    let iterations = 0;
    const MAX_ITERATIONS = 1000;

    while (open.length > 0 && iterations < MAX_ITERATIONS) {
      iterations++;

      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const current = open[bestIdx];
      open[bestIdx] = open[open.length - 1];
      open.pop();

      if (current.x === endX && current.y === endY) {
        const path: Waypoint[] = [];
        let node: AStarNode | null = current;
        while (node) {
          path.push({ x: node.x, y: node.y });
          node = node.parent;
        }
        path.reverse();
        return path;
      }

      const ck = key(current.x, current.y);
      if (closedSet.has(ck)) continue;
      closedSet.add(ck);

      for (const dir of DIRECTIONS) {
        const nx = current.x + dir.dx;
        const ny = current.y + dir.dy;

        if (nx < 0 || ny < 0 || nx >= this.gridWidth || ny >= this.gridHeight) continue;

        const nk = key(nx, ny);
        if (closedSet.has(nk)) continue;

        if (this.isBlockedWithPadding(nx, ny, padding)) continue;

        if (dir.dx !== 0 && dir.dy !== 0) {
          if (this.isBlockedWithPadding(current.x + dir.dx, current.y, padding) &&
              this.isBlockedWithPadding(current.x, current.y + dir.dy, padding)) {
            continue;
          }
        }

        const newG = current.g + dir.cost;
        const existingG = gScores.get(nk);

        if (existingG !== undefined && newG >= existingG) continue;

        gScores.set(nk, newG);
        const h = heuristic(nx, ny);
        open.push({
          x: nx,
          y: ny,
          g: newG,
          h,
          f: newG + h,
          parent: current,
        });
      }
    }

    return null;
  }

  private smoothPath(path: Waypoint[]): Waypoint[] {
    if (path.length <= 2) return path;

    const result: Waypoint[] = [path[0]];
    let current = 0;

    while (current < path.length - 1) {
      let furthest = current + 1;

      for (let i = path.length - 1; i > current + 1; i--) {
        if (this.hasLineOfSight(path[current], path[i])) {
          furthest = i;
          break;
        }
      }

      result.push(path[furthest]);
      current = furthest;
    }

    return result;
  }

  private hasLineOfSight(a: Waypoint, b: Waypoint): boolean {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.ceil(dist / (this.cellSize * 0.5));

    if (steps === 0) return true;

    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const wx = a.x + dx * t;
      const wy = a.y + dy * t;
      const cx = Math.floor(wx / this.cellSize);
      const cy = Math.floor(wy / this.cellSize);
      if (this.isBlocked(cx, cy)) return false;
    }

    return true;
  }
}

export function createPathGrid(mapWidth: number, mapHeight: number): PathGrid {
  return new PathGrid(mapWidth, mapHeight, 20);
}
