const HEIGHTMAP_RES = 128;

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
      amplitude *= 0.45;
      frequency *= 2.2;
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

        h += this.fbm(nx * 6, nz * 6, 5, seed) * 30;

        h += Math.sin(nx * Math.PI * 3.5) * Math.cos(nz * Math.PI * 2.7) * 12;
        h += Math.sin(nx * Math.PI * 7 + 1.2) * Math.sin(nz * Math.PI * 5 + 0.8) * 5;

        const ridgeVal = Math.abs(this.fbm(nx * 4 + 10, nz * 4 + 10, 3, seed + 200) * 2 - 1);
        h += (1 - ridgeVal) * 15;

        const craterPositions = [
          { cx: 0.35, cz: 0.5, r: 0.08, depth: 12 },
          { cx: 0.7, cz: 0.3, r: 0.06, depth: 8 },
          { cx: 0.55, cz: 0.7, r: 0.07, depth: 10 },
        ];
        for (const crater of craterPositions) {
          const cdx = nx - crater.cx;
          const cdz = nz - crater.cz;
          const cd = Math.sqrt(cdx * cdx + cdz * cdz);
          if (cd < crater.r) {
            const t = cd / crater.r;
            const rim = Math.sin(t * Math.PI) * 4;
            const bowl = -crater.depth * (1 - t * t);
            h += bowl + rim;
          } else if (cd < crater.r * 1.5) {
            const t = (cd - crater.r) / (crater.r * 0.5);
            h += (1 - t) * 3;
          }
        }

        const plateaus = [
          { cx: 0.15, cz: 0.8, r: 0.1, height: 18 },
          { cx: 0.85, cz: 0.2, r: 0.1, height: 18 },
        ];
        for (const p of plateaus) {
          const pdx = nx - p.cx;
          const pdz = nz - p.cz;
          const pd = Math.sqrt(pdx * pdx + pdz * pdz);
          if (pd < p.r) {
            const t = pd / p.r;
            const smooth = 1 - t * t * (3 - 2 * t);
            h += smooth * p.height;
          }
        }

        const edgeFadeX = Math.min(nx, 1 - nx) * 10;
        const edgeFadeZ = Math.min(nz, 1 - nz) * 10;
        const edgeFade = Math.min(Math.min(edgeFadeX, edgeFadeZ), 1);
        h *= edgeFade;

        h = Math.max(-8, Math.min(45, h));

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
