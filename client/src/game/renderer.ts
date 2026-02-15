import type { GameState, Unit, Building, ResourceNode } from "./types";
import { factions as factionDefs } from "./factions";

const STAR_COUNT = 120;
let stars: { x: number; y: number; brightness: number; size: number }[] = [];

function initStars(mapW: number, mapH: number) {
  if (stars.length > 0) return;
  for (let i = 0; i < STAR_COUNT; i++) {
    stars.push({
      x: Math.random() * mapW,
      y: Math.random() * mapH,
      brightness: 0.3 + Math.random() * 0.7,
      size: 0.5 + Math.random() * 1.5,
    });
  }
}

export function render(ctx: CanvasRenderingContext2D, state: GameState, canvasW: number, canvasH: number, mouseWorldX: number, mouseWorldY: number) {
  const { camera, mapWidth, mapHeight } = state;
  ctx.clearRect(0, 0, canvasW, canvasH);

  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);

  ctx.fillStyle = "#070b14";
  ctx.fillRect(0, 0, mapWidth, mapHeight);

  initStars(mapWidth, mapHeight);
  for (const s of stars) {
    const twinkle = 0.6 + 0.4 * Math.sin(state.time * 0.003 + s.x * 0.01);
    ctx.globalAlpha = s.brightness * twinkle;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const gridSpacing = 100;
  ctx.strokeStyle = "rgba(59, 130, 246, 0.06)";
  ctx.lineWidth = 0.5;
  for (let x = 0; x <= mapWidth; x += gridSpacing) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, mapHeight);
    ctx.stroke();
  }
  for (let y = 0; y <= mapHeight; y += gridSpacing) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(mapWidth, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(59, 130, 246, 0.3)";
  ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, mapWidth, mapHeight);

  for (const e of state.entities) {
    if (e.type === "resource") drawResource(ctx, e as ResourceNode, state.time);
    else if (e.type === "building") drawBuilding(ctx, e as Building, state);
    else if (e.type === "unit") drawUnit(ctx, e as Unit, state);
  }

  if (state.buildMode) {
    let size = 32;
    const bDef = factionDefs[state.playerFaction]?.buildings[state.buildMode];
    if (bDef) size = bDef.size;
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = state.buildValid ? "#22c55e" : "#ef4444";
    ctx.fillRect(mouseWorldX - size, mouseWorldY - size, size * 2, size * 2);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = state.buildValid ? "#22c55e" : "#ef4444";
    ctx.lineWidth = 1;
    ctx.strokeRect(mouseWorldX - size, mouseWorldY - size, size * 2, size * 2);
  }

  if (state.selectionBox) {
    const { startX, startY, endX, endY } = state.selectionBox;
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(startX, startY, endX - startX, endY - startY);
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(34, 211, 238, 0.08)";
    ctx.fillRect(startX, startY, endX - startX, endY - startY);
  }

  ctx.restore();

  drawMinimap(ctx, state, canvasW, canvasH);
}

