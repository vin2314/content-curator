import * as THREE from "three";
import type { GameState, Unit, Building, ResourceNode } from "./types";
import { factions as factionDefs } from "./factions";
import { getSharedHeightMap, HeightMap } from "./heightmap";

const GROUND_Y = 0;

function hexToColor(hex: string): THREE.Color {
  return new THREE.Color(hex);
}

export class Renderer3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster: THREE.Raycaster;
  private groundPlane: THREE.Mesh;
  private gridHelper: THREE.Group;
  private entityMeshes: Map<number, THREE.Group> = new Map();
  private selectionRings: Map<number, THREE.Mesh> = new Map();
  private hpBars: Map<number, THREE.Group> = new Map();
  private attackLines: THREE.Line[] = [];
  private attackLinePool: THREE.Line[] = [];
  private buildPreview: THREE.Mesh | null = null;
  private selectionBoxMesh: THREE.Mesh | null = null;
  private starField: THREE.Points | null = null;
  private dustParticles: THREE.Points | null = null;
  private nebulaClouds: THREE.Group = new THREE.Group();
  private groundGlowRings: THREE.Mesh[] = [];
  private ambientLightPulse: THREE.PointLight[] = [];
  private minimapCanvas: HTMLCanvasElement;
  private minimapCtx: CanvasRenderingContext2D;
  private clock: THREE.Clock;

  private cameraTarget: THREE.Vector3;
  private cameraDistance = 400;
  private cameraAngle = Math.PI / 4;
  private cameraPhi = -Math.PI / 2;

  private mapWidth = 2400;
  private mapHeight = 1600;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x060c1a);
    this.scene.fog = new THREE.FogExp2(0x060c1a, 0.00025);

    this.camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / container.clientHeight,
      1,
      5000
    );
    this.cameraTarget = new THREE.Vector3(200, 0, 200);
    this.updateCameraPosition();

    this.raycaster = new THREE.Raycaster();
    this.clock = new THREE.Clock();

    this.setupLighting();
    this.groundPlane = this.createGround();
    this.gridHelper = this.createGrid();
    this.createStarField();
    this.createDustParticles();
    this.createNebulaClouds();
    this.createGroundGlowRings();
    this.createAmbientLights();

    this.minimapCanvas = document.createElement("canvas");
    this.minimapCanvas.width = 180;
    this.minimapCanvas.height = 120;
    this.minimapCanvas.style.position = "absolute";
    this.minimapCanvas.style.bottom = "10px";
    this.minimapCanvas.style.right = "10px";
    this.minimapCanvas.style.border = "1px solid rgba(59,130,246,0.4)";
    this.minimapCanvas.style.borderRadius = "4px";
    this.minimapCanvas.style.pointerEvents = "auto";
    this.minimapCanvas.style.zIndex = "20";
    container.appendChild(this.minimapCanvas);
    this.minimapCtx = this.minimapCanvas.getContext("2d")!;
  }

  private setupLighting() {
    const ambient = new THREE.AmbientLight(0x556688, 3.0);
    this.scene.add(ambient);

    const hemiLight = new THREE.HemisphereLight(0x6688cc, 0x221144, 1.8);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xbbccff, 3.5);
    dirLight.position.set(600, 800, -400);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.left = -1400;
    dirLight.shadow.camera.right = 1400;
    dirLight.shadow.camera.top = 1000;
    dirLight.shadow.camera.bottom = -1000;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 3000;
    dirLight.shadow.bias = -0.001;
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x6688ff, 1.2);
    rimLight.position.set(-400, 300, 600);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0x775599, 1.0);
    fillLight.position.set(0, 400, 800);
    this.scene.add(fillLight);
  }

  private generateGroundTexture(): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 1365;
    const ctx = canvas.getContext("2d")!;

    const grad = ctx.createRadialGradient(1024, 683, 100, 1024, 683, 1200);
    grad.addColorStop(0, "#151e35");
    grad.addColorStop(0.4, "#0f1729");
    grad.addColorStop(0.7, "#0c1220");
    grad.addColorStop(1, "#080d18");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 2048, 1365);

    ctx.strokeStyle = "rgba(59, 130, 246, 0.08)";
    ctx.lineWidth = 0.5;
    const hexSize = 40;
    const hexH = hexSize * Math.sqrt(3);
    for (let row = -1; row < 1365 / hexH + 1; row++) {
      for (let col = -1; col < 2048 / (hexSize * 1.5) + 1; col++) {
        const cx = col * hexSize * 1.5;
        const cy = row * hexH + (col % 2 === 0 ? 0 : hexH / 2);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const angle = (Math.PI / 3) * k + Math.PI / 6;
          const hx = cx + hexSize * 0.9 * Math.cos(angle);
          const hy = cy + hexSize * 0.9 * Math.sin(angle);
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }

    const zones = [
      { x: 200, y: 1100, r: 250, color: "rgba(59, 130, 246, 0.06)" },
      { x: 1800, y: 250, r: 250, color: "rgba(239, 68, 68, 0.06)" },
      { x: 1024, y: 683, r: 300, color: "rgba(139, 92, 246, 0.05)" },
      { x: 600, y: 400, r: 180, color: "rgba(96, 165, 250, 0.04)" },
      { x: 1400, y: 900, r: 180, color: "rgba(168, 85, 247, 0.04)" },
    ];
    for (const z of zones) {
      const zg = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.r);
      zg.addColorStop(0, z.color);
      zg.addColorStop(1, "transparent");
      ctx.fillStyle = zg;
      ctx.fillRect(0, 0, 2048, 1365);
    }

    ctx.lineWidth = 1;
    const lineCount = 15;
    for (let i = 0; i < lineCount; i++) {
      const x1 = Math.random() * 2048;
      const y1 = Math.random() * 1365;
      const angle = Math.random() * Math.PI * 2;
      const len = 100 + Math.random() * 400;
      const x2 = x1 + Math.cos(angle) * len;
      const y2 = y1 + Math.sin(angle) * len;
      const lg = ctx.createLinearGradient(x1, y1, x2, y2);
      const lineColor = i % 3 === 0 ? "59, 130, 246" : i % 3 === 1 ? "139, 92, 246" : "6, 182, 212";
      lg.addColorStop(0, "transparent");
      lg.addColorStop(0.3, `rgba(${lineColor}, 0.15)`);
      lg.addColorStop(0.7, `rgba(${lineColor}, 0.15)`);
      lg.addColorStop(1, "transparent");
      ctx.strokeStyle = lg;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    const circuitNodes = 30;
    for (let i = 0; i < circuitNodes; i++) {
      const nx = Math.random() * 2048;
      const ny = Math.random() * 1365;
      const nr = 2 + Math.random() * 4;
      const nodeColor = i % 2 === 0 ? "rgba(59, 130, 246, 0.2)" : "rgba(139, 92, 246, 0.2)";
      ctx.fillStyle = nodeColor;
      ctx.beginPath();
      ctx.arc(nx, ny, nr, 0, Math.PI * 2);
      ctx.fill();

      const cg = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr * 6);
      cg.addColorStop(0, nodeColor);
      cg.addColorStop(1, "transparent");
      ctx.fillStyle = cg;
      ctx.fillRect(nx - nr * 6, ny - nr * 6, nr * 12, nr * 12);
    }

    for (let i = 0; i < 200; i++) {
      const sx = Math.random() * 2048;
      const sy = Math.random() * 1365;
      const sr = Math.random() * 1.5;
      const so = 0.05 + Math.random() * 0.15;
      ctx.fillStyle = `rgba(100, 150, 255, ${so})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.anisotropy = 4;
    tex.repeat.set(3, 3);
    return tex;
  }

  private groundTexture: THREE.CanvasTexture | null = null;
  private heightMap: HeightMap | null = null;

  getTerrainHeight(worldX: number, worldZ: number): number {
    if (!this.heightMap) return 0;
    return this.heightMap.getHeight(worldX, worldZ);
  }

  private createGround(): THREE.Mesh {
    this.heightMap = getSharedHeightMap(this.mapWidth, this.mapHeight);
    const segX = 200;
    const segZ = Math.round(segX * (this.mapHeight / this.mapWidth));
    const geo = new THREE.PlaneGeometry(this.mapWidth, this.mapHeight, segX, segZ);
    const posAttr = geo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const localX = posAttr.getX(i);
      const localY = posAttr.getY(i);
      const worldX = localX + this.mapWidth / 2;
      const worldZ = -localY + this.mapHeight / 2;
      const h = this.heightMap.getHeight(worldX, worldZ);
      posAttr.setZ(i, h);
    }
    geo.computeVertexNormals();

    const normalAttr = geo.attributes.normal;
    const colorAttr = new THREE.Float32BufferAttribute(new Float32Array(posAttr.count * 3), 3);
    for (let i = 0; i < posAttr.count; i++) {
      const h = posAttr.getZ(i);
      const ny = normalAttr.getY(i);
      const steepness = 1 - Math.abs(ny);

      let r: number, g: number, b: number;
      if (h < -4) {
        r = 0.02; g = 0.04; b = 0.10;
      } else if (h < 0) {
        const t = (h + 4) / 4;
        r = 0.02 + t * 0.04; g = 0.04 + t * 0.06; b = 0.10 + t * 0.08;
      } else if (h < 8) {
        const t = h / 8;
        r = 0.06 + t * 0.06; g = 0.10 + t * 0.10; b = 0.18 + t * 0.08;
      } else if (h < 18) {
        const t = (h - 8) / 10;
        r = 0.12 + t * 0.08; g = 0.20 + t * 0.05; b = 0.26 + t * 0.10;
      } else if (h < 30) {
        const t = (h - 18) / 12;
        r = 0.20 + t * 0.10; g = 0.25 + t * 0.06; b = 0.36 + t * 0.12;
      } else {
        const t = Math.min((h - 30) / 15, 1);
        r = 0.30 + t * 0.12; g = 0.31 + t * 0.08; b = 0.48 + t * 0.15;
      }

      if (steepness > 0.25) {
        const cliffT = Math.min((steepness - 0.25) * 2.5, 1);
        r = r * (1 - cliffT) + 0.18 * cliffT;
        g = g * (1 - cliffT) + 0.12 * cliffT;
        b = b * (1 - cliffT) + 0.14 * cliffT;
      }

      const contourInterval = 8;
      const contourThickness = 0.4;
      const hmod = h % contourInterval;
      const nearContour = Math.abs(hmod) < contourThickness || Math.abs(hmod - contourInterval) < contourThickness;
      if (nearContour && h > 1) {
        r = r * 0.5 + 0.12;
        g = g * 0.5 + 0.20;
        b = b * 0.5 + 0.35;
      }

      colorAttr.setXYZ(i, r, g, b);
    }
    geo.setAttribute("color", colorAttr);

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.75,
      metalness: 0.2,
      flatShading: false,
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(this.mapWidth / 2, GROUND_Y, this.mapHeight / 2);
    plane.receiveShadow = true;
    plane.name = "ground";
    this.scene.add(plane);

    this.createTerrainGridOverlay();

    const borderGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(this.mapWidth, 4, this.mapHeight)
    );
    const borderMat = new THREE.LineBasicMaterial({ color: 0x3b82f6, opacity: 0.6, transparent: true });
    const border = new THREE.LineSegments(borderGeo, borderMat);
    border.position.set(this.mapWidth / 2, 2, this.mapHeight / 2);
    this.scene.add(border);

    return plane;
  }

  private createTerrainGridOverlay() {
    if (!this.heightMap) return;
    const gridGroup = new THREE.Group();
    const spacing = 100;
    const gridMat = new THREE.LineBasicMaterial({
      color: 0x4488cc,
      opacity: 0.12,
      transparent: true,
      depthWrite: false,
    });
    const majorMat = new THREE.LineBasicMaterial({
      color: 0x5599dd,
      opacity: 0.22,
      transparent: true,
      depthWrite: false,
    });
    const stepsPerLine = 40;

    for (let x = 0; x <= this.mapWidth; x += spacing) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= stepsPerLine; i++) {
        const z = (i / stepsPerLine) * this.mapHeight;
        const h = this.heightMap.getHeight(x, z);
        pts.push(new THREE.Vector3(x, h + 0.3, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      gridGroup.add(new THREE.Line(geo, x % 400 === 0 ? majorMat : gridMat));
    }
    for (let z = 0; z <= this.mapHeight; z += spacing) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= stepsPerLine; i++) {
        const x = (i / stepsPerLine) * this.mapWidth;
        const h = this.heightMap.getHeight(x, z);
        pts.push(new THREE.Vector3(x, h + 0.3, z));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      gridGroup.add(new THREE.Line(geo, z % 400 === 0 ? majorMat : gridMat));
    }
    this.scene.add(gridGroup);
  }

  private createGrid(): THREE.Group {
    return new THREE.Group();
  }

  private createStarField() {
    const count = 1500;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 5000 + this.mapWidth / 2;
      positions[i * 3 + 1] = 200 + Math.random() * 2000;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 5000 + this.mapHeight / 2;
      const colorChoice = Math.random();
      if (colorChoice < 0.6) {
        colors[i * 3] = 0.9; colors[i * 3 + 1] = 0.95; colors[i * 3 + 2] = 1.0;
      } else if (colorChoice < 0.8) {
        colors[i * 3] = 0.6; colors[i * 3 + 1] = 0.7; colors[i * 3 + 2] = 1.0;
      } else if (colorChoice < 0.9) {
        colors[i * 3] = 1.0; colors[i * 3 + 1] = 0.85; colors[i * 3 + 2] = 0.6;
      } else {
        colors[i * 3] = 0.7; colors[i * 3 + 1] = 0.5; colors[i * 3 + 2] = 1.0;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 2.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.8,
      vertexColors: true,
    });
    this.starField = new THREE.Points(geo, mat);
    this.scene.add(this.starField);
  }

  private createDustParticles() {
    const count = 400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = Math.random() * this.mapWidth;
      positions[i * 3 + 1] = 2 + Math.random() * 40;
      positions[i * 3 + 2] = Math.random() * this.mapHeight;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x4488cc,
      size: 1.5,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.35,
    });
    this.dustParticles = new THREE.Points(geo, mat);
    this.scene.add(this.dustParticles);
  }

  private createNebulaClouds() {
    const nebulaSpecs = [
      { color: 0x2211aa, x: 0.3, y: 0.6, size: 350, opacity: 0.12 },
      { color: 0x6611aa, x: 0.7, y: 0.3, size: 400, opacity: 0.10 },
      { color: 0x1133aa, x: 0.5, y: 0.5, size: 300, opacity: 0.08 },
      { color: 0x441177, x: 0.2, y: 0.4, size: 250, opacity: 0.09 },
      { color: 0x113366, x: 0.8, y: 0.7, size: 280, opacity: 0.09 },
      { color: 0x3311aa, x: 0.1, y: 0.8, size: 200, opacity: 0.10 },
      { color: 0x661144, x: 0.9, y: 0.2, size: 220, opacity: 0.08 },
    ];
    for (const spec of nebulaSpecs) {
      for (let j = 0; j < 3; j++) {
        const geo = new THREE.SphereGeometry(spec.size * (0.6 + Math.random() * 0.8), 12, 8);
        const mat = new THREE.MeshBasicMaterial({
          color: spec.color,
          transparent: true,
          opacity: spec.opacity * (0.5 + Math.random() * 0.5),
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const cloud = new THREE.Mesh(geo, mat);
        cloud.position.set(
          spec.x * this.mapWidth + (Math.random() - 0.5) * 300,
          250 + Math.random() * 500,
          spec.y * this.mapHeight + (Math.random() - 0.5) * 300
        );
        cloud.scale.set(1.5 + Math.random(), 0.4 + Math.random() * 0.3, 1.5 + Math.random());
        this.nebulaClouds.add(cloud);
      }
    }
    this.scene.add(this.nebulaClouds);
  }

  private createGroundGlowRings() {
    const positions = [
      { x: this.mapWidth * 0.25, z: this.mapHeight * 0.75 },
      { x: this.mapWidth * 0.75, z: this.mapHeight * 0.25 },
      { x: this.mapWidth * 0.5, z: this.mapHeight * 0.5 },
      { x: this.mapWidth * 0.15, z: this.mapHeight * 0.3 },
      { x: this.mapWidth * 0.85, z: this.mapHeight * 0.7 },
      { x: this.mapWidth * 0.4, z: this.mapHeight * 0.2 },
      { x: this.mapWidth * 0.6, z: this.mapHeight * 0.8 },
    ];
    const colors = [0x1e40af, 0x7c3aed, 0x0e7490, 0x4338ca, 0x6d28d9, 0x2563eb, 0x9333ea];
    for (let i = 0; i < positions.length; i++) {
      const geo = new THREE.RingGeometry(25 + i * 6, 32 + i * 6, 48);
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        opacity: 0.12,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(positions[i].x, 0.4, positions[i].z);
      this.scene.add(ring);
      this.groundGlowRings.push(ring);

      const discGeo = new THREE.CircleGeometry(20 + i * 4, 32);
      const discMat = new THREE.MeshBasicMaterial({
        color: colors[i],
        transparent: true,
        opacity: 0.05,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.rotation.x = -Math.PI / 2;
      disc.position.set(positions[i].x, 0.35, positions[i].z);
      this.scene.add(disc);
      this.groundGlowRings.push(disc);
    }
  }

  private createAmbientLights() {
    const lightPositions = [
      { x: this.mapWidth * 0.15, z: this.mapHeight * 0.85, color: 0x3b82f6 },
      { x: this.mapWidth * 0.85, z: this.mapHeight * 0.15, color: 0xef4444 },
      { x: this.mapWidth * 0.5, z: this.mapHeight * 0.5, color: 0x8b5cf6 },
      { x: this.mapWidth * 0.3, z: this.mapHeight * 0.3, color: 0x06b6d4 },
      { x: this.mapWidth * 0.7, z: this.mapHeight * 0.7, color: 0xa855f7 },
    ];
    for (const lp of lightPositions) {
      const light = new THREE.PointLight(lp.color, 0.8, 600, 2);
      light.position.set(lp.x, 25, lp.z);
      this.scene.add(light);
      this.ambientLightPulse.push(light);
    }
  }

  private updateAtmosphere(time: number) {
    if (this.dustParticles) {
      const positions = this.dustParticles.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i++) {
        let y = positions.getY(i);
        y += Math.sin(time * 0.0005 + i * 0.1) * 0.03;
        let x = positions.getX(i) + Math.sin(time * 0.0003 + i * 0.5) * 0.05;
        if (y > 45) y = 2;
        if (y < 1) y = 40;
        if (x > this.mapWidth) x = 0;
        if (x < 0) x = this.mapWidth;
        positions.setY(i, y);
        positions.setX(i, x);
      }
      positions.needsUpdate = true;
    }

    for (let i = 0; i < this.nebulaClouds.children.length; i++) {
      const cloud = this.nebulaClouds.children[i] as THREE.Mesh;
      cloud.rotation.y = time * 0.00005 * (i + 1);
      const mat = cloud.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.06 + Math.sin(time * 0.0003 + i * 1.5) * 0.03;
    }

    for (let i = 0; i < this.groundGlowRings.length; i++) {
      const ring = this.groundGlowRings[i];
      const scale = 1 + Math.sin(time * 0.001 + i * 1.2) * 0.15;
      ring.scale.set(scale, scale, 1);
      const mat = ring.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.05 + Math.sin(time * 0.0008 + i * 0.8) * 0.04;
    }

    for (let i = 0; i < this.ambientLightPulse.length; i++) {
      const light = this.ambientLightPulse[i];
      light.intensity = 0.3 + Math.sin(time * 0.0006 + i * 2.0) * 0.2;
    }
  }

  private updateCameraPosition() {
    const x = this.cameraTarget.x + this.cameraDistance * Math.cos(this.cameraAngle) * Math.cos(this.cameraPhi);
    const y = this.cameraTarget.y + this.cameraDistance * Math.sin(this.cameraAngle);
    const z = this.cameraTarget.z + this.cameraDistance * Math.cos(this.cameraAngle) * Math.sin(this.cameraPhi);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(this.cameraTarget);
  }

  panCamera(dx: number, dz: number) {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

    this.cameraTarget.add(right.multiplyScalar(dx));
    this.cameraTarget.add(forward.multiplyScalar(-dz));

    this.cameraTarget.x = Math.max(0, Math.min(this.mapWidth, this.cameraTarget.x));
    this.cameraTarget.z = Math.max(0, Math.min(this.mapHeight, this.cameraTarget.z));

    this.updateCameraPosition();
  }

  zoomCamera(delta: number) {
    this.cameraDistance *= delta > 0 ? 1.08 : 0.92;
    this.cameraDistance = Math.max(100, Math.min(900, this.cameraDistance));
    this.updateCameraPosition();
  }

  rotateCamera(dPhi: number) {
    this.cameraPhi += dPhi;
    this.cameraAngle = Math.max(0.2, Math.min(Math.PI / 2.2, this.cameraAngle));
    this.updateCameraPosition();
  }

  setCameraTarget(x: number, z: number) {
    this.cameraTarget.set(x, 0, z);
    this.updateCameraPosition();
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((sx - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((sy - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = this.raycaster.intersectObject(this.groundPlane);
    if (hits.length > 0) {
      const p = hits[0].point;
      const wx = Math.max(0, Math.min(this.mapWidth, p.x));
      const wy = Math.max(0, Math.min(this.mapHeight, p.z));
      return { x: wx, y: wy };
    }
    const groundPlane3 = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const target = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(groundPlane3, target);
    if (!hit) return null;
    const wx = Math.max(0, Math.min(this.mapWidth, target.x));
    const wy = Math.max(0, Math.min(this.mapHeight, target.z));
    return { x: wx, y: wy };
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private getOrCreateEntityGroup(entity: Unit | Building | ResourceNode): THREE.Group {
    let group = this.entityMeshes.get(entity.id);
    if (group) return group;

    group = new THREE.Group();
    group.name = `entity-${entity.id}`;
    this.scene.add(group);
    this.entityMeshes.set(entity.id, group);

    if (entity.type === "unit") this.createUnitMesh(group, entity as Unit);
    else if (entity.type === "building") this.createBuildingMesh(group, entity as Building);
    else if (entity.type === "resource") this.createResourceMesh(group, entity as ResourceNode);

    return group;
  }

  private createUnitMesh(group: THREE.Group, unit: Unit) {
    const color = hexToColor(unit.color);
    const emissiveColor = color.clone().multiplyScalar(0.3);
    const scale = unit.size / 10;

    if (unit.isWorker) {
      const bodyGeo = new THREE.BoxGeometry(8 * scale, 10 * scale, 8 * scale);
      const bodyMat = new THREE.MeshStandardMaterial({
        color,
        emissive: emissiveColor,
        emissiveIntensity: 0.3,
        roughness: 0.5,
        metalness: 0.6,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 5 * scale;
      body.castShadow = true;
      group.add(body);

      const antennaGeo = new THREE.CylinderGeometry(0.5, 0.5, 6 * scale, 4);
      const antennaMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.8 });
      const antenna = new THREE.Mesh(antennaGeo, antennaMat);
      antenna.position.y = 13 * scale;
      group.add(antenna);

      const tipGeo = new THREE.SphereGeometry(1.5, 8, 8);
      const tipMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 });
      const tip = new THREE.Mesh(tipGeo, tipMat);
      tip.position.y = 16 * scale;
      group.add(tip);
    } else if (unit.unitType === "heavy") {
      const hullGeo = new THREE.BoxGeometry(16 * scale, 8 * scale, 20 * scale);
      const hullMat = new THREE.MeshStandardMaterial({
        color,
        emissive: emissiveColor,
        emissiveIntensity: 0.2,
        roughness: 0.3,
        metalness: 0.8,
      });
      const hull = new THREE.Mesh(hullGeo, hullMat);
      hull.position.y = 4 * scale;
      hull.castShadow = true;
      group.add(hull);

      const turretGeo = new THREE.CylinderGeometry(5 * scale, 6 * scale, 5 * scale, 8);
      const turretMat = new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(0.8),
        roughness: 0.3,
        metalness: 0.9,
      });
      const turret = new THREE.Mesh(turretGeo, turretMat);
      turret.position.y = 10 * scale;
      turret.castShadow = true;
      group.add(turret);

      const barrelGeo = new THREE.CylinderGeometry(1 * scale, 1.5 * scale, 14 * scale, 6);
      const barrelMat = new THREE.MeshStandardMaterial({ color: 0x555555, metalness: 0.9 });
      const barrel = new THREE.Mesh(barrelGeo, barrelMat);
      barrel.position.y = 10 * scale;
      barrel.position.z = 8 * scale;
      barrel.rotation.x = Math.PI / 2;
      group.add(barrel);
    } else {
      const bodyGeo = new THREE.CylinderGeometry(4 * scale, 5 * scale, 14 * scale, 8);
      const bodyMat = new THREE.MeshStandardMaterial({
        color,
        emissive: emissiveColor,
        emissiveIntensity: 0.3,
        roughness: 0.4,
        metalness: 0.7,
      });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.y = 7 * scale;
      body.castShadow = true;
      group.add(body);

      const headGeo = new THREE.SphereGeometry(3.5 * scale, 8, 8);
      const headMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.2,
        roughness: 0.3,
        metalness: 0.5,
      });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.y = 15 * scale;
      head.castShadow = true;
      group.add(head);

      const visorGeo = new THREE.BoxGeometry(5 * scale, 1.5 * scale, 2 * scale);
      const visorMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 0.5 });
      const visor = new THREE.Mesh(visorGeo, visorMat);
      visor.position.y = 15 * scale;
      visor.position.z = 3 * scale;
      group.add(visor);
    }
  }

  private createBuildingMesh(group: THREE.Group, building: Building) {
    const color = hexToColor(building.color);
    const s = building.size;

    if (building.buildingType === "base") {
      const baseGeo = new THREE.CylinderGeometry(s * 0.9, s, 20, 12);
      const baseMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.2),
        emissiveIntensity: 0.3,
        roughness: 0.3,
        metalness: 0.7,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = 10;
      baseMesh.castShadow = true;
      group.add(baseMesh);

      const domeGeo = new THREE.SphereGeometry(s * 0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      const domeMat = new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(1.3),
        emissive: color,
        emissiveIntensity: 0.4,
        roughness: 0.2,
        metalness: 0.8,
        transparent: true,
        opacity: 0.7,
      });
      const dome = new THREE.Mesh(domeGeo, domeMat);
      dome.position.y = 20;
      group.add(dome);

      const ringGeo = new THREE.TorusGeometry(s * 0.5, 1.5, 8, 24);
      const ringMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 22;
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
    } else if (building.buildingType === "barracks") {
      const wallGeo = new THREE.BoxGeometry(s * 1.8, 22, s * 1.8);
      const wallMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.15),
        emissiveIntensity: 0.2,
        roughness: 0.4,
        metalness: 0.6,
      });
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.y = 11;
      wall.castShadow = true;
      group.add(wall);

      const roofGeo = new THREE.ConeGeometry(s * 1.0, 12, 4);
      const roofMat = new THREE.MeshStandardMaterial({
        color: color.clone().multiplyScalar(0.7),
        roughness: 0.3,
        metalness: 0.8,
      });
      const roof = new THREE.Mesh(roofGeo, roofMat);
      roof.position.y = 28;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      group.add(roof);

      const doorGeo = new THREE.BoxGeometry(s * 0.4, 14, 2);
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: 0.1 });
      const door = new THREE.Mesh(doorGeo, doorMat);
      door.position.set(0, 7, s * 0.91);
      group.add(door);
    } else {
      const factGeo = new THREE.BoxGeometry(s * 2, 18, s * 2);
      const factMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color.clone().multiplyScalar(0.15),
        emissiveIntensity: 0.2,
        roughness: 0.4,
        metalness: 0.7,
      });
      const fact = new THREE.Mesh(factGeo, factMat);
      fact.position.y = 9;
      fact.castShadow = true;
      group.add(fact);

      const chimneyGeo = new THREE.CylinderGeometry(3, 4, 20, 8);
      const chimneyMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.9 });
      const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
      chimney.position.set(s * 0.6, 28, -s * 0.6);
      chimney.castShadow = true;
      group.add(chimney);

      const glowGeo = new THREE.SphereGeometry(3, 8, 8);
      const glowMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.0 });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.set(s * 0.6, 39, -s * 0.6);
      group.add(glow);

      const bayGeo = new THREE.BoxGeometry(s * 0.8, 12, 2);
      const bayMat = new THREE.MeshStandardMaterial({ color: 0x111122, emissive: color, emissiveIntensity: 0.15 });
      const bay = new THREE.Mesh(bayGeo, bayMat);
      bay.position.set(0, 6, s * 1.01);
      group.add(bay);
    }
  }

  private createResourceMesh(group: THREE.Group, resource: ResourceNode) {
    if (resource.resourceType === "minerals") {
      const color = new THREE.Color(0x60a5fa);
      for (let i = 0; i < 3; i++) {
        const h = 8 + Math.random() * 12;
        const w = 3 + Math.random() * 4;
        const crystalGeo = new THREE.ConeGeometry(w, h, 5);
        const crystalMat = new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: 0.5,
          roughness: 0.1,
          metalness: 0.3,
          transparent: true,
          opacity: 0.85,
        });
        const crystal = new THREE.Mesh(crystalGeo, crystalMat);
        crystal.position.set(
          (Math.random() - 0.5) * 8,
          h / 2,
          (Math.random() - 0.5) * 8
        );
        crystal.rotation.set(
          (Math.random() - 0.5) * 0.3,
          Math.random() * Math.PI,
          (Math.random() - 0.5) * 0.3
        );
        crystal.castShadow = true;
        group.add(crystal);
      }

      const glowGeo = new THREE.SphereGeometry(resource.size * 0.8, 8, 8);
      const glowMat = new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.1,
      });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.position.y = 6;
      group.add(glow);
    } else {
      const color = new THREE.Color(0xa855f7);
      const orbGeo = new THREE.SphereGeometry(resource.size * 0.7, 12, 12);
      const orbMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.6,
        roughness: 0.1,
        metalness: 0.2,
        transparent: true,
        opacity: 0.8,
      });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.y = resource.size * 0.7;
      orb.castShadow = true;
      group.add(orb);

      const ringGeo = new THREE.TorusGeometry(resource.size * 0.9, 0.8, 8, 24);
      const ringMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.8,
        transparent: true,
        opacity: 0.5,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = resource.size * 0.7;
      ring.rotation.x = Math.PI / 2;
      group.add(ring);
    }
  }

  private updateSelectionRing(entity: Unit | Building, selected: boolean) {
    let ring = this.selectionRings.get(entity.id);
    if (selected && !ring) {
      const radius = entity.size * 1.2;
      const geo = new THREE.TorusGeometry(radius, 0.8, 8, 32);
      const mat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.7 });
      ring = new THREE.Mesh(geo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(entity.x, 0.5, entity.y);
      this.scene.add(ring);
      this.selectionRings.set(entity.id, ring);
    } else if (!selected && ring) {
      this.scene.remove(ring);
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
      this.selectionRings.delete(entity.id);
    } else if (selected && ring) {
      ring.position.set(entity.x, 0.5, entity.y);
    }
  }

  private updateHpBar(entity: Unit | Building) {
    if (entity.hp >= entity.maxHp) {
      const existing = this.hpBars.get(entity.id);
      if (existing) {
        this.scene.remove(existing);
        existing.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.geometry.dispose();
            (c.material as THREE.Material).dispose();
          }
        });
        this.hpBars.delete(entity.id);
      }
      return;
    }

    let barGroup = this.hpBars.get(entity.id);
    const ratio = entity.hp / entity.maxHp;
    const barWidth = entity.size * 2;
    const barHeight = entity.type === "building" ? 35 : 20;

    if (!barGroup) {
      barGroup = new THREE.Group();

      const bgGeo = new THREE.PlaneGeometry(barWidth, 2);
      const bgMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
      const bg = new THREE.Mesh(bgGeo, bgMat);
      bg.name = "hpBg";
      barGroup.add(bg);

      const fgGeo = new THREE.PlaneGeometry(barWidth * ratio, 2);
      let fgColor = 0x22c55e;
      if (ratio < 0.3) fgColor = 0xef4444;
      else if (ratio < 0.6) fgColor = 0xeab308;
      const fgMat = new THREE.MeshBasicMaterial({ color: fgColor, side: THREE.DoubleSide });
      const fg = new THREE.Mesh(fgGeo, fgMat);
      fg.name = "hpFg";
      fg.position.x = -(barWidth * (1 - ratio)) / 2;
      barGroup.add(fg);

      this.scene.add(barGroup);
      this.hpBars.set(entity.id, barGroup);
    } else {
      const fg = barGroup.getObjectByName("hpFg") as THREE.Mesh;
      if (fg) {
        fg.geometry.dispose();
        fg.geometry = new THREE.PlaneGeometry(barWidth * ratio, 2);
        fg.position.x = -(barWidth * (1 - ratio)) / 2;
        let fgColor = 0x22c55e;
        if (ratio < 0.3) fgColor = 0xef4444;
        else if (ratio < 0.6) fgColor = 0xeab308;
        (fg.material as THREE.MeshBasicMaterial).color.setHex(fgColor);
      }
    }

    barGroup.position.set(entity.x, barHeight, entity.y);
    barGroup.lookAt(this.camera.position);
  }

  private clearAttackLines() {
    for (const line of this.attackLines) {
      this.scene.remove(line);
      this.attackLinePool.push(line);
    }
    this.attackLines = [];
  }

  private getAttackLine(color: number): THREE.Line {
    let line = this.attackLinePool.pop();
    if (line) {
      (line.material as THREE.LineBasicMaterial).color.setHex(color);
      return line;
    }
    const geo = new THREE.BufferGeometry();
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 });
    return new THREE.Line(geo, mat);
  }

  render(state: GameState, mouseWorldX: number, mouseWorldY: number) {
    this.mapWidth = state.mapWidth;
    this.mapHeight = state.mapHeight;

    this.updateAtmosphere(state.time);

    const activeIds = new Set<number>();

    for (const entity of state.entities) {
      activeIds.add(entity.id);
      const group = this.getOrCreateEntityGroup(entity);
      const terrainY = this.getTerrainHeight(entity.x, entity.y);
      group.position.set(entity.x, terrainY, entity.y);

      if (entity.type === "unit") {
        const unit = entity as Unit;
        const selected = state.selectedIds.has(unit.id);
        this.updateSelectionRing(unit, selected);
        this.updateHpBar(unit);

        if (!unit.isWorker && unit.targetX !== undefined && unit.targetY !== undefined) {
          const dx = unit.targetX - unit.x;
          const dz = unit.targetY - unit.y;
          const angle = Math.atan2(dx, dz);
          group.rotation.y = angle;
        }

        group.visible = true;

        if (unit.isWorker && (unit.carriedMinerals > 0 || unit.carriedGellium > 0)) {
          let carryIndicator = group.getObjectByName("carryIndicator") as THREE.Mesh;
          if (!carryIndicator) {
            const geo = new THREE.SphereGeometry(2, 8, 8);
            const mat = new THREE.MeshStandardMaterial({
              color: unit.carriedMinerals > 0 ? 0x60a5fa : 0xa855f7,
              emissive: unit.carriedMinerals > 0 ? 0x60a5fa : 0xa855f7,
              emissiveIntensity: 0.8,
            });
            carryIndicator = new THREE.Mesh(geo, mat);
            carryIndicator.name = "carryIndicator";
            carryIndicator.position.set(5, 12, 0);
            group.add(carryIndicator);
          }
        } else {
          const carryIndicator = group.getObjectByName("carryIndicator");
          if (carryIndicator) group.remove(carryIndicator);
        }
      } else if (entity.type === "building") {
        const building = entity as Building;
        const selected = state.selectedIds.has(building.id);
        this.updateSelectionRing(building, selected);
        this.updateHpBar(building);

        if (!building.built) {
          const progress = building.buildProgress / building.buildTimeTotal;
          group.scale.y = 0.1 + progress * 0.9;
          group.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              const mat = child.material as THREE.MeshStandardMaterial;
              if (mat.opacity !== undefined) {
                mat.transparent = true;
                mat.opacity = 0.3 + progress * 0.7;
              }
            }
          });
        } else {
          group.scale.y = 1;
          const t = state.time * 0.002;
          group.traverse((child) => {
            if (child instanceof THREE.Mesh) {
              const mat = child.material as THREE.MeshStandardMaterial;
              if (mat.transparent && mat.opacity < 1 && !mat.userData?.intentionalTransparency) {
                mat.opacity = 1;
                mat.transparent = false;
              }
              if (mat.emissive && mat.emissiveIntensity > 0) {
                const base = 0.2;
                mat.emissiveIntensity = base + Math.sin(t * 1.5 + building.id * 0.5) * 0.15;
              }
            }
          });
        }
      } else if (entity.type === "resource") {
        const resource = entity as ResourceNode;
        const ratio = resource.amount / resource.maxAmount;
        const scale = 0.4 + ratio * 0.6;
        group.scale.set(scale, scale, scale);

        const time = state.time * 0.002;
        if (resource.resourceType === "gellium") {
          const ring = group.children.find((c) => c instanceof THREE.Mesh && (c as THREE.Mesh).geometry instanceof THREE.TorusGeometry);
          if (ring) {
            ring.rotation.z = time * 2;
            ring.rotation.x = Math.PI / 2 + Math.sin(time * 1.5) * 0.2;
          }
          const orb = group.children[0] as THREE.Mesh;
          if (orb) {
            orb.position.y = resource.size * 0.7 + Math.sin(time * 3) * 2;
            const m = orb.material as THREE.MeshStandardMaterial;
            m.emissiveIntensity = 0.4 + Math.sin(time * 4) * 0.3;
          }
        } else {
          for (let ci = 0; ci < Math.min(3, group.children.length); ci++) {
            const crystal = group.children[ci] as THREE.Mesh;
            if (crystal) {
              const m = crystal.material as THREE.MeshStandardMaterial;
              m.emissiveIntensity = 0.3 + Math.sin(time * 2 + ci * 2.0) * 0.3;
            }
          }
        }
      }
    }

    const idsToRemove: number[] = [];
    this.entityMeshes.forEach((group, id) => {
      if (!activeIds.has(id)) {
        idsToRemove.push(id);
      }
    });

    for (const id of idsToRemove) {
      const group = this.entityMeshes.get(id)!;
      this.scene.remove(group);
      group.traverse((child: THREE.Object3D) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach((m: THREE.Material) => m.dispose());
          else (child.material as THREE.Material).dispose();
        }
      });
      this.entityMeshes.delete(id);

      const ring = this.selectionRings.get(id);
      if (ring) {
        this.scene.remove(ring);
        ring.geometry.dispose();
        (ring.material as THREE.Material).dispose();
        this.selectionRings.delete(id);
      }

      const hpBar = this.hpBars.get(id);
      if (hpBar) {
        this.scene.remove(hpBar);
        hpBar.traverse((c: THREE.Object3D) => {
          if (c instanceof THREE.Mesh) {
            c.geometry.dispose();
            (c.material as THREE.Material).dispose();
          }
        });
        this.hpBars.delete(id);
      }
    }

    this.clearAttackLines();
    for (const entity of state.entities) {
      if (entity.type !== "unit") continue;
      const unit = entity as Unit;
      if (unit.state === "attacking" && unit.currentCooldown > unit.attackCooldown * 0.7) {
        const target = state.entities.find((e) => e.id === unit.targetEntity);
        if (target) {
          const lineColor = unit.owner === "player" ? 0x22d3ee : 0xef4444;
          const line = this.getAttackLine(lineColor);
          const uh = this.getTerrainHeight(unit.x, unit.y);
          const th = this.getTerrainHeight(target.x, target.y);
          const points = [
            new THREE.Vector3(unit.x, uh + 8, unit.y),
            new THREE.Vector3(target.x, th + 8, target.y),
          ];
          line.geometry.dispose();
          line.geometry = new THREE.BufferGeometry().setFromPoints(points);
          this.scene.add(line);
          this.attackLines.push(line);
        }
      }
    }

    if (state.buildMode) {
      const bDef = factionDefs[state.playerFaction]?.buildings[state.buildMode];
      const size = bDef ? bDef.size : 32;
      if (!this.buildPreview) {
        const geo = new THREE.BoxGeometry(size * 2, 20, size * 2);
        const mat = new THREE.MeshBasicMaterial({
          color: 0x22c55e,
          transparent: true,
          opacity: 0.3,
          wireframe: true,
        });
        this.buildPreview = new THREE.Mesh(geo, mat);
        this.scene.add(this.buildPreview);
      }
      const bpH = this.getTerrainHeight(mouseWorldX, mouseWorldY);
      this.buildPreview.position.set(mouseWorldX, bpH + 10, mouseWorldY);
      const mat = this.buildPreview.material as THREE.MeshBasicMaterial;
      mat.color.setHex(state.buildValid ? 0x22c55e : 0xef4444);
      this.buildPreview.visible = true;

      const newGeo = new THREE.BoxGeometry(size * 2, 20, size * 2);
      this.buildPreview.geometry.dispose();
      this.buildPreview.geometry = newGeo;
    } else {
      if (this.buildPreview) {
        this.buildPreview.visible = false;
      }
    }

    if (state.selectionBox) {
      const { startX, startY, endX, endY } = state.selectionBox;
      const minX = Math.min(startX, endX);
      const maxX = Math.max(startX, endX);
      const minZ = Math.min(startY, endY);
      const maxZ = Math.max(startY, endY);
      const w = maxX - minX;
      const h = maxZ - minZ;

      if (!this.selectionBoxMesh) {
        const geo = new THREE.PlaneGeometry(1, 1);
        const mat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
        });
        this.selectionBoxMesh = new THREE.Mesh(geo, mat);
        this.selectionBoxMesh.rotation.x = -Math.PI / 2;
        this.scene.add(this.selectionBoxMesh);
      }
      const sbH = this.getTerrainHeight(minX + w / 2, minZ + h / 2);
      this.selectionBoxMesh.position.set(minX + w / 2, sbH + 0.5, minZ + h / 2);
      this.selectionBoxMesh.scale.set(w, h, 1);
      this.selectionBoxMesh.visible = true;
    } else {
      if (this.selectionBoxMesh) {
        this.selectionBoxMesh.visible = false;
      }
    }

    this.drawMinimap(state);

    this.renderer.render(this.scene, this.camera);
  }

  private drawMinimap(state: GameState) {
    const ctx = this.minimapCtx;
    const cw = this.minimapCanvas.width;
    const ch = this.minimapCanvas.height;
    const scaleX = cw / state.mapWidth;
    const scaleY = ch / state.mapHeight;

    ctx.fillStyle = "rgba(7, 11, 20, 0.9)";
    ctx.fillRect(0, 0, cw, ch);

    for (const e of state.entities) {
      const mx = e.x * scaleX;
      const my = e.y * scaleY;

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

    const camWorldPos = this.cameraTarget;
    const viewW = 400;
    const viewH = 300;
    const vx = (camWorldPos.x - viewW / 2) * scaleX;
    const vy = (camWorldPos.z - viewH / 2) * scaleY;
    ctx.strokeStyle = "rgba(34, 211, 238, 0.6)";
    ctx.lineWidth = 1;
    ctx.strokeRect(vx, vy, viewW * scaleX, viewH * scaleY);
  }

  getCameraTarget(): { x: number; z: number } {
    return { x: this.cameraTarget.x, z: this.cameraTarget.z };
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  dispose() {
    this.clearAttackLines();
    for (const line of this.attackLinePool) {
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    this.attackLinePool = [];

    if (this.dustParticles) {
      this.scene.remove(this.dustParticles);
      this.dustParticles.geometry.dispose();
      (this.dustParticles.material as THREE.Material).dispose();
      this.dustParticles = null;
    }

    this.nebulaClouds.traverse((child: THREE.Object3D) => {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    });
    this.scene.remove(this.nebulaClouds);

    for (const ring of this.groundGlowRings) {
      this.scene.remove(ring);
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    }
    this.groundGlowRings = [];

    for (const light of this.ambientLightPulse) {
      this.scene.remove(light);
      light.dispose();
    }
    this.ambientLightPulse = [];

    if (this.groundTexture) {
      this.groundTexture.dispose();
      this.groundTexture = null;
    }

    this.entityMeshes.forEach((group) => {
      group.traverse((child: THREE.Object3D) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) child.material.forEach((m: THREE.Material) => m.dispose());
          else (child.material as THREE.Material).dispose();
        }
      });
    });
    this.entityMeshes.clear();

    this.selectionRings.forEach((ring) => {
      ring.geometry.dispose();
      (ring.material as THREE.Material).dispose();
    });
    this.selectionRings.clear();

    this.hpBars.forEach((bar) => {
      bar.traverse((c: THREE.Object3D) => {
        if (c instanceof THREE.Mesh) {
          c.geometry.dispose();
          (c.material as THREE.Material).dispose();
        }
      });
    });
    this.hpBars.clear();

    this.renderer.dispose();
    this.scene.traverse((obj: THREE.Object3D) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((m: THREE.Material) => m.dispose());
        else (obj.material as THREE.Material).dispose();
      }
    });
    if (this.minimapCanvas.parentElement) {
      this.minimapCanvas.parentElement.removeChild(this.minimapCanvas);
    }
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
