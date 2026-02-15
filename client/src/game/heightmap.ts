const HEIGHTMAP_RES = 256;

export class HeightMap {
  private data: Float32Array;
  private resX: number;
  private resZ: number;
  private mapWidth: number;
  private mapHeight: number;

  constructor(mapWidth: number, mapHeight: number) {
    this.mapWidth = mapWidth;
    this.mapHeight = mapHeight;
    this.resX = HEIGHTMAP_RES;
    this.resZ = Math.round(HEIGHTMAP_RES * (mapHeight / mapWidth));
    this.data = new Float32Array(this.resX * this.resZ);
    this.generate();
  }

  private noise2d(x: number, y: number, seed: number): number {
    const n = Math.sin(x * 12.9898 + y * 78.233 + seed * 43.12) * 43758.5453;
    return n - Math.floor(n);
  }

  private smoothNoise(x: number, y: number, seed: number): number {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;

    const sfx = fx * fx * (3 - 2 * fx);
    const sfy = fy * fy * (3 - 2 * fy);

    const v00 = this.noise2d(ix, iy, seed);
    const v10 = this.noise2d(ix + 1, iy, seed);
    const v01 = this.noise2d(ix, iy + 1, seed);
    const v11 = this.noise2d(ix + 1, iy + 1, seed);

    const a = v00 + sfx * (v10 - v00);
    const b = v01 + sfx * (v11 - v01);
    return a + sfy * (b - a);
  }

  private fbm(x: number, y: number, octaves: number, seed: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxVal = 0;
    for (let i = 0; i < octaves; i++) {
      value += this.smoothNoise(x * frequency, y * frequency, seed + i * 100) * amplitude;
      maxVal += amplitude;
      amplitude *= 0.5;
      frequency *= 2.0;
    }
    return value / maxVal;
  }

  private ridgedNoise(x: number, y: number, octaves: number, seed: number): number {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxVal = 0;
    for (let i = 0; i < octaves; i++) {
      const n = this.smoothNoise(x * frequency, y * frequency, seed + i * 100);
      const ridge = 1.0 - Math.abs(n * 2 - 1);
      value += ridge * ridge * amplitude;
      maxVal += amplitude;
      amplitude *= 0.5;
      frequency *= 2.0;
    }
    return value / maxVal;
  }