function drawResource(ctx: CanvasRenderingContext2D, r: ResourceNode, time: number) {
  const glow = 0.6 + 0.4 * Math.sin(time * 0.002 + r.id);
  const ratio = r.amount / r.maxAmount;

  if (r.resourceType === "minerals") {
    ctx.fillStyle = `rgba(96, 165, 250, ${0.3 * glow})`;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.size + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#60a5fa";
    ctx.globalAlpha = 0.5 + ratio * 0.5;
    const s = r.size * (0.6 + ratio * 0.4);
    drawCrystal(ctx, r.x, r.y, s);
    ctx.globalAlpha = 1;
  } else {
    ctx.fillStyle = `rgba(168, 85, 247, ${0.3 * glow})`;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.size + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#a855f7";
    ctx.globalAlpha = 0.5 + ratio * 0.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.size * (0.6 + ratio * 0.4), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function drawCrystal(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - size);
  ctx.lineTo(cx + size * 0.6, cy);
  ctx.lineTo(cx, cy + size * 0.5);
  ctx.lineTo(cx - size * 0.6, cy);
  ctx.closePath();
  ctx.fill();
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: Building, state: GameState) {
  const s = b.size;
  const selected = state.selectedIds.has(b.id);

  if (!b.built) {
    ctx.globalAlpha = 0.4 + 0.3 * (b.buildProgress / b.buildTimeTotal);
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(b.x - s, b.y - s, s * 2, s * 2);
    ctx.setLineDash([]);

    const progress = b.buildProgress / b.buildTimeTotal;
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x - s, b.y + s + 4, s * 2 * progress, 4);
    ctx.globalAlpha = 1;
    return;
  }

  if (selected) {
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x - s - 3, b.y - s - 3, s * 2 + 6, s * 2 + 6);
  }

  ctx.fillStyle = b.color;
  ctx.globalAlpha = 0.15;
  ctx.fillRect(b.x - s, b.y - s, s * 2, s * 2);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = b.color;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x - s, b.y - s, s * 2, s * 2);

  ctx.strokeStyle = b.color;
  ctx.lineWidth = 1;
  const inner = s * 0.6;
  ctx.strokeRect(b.x - inner, b.y - inner, inner * 2, inner * 2);

  if (b.buildingType === "base") {
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(b.x, b.y, s * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHpBar(ctx, b.x, b.y - s - 8, s * 2, b.hp, b.maxHp, b.owner);

  if (b.buildQueue.length > 0) {
    const item = b.buildQueue[0];
    const prog = item.progress / item.buildTime;
    ctx.fillStyle = "rgba(34, 211, 238, 0.3)";
    ctx.fillRect(b.x - s, b.y + s + 2, s * 2, 3);
    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(b.x - s, b.y + s + 2, s * 2 * prog, 3);
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, u: Unit, state: GameState) {
  const selected = state.selectedIds.has(u.id);

  if (selected) {
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(u.x, u.y, u.size + 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = u.color;
  ctx.globalAlpha = 0.2;
  ctx.beginPath();
  ctx.arc(u.x, u.y, u.size + 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (u.isWorker) {
    ctx.fillStyle = u.color;
    ctx.fillRect(u.x - u.size * 0.6, u.y - u.size * 0.6, u.size * 1.2, u.size * 1.2);
  } else if (u.unitType === "heavy") {
    ctx.fillStyle = u.color;
    ctx.beginPath();
    ctx.moveTo(u.x, u.y - u.size);
    ctx.lineTo(u.x + u.size, u.y + u.size * 0.5);
    ctx.lineTo(u.x - u.size, u.y + u.size * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = u.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(u.x, u.y, u.size * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillStyle = u.color;
    ctx.beginPath();
    ctx.arc(u.x, u.y, u.size, 0, Math.PI * 2);
    ctx.fill();
  }

  if (u.isWorker && (u.carriedMinerals > 0 || u.carriedGellium > 0)) {
    ctx.fillStyle = u.carriedMinerals > 0 ? "#60a5fa" : "#a855f7";
    ctx.beginPath();
    ctx.arc(u.x + u.size * 0.5, u.y - u.size * 0.5, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawHpBar(ctx, u.x - u.size, u.y - u.size - 6, u.size * 2, u.hp, u.maxHp, u.owner);

  if (u.state === "attacking" && u.currentCooldown > u.attackCooldown * 0.7) {
    const target = state.entities.find((e) => e.id === u.targetEntity);
    if (target) {
      ctx.strokeStyle = u.owner === "player" ? "rgba(34, 211, 238, 0.5)" : "rgba(239, 68, 68, 0.5)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(u.x, u.y);
      ctx.lineTo(target.x, target.y);
      ctx.stroke();
    }
  }
}

function drawHpBar(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, hp: number, maxHp: number, owner: string) {
  if (hp >= maxHp) return;
  const ratio = hp / maxHp;

  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  ctx.fillRect(x, y, width, 3);

  let color = "#22c55e";
  if (ratio < 0.3) color = "#ef4444";
  else if (ratio < 0.6) color = "#eab308";

  ctx.fillStyle = color;
  ctx.fillRect(x, y, width * ratio, 3);
}

function drawMinimap(ctx: CanvasRenderingContext2D, state: GameState, canvasW: number, canvasH: number) {
  const mmSize = 160;
  const mmPad = 10;
  const mmX = canvasW - mmSize - mmPad;
  const mmY = canvasH - mmSize * (state.mapHeight / state.mapWidth) - mmPad;
  const mmH = mmSize * (state.mapHeight / state.mapWidth);
  const scaleX = mmSize / state.mapWidth;
  const scaleY = mmH / state.mapHeight;

  ctx.fillStyle = "rgba(7, 11, 20, 0.85)";
  ctx.fillRect(mmX - 1, mmY - 1, mmSize + 2, mmH + 2);
  ctx.strokeStyle = "rgba(59, 130, 246, 0.4)";
  ctx.lineWidth = 1;
  ctx.strokeRect(mmX - 1, mmY - 1, mmSize + 2, mmH + 2);

  for (const e of state.entities) {
    const mx = mmX + e.x * scaleX;
    const my = mmY + e.y * scaleY;

    if (e.type === "resource") {
      const r = e as ResourceNode;
      ctx.fillStyle = r.resourceType === "minerals" ? "#60a5fa" : "#a855f7";
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    } else if (e.type === "building") {
      const b = e as Building;
      ctx.fillStyle = b.color;
      ctx.fillRect(mx - 2, my - 2, 4, 4);
    } else {
      const u = e as Unit;
      ctx.fillStyle = u.color;
      ctx.fillRect(mx - 1, my - 1, 2, 2);
    }
  }

  const vx = mmX + state.camera.x * scaleX;
  const vy = mmY + state.camera.y * scaleY;
  const vw = (canvasW / state.camera.zoom) * scaleX;
  const vh = (canvasH / state.camera.zoom) * scaleY;
  ctx.strokeStyle = "rgba(34, 211, 238, 0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(vx, vy, vw, vh);
}
