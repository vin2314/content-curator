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
    this.scene.fog = new THREE.FogExp2(0x060c1a, 0.00015);

    this.camera = new THREE.PerspectiveCamera(
      50,
      container.clientWidth / container.clientHeight,
      1,
      8000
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
    const segX = 300;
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

      if (h < -20) {
        r = 0.01; g = 0.02; b = 0.08;
      } else if (h < -5) {
        const t = (h + 20) / 15;
        r = 0.01 + t * 0.03; g = 0.02 + t * 0.05; b = 0.08 + t * 0.07;
      } else if (h < 10) {
        const t = (h + 5) / 15;
        r = 0.04 + t * 0.05; g = 0.07 + t * 0.08; b = 0.15 + t * 0.08;
      } else if (h < 40) {
        const t = (h - 10) / 30;
        r = 0.09 + t * 0.07; g = 0.15 + t * 0.08; b = 0.23 + t * 0.10;
      } else if (h < 80) {
        const t = (h - 40) / 40;
        r = 0.16 + t * 0.10; g = 0.23 + t * 0.06; b = 0.33 + t * 0.12;
      } else if (h < 120) {
        const t = (h - 80) / 40;
        r = 0.26 + t * 0.12; g = 0.29 + t * 0.08; b = 0.45 + t * 0.10;
      } else {
        const t = Math.min((h - 120) / 60, 1);
        r = 0.38 + t * 0.15; g = 0.37 + t * 0.12; b = 0.55 + t * 0.15;
      }

      if (steepness > 0.3) {
        const cliffT = Math.min((steepness - 0.3) * 2.0, 1);
        r = r * (1 - cliffT) + 0.22 * cliffT;
        g = g * (1 - cliffT) + 0.15 * cliffT;
        b = b * (1 - cliffT) + 0.12 * cliffT;
      }

      const contourInterval = 25;
      const contourThickness = 0.8;
      const hmod = ((h % contourInterval) + contourInterval) % contourInterval;
      const nearContour = hmod < contourThickness || (contourInterval - hmod) < contourThickness;
      if (nearContour && h > 5) {
        r = r * 0.4 + 0.15;
        g = g * 0.4 + 0.25;
        b = b * 0.4 + 0.40;
      }

      colorAttr.setXYZ(i, r, g, b);
    }
    geo.setAttribute("color", colorAttr);

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.7,
      metalness: 0.15,
      flatShading: false,
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(this.mapWidth / 2, GROUND_Y, this.mapHeight / 2);
    plane.receiveShadow = true;
    plane.name = "ground";
    this.scene.add(plane);

    this.createTerrainGridOverlay();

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
    const terrainY = this.getTerrainHeight(this.cameraTarget.x, this.cameraTarget.z);
    this.cameraTarget.y = terrainY;
    const x = this.cameraTarget.x + this.cameraDistance * Math.cos(this.cameraAngle) * Math.cos(this.cameraPhi);
    const y = terrainY + this.cameraDistance * Math.sin(this.cameraAngle);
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
    this.cameraDistance = Math.max(150, Math.min(1200, this.cameraDistance));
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
    const s = unit.size / 10;
    const metalMat = (c: THREE.Color, emit = 0.2) => new THREE.MeshStandardMaterial({
      color: c, emissive: c.clone().multiplyScalar(0.3), emissiveIntensity: emit,
      roughness: 0.3, metalness: 0.8,
    });
    const glowMat = (c: THREE.Color, intensity = 0.8) => new THREE.MeshStandardMaterial({
      color: c, emissive: c, emissiveIntensity: intensity,
      roughness: 0.1, metalness: 0.2,
    });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x333340, roughness: 0.4, metalness: 0.9 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x555566, roughness: 0.5, metalness: 0.8 });

    if (unit.faction === "federation") {
      if (unit.isWorker) {
        this.buildFedWorker(group, color, s, metalMat, glowMat, darkMetal, jointMat);
      } else if (unit.unitType === "heavy") {
        this.buildFedHeavy(group, color, s, metalMat, glowMat, darkMetal);
      } else {
        this.buildFedSoldier(group, color, s, metalMat, glowMat, darkMetal, jointMat);
      }
    } else if (unit.faction === "chaos") {
      if (unit.isWorker) {
        this.buildChaosWorker(group, color, s, metalMat, glowMat, darkMetal);
      } else if (unit.unitType === "heavy") {
        this.buildChaosHeavy(group, color, s, metalMat, glowMat, darkMetal);
      } else {
        this.buildChaosSoldier(group, color, s, metalMat, glowMat, darkMetal, jointMat);
      }
    } else {
      if (unit.isWorker) {
        this.buildCultWorker(group, color, s, metalMat, glowMat);
      } else if (unit.unitType === "heavy") {
        this.buildCultHeavy(group, color, s, metalMat, glowMat);
      } else {
        this.buildCultSoldier(group, color, s, metalMat, glowMat);
      }
    }
  }

  private buildFedWorker(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function, dark: THREE.Material, joint: THREE.Material) {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(6*s, 7*s, 5*s), metal(c));
    torso.position.y = 9*s; torso.castShadow = true; g.add(torso);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(5*s, 3*s, 4*s), dark);
    pelvis.position.y = 5*s; g.add(pelvis);

    for (const side of [-1, 1]) {
      const upperLeg = new THREE.Mesh(new THREE.BoxGeometry(1.5*s, 4*s, 1.5*s), dark);
      upperLeg.position.set(side*2*s, 3*s, 0); g.add(upperLeg);
      const lowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.6*s, 0.8*s, 3*s, 6), joint);
      lowerLeg.position.set(side*2*s, 0.5*s, 0); g.add(lowerLeg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(2*s, 0.8*s, 3*s), dark);
      foot.position.set(side*2*s, -0.5*s, 0.5*s); g.add(foot);

      const shoulder = new THREE.Mesh(new THREE.SphereGeometry(1.2*s, 6, 6), joint);
      shoulder.position.set(side*4*s, 11*s, 0); g.add(shoulder);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.2*s, 5*s, 1.2*s), dark);
      arm.position.set(side*4*s, 8*s, 0); g.add(arm);
    }

    const head = new THREE.Mesh(new THREE.BoxGeometry(4*s, 3*s, 3.5*s), metal(c));
    head.position.y = 13.5*s; head.castShadow = true; g.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(3.5*s, 1.2*s, 0.5*s), glow(new THREE.Color(0x00ccff)));
    visor.position.set(0, 13.5*s, 2*s); g.add(visor);

    const pack = new THREE.Mesh(new THREE.BoxGeometry(3*s, 4*s, 2*s), dark);
    pack.position.set(0, 10*s, -3*s); g.add(pack);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.2*s, 0.2*s, 4*s, 4), joint);
    antenna.position.set(1.5*s, 16*s, -2*s); g.add(antenna);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.6*s, 6, 6), glow(c));
    tip.position.set(1.5*s, 18*s, -2*s); g.add(tip);

    const toolArm = new THREE.Mesh(new THREE.CylinderGeometry(0.4*s, 0.6*s, 4*s, 5), metal(new THREE.Color(0xccaa33)));
    toolArm.position.set(4*s, 5*s, 1*s); toolArm.rotation.x = 0.3; g.add(toolArm);
  }

  private buildFedSoldier(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function, dark: THREE.Material, joint: THREE.Material) {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(7*s, 8*s, 5*s), metal(c));
    torso.position.y = 10*s; torso.castShadow = true; g.add(torso);

    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(7.5*s, 5*s, 1*s), metal(c.clone().multiplyScalar(1.2)));
    chestPlate.position.set(0, 11*s, 3*s); g.add(chestPlate);

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(6*s, 3*s, 4.5*s), dark);
    pelvis.position.y = 5.5*s; g.add(pelvis);

    for (const side of [-1, 1]) {
      const upperLeg = new THREE.Mesh(new THREE.BoxGeometry(2*s, 5*s, 2*s), dark);
      upperLeg.position.set(side*2.2*s, 3*s, 0); g.add(upperLeg);
      const knee = new THREE.Mesh(new THREE.SphereGeometry(1.2*s, 6, 6), joint);
      knee.position.set(side*2.2*s, 1*s, 0); g.add(knee);
      const lowerLeg = new THREE.Mesh(new THREE.BoxGeometry(1.8*s, 4*s, 1.8*s), metal(c.clone().multiplyScalar(0.7)));
      lowerLeg.position.set(side*2.2*s, -1.5*s, 0); g.add(lowerLeg);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(2.5*s, 1.5*s, 3.5*s), dark);
      boot.position.set(side*2.2*s, -3.5*s, 0.5*s); g.add(boot);

      const shoulderPad = new THREE.Mesh(new THREE.BoxGeometry(3*s, 2.5*s, 3*s), metal(c));
      shoulderPad.position.set(side*5*s, 13*s, 0); shoulderPad.castShadow = true; g.add(shoulderPad);
      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(1.5*s, 4*s, 1.5*s), dark);
      upperArm.position.set(side*5*s, 10*s, 0); g.add(upperArm);
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(1.8*s, 3.5*s, 1.8*s), metal(c.clone().multiplyScalar(0.8)));
      forearm.position.set(side*5*s, 7*s, 1*s); g.add(forearm);
    }

    const head = new THREE.Mesh(new THREE.BoxGeometry(4.5*s, 4*s, 4*s), metal(c));
    head.position.y = 16*s; head.castShadow = true; g.add(head);
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(5*s, 2*s, 4.5*s), metal(c.clone().multiplyScalar(0.9)));
    helmet.position.y = 18.5*s; g.add(helmet);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(4*s, 1.5*s, 0.5*s), glow(new THREE.Color(0x00eeff)));
    visor.position.set(0, 16*s, 2.2*s); g.add(visor);

    const rifle = new THREE.Mesh(new THREE.BoxGeometry(1*s, 1*s, 10*s), dark);
    rifle.position.set(5*s, 8*s, 5*s); g.add(rifle);
    const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.3*s, 0.5*s, 2*s, 6), glow(new THREE.Color(0x00ccff), 0.4));
    muzzle.position.set(5*s, 8*s, 10.5*s); muzzle.rotation.x = Math.PI/2; g.add(muzzle);
  }

  private buildFedHeavy(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function, dark: THREE.Material) {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(14*s, 5*s, 18*s), metal(c));
    hull.position.y = 4*s; hull.castShadow = true; g.add(hull);

    const frontSlope = new THREE.Mesh(new THREE.BoxGeometry(14*s, 3*s, 4*s), metal(c.clone().multiplyScalar(0.9)));
    frontSlope.position.set(0, 5.5*s, 10*s); frontSlope.rotation.x = -0.3; g.add(frontSlope);

    for (const side of [-1, 1]) {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(3*s, 4*s, 20*s), dark);
      tread.position.set(side*8*s, 2*s, 0); g.add(tread);
      for (let i = -3; i <= 3; i++) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(1.8*s, 1.8*s, 1*s, 8), dark);
        wheel.position.set(side*8.5*s, 2*s, i*2.5*s); wheel.rotation.z = Math.PI/2; g.add(wheel);
      }
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(1*s, 5*s, 18*s), metal(c.clone().multiplyScalar(0.7)));
      skirt.position.set(side*6*s, 3.5*s, 0); g.add(skirt);
    }

    const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(5*s, 6*s, 3*s, 10), metal(c));
    turretBase.position.y = 8*s; turretBase.castShadow = true; g.add(turretBase);
    const turretTop = new THREE.Mesh(new THREE.BoxGeometry(8*s, 3*s, 10*s), metal(c.clone().multiplyScalar(1.1)));
    turretTop.position.set(0, 10.5*s, -1*s); turretTop.castShadow = true; g.add(turretTop);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.8*s, 1.2*s, 16*s, 8), dark);
    barrel.position.set(0, 10*s, 12*s); barrel.rotation.x = Math.PI/2; g.add(barrel);
    const muzzleBrake = new THREE.Mesh(new THREE.CylinderGeometry(1.5*s, 1*s, 2*s, 8), metal(c));
    muzzleBrake.position.set(0, 10*s, 20*s); muzzleBrake.rotation.x = Math.PI/2; g.add(muzzleBrake);
    const muzzleGlow = new THREE.Mesh(new THREE.SphereGeometry(1*s, 8, 8), glow(new THREE.Color(0x00aaff)));
    muzzleGlow.position.set(0, 10*s, 21.5*s); g.add(muzzleGlow);

    const hatch = new THREE.Mesh(new THREE.CylinderGeometry(1.5*s, 1.5*s, 0.5*s, 8), metal(c.clone().multiplyScalar(0.6)));
    hatch.position.set(-2*s, 12.5*s, -3*s); g.add(hatch);

    const exhaust1 = new THREE.Mesh(new THREE.CylinderGeometry(0.8*s, 1*s, 3*s, 6), dark);
    exhaust1.position.set(3*s, 8*s, -10*s); g.add(exhaust1);
    const exhaust2 = exhaust1.clone(); exhaust2.position.set(-3*s, 8*s, -10*s); g.add(exhaust2);
    const exGlow1 = new THREE.Mesh(new THREE.SphereGeometry(0.7*s, 6, 6), glow(new THREE.Color(0x4488ff), 0.5));
    exGlow1.position.set(3*s, 9.5*s, -10*s); g.add(exGlow1);
    const exGlow2 = exGlow1.clone(); exGlow2.position.set(-3*s, 9.5*s, -10*s); g.add(exGlow2);
  }

  private buildChaosWorker(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function, dark: THREE.Material) {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(5*s, 6*s, 4*s), metal(c));
    torso.position.y = 8*s; torso.castShadow = true; g.add(torso);

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.6*s, 0.8*s, 6*s, 5), dark);
      leg.position.set(side*2*s, 3*s, 0); g.add(leg);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(1.2*s, 2*s, 4), dark);
      claw.position.set(side*2*s, -0.5*s, 0); claw.rotation.x = Math.PI; g.add(claw);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.5*s, 0.7*s, 5*s, 5), metal(c.clone().multiplyScalar(0.7)));
      arm.position.set(side*3.5*s, 8*s, 0); arm.rotation.z = side*0.4; g.add(arm);
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(2.5*s, 6, 6), metal(c));
    head.position.y = 12.5*s; g.add(head);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.8*s, 6, 6), glow(new THREE.Color(0xff3300)));
    eye.position.set(0, 12.5*s, 2*s); g.add(eye);

    const spike1 = new THREE.Mesh(new THREE.ConeGeometry(0.5*s, 3*s, 4), metal(c));
    spike1.position.set(0, 15.5*s, 0); g.add(spike1);
    const drill = new THREE.Mesh(new THREE.ConeGeometry(1*s, 4*s, 6), metal(new THREE.Color(0xaaaa44)));
    drill.position.set(3.5*s, 5*s, 2*s); drill.rotation.x = 0.5; g.add(drill);
  }

  private buildChaosSoldier(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function, dark: THREE.Material, joint: THREE.Material) {
    const torso = new THREE.Mesh(new THREE.BoxGeometry(6*s, 7*s, 5*s), metal(c));
    torso.position.y = 10*s; torso.castShadow = true; g.add(torso);

    const spineRidge = new THREE.Mesh(new THREE.BoxGeometry(1.5*s, 8*s, 1*s), metal(c.clone().multiplyScalar(0.6)));
    spineRidge.position.set(0, 10*s, -3*s); g.add(spineRidge);

    for (const side of [-1, 1]) {
      const upperLeg = new THREE.Mesh(new THREE.CylinderGeometry(1*s, 1.3*s, 5*s, 5), dark);
      upperLeg.position.set(side*2*s, 4*s, 0); g.add(upperLeg);
      const lowerLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.8*s, 1.5*s, 5*s, 5), metal(c.clone().multiplyScalar(0.6)));
      lowerLeg.position.set(side*2*s, -0.5*s, 1*s); g.add(lowerLeg);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(1.5*s, 2*s, 3), dark);
      claw.position.set(side*2*s, -3.2*s, 1.5*s); claw.rotation.x = Math.PI; g.add(claw);

      const shoulderSpike = new THREE.Mesh(new THREE.ConeGeometry(1.5*s, 4*s, 5), metal(c));
      shoulderSpike.position.set(side*5*s, 14*s, 0); g.add(shoulderSpike);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.8*s, 1*s, 5*s, 5), dark);
      arm.position.set(side*4.5*s, 9*s, 0); g.add(arm);
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(1.5*s, 3.5*s, 2*s), metal(c.clone().multiplyScalar(0.8)));
      forearm.position.set(side*4.5*s, 6*s, 1*s); g.add(forearm);
    }

    const head = new THREE.Mesh(new THREE.BoxGeometry(4*s, 3.5*s, 4*s), metal(c));
    head.position.y = 15*s; head.castShadow = true; g.add(head);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(3.5*s, 1.5*s, 2*s), dark);
    jaw.position.set(0, 13.5*s, 2*s); g.add(jaw);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.6*s, 6, 6), glow(new THREE.Color(0xff2200)));
    eyeL.position.set(-1.2*s, 15.5*s, 2.2*s); g.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.set(1.2*s, 15.5*s, 2.2*s); g.add(eyeR);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.5*s, 3*s, 4), metal(c));
    horn.position.set(0, 18*s, 0); g.add(horn);

    const gun = new THREE.Mesh(new THREE.BoxGeometry(1.2*s, 1.2*s, 8*s), dark);
    gun.position.set(4.5*s, 7*s, 5*s); g.add(gun);
    const bayonet = new THREE.Mesh(new THREE.ConeGeometry(0.4*s, 3*s, 4), metal(new THREE.Color(0xcccccc)));
    bayonet.position.set(4.5*s, 7*s, 10*s); bayonet.rotation.x = Math.PI/2; g.add(bayonet);
  }

  private buildChaosHeavy(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function, dark: THREE.Material) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(12*s, 8*s, 14*s), metal(c));
    body.position.y = 6*s; body.castShadow = true; g.add(body);

    for (const side of [-1, 1]) {
      for (const fz of [-1, 0, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(1*s, 1.5*s, 6*s, 5), dark);
        leg.position.set(side*7*s, 2*s, fz*4*s); g.add(leg);
        const clawF = new THREE.Mesh(new THREE.ConeGeometry(1.5*s, 2*s, 4), dark);
        clawF.position.set(side*7*s, -1.5*s, fz*4*s + 0.5*s); clawF.rotation.x = Math.PI; g.add(clawF);
      }
    }

    const spine = new THREE.Mesh(new THREE.BoxGeometry(4*s, 4*s, 16*s), metal(c.clone().multiplyScalar(0.7)));
    spine.position.set(0, 11*s, 0); g.add(spine);

    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.8*s, 3*s, 4), metal(c));
      spike.position.set(0, 14*s, -6*s + i*3*s); g.add(spike);
    }

    const head = new THREE.Mesh(new THREE.BoxGeometry(5*s, 4*s, 6*s), metal(c.clone().multiplyScalar(0.8)));
    head.position.set(0, 12*s, 10*s); head.castShadow = true; g.add(head);
    const maw = new THREE.Mesh(new THREE.BoxGeometry(4*s, 2*s, 3*s), dark);
    maw.position.set(0, 11*s, 13*s); g.add(maw);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.8*s, 6, 6), glow(new THREE.Color(0xff0000)));
    eyeL.position.set(-1.5*s, 13*s, 13*s); g.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.set(1.5*s, 13*s, 13*s); g.add(eyeR);

    for (const side of [-1, 1]) {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(1*s, 1.5*s, 10*s, 6), dark);
      cannon.position.set(side*6*s, 10*s, 10*s); cannon.rotation.x = Math.PI/2; g.add(cannon);
      const cGlow = new THREE.Mesh(new THREE.SphereGeometry(1.2*s, 6, 6), glow(new THREE.Color(0xff4400)));
      cGlow.position.set(side*6*s, 10*s, 15.5*s); g.add(cGlow);
    }

    const tail = new THREE.Mesh(new THREE.ConeGeometry(2*s, 8*s, 5), metal(c.clone().multiplyScalar(0.6)));
    tail.position.set(0, 6*s, -11*s); tail.rotation.x = -Math.PI/2 - 0.3; g.add(tail);
  }

  private buildCultWorker(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function) {
    const body = new THREE.Mesh(new THREE.SphereGeometry(3*s, 8, 8), metal(c));
    body.position.y = 10*s; body.castShadow = true; g.add(body);

    const robe = new THREE.Mesh(new THREE.ConeGeometry(4*s, 8*s, 8), metal(c.clone().multiplyScalar(0.7)));
    robe.position.y = 5*s; g.add(robe);

    const innerGlow = new THREE.Mesh(new THREE.SphereGeometry(2*s, 8, 8), glow(c, 0.4));
    innerGlow.position.y = 10*s; g.add(innerGlow);

    const hood = new THREE.Mesh(new THREE.SphereGeometry(2.5*s, 8, 6, 0, Math.PI*2, 0, Math.PI/2), metal(c.clone().multiplyScalar(0.6)));
    hood.position.y = 13*s; g.add(hood);

    const faceGlow = new THREE.Mesh(new THREE.PlaneGeometry(2*s, 1.5*s), glow(new THREE.Color(0xcc88ff)));
    faceGlow.position.set(0, 12*s, 2.5*s); g.add(faceGlow);

    const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(3.5*s, 0.3*s, 8, 16), glow(c, 0.6));
    hoverRing.position.y = 1*s; hoverRing.rotation.x = Math.PI/2; g.add(hoverRing);

    for (const side of [-1, 1]) {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.8*s, 8, 8), glow(c));
      orb.position.set(side*4*s, 8*s, 0); g.add(orb);
    }
  }

  private buildCultSoldier(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function) {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(3*s, 4*s, 8*s, 8), metal(c));
    torso.position.y = 9*s; torso.castShadow = true; g.add(torso);

    const shoulderOrbs: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const shoulderPlate = new THREE.Mesh(new THREE.BoxGeometry(2*s, 5*s, 3*s), metal(c.clone().multiplyScalar(0.8)));
      shoulderPlate.position.set(side*4.5*s, 12*s, 0); g.add(shoulderPlate);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1.2*s, 8, 8), glow(c));
      orb.position.set(side*4.5*s, 15*s, 0); g.add(orb);
      shoulderOrbs.push(orb);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.6*s, 1*s, 5*s, 6), metal(c.clone().multiplyScalar(0.6)));
      arm.position.set(side*4.5*s, 8*s, 0); g.add(arm);
    }

    const robe = new THREE.Mesh(new THREE.ConeGeometry(5*s, 7*s, 8), metal(c.clone().multiplyScalar(0.5)));
    robe.position.y = 2.5*s; g.add(robe);

    const hoverRing = new THREE.Mesh(new THREE.TorusGeometry(4*s, 0.4*s, 8, 16), glow(c, 0.5));
    hoverRing.position.y = 0.5*s; hoverRing.rotation.x = Math.PI/2; g.add(hoverRing);

    const head = new THREE.Mesh(new THREE.OctahedronGeometry(3*s, 0), metal(c));
    head.position.y = 16*s; head.castShadow = true; g.add(head);
    const eyeGlow = new THREE.Mesh(new THREE.SphereGeometry(1*s, 8, 8), glow(new THREE.Color(0xeeccff)));
    eyeGlow.position.set(0, 16*s, 2.5*s); g.add(eyeGlow);

    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.3*s, 0.3*s, 14*s, 6), metal(c.clone().multiplyScalar(0.7)));
    staff.position.set(4.5*s, 6*s, 2*s); g.add(staff);
    const staffOrb = new THREE.Mesh(new THREE.SphereGeometry(1*s, 8, 8), glow(new THREE.Color(0xff88ff)));
    staffOrb.position.set(4.5*s, 13.5*s, 2*s); g.add(staffOrb);
  }

  private buildCultHeavy(g: THREE.Group, c: THREE.Color, s: number, metal: Function, glow: Function) {
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(5*s, 1), metal(c));
    core.position.y = 10*s; core.castShadow = true; g.add(core);

    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(3*s, 12, 12), glow(c, 0.6));
    innerCore.position.y = 10*s; g.add(innerCore);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(3*s, 12*s, 3*s), metal(c.clone().multiplyScalar(0.7)));
      arm.position.set(side*7*s, 10*s, 0); g.add(arm);
      const fist = new THREE.Mesh(new THREE.SphereGeometry(2.5*s, 8, 8), metal(c));
      fist.position.set(side*7*s, 3*s, 0); fist.castShadow = true; g.add(fist);
      const fistGlow = new THREE.Mesh(new THREE.SphereGeometry(1.5*s, 8, 8), glow(c, 0.4));
      fistGlow.position.set(side*7*s, 3*s, 0); g.add(fistGlow);

      const floatShard = new THREE.Mesh(new THREE.OctahedronGeometry(1.5*s, 0), glow(c, 0.7));
      floatShard.position.set(side*5*s, 17*s, 0); floatShard.rotation.y = Math.PI/4; g.add(floatShard);
    }

    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry((4 + i * 1.5)*s, 0.3*s, 8, 24), glow(c, 0.3 + i*0.1));
      ring.position.y = (6 + i*4)*s;
      ring.rotation.x = Math.PI/2 + (i-1)*0.2;
      ring.rotation.z = i * 0.5;
      g.add(ring);
    }

    const head = new THREE.Mesh(new THREE.SphereGeometry(3*s, 8, 8), metal(c.clone().multiplyScalar(1.2)));
    head.position.y = 16*s; head.castShadow = true; g.add(head);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.8*s, 6, 6), glow(new THREE.Color(0xffaaff)));
    eyeL.position.set(-1.5*s, 16.5*s, 2.5*s); g.add(eyeL);
    const eyeR = eyeL.clone(); eyeR.position.set(1.5*s, 16.5*s, 2.5*s); g.add(eyeR);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(2*s, 5*s, 6), glow(c, 0.5));
    crown.position.y = 20*s; g.add(crown);

    const hoverDisc = new THREE.Mesh(new THREE.CylinderGeometry(6*s, 7*s, 1*s, 12), metal(c.clone().multiplyScalar(0.5)));
    hoverDisc.position.y = -0.5*s; g.add(hoverDisc);
    const discGlow = new THREE.Mesh(new THREE.TorusGeometry(6.5*s, 0.5*s, 8, 20), glow(c, 0.7));
    discGlow.position.y = -0.5*s; discGlow.rotation.x = Math.PI/2; g.add(discGlow);
  }

  private createBuildingMesh(group: THREE.Group, building: Building) {
    const color = hexToColor(building.color);
    const s = building.size;
    const metal = (c: THREE.Color, emit = 0.2) => new THREE.MeshStandardMaterial({
      color: c, emissive: c.clone().multiplyScalar(0.3), emissiveIntensity: emit,
      roughness: 0.3, metalness: 0.8,
    });
    const glw = (c: THREE.Color, intensity = 0.8) => new THREE.MeshStandardMaterial({
      color: c, emissive: c, emissiveIntensity: intensity,
      roughness: 0.1, metalness: 0.2,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x333340, roughness: 0.4, metalness: 0.9 });

    if (building.faction === "federation") {
      this.buildFedBuilding(group, building.buildingType, color, s, metal, glw, dark);
    } else if (building.faction === "chaos") {
      this.buildChaosBuilding(group, building.buildingType, color, s, metal, glw, dark);
    } else {
      this.buildCultBuilding(group, building.buildingType, color, s, metal, glw, dark);
    }
  }

  private buildFedBuilding(g: THREE.Group, type: string, c: THREE.Color, s: number, metal: Function, glw: Function, dark: THREE.Material) {
    if (type === "base") {
      const platform = new THREE.Mesh(new THREE.CylinderGeometry(s*1.1, s*1.2, 3, 12), metal(c.clone().multiplyScalar(0.6)));
      platform.position.y = 1.5; platform.castShadow = true; g.add(platform);

      const mainBody = new THREE.Mesh(new THREE.CylinderGeometry(s*0.8, s*0.9, 16, 12), metal(c));
      mainBody.position.y = 11; mainBody.castShadow = true; g.add(mainBody);

      for (const angle of [0, Math.PI/2, Math.PI, Math.PI*1.5]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(4, 18, 6), metal(c.clone().multiplyScalar(0.8)));
        buttress.position.set(Math.cos(angle)*s*0.85, 10, Math.sin(angle)*s*0.85);
        buttress.rotation.y = -angle; buttress.castShadow = true; g.add(buttress);
      }

      const dome = new THREE.Mesh(new THREE.SphereGeometry(s*0.55, 12, 8, 0, Math.PI*2, 0, Math.PI/2),
        new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(1.2), emissive: c, emissiveIntensity: 0.3, roughness: 0.2, metalness: 0.8, transparent: true, opacity: 0.7 }));
      dome.position.y = 19; g.add(dome);

      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 12, 4), dark);
      antenna.position.y = 28; g.add(antenna);
      const dish = new THREE.Mesh(new THREE.SphereGeometry(4, 8, 6, 0, Math.PI*2, 0, Math.PI/3), metal(c));
      dish.position.set(0, 34, 0); dish.rotation.x = Math.PI; g.add(dish);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.5, 8, 8), glw(new THREE.Color(0x00aaff)));
      beacon.position.y = 35; g.add(beacon);

      const ring = new THREE.Mesh(new THREE.TorusGeometry(s*0.6, 1, 8, 24), glw(c, 0.5));
      ring.position.y = 19; ring.rotation.x = Math.PI/2; g.add(ring);
    } else if (type === "barracks") {
      const base = new THREE.Mesh(new THREE.BoxGeometry(s*1.6, 4, s*1.6), metal(c.clone().multiplyScalar(0.6)));
      base.position.y = 2; base.castShadow = true; g.add(base);

      const mainWall = new THREE.Mesh(new THREE.BoxGeometry(s*1.5, 18, s*1.5), metal(c));
      mainWall.position.y = 13; mainWall.castShadow = true; g.add(mainWall);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(s*1.7, 2, s*1.7), metal(c.clone().multiplyScalar(0.8)));
      roof.position.y = 23; g.add(roof);

      for (const side of [-1, 1]) {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.5, 26, 8), metal(c.clone().multiplyScalar(0.9)));
        tower.position.set(side*s*0.7, 13, side*s*0.7); tower.castShadow = true; g.add(tower);
        const towerTop = new THREE.Mesh(new THREE.ConeGeometry(3.5, 5, 8), metal(c));
        towerTop.position.set(side*s*0.7, 28, side*s*0.7); g.add(towerTop);
      }

      const door = new THREE.Mesh(new THREE.BoxGeometry(s*0.4, 12, 1), new THREE.MeshStandardMaterial({ color: 0x111122, emissive: c, emissiveIntensity: 0.15 }));
      door.position.set(0, 8, s*0.76); g.add(door);
      const doorGlow = new THREE.Mesh(new THREE.BoxGeometry(s*0.42, 12.5, 0.5), glw(c, 0.3));
      doorGlow.position.set(0, 8, s*0.78); g.add(doorGlow);

      const emblem = new THREE.Mesh(new THREE.SphereGeometry(2.5, 8, 8), glw(new THREE.Color(0x0088ff)));
      emblem.position.set(0, 20, s*0.76); g.add(emblem);
    } else {
      const foundation = new THREE.Mesh(new THREE.BoxGeometry(s*1.8, 3, s*2), metal(c.clone().multiplyScalar(0.5)));
      foundation.position.y = 1.5; foundation.castShadow = true; g.add(foundation);

      const mainHall = new THREE.Mesh(new THREE.BoxGeometry(s*1.6, 14, s*1.8), metal(c));
      mainHall.position.y = 10; mainHall.castShadow = true; g.add(mainHall);

      const bay = new THREE.Mesh(new THREE.BoxGeometry(s*1, 10, 2), new THREE.MeshStandardMaterial({ color: 0x111122, emissive: c, emissiveIntensity: 0.15 }));
      bay.position.set(0, 7, s*0.91); g.add(bay);
      const bayGlow = new THREE.Mesh(new THREE.BoxGeometry(s*1.02, 10.2, 0.5), glw(c, 0.3));
      bayGlow.position.set(0, 7, s*0.93); g.add(bayGlow);

      const crane = new THREE.Mesh(new THREE.BoxGeometry(2, 20, 2), dark);
      crane.position.set(s*0.7, 17, -s*0.5); g.add(crane);
      const craneArm = new THREE.Mesh(new THREE.BoxGeometry(18, 2, 2), dark);
      craneArm.position.set(s*0.7-5, 28, -s*0.5); g.add(craneArm);

      const chimney1 = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 3.5, 18, 8), dark);
      chimney1.position.set(-s*0.5, 18, -s*0.6); chimney1.castShadow = true; g.add(chimney1);
      const chimneyGlow = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 8), glw(new THREE.Color(0x4488ff)));
      chimneyGlow.position.set(-s*0.5, 28, -s*0.6); g.add(chimneyGlow);

      const pipe1 = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 12, 6), dark);
      pipe1.position.set(s*0.8, 8, 0); pipe1.rotation.z = Math.PI/2; g.add(pipe1);
    }
  }

  private buildChaosBuilding(g: THREE.Group, type: string, c: THREE.Color, s: number, metal: Function, glw: Function, dark: THREE.Material) {
    if (type === "base") {
      const platform = new THREE.Mesh(new THREE.BoxGeometry(s*2, 3, s*2), metal(c.clone().multiplyScalar(0.5)));
      platform.position.y = 1.5; platform.castShadow = true; g.add(platform);

      const tower = new THREE.Mesh(new THREE.CylinderGeometry(s*0.5, s*0.8, 24, 8), metal(c));
      tower.position.y = 14; tower.castShadow = true; g.add(tower);

      for (const angle of [0, Math.PI*0.6, Math.PI*1.2, Math.PI*1.8]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(5, 16, s*0.8), metal(c.clone().multiplyScalar(0.7)));
        wing.position.set(Math.cos(angle)*s*0.7, 10, Math.sin(angle)*s*0.7);
        wing.rotation.y = -angle; wing.castShadow = true; g.add(wing);
        const spike = new THREE.Mesh(new THREE.ConeGeometry(2, 8, 4), metal(c));
        spike.position.set(Math.cos(angle)*s*0.7, 22, Math.sin(angle)*s*0.7); g.add(spike);
      }

      const core = new THREE.Mesh(new THREE.SphereGeometry(s*0.35, 8, 8), glw(new THREE.Color(0xff2200)));
      core.position.y = 26; g.add(core);

      const topSpike = new THREE.Mesh(new THREE.ConeGeometry(3, 10, 5), metal(c));
      topSpike.position.y = 33; g.add(topSpike);
    } else if (type === "barracks") {
      const base = new THREE.Mesh(new THREE.BoxGeometry(s*1.6, 4, s*1.6), metal(c.clone().multiplyScalar(0.5)));
      base.position.y = 2; g.add(base);

      const walls = new THREE.Mesh(new THREE.BoxGeometry(s*1.4, 16, s*1.4), metal(c));
      walls.position.y = 12; walls.castShadow = true; g.add(walls);

      for (const corner of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(1.5, 6, 4), metal(c));
        spike.position.set(corner[0]*s*0.65, 23, corner[1]*s*0.65); g.add(spike);
      }

      const maw = new THREE.Mesh(new THREE.BoxGeometry(s*0.5, 10, 2), dark);
      maw.position.set(0, 7, s*0.71); g.add(maw);
      const eyeL = new THREE.Mesh(new THREE.SphereGeometry(1.5, 6, 6), glw(new THREE.Color(0xff0000)));
      eyeL.position.set(-s*0.15, 16, s*0.71); g.add(eyeL);
      const eyeR = eyeL.clone(); eyeR.position.set(s*0.15, 16, s*0.71); g.add(eyeR);

      const chains = new THREE.Mesh(new THREE.TorusGeometry(s*0.5, 0.5, 6, 12), dark);
      chains.position.y = 10; chains.rotation.x = Math.PI/2; g.add(chains);
    } else {
      const base = new THREE.Mesh(new THREE.BoxGeometry(s*1.8, 4, s*2), metal(c.clone().multiplyScalar(0.5)));
      base.position.y = 2; g.add(base);

      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(s*1.6, 14, s*1.8), metal(c));
      mainBody.position.y = 11; mainBody.castShadow = true; g.add(mainBody);

      const vats: [number, number][] = [[-s*0.3, -s*0.4], [s*0.3, -s*0.4]];
      for (const [vx, vz] of vats) {
        const vat = new THREE.Mesh(new THREE.CylinderGeometry(4, 5, 12, 8), dark);
        vat.position.set(vx, 8, vz); g.add(vat);
        const liquid = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 4.5, 10, 8),
          new THREE.MeshStandardMaterial({ color: 0x00ff44, emissive: new THREE.Color(0x00ff44), emissiveIntensity: 0.6, transparent: true, opacity: 0.4 }));
        liquid.position.set(vx, 8, vz); g.add(liquid);
      }

      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, s*1.2, 6), dark);
      pipe.position.set(0, 18, -s*0.5); pipe.rotation.z = Math.PI/2; g.add(pipe);

      const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(2, 3, 10, 6), dark);
      exhaust.position.set(s*0.6, 18, s*0.5); g.add(exhaust);
      const smoke = new THREE.Mesh(new THREE.SphereGeometry(2.5, 6, 6), glw(new THREE.Color(0xff4400), 0.5));
      smoke.position.set(s*0.6, 24, s*0.5); g.add(smoke);

      const maw = new THREE.Mesh(new THREE.BoxGeometry(s*0.8, 8, 2), dark);
      maw.position.set(0, 6, s*0.91); g.add(maw);
    }
  }

  private buildCultBuilding(g: THREE.Group, type: string, c: THREE.Color, s: number, metal: Function, glw: Function, dark: THREE.Material) {
    if (type === "base") {
      const platform = new THREE.Mesh(new THREE.CylinderGeometry(s*1.1, s*1.2, 2, 16), metal(c.clone().multiplyScalar(0.5)));
      platform.position.y = 1; g.add(platform);

      const pylons: [number, number][] = [];
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const px = Math.cos(angle) * s * 0.85;
        const pz = Math.sin(angle) * s * 0.85;
        pylons.push([px, pz]);
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(3, 20, 3), metal(c.clone().multiplyScalar(0.7)));
        pylon.position.set(px, 12, pz); pylon.castShadow = true; g.add(pylon);
        const pylonOrb = new THREE.Mesh(new THREE.SphereGeometry(2, 8, 8), glw(c, 0.6));
        pylonOrb.position.set(px, 23, pz); g.add(pylonOrb);
      }

      const centralCore = new THREE.Mesh(new THREE.OctahedronGeometry(s*0.35, 1), glw(c, 0.5));
      centralCore.position.y = 16; g.add(centralCore);

      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(s*(0.3 + i*0.15), 0.5, 8, 24), glw(c, 0.3));
        ring.position.y = 16; ring.rotation.x = Math.PI/2 + i*0.4; ring.rotation.z = i*0.8; g.add(ring);
      }

      const crown = new THREE.Mesh(new THREE.ConeGeometry(4, 8, 6), glw(c, 0.4));
      crown.position.y = 28; g.add(crown);
    } else if (type === "barracks") {
      const gate = new THREE.Mesh(new THREE.TorusGeometry(s*0.6, 3, 8, 16), metal(c));
      gate.position.y = s*0.6 + 2; gate.castShadow = true; g.add(gate);

      const gateInner = new THREE.Mesh(new THREE.TorusGeometry(s*0.45, 1.5, 8, 16), glw(c, 0.5));
      gateInner.position.y = s*0.6 + 2; g.add(gateInner);

      const portal = new THREE.Mesh(new THREE.CircleGeometry(s*0.4, 16),
        new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.8, transparent: true, opacity: 0.4, side: THREE.DoubleSide }));
      portal.position.y = s*0.6 + 2; g.add(portal);

      for (const side of [-1, 1]) {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(4, s*1.2 + 4, 4), metal(c.clone().multiplyScalar(0.7)));
        pillar.position.set(side*s*0.65, (s*1.2+4)/2, 0); pillar.castShadow = true; g.add(pillar);
        const pillarOrb = new THREE.Mesh(new THREE.SphereGeometry(2.5, 8, 8), glw(c));
        pillarOrb.position.set(side*s*0.65, s*1.2+5, 0); g.add(pillarOrb);
      }

      const base = new THREE.Mesh(new THREE.BoxGeometry(s*1.6, 3, s*0.8), metal(c.clone().multiplyScalar(0.5)));
      base.position.y = 1.5; g.add(base);
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(s*0.9, s*1, 4, 10), metal(c.clone().multiplyScalar(0.5)));
      base.position.y = 2; g.add(base);

      const forge = new THREE.Mesh(new THREE.CylinderGeometry(s*0.6, s*0.7, 14, 10), metal(c));
      forge.position.y = 11; forge.castShadow = true; g.add(forge);

      const crystalCore = new THREE.Mesh(new THREE.OctahedronGeometry(s*0.25, 0), glw(new THREE.Color(0xff66ff), 0.8));
      crystalCore.position.y = 22; g.add(crystalCore);

      for (let i = 0; i < 4; i++) {
        const angle = (i / 4) * Math.PI * 2;
        const arm = new THREE.Mesh(new THREE.BoxGeometry(2, 2, s*0.6), metal(c.clone().multiplyScalar(0.7)));
        arm.position.set(Math.cos(angle)*s*0.5, 18, Math.sin(angle)*s*0.5);
        arm.rotation.y = -angle; g.add(arm);
        const armOrb = new THREE.Mesh(new THREE.SphereGeometry(2, 6, 6), glw(c, 0.5));
        armOrb.position.set(Math.cos(angle)*s*0.75, 18, Math.sin(angle)*s*0.75); g.add(armOrb);
      }

      const ring = new THREE.Mesh(new THREE.TorusGeometry(s*0.5, 0.8, 8, 20), glw(c, 0.4));
      ring.position.y = 18; ring.rotation.x = Math.PI/2; g.add(ring);

      const bay = new THREE.Mesh(new THREE.BoxGeometry(s*0.5, 8, 2), dark);
      bay.position.set(0, 6, s*0.71); g.add(bay);
      const bayGlow = new THREE.Mesh(new THREE.BoxGeometry(s*0.52, 8.2, 0.5), glw(c, 0.3));
      bayGlow.position.set(0, 6, s*0.73); g.add(bayGlow);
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