  private generate() {
    const seed = 42;
    for (let iz = 0; iz < this.resZ; iz++) {
      for (let ix = 0; ix < this.resX; ix++) {
        const nx = ix / this.resX;
        const nz = iz / this.resZ;

        let h = 0;

        const baseHeight = this.fbm(nx * 4, nz * 4, 6, seed) * 2 - 1;
        h += baseHeight * 40;

        const mountains = this.ridgedNoise(nx * 3 + 5, nz * 3 + 5, 5, seed + 100);
        h += mountains * 120;

        const hills = this.fbm(nx * 8, nz * 8, 4, seed + 300);
        h += hills * 35;

        const detail = this.fbm(nx * 16, nz * 16, 3, seed + 500);
        h += (detail - 0.5) * 15;

        const mountainChains = [
          { x1: 0.2, z1: 0.1, x2: 0.5, z2: 0.9, width: 0.12, height: 100 },
          { x1: 0.6, z1: 0.0, x2: 0.8, z2: 0.7, width: 0.10, height: 80 },
          { x1: 0.1, z1: 0.4, x2: 0.9, z2: 0.6, width: 0.08, height: 60 },
        ];
        for (const chain of mountainChains) {
          const dx = chain.x2 - chain.x1;
          const dz = chain.z2 - chain.z1;
          const len = Math.sqrt(dx * dx + dz * dz);
          const t = Math.max(0, Math.min(1,
            ((nx - chain.x1) * dx + (nz - chain.z1) * dz) / (len * len)
          ));
          const px = chain.x1 + t * dx;
          const pz = chain.z1 + t * dz;
          const distToLine = Math.sqrt((nx - px) * (nx - px) + (nz - pz) * (nz - pz));
          if (distToLine < chain.width) {
            const falloff = 1 - (distToLine / chain.width);
            const smooth = falloff * falloff * (3 - 2 * falloff);
            const variation = this.fbm(nx * 12 + t * 8, nz * 12, 3, seed + 700) * 0.6 + 0.4;
            h += smooth * chain.height * variation;
          }
        }

        const craters = [
          { cx: 0.35, cz: 0.45, r: 0.09, depth: 50, rimHeight: 25 },
          { cx: 0.72, cz: 0.28, r: 0.07, depth: 35, rimHeight: 18 },
          { cx: 0.50, cz: 0.75, r: 0.08, depth: 45, rimHeight: 22 },
          { cx: 0.15, cz: 0.15, r: 0.05, depth: 25, rimHeight: 12 },
          { cx: 0.88, cz: 0.85, r: 0.06, depth: 30, rimHeight: 15 },
        ];
        for (const c of craters) {
          const cdx = nx - c.cx;
          const cdz = nz - c.cz;
          const cd = Math.sqrt(cdx * cdx + cdz * cdz);
          if (cd < c.r * 1.8) {
            if (cd < c.r * 0.7) {
              const t = cd / (c.r * 0.7);
              h -= c.depth * (1 - t * t);
            } else if (cd < c.r) {
              const t = (cd - c.r * 0.7) / (c.r * 0.3);
              const rimUp = Math.sin(t * Math.PI) * c.rimHeight;
              h += rimUp;
            } else {
              const t = (cd - c.r) / (c.r * 0.8);
              const fade = (1 - t);
              h += fade * fade * c.rimHeight * 0.3;
            }
          }
        }

        const valleys = [
          { x1: 0.0, z1: 0.3, x2: 0.4, z2: 0.5, width: 0.06, depth: 40 },
          { x1: 0.5, z1: 0.2, x2: 1.0, z2: 0.4, width: 0.05, depth: 30 },
        ];
        for (const v of valleys) {
          const dx = v.x2 - v.x1;
          const dz = v.z2 - v.z1;
          const len = Math.sqrt(dx * dx + dz * dz);
          const t = Math.max(0, Math.min(1,
            ((nx - v.x1) * dx + (nz - v.z1) * dz) / (len * len)
          ));
          const px = v.x1 + t * dx;
          const pz = v.z1 + t * dz;
          const distToLine = Math.sqrt((nx - px) * (nx - px) + (nz - pz) * (nz - pz));
          if (distToLine < v.width) {
            const falloff = 1 - (distToLine / v.width);
            const smooth = falloff * falloff;
            h -= smooth * v.depth;
          }
        }

        const plateaus = [
          { cx: 0.12, cz: 0.82, r: 0.10, height: 80 },
          { cx: 0.88, cz: 0.18, r: 0.10, height: 80 },
        ];
        for (const p of plateaus) {
          const pdx = nx - p.cx;
          const pdz = nz - p.cz;
          const pd = Math.sqrt(pdx * pdx + pdz * pdz);
          if (pd < p.r) {
            const t = pd / p.r;
            const edge = 1 - t * t * t * (t * (t * 6 - 15) + 10);
            h = Math.max(h, p.height * Math.max(edge, 0));
          }
        }

        const baseZones = [
          { cx: 0.083, cz: 0.875, r: 0.08 },
          { cx: 0.917, cz: 0.125, r: 0.08 },
        ];
        for (const bz of baseZones) {
          const bdx = nx - bz.cx;
          const bdz = nz - bz.cz;
          const bd = Math.sqrt(bdx * bdx + bdz * bdz);
          if (bd < bz.r) {
            const t = bd / bz.r;
            const flatten = 1 - t * t * (3 - 2 * t);
            h = h * (1 - flatten) + 5 * flatten;
          }
        }

        const edgeFadeX = Math.min(nx, 1 - nx) * 12;
        const edgeFadeZ = Math.min(nz, 1 - nz) * 12;
        const edgeFade = Math.min(Math.min(edgeFadeX, edgeFadeZ), 1);
        h *= edgeFade;

        h = Math.max(-40, Math.min(180, h));

        this.data[iz * this.resX + ix] = h;
      }
    }
  }

  getHeight(worldX: number, worldZ: number): number {
    const nx = (worldX / this.mapWidth) * (this.resX - 1);
    const nz = (worldZ / this.mapHeight) * (this.resZ - 1);

    const ix = Math.floor(nx);
    const iz = Math.floor(nz);
    const fx = nx - ix;
    const fz = nz - iz;

    const ix1 = Math.min(ix + 1, this.resX - 1);
    const iz1 = Math.min(iz + 1, this.resZ - 1);
    const ixc = Math.max(0, Math.min(ix, this.resX - 1));
    const izc = Math.max(0, Math.min(iz, this.resZ - 1));

    const h00 = this.data[izc * this.resX + ixc];
    const h10 = this.data[izc * this.resX + ix1];
    const h01 = this.data[iz1 * this.resX + ixc];
    const h11 = this.data[iz1 * this.resX + ix1];

    const a = h00 + fx * (h10 - h00);
    const b = h01 + fx * (h11 - h01);
    return a + fz * (b - a);
  }

  getResX(): number { return this.resX; }
  getResZ(): number { return this.resZ; }
  getData(): Float32Array { return this.data; }
  getMapWidth(): number { return this.mapWidth; }
  getMapHeight(): number { return this.mapHeight; }
}

let sharedHeightMap: HeightMap | null = null;

export function getSharedHeightMap(mapWidth: number, mapHeight: number): HeightMap {
  if (!sharedHeightMap || sharedHeightMap.getMapWidth() !== mapWidth || sharedHeightMap.getMapHeight() !== mapHeight) {
    sharedHeightMap = new HeightMap(mapWidth, mapHeight);
  }
  return sharedHeightMap;
}
