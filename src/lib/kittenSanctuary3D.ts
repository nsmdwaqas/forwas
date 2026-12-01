import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type KittenSceneMode = 'idle' | 'kiss' | 'hug' | 'sleep';
export type ISTSkyPhase = 'morning' | 'day' | 'sunset' | 'night';
export type KittenId = 'waqas' | 'shajer';
export type KittenZone = 'head' | 'body';

export interface KittenTapEvent {
  kitten: KittenId;
  zone: KittenZone;
  mode: KittenSceneMode;
}

export interface KittenSanctuaryOptions {
  container: HTMLElement;
  initialMode: KittenSceneMode;
  initialSkyPhase: ISTSkyPhase;
  initialSunProgress: number; // 0..1 across day/night arc
  onTapKitten?: (event: KittenTapEvent) => void;
  onReady?: () => void;
}

export interface KittenSanctuaryController {
  setMode: (mode: KittenSceneMode) => void;
  setSkyState: (phase: ISTSkyPhase, sunProgress: number) => void;
  triggerCelebration: (kind: 'kiss' | 'hug' | 'sleep' | 'wake') => void;
  dispose: () => void;
}

interface KittenRig {
  id: KittenId;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftEar: THREE.Group;
  rightEar: THREE.Group;
  leftEyelid: THREE.Mesh;
  rightEyelid: THREE.Mesh;
  leftHappyArc: THREE.Mesh;
  rightHappyArc: THREE.Mesh;
  leftBlush: THREE.Mesh;
  rightBlush: THREE.Mesh;
  leftPaw: THREE.Group;
  rightPaw: THREE.Group;
  tailPivot: THREE.Group;
  shadowMesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  baseRotY: number;
  // Dynamic spring/reaction states
  hopTimer: number;
  petTimer: number;
  earWiggleTimer: number;
  blinkTimer: number;
  nextBlinkAt: number;
  nextEarTwitchAt: number;
  blushLevel: number;
}

interface HeartParticle {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  life: number;
  vel: THREE.Vector3;
  spin: THREE.Vector3;
  baseScale: number;
  swayPhase: number;
}

interface ZzzParticle {
  sprite: THREE.Sprite;
  active: boolean;
  age: number;
  life: number;
  startX: number;
  startY: number;
  startZ: number;
  driftX: number;
  baseScale: number;
}

// Module-scope reusable scratch objects (zero per-frame GC churn)
const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _targetSkyTop = new THREE.Color();
const _targetSkyBottom = new THREE.Color();
const _targetDirColor = new THREE.Color();
const _targetHemiSky = new THREE.Color();
const _targetHemiGround = new THREE.Color();
const _targetFogColor = new THREE.Color();
const _worldPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen/i.test(gpu);
  } catch {
    return false;
  }
}

function createFurTexture(
  baseHex: string,
  accentHex: string,
  stripeHex: string | null,
  maxAniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.65, accentHex);
    grad.addColorStop(1, baseHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle soft tabby bands for cream-ginger Waqas
    if (stripeHex) {
      ctx.fillStyle = stripeHex;
      ctx.globalAlpha = 0.28;
      for (let i = 0; i < 6; i++) {
        const y = 24 + i * 38;
        ctx.beginPath();
        ctx.ellipse(128, y, 92, 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Fine plush velvet fur grain strokes
    for (let i = 0; i < 1600; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(120,75,55,0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 3, y + 4 + Math.random() * 5);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWoodTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#6c4938';
    ctx.fillRect(0, 0, 512, 512);

    const plankCount = 8;
    const plankH = 512 / plankCount;
    for (let p = 0; p < plankCount; p++) {
      const y = p * plankH;
      const shade = 0.92 + (p % 3) * 0.05;
      ctx.fillStyle = `rgb(${Math.round(118 * shade)}, ${Math.round(80 * shade)}, ${Math.round(62 * shade)})`;
      ctx.fillRect(0, y, 512, plankH - 2);

      // Subtle wood grain waves
      ctx.strokeStyle = 'rgba(65, 38, 25, 0.22)';
      ctx.lineWidth = 1.4;
      for (let g = 0; g < 9; g++) {
        const gy = y + 5 + g * (plankH / 10);
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.bezierCurveTo(170, gy + 3, 340, gy - 3, 512, gy + 1);
        ctx.stroke();
      }

      // Plank seam
      ctx.fillStyle = 'rgba(42, 22, 16, 0.55)';
      ctx.fillRect(0, y + plankH - 2, 512, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

function createRugTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 256;
    const cy = 256;
    const grad = ctx.createRadialGradient(cx, cy, 18, cx, cy, 256);
    grad.addColorStop(0, '#f3d5dc');
    grad.addColorStop(0.55, '#dfa4b4');
    grad.addColorStop(0.84, '#c77c94');
    grad.addColorStop(0.92, '#f9e3cf');
    grad.addColorStop(1, '#b66882');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concentric woven stitch rings
    ctx.strokeStyle = 'rgba(255, 245, 247, 0.28)';
    ctx.lineWidth = 3;
    for (let r = 36; r <= 232; r += 28) {
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, 'rgba(32, 12, 24, 0.52)');
    grad.addColorStop(0.6, 'rgba(32, 12, 24, 0.22)');
    grad.addColorStop(1, 'rgba(32, 12, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHeartGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.34);
  shape.bezierCurveTo(0.05, -0.26, 0.42, -0.02, 0.42, 0.22);
  shape.bezierCurveTo(0.42, 0.42, 0.22, 0.5, 0.08, 0.36);
  shape.bezierCurveTo(0.03, 0.31, 0.01, 0.26, 0, 0.23);
  shape.bezierCurveTo(-0.01, 0.26, -0.03, 0.31, -0.08, 0.36);
  shape.bezierCurveTo(-0.22, 0.5, -0.42, 0.42, -0.42, 0.22);
  shape.bezierCurveTo(-0.42, -0.02, -0.05, -0.26, 0, -0.34);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.07,
    bevelThickness: 0.07,
    curveSegments: 20
  });
  geom.center();
  return geom;
}

function createZzzTexture(glyph: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 128, 128);
    ctx.shadowColor = 'rgba(253, 224, 71, 0.85)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'italic 700 84px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrescentMoonGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, 0.32, 0.45, Math.PI * 2 - 0.45, false);
  shape.absarc(0.14, 0.05, 0.26, Math.PI * 2 - 0.55, 0.55, true);
  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSize: 0.02,
    bevelThickness: 0.02,
    curveSegments: 24
  });
  geom.center();
  return geom;
}

const WINDOW_SKY_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const WINDOW_SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTopColor;
  uniform vec3 uBottomColor;
  uniform float uStarAmount;
  uniform float uTime;
  varying vec2 vUv;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  void main() {
    vec3 sky = mix(uBottomColor, uTopColor, smoothstep(0.0, 1.0, vUv.y));

    // Twinkling stars visible at night / dusk
    if (uStarAmount > 0.02) {
      vec2 grid = vUv * vec2(26.0, 22.0);
      vec2 id = floor(grid);
      vec2 f = fract(grid) - 0.5;
      float n = hash21(id);
      if (n > 0.86) {
        vec2 offset = vec2(hash21(id + 7.1) - 0.5, hash21(id + 13.7) - 0.5) * 0.55;
        float d = length(f - offset);
        float twinkle = 0.55 + 0.45 * sin(uTime * (2.2 + n * 4.0) + n * 40.0);
        float star = smoothstep(0.095, 0.01, d) * twinkle * smoothstep(0.12, 0.45, vUv.y);
        sky += vec3(1.0, 0.96, 0.86) * star * uStarAmount * 1.15;
      }
    }

    gl_FragColor = vec4(sky, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function mountKittenSanctuary3D(
  options: KittenSanctuaryOptions
): KittenSanctuaryController | null {
  const {
    container,
    initialMode,
    initialSkyPhase,
    initialSunProgress,
    onTapKitten,
    onReady
  } = options;

  const isSoftwareGl = detectSoftwareWebGL();
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch {
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'none';
  container.innerHTML = '';
  container.appendChild(canvas);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x281828);
  scene.fog = new THREE.FogExp2(0x281828, 0.045);

  // Studio environment reflection via RoomEnvironment (mandatory for PBR sheen & glossy eyes/charms)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 45);
  camera.position.set(0, 1.95, 4.95);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0.72, 0.05);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.enablePan = false;
  controls.minDistance = 3.1;
  controls.maxDistance = 6.3;
  controls.minPolarAngle = Math.PI * 0.24;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minAzimuthAngle = -Math.PI * 0.34;
  controls.maxAzimuthAngle = Math.PI * 0.34;
  controls.update();

  // Track resources for clean disposal
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTexs.push(t);
    return t;
  };

  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const shadowTex = trackTex(createContactShadowTexture());
  const woodTex = trackTex(createWoodTexture(maxAniso));
  const rugTex = trackTex(createRugTexture(maxAniso));
  const waqasFurTex = trackTex(createFurTexture('#f7d7b3', '#ebb178', '#d98a4c', maxAniso));
  const shajerFurTex = trackTex(createFurTexture('#fffaf7', '#fce8ef', null, maxAniso));

  // =========================================================================
  // LIGHTING RIG (3-point balanced studio + live IST sunlight/moonlight + lamp)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0xfff1f5, 0x4c2d3f, 0.92);
  scene.add(hemiLight);

  const windowDirLight = new THREE.DirectionalLight(0xfff0d4, 1.75);
  windowDirLight.position.set(1.6, 4.2, -2.5);
  windowDirLight.castShadow = !isSoftwareGl;
  windowDirLight.shadow.mapSize.set(1024, 1024);
  windowDirLight.shadow.camera.near = 0.5;
  windowDirLight.shadow.camera.far = 16;
  windowDirLight.shadow.camera.left = -4.2;
  windowDirLight.shadow.camera.right = 4.2;
  windowDirLight.shadow.camera.top = 4.2;
  windowDirLight.shadow.camera.bottom = -4.2;
  windowDirLight.shadow.bias = -0.0005;
  windowDirLight.shadow.normalBias = 0.025;
  scene.add(windowDirLight);

  // Soft warm front key fill so kittens' faces are always adorable and legible
  const frontFillLight = new THREE.DirectionalLight(0xffe9ef, 0.95);
  frontFillLight.position.set(-1.8, 2.8, 4.2);
  scene.add(frontFillLight);

  // Bedside lamp warm point light
  const lampPointLight = new THREE.PointLight(0xffb86c, 1.8, 8.5, 1.8);
  lampPointLight.position.set(-2.35, 1.48, -1.65);
  scene.add(lampPointLight);

  // Romantic pink-gold aura light activated during Kiss / Hug
  const romanceGlowLight = new THREE.PointLight(0xfb7185, 0.0, 5.5, 1.8);
  romanceGlowLight.position.set(0, 1.35, 0.35);
  scene.add(romanceGlowLight);

  // =========================================================================
  // COZY ROMANTIC BEDROOM ENVIRONMENT
  // =========================================================================
  const roomGroup = new THREE.Group();
  scene.add(roomGroup);

  // Oak wooden floor (y = 0)
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.68,
      metalness: 0.05
    })
  );
  const floorMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(10, 9)), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.receiveShadow = true;
  roomGroup.add(floorMesh);

  // Soft blush-ivory bedroom walls (back wall has window opening around x: -1.3..1.3, y: 1.35..3.45)
  const wallMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf4e3e8,
      roughness: 0.88,
      metalness: 0.02
    })
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff8f6,
      roughness: 0.55,
      metalness: 0.06
    })
  );

  // Back wall built from 4 panels framing the real window recess
  const wallZ = -2.65;
  const backBottom = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 1.35, 0.18)), wallMat);
  backBottom.position.set(0, 0.675, wallZ);
  backBottom.receiveShadow = true;
  roomGroup.add(backBottom);

  const backTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(10, 1.75, 0.18)), wallMat);
  backTop.position.set(0, 4.325, wallZ);
  roomGroup.add(backTop);

  const backLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.7, 2.1, 0.18)), wallMat);
  backLeft.position.set(-3.15, 2.4, wallZ);
  backLeft.receiveShadow = true;
  roomGroup.add(backLeft);

  const backRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.7, 2.1, 0.18)), wallMat);
  backRight.position.set(3.15, 2.4, wallZ);
  backRight.receiveShadow = true;
  roomGroup.add(backRight);

  // Side walls to keep room cozy when orbiting
  const leftWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 5.2, 9)), wallMat);
  leftWall.position.set(-4.6, 2.6, 1.2);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 5.2, 9)), wallMat);
  rightWall.position.set(4.6, 2.6, 1.2);
  rightWall.receiveShadow = true;
  roomGroup.add(rightWall);

  // Crisp ivory baseboards
  const baseboardBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(9.4, 0.16, 0.08)), trimMat);
  baseboardBack.position.set(0, 0.08, wallZ + 0.11);
  roomGroup.add(baseboardBack);

  // =========================================================================
  // FRAMED WINDOW + LIVE IST SKY, SUN, CLOUDS, CRESCENT MOON & STARS
  // =========================================================================
  const windowFrameGroup = new THREE.Group();
  windowFrameGroup.position.set(0, 2.4, wallZ + 0.04);
  roomGroup.add(windowFrameGroup);

  // Outer window casing + sill
  const sill = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.96, 0.11, 0.32)), trimMat);
  sill.position.set(0, -1.07, 0.08);
  sill.castShadow = true;
  sill.receiveShadow = true;
  windowFrameGroup.add(sill);

  const topFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.86, 0.12, 0.22)), trimMat);
  topFrame.position.set(0, 1.07, 0.04);
  windowFrameGroup.add(topFrame);

  const leftFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 2.16, 0.22)), trimMat);
  leftFrame.position.set(-1.36, 0, 0.04);
  windowFrameGroup.add(leftFrame);

  const rightFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 2.16, 0.22)), trimMat);
  rightFrame.position.set(1.36, 0, 0.04);
  windowFrameGroup.add(rightFrame);

  // Window mullions (cross panes)
  const mullionV = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 2.08, 0.08)), trimMat);
  mullionV.position.set(0, 0, 0.04);
  windowFrameGroup.add(mullionV);

  const mullionH = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.68, 0.055, 0.08)), trimMat);
  mullionH.position.set(0, 0.05, 0.04);
  windowFrameGroup.add(mullionH);

  // Soft sheer blush-rose curtains framing the window
  const curtainMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4c6d4,
      roughness: 0.78,
      metalness: 0.0,
      sheen: 0.75,
      sheenColor: new THREE.Color(0xfff1f5),
      sheenRoughness: 0.55
    })
  );
  const curtainRod = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 3.6, 16)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xe2b979, metalness: 0.75, roughness: 0.25 }))
  );
  curtainRod.rotation.z = Math.PI / 2;
  curtainRod.position.set(0, 1.24, 0.18);
  windowFrameGroup.add(curtainRod);

  [-1.56, 1.56].forEach((cx) => {
    const drape = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.26, 2.65, 16)), curtainMat);
    drape.scale.set(1.0, 1.0, 0.45);
    drape.position.set(cx, -0.05, 0.18);
    windowFrameGroup.add(drape);
  });

  // Live IST Sky plane behind window
  const skyUniforms = {
    uTopColor: { value: new THREE.Color(0x4b93e0) },
    uBottomColor: { value: new THREE.Color(0xdbeeff) },
    uStarAmount: { value: 0.0 },
    uTime: { value: 0.0 }
  };
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: WINDOW_SKY_VERTEX,
      fragmentShader: WINDOW_SKY_FRAGMENT
    })
  );
  const skyBackdrop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(4.4, 3.3)), skyMat);
  skyBackdrop.position.set(0, 2.45, wallZ - 0.95);
  roomGroup.add(skyBackdrop);

  // Glowing 3D Sun orb outside window
  const sunMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffe38f
    })
  );
  const sunMesh = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 24, 24)), sunMat);
  sunMesh.position.set(0, 2.8, wallZ - 0.58);
  roomGroup.add(sunMesh);

  const sunHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd27d,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    })
  );
  const sunHalo = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.46, 20, 20)), sunHaloMat);
  sunMesh.add(sunHalo);

  // Glowing 3D Crescent Moon outside window (for Night IST)
  const moonMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef3c7
    })
  );
  const moonMesh = new THREE.Mesh(trackGeo(createCrescentMoonGeometry()), moonMat);
  moonMesh.position.set(0.48, 2.95, wallZ - 0.52);
  moonMesh.rotation.z = 0.25;
  roomGroup.add(moonMesh);

  // Soft 3D Drifting Fluffy Clouds outside window
  const cloudGroup = new THREE.Group();
  roomGroup.add(cloudGroup);
  const cloudMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.92
    })
  );
  const clouds: { group: THREE.Group; speed: number; baseY: number }[] = [];
  const cloudConfigs = [
    { x: -1.1, y: 2.85, z: wallZ - 0.42, scale: 0.72, speed: 0.09 },
    { x: 0.65, y: 2.25, z: wallZ - 0.48, scale: 0.6, speed: 0.065 },
    { x: -0.15, y: 3.12, z: wallZ - 0.55, scale: 0.52, speed: 0.05 }
  ];
  cloudConfigs.forEach((cfg) => {
    const cg = new THREE.Group();
    const p1 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 14, 14)), cloudMat);
    const p2 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.19, 14, 14)), cloudMat);
    p2.position.set(-0.22, -0.04, 0);
    const p3 = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.2, 14, 14)), cloudMat);
    p3.position.set(0.22, -0.05, 0);
    cg.add(p1, p2, p3);
    cg.scale.setScalar(cfg.scale);
    cg.position.set(cfg.x, cfg.y, cfg.z);
    cloudGroup.add(cg);
    clouds.push({ group: cg, speed: cfg.speed, baseY: cfg.y });
  });

  // Warm sunlit shaft across the rug during Morning / Day
  const sunbeamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.09,
      depthWrite: false,
      side: THREE.DoubleSide
    })
  );
  const sunbeamPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(2.3, 3.2)), sunbeamMat);
  sunbeamPlane.position.set(0, 1.25, -1.1);
  sunbeamPlane.rotation.x = -Math.PI * 0.28;
  roomGroup.add(sunbeamPlane);

  // =========================================================================
  // BEDROOM FURNITURE: PLUSH RUG, VELVET CUSHION BED, BEDSIDE LAMP, FAIRY LIGHTS
  // =========================================================================
  // Woven dusty-rose circular rug (y = 0.02 above floor to avoid Z-fighting)
  const rugMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(1.78, 1.82, 0.035, 48)),
    trackMat(
      new THREE.MeshStandardMaterial({
        map: rugTex,
        roughness: 0.94,
        metalness: 0.0
      })
    )
  );
  rugMesh.position.set(0, 0.02, 0.15);
  rugMesh.receiveShadow = true;
  roomGroup.add(rugMesh);

  // Cozy Velvet Cushion Pet Bed (centered slightly back-right so kittens curl up together in Sleep mode)
  const bedGroup = new THREE.Group();
  bedGroup.position.set(0, 0.02, -1.35);
  roomGroup.add(bedGroup);

  const bedVelvetMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x9f4264,
      roughness: 0.82,
      metalness: 0.02,
      sheen: 0.85,
      sheenColor: new THREE.Color(0xfbcfe8),
      sheenRoughness: 0.5
    })
  );
  const bedInnerMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff2ee,
      roughness: 0.88,
      metalness: 0.0,
      sheen: 0.65,
      sheenColor: new THREE.Color(0xffffff)
    })
  );

  const bedOuterRim = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.95, 0.22, 20, 48)), bedVelvetMat);
  bedOuterRim.rotation.x = Math.PI / 2;
  bedOuterRim.scale.set(1.22, 0.88, 0.85);
  bedOuterRim.position.set(0, 0.18, 0);
  bedOuterRim.castShadow = true;
  bedOuterRim.receiveShadow = true;
  bedGroup.add(bedOuterRim);

  const bedMattress = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.96, 1.0, 0.16, 40)), bedInnerMat);
  bedMattress.scale.set(1.18, 1.0, 0.84);
  bedMattress.position.set(0, 0.09, 0);
  bedMattress.receiveShadow = true;
  bedGroup.add(bedMattress);

  // Two tiny cozy accent pillows on the velvet bed
  const pillowMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf7b2c4, roughness: 0.84, metalness: 0.02 })
  );
  [-0.58, 0.58].forEach((px, idx) => {
    const pillow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 18, 14)), pillowMat);
    pillow.scale.set(1.25, 0.55, 0.85);
    pillow.position.set(px, 0.24, -0.34);
    pillow.rotation.y = idx === 0 ? 0.35 : -0.35;
    pillow.castShadow = true;
    bedGroup.add(pillow);
  });

  // Nightstand & Glowing Bedside Lamp (left back corner)
  const standGroup = new THREE.Group();
  standGroup.position.set(-2.35, 0, -1.78);
  roomGroup.add(standGroup);

  const standWoodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8d5b4c, roughness: 0.58, metalness: 0.06 })
  );
  const standBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.86, 0.88, 0.72)), standWoodMat);
  standBody.position.y = 0.44;
  standBody.castShadow = true;
  standBody.receiveShadow = true;
  standGroup.add(standBody);

  const knobMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf0c97a, metalness: 0.85, roughness: 0.2 })
  );
  const drawerKnob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.038, 12, 12)), knobMat);
  drawerKnob.position.set(0, 0.58, 0.38);
  standGroup.add(drawerKnob);

  // Lamp base + shade
  const lampBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.14, 0.32, 20)), knobMat);
  lampBase.position.set(0, 1.04, 0);
  lampBase.castShadow = true;
  standGroup.add(lampBase);

  const lampShadeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff0dc,
      emissive: 0xffb35c,
      emissiveIntensity: 0.45,
      roughness: 0.75,
      side: THREE.DoubleSide
    })
  );
  const lampShade = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.16, 0.28, 0.32, 24, 1, true)),
    lampShadeMat
  );
  lampShade.position.set(0, 1.34, 0);
  standGroup.add(lampShade);

  // Potted indoor plant on right side for cozy warmth
  const plantGroup = new THREE.Group();
  plantGroup.position.set(2.38, 0, -1.82);
  roomGroup.add(plantGroup);

  const potMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd99b8c, roughness: 0.72, metalness: 0.04 })
  );
  const potMesh = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 0.38, 20)), potMat);
  potMesh.position.y = 0.19;
  potMesh.castShadow = true;
  plantGroup.add(potMesh);

  const leafMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x4f8a65, roughness: 0.65, metalness: 0.02 })
  );
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 12, 10)), leafMat);
    leaf.scale.set(0.55, 1.45, 0.25);
    leaf.position.set(Math.cos(angle) * 0.16, 0.5 + (i % 2) * 0.12, Math.sin(angle) * 0.16);
    leaf.rotation.z = -Math.cos(angle) * 0.42;
    leaf.rotation.x = Math.sin(angle) * 0.42;
    plantGroup.add(leaf);
  }

  // Draped Wall Fairy Lights along the upper back wall
  const fairyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.6, 3.65, wallZ + 0.14),
    new THREE.Vector3(-2.1, 3.35, wallZ + 0.14),
    new THREE.Vector3(-0.7, 3.72, wallZ + 0.14),
    new THREE.Vector3(0.7, 3.72, wallZ + 0.14),
    new THREE.Vector3(2.1, 3.35, wallZ + 0.14),
    new THREE.Vector3(3.6, 3.65, wallZ + 0.14)
  ]);
  const fairyWire = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(fairyCurve, 36, 0.009, 8, false)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x5c4650, roughness: 0.8 }))
  );
  roomGroup.add(fairyWire);

  const fairyBulbMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffc86b,
      emissiveIntensity: 0.9,
      roughness: 0.25
    })
  );
  const fairyBulbs: THREE.Mesh[] = [];
  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.042, 12, 12));
  for (let i = 0; i < 15; i++) {
    const t = i / 14;
    const pt = fairyCurve.getPoint(t);
    const bulb = new THREE.Mesh(bulbGeo, fairyBulbMat);
    bulb.position.set(pt.x, pt.y - 0.045, pt.z + 0.01);
    roomGroup.add(bulb);
    fairyBulbs.push(bulb);
  }

  // =========================================================================
  // ARTICULATED MULTI-PART 3D KITTENS: WAQAS (CREAM-GINGER) & SHAJER (WHITE-BLUSH)
  // =========================================================================
  const interactableMeshes: THREE.Object3D[] = [];

  function tagInteractable(obj: THREE.Object3D, kitten: KittenId, zone: KittenZone) {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.userData.kitten = kitten;
        child.userData.zone = zone;
        interactableMeshes.push(child);
      }
    });
  }

  function buildKitten(id: KittenId): KittenRig {
    const isWaqas = id === 'waqas';
    const root = new THREE.Group();
    const baseX = isWaqas ? -0.68 : 0.68;
    const baseZ = 0.28;
    const baseRotY = isWaqas ? 0.24 : -0.24;

    root.position.set(baseX, 0.038, baseZ);
    root.rotation.y = baseRotY;

    const furMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: isWaqas ? waqasFurTex : shajerFurTex,
        color: isWaqas ? 0xfff4e8 : 0xffffff,
        roughness: 0.84,
        metalness: 0.0,
        sheen: 0.72,
        sheenColor: new THREE.Color(isWaqas ? 0xffe4c4 : 0xffeef4),
        sheenRoughness: 0.6
      })
    );

    const bellyMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isWaqas ? 0xfff5e8 : 0xfff9fb,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.6,
        sheenColor: new THREE.Color(0xffffff)
      })
    );

    const pinkSkinMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isWaqas ? 0xf29cb0 : 0xf7a4bc,
        roughness: 0.55,
        metalness: 0.02
      })
    );

    const blushMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: isWaqas ? 0xfb7185 : 0xf472b6,
        transparent: true,
        opacity: isWaqas ? 0.22 : 0.34,
        depthWrite: false
      })
    );

    // Soft contact shadow grounded under kitten
    const shadowMesh = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.05, 0.92)),
      trackMat(
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.65,
          depthWrite: false
        })
      )
    );
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.set(0, 0.008, 0.02);
    root.add(shadowMesh);

    // BODY GROUP (sits plump & cute on floor)
    const bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Plump sitting torso
    const torso = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.36, 28, 24)), furMat);
    torso.scale.set(0.96, 1.08, 0.92);
    torso.position.set(0, 0.36, 0);
    torso.castShadow = true;
    torso.receiveShadow = true;
    bodyGroup.add(torso);

    // Soft cream chest & tummy ruff
    const chest = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.24, 20, 18)), bellyMat);
    chest.scale.set(0.95, 1.05, 0.65);
    chest.position.set(0, 0.38, 0.2);
    bodyGroup.add(chest);

    // Back sitting haunches
    [-0.24, 0.24].forEach((hx) => {
      const haunch = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.16, 16, 14)), furMat);
      haunch.scale.set(0.85, 0.95, 1.1);
      haunch.position.set(hx, 0.16, 0.02);
      haunch.castShadow = true;
      bodyGroup.add(haunch);

      const backFoot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 14, 12)), bellyMat);
      backFoot.scale.set(0.9, 0.58, 1.3);
      backFoot.position.set(hx * 1.05, 0.06, 0.16);
      backFoot.castShadow = true;
      bodyGroup.add(backFoot);
    });

    // Articulated Front Paws (for reaching out during Hug & playful hops)
    const makeFrontPaw = (side: -1 | 1): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.145, 0.42, 0.22);

      const arm = new THREE.Mesh(trackGeo(new THREE.CapsuleGeometry(0.072, 0.22, 8, 14)), furMat);
      arm.position.set(0, -0.17, 0.04);
      arm.rotation.x = -0.18;
      arm.castShadow = true;
      pivot.add(arm);

      const pawTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.082, 14, 12)), bellyMat);
      pawTip.scale.set(1.0, 0.68, 1.18);
      pawTip.position.set(0, -0.32, 0.09);
      pawTip.castShadow = true;
      pivot.add(pawTip);

      // Tiny pink toe bean underneath
      const bean = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 10, 8)), pinkSkinMat);
      bean.scale.set(1.1, 0.4, 1.0);
      bean.position.set(0, -0.35, 0.11);
      pivot.add(bean);

      return pivot;
    };

    const leftPaw = makeFrontPaw(-1);
    const rightPaw = makeFrontPaw(1);
    bodyGroup.add(leftPaw, rightPaw);

    // Signature Accessory on Neck: Golden Collar + Heart Charm for Waqas / Soft Rose Collar for Shajer
    const collarMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isWaqas ? 0xc97b4b : 0xf472b6,
        roughness: 0.42,
        metalness: 0.12
      })
    );
    const collar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.22, 0.028, 12, 28)), collarMat);
    collar.rotation.x = Math.PI / 2 + 0.12;
    collar.position.set(0, 0.64, 0.05);
    bodyGroup.add(collar);

    const charmMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isWaqas ? 0xf6c967 : 0xfde68a,
        metalness: 0.85,
        roughness: 0.18
      })
    );
    const charm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 16, 14)), charmMat);
    charm.position.set(0, 0.59, 0.27);
    bodyGroup.add(charm);

    // Curved Fluffy Articulated Tail (TubeGeometry)
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.2, -0.28);
    bodyGroup.add(tailPivot);

    const tailSide = isWaqas ? -1 : 1;
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(tailSide * 0.18, 0.08, -0.18),
      new THREE.Vector3(tailSide * 0.34, 0.34, -0.16),
      new THREE.Vector3(tailSide * 0.28, 0.58, -0.05)
    ]);
    const tailMesh = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(tailCurve, 22, 0.068, 12, false)), furMat);
    tailMesh.castShadow = true;
    tailPivot.add(tailMesh);

    const tailTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 14, 12)), bellyMat);
    tailTip.position.set(tailSide * 0.28, 0.58, -0.05);
    tailPivot.add(tailTip);

    // Tag body meshes for body-tap detection
    tagInteractable(bodyGroup, id, 'body');

    // HEAD GROUP (expressive Pixar-style big round kitten head)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.88, 0.06);
    bodyGroup.add(headGroup);

    const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.365, 32, 26)), furMat);
    skull.scale.set(1.09, 0.96, 1.0);
    skull.castShadow = true;
    skull.receiveShadow = true;
    headGroup.add(skull);

    // Plump soft cheeks
    [-0.17, 0.17].forEach((cx) => {
      const cheek = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.15, 16, 14)), bellyMat);
      cheek.scale.set(1.05, 0.82, 0.82);
      cheek.position.set(cx, -0.09, 0.23);
      headGroup.add(cheek);
    });

    // Cute soft snout / muzzle puffs
    [-0.065, 0.065].forEach((mx) => {
      const muzzle = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.078, 14, 12)), bellyMat);
      muzzle.scale.set(1.05, 0.85, 0.9);
      muzzle.position.set(mx, -0.11, 0.32);
      headGroup.add(muzzle);
    });

    // Tiny pink heart-like kitten nose
    const nose = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 14, 12)), pinkSkinMat);
    nose.scale.set(1.22, 0.82, 0.8);
    nose.position.set(0, -0.068, 0.375);
    headGroup.add(nose);

    // Cute smiling mouth curve
    const mouthMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x6b3b44 }));
    [-1, 1].forEach((side) => {
      const mouthArc = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.036, 0.008, 8, 14, Math.PI)),
        mouthMat
      );
      mouthArc.rotation.z = Math.PI;
      mouthArc.position.set(side * 0.034, -0.115, 0.372);
      headGroup.add(mouthArc);
    });

    // Expressive Glossy Multi-Layered Eyes
    const scleraMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.12,
        clearcoat: 1.0
      })
    );
    const irisMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: isWaqas ? 0xc47b2b : 0x3b9b8e,
        emissive: isWaqas ? 0x3d1e04 : 0x0b3a34,
        emissiveIntensity: 0.35,
        roughness: 0.1,
        clearcoat: 1.0
      })
    );
    const pupilMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x140d14,
        roughness: 0.06,
        clearcoat: 1.0
      })
    );
    const catchlightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const eyelidMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: isWaqas ? 0xf2c697 : 0xfff3f6,
        roughness: 0.85
      })
    );
    const happyArcMat = trackMat(new THREE.MeshBasicMaterial({ color: 0x4b2a35 }));

    const buildEye = (side: -1 | 1) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.155, 0.032, 0.295);
      eyeGroup.rotation.y = side * 0.16;

      const sclera = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 20, 18)), scleraMat);
      sclera.scale.set(0.96, 1.05, 0.72);
      eyeGroup.add(sclera);

      const iris = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.078, 18, 16)), irisMat);
      iris.scale.set(0.96, 1.04, 0.6);
      iris.position.set(0, 0, 0.032);
      eyeGroup.add(iris);

      const pupil = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.052, 16, 14)), pupilMat);
      pupil.scale.set(0.95, 1.05, 0.55);
      pupil.position.set(0, 0, 0.052);
      eyeGroup.add(pupil);

      // Twin crisp Pixar specular catchlights
      const glintBig = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.022, 10, 10)), catchlightMat);
      glintBig.position.set(0.026, 0.032, 0.076);
      eyeGroup.add(glintBig);

      const glintSmall = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 8, 8)), catchlightMat);
      glintSmall.position.set(-0.022, -0.022, 0.075);
      eyeGroup.add(glintSmall);

      // Animated upper eyelid shell (scales Y from 0.02 open -> 1.0 closed)
      const eyelid = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.104, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.54)),
        eyelidMat
      );
      eyelid.scale.set(1.0, 1.06, 0.78);
      eyelid.rotation.x = -Math.PI * 0.52; // tilted back when open
      eyeGroup.add(eyelid);

      // Happy smiling "^ ^" lash arc shown when petting / kissing / hugging / sleeping
      const happyArc = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.068, 0.013, 8, 18, Math.PI)),
        happyArcMat
      );
      happyArc.position.set(0, -0.01, 0.088);
      happyArc.visible = false;
      eyeGroup.add(happyArc);

      headGroup.add(eyeGroup);
      return { eyelid, happyArc };
    };

    const leftEye = buildEye(-1);
    const rightEye = buildEye(1);

    // Soft Rosy Cheek Blush ovals
    const blushGeo = trackGeo(new THREE.CircleGeometry(0.075, 18));
    const leftBlush = new THREE.Mesh(blushGeo, blushMat);
    leftBlush.scale.set(1.25, 0.75, 1);
    leftBlush.position.set(-0.23, -0.08, 0.305);
    leftBlush.rotation.y = -0.45;
    headGroup.add(leftBlush);

    const rightBlush = new THREE.Mesh(blushGeo, blushMat);
    rightBlush.scale.set(1.25, 0.75, 1);
    rightBlush.position.set(0.23, -0.08, 0.305);
    rightBlush.rotation.y = 0.45;
    headGroup.add(rightBlush);

    // Delicate Whiskers (3 per side)
    const whiskerMat = trackMat(
      new THREE.MeshBasicMaterial({ color: isWaqas ? 0xb58863 : 0xd8b8c4 })
    );
    const whiskerGeo = trackGeo(new THREE.CylinderGeometry(0.004, 0.002, 0.24, 6));
    [-1, 1].forEach((side) => {
      [-0.14, 0, 0.14].forEach((ang, idx) => {
        const w = new THREE.Mesh(whiskerGeo, whiskerMat);
        w.position.set(side * 0.27, -0.095 + (idx - 1) * 0.028, 0.26);
        w.rotation.z = Math.PI / 2 + side * ang;
        w.rotation.y = -side * 0.22;
        headGroup.add(w);
      });
    });

    // Rounded Plush Cat Ears with Pink Inner Shells
    const buildEar = (side: -1 | 1): THREE.Group => {
      const earPivot = new THREE.Group();
      earPivot.position.set(side * 0.22, 0.27, 0.02);
      earPivot.rotation.z = -side * 0.32;
      earPivot.rotation.x = 0.08;

      const outerEar = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.28, 16)), furMat);
      outerEar.scale.set(1.0, 1.0, 0.62);
      outerEar.position.y = 0.11;
      outerEar.castShadow = true;
      earPivot.add(outerEar);

      const innerEar = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.086, 0.19, 14)), pinkSkinMat);
      innerEar.scale.set(1.0, 1.0, 0.48);
      innerEar.position.set(0, 0.095, 0.042);
      earPivot.add(innerEar);

      headGroup.add(earPivot);
      return earPivot;
    };

    const leftEar = buildEar(-1);
    const rightEar = buildEar(1);

    // Delicate Rose Satin Bow on Shajer's right ear
    if (!isWaqas) {
      const bowMat = trackMat(
        new THREE.MeshPhysicalMaterial({
          color: 0xf43f7e,
          roughness: 0.34,
          metalness: 0.06,
          clearcoat: 0.45
        })
      );
      const bowGroup = new THREE.Group();
      bowGroup.position.set(0.19, 0.28, 0.16);
      bowGroup.rotation.z = -0.35;
      bowGroup.rotation.y = 0.25;

      const knot = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.042, 12, 12)), bowMat);
      bowGroup.add(knot);

      [-1, 1].forEach((side) => {
        const loop = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.072, 14, 12)), bowMat);
        loop.scale.set(1.25, 0.78, 0.48);
        loop.position.set(side * 0.075, 0, 0);
        loop.rotation.z = side * 0.18;
        bowGroup.add(loop);
      });
      headGroup.add(bowGroup);
    } else {
      // Cute tiny ginger forehead tuft for Waqas
      const tuft = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.065, 0.13, 12)), furMat);
      tuft.position.set(0, 0.34, 0.12);
      tuft.rotation.x = 0.35;
      headGroup.add(tuft);
    }

    // Tag head meshes so tapping head triggers head-pat purr & whisper
    tagInteractable(headGroup, id, 'head');

    scene.add(root);

    return {
      id,
      root,
      bodyGroup,
      headGroup,
      leftEar,
      rightEar,
      leftEyelid: leftEye.eyelid,
      rightEyelid: rightEye.eyelid,
      leftHappyArc: leftEye.happyArc,
      rightHappyArc: rightEye.happyArc,
      leftBlush,
      rightBlush,
      leftPaw,
      rightPaw,
      tailPivot,
      shadowMesh,
      baseX,
      baseZ,
      baseRotY,
      hopTimer: 0,
      petTimer: 0,
      earWiggleTimer: 0,
      blinkTimer: -1,
      nextBlinkAt: 1.5 + Math.random() * 2.5,
      nextEarTwitchAt: 2.8 + Math.random() * 3.0,
      blushLevel: isWaqas ? 0.22 : 0.34
    };
  }

  const waqas = buildKitten('waqas');
  const shajer = buildKitten('shajer');
  const kittens: [KittenRig, KittenRig] = [waqas, shajer];

  // =========================================================================
  // 3D FLOATING GLOSSY BEVELED HEARTS & SLEEP ZZZ SPRITES
  // =========================================================================
  const heartGeo = trackGeo(createHeartGeometry());
  const heartMats = [
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf43f5e,
        emissive: 0x6b0f26,
        emissiveIntensity: 0.45,
        metalness: 0.22,
        roughness: 0.14,
        clearcoat: 1.0
      })
    ),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfb7185,
        emissive: 0x7c1d38,
        emissiveIntensity: 0.42,
        metalness: 0.18,
        roughness: 0.16,
        clearcoat: 1.0
      })
    ),
    trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xfbbf24,
        emissive: 0x78350f,
        emissiveIntensity: 0.38,
        metalness: 0.4,
        roughness: 0.16,
        clearcoat: 1.0
      })
    )
  ];

  const hearts: HeartParticle[] = [];
  for (let i = 0; i < 18; i++) {
    const mesh = new THREE.Mesh(heartGeo, heartMats[i % heartMats.length]);
    mesh.visible = false;
    scene.add(mesh);
    hearts.push({
      mesh,
      active: false,
      age: 0,
      life: 1.6,
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      baseScale: 0.22,
      swayPhase: Math.random() * Math.PI * 2
    });
  }

  function spawnHearts(x: number, y: number, z: number, count: number, spread = 0.7) {
    let spawned = 0;
    for (let i = 0; i < hearts.length && spawned < count; i++) {
      const h = hearts[i];
      if (!h.active) {
        h.active = true;
        h.age = 0;
        h.life = 1.35 + Math.random() * 0.7;
        h.baseScale = 0.16 + Math.random() * 0.13;
        h.swayPhase = Math.random() * Math.PI * 2;
        h.mesh.position.set(
          x + (Math.random() - 0.5) * 0.38,
          y + Math.random() * 0.18,
          z + (Math.random() - 0.5) * 0.28
        );
        h.vel.set(
          (Math.random() - 0.5) * spread,
          0.75 + Math.random() * 0.55,
          (Math.random() - 0.5) * 0.28
        );
        h.spin.set(
          (Math.random() - 0.5) * 1.1,
          (Math.random() > 0.5 ? 1 : -1) * (2.0 + Math.random() * 2.0),
          (Math.random() - 0.5) * 0.8
        );
        h.mesh.scale.setScalar(0.01);
        h.mesh.visible = true;
        spawned++;
      }
    }
  }

  const zTexSmall = trackTex(createZzzTexture('z'));
  const zTexLarge = trackTex(createZzzTexture('Z'));
  const zParticles: ZzzParticle[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = trackMat(
      new THREE.SpriteMaterial({
        map: i % 2 === 0 ? zTexSmall : zTexLarge,
        transparent: true,
        opacity: 0,
        depthWrite: false
      })
    );
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    zParticles.push({
      sprite,
      active: false,
      age: 0,
      life: 3.0,
      startX: 0,
      startY: 0,
      startZ: 0,
      driftX: 0,
      baseScale: 0.26
    });
  }

  function spawnSleepZ() {
    for (let i = 0; i < zParticles.length; i++) {
      const zp = zParticles[i];
      if (!zp.active) {
        zp.active = true;
        zp.age = 0;
        zp.life = 2.8 + Math.random() * 0.6;
        zp.startX = (Math.random() - 0.5) * 0.7;
        zp.startY = 0.92 + Math.random() * 0.12;
        zp.startZ = -1.25;
        zp.driftX = (Math.random() > 0.5 ? 1 : -1) * (0.16 + Math.random() * 0.14);
        zp.baseScale = 0.24 + Math.random() * 0.1;
        zp.sprite.position.set(zp.startX, zp.startY, zp.startZ);
        zp.sprite.visible = true;
        break;
      }
    }
  }

  // =========================================================================
  // LIVE IST LIGHTING & SKY STATE MANAGEMENT
  // =========================================================================
  let activeMode: KittenSceneMode = initialMode;
  let skyPhase: ISTSkyPhase = initialSkyPhase;
  let sunProgress = initialSunProgress;

  function applySkyTargets() {
    const isSleeping = activeMode === 'sleep';
    if (skyPhase === 'morning') {
      _targetSkyTop.setHex(0x6ea8eb);
      _targetSkyBottom.setHex(0xffd4b8);
      _targetDirColor.setHex(0xffe1b5);
      _targetHemiSky.setHex(0xfff1e8);
      _targetHemiGround.setHex(0x6d4854);
      _targetFogColor.setHex(0x3a2434);
    } else if (skyPhase === 'day') {
      _targetSkyTop.setHex(0x4694e6);
      _targetSkyBottom.setHex(0xd6eeff);
      _targetDirColor.setHex(0xfff5dc);
      _targetHemiSky.setHex(0xfff5f8);
      _targetHemiGround.setHex(0x704b59);
      _targetFogColor.setHex(0x382334);
    } else if (skyPhase === 'sunset') {
      _targetSkyTop.setHex(0x5b3b7c);
      _targetSkyBottom.setHex(0xf99072);
      _targetDirColor.setHex(0xff9c6b);
      _targetHemiSky.setHex(0xffd0d6);
      _targetHemiGround.setHex(0x4a293a);
      _targetFogColor.setHex(0x2d182b);
    } else {
      // Starry Night
      _targetSkyTop.setHex(0x0c1330);
      _targetSkyBottom.setHex(0x23244f);
      _targetDirColor.setHex(0x8fa8e8);
      _targetHemiSky.setHex(0x7d8ec2);
      _targetHemiGround.setHex(0x2c1728);
      _targetFogColor.setHex(0x1a0e1e);
    }

    if (isSleeping) {
      _targetFogColor.lerp(_colorA.setHex(0x160c1b), 0.55);
    }
  }
  applySkyTargets();

  // Initialize sky colors immediately so frame 1 looks right
  skyUniforms.uTopColor.value.copy(_targetSkyTop);
  skyUniforms.uBottomColor.value.copy(_targetSkyBottom);
  windowDirLight.color.copy(_targetDirColor);
  hemiLight.color.copy(_targetHemiSky);
  hemiLight.groundColor.copy(_targetHemiGround);
  (scene.background as THREE.Color).copy(_targetFogColor);
  (scene.fog as THREE.FogExp2).color.copy(_targetFogColor);

  // =========================================================================
  // POINTER TAP RAYCASTING (DISTINGUISHES TAP FROM ORBIT DRAG)
  // =========================================================================
  let pointerDownX = 0;
  let pointerDownY = 0;

  const onPointerDown = (e: PointerEvent) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };

  const onPointerUp = (e: PointerEvent) => {
    const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dist > 12) return; // user was dragging OrbitControls

    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObjects(interactableMeshes, false);
    if (hits.length === 0) return;

    const hit = hits[0];
    const kittenId = hit.object.userData.kitten as KittenId | undefined;
    const zone = hit.object.userData.zone as KittenZone | undefined;
    if (!kittenId || !zone) return;

    const rig = kittenId === 'waqas' ? waqas : shajer;
    rig.headGroup.getWorldPosition(_worldPos);

    if (activeMode === 'sleep') {
      rig.earWiggleTimer = 0.65;
      rig.petTimer = 1.1;
      spawnHearts(_worldPos.x, _worldPos.y + 0.32, _worldPos.z, 3, 0.45);
    } else if (zone === 'head') {
      rig.petTimer = 1.85;
      rig.earWiggleTimer = 0.9;
      spawnHearts(_worldPos.x, _worldPos.y + 0.36, _worldPos.z, 5, 0.68);
    } else {
      rig.hopTimer = 0.65;
      rig.petTimer = 1.25;
      spawnHearts(_worldPos.x, _worldPos.y + 0.28, _worldPos.z, 4, 0.62);
    }

    onTapKitten?.({ kitten: kittenId, zone, mode: activeMode });
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointerup', onPointerUp);

  // =========================================================================
  // RESPONSIVE SIZING & WEBGL CONTEXT LOSS GUARD
  // =========================================================================
  const updateSize = () => {
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Slightly wider FOV on narrow portrait phones so both kittens frame beautifully
    camera.fov = w / h < 0.85 ? 46 : 39;
    camera.updateProjectionMatrix();
  };

  updateSize();
  const resizeObserver = new ResizeObserver(updateSize);
  resizeObserver.observe(container);

  let contextLost = false;
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    updateSize();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }
  onReady?.();

  // =========================================================================
  // ANIMATION LOOP (SMOOTH SPRING KINEMATICS + SAFE SOFTWARE-WEBGL PACING)
  // =========================================================================
  let disposed = false;
  let frameId = 0;
  let lastMs = performance.now();
  let elapsed = 0;
  let nextSleepZAt = 0.5;
  let hugHeartTimer = 0.4;

  function afterDraw(cb: () => void) {
    if (disposed) return;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    } else {
      frameId = window.setTimeout(cb, 80);
    }
  }

  function tick() {
    if (disposed) return;
    const nowMs = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    if (!contextLost) {
      elapsed += dt;
      skyUniforms.uTime.value = elapsed;

      const dampFast = 1 - Math.exp(-6.2 * dt);
      const dampMed = 1 - Math.exp(-3.8 * dt);
      const dampSlow = 1 - Math.exp(-2.2 * dt);

      // 1. Live IST Window Sky, Celestial Bodies, Clouds & Room Lighting
      const isNight = skyPhase === 'night';
      const isSunset = skyPhase === 'sunset';
      const isSleeping = activeMode === 'sleep';

      skyUniforms.uTopColor.value.lerp(_targetSkyTop, dampSlow);
      skyUniforms.uBottomColor.value.lerp(_targetSkyBottom, dampSlow);
      skyUniforms.uStarAmount.value = THREE.MathUtils.lerp(
        skyUniforms.uStarAmount.value,
        isNight ? 1.0 : isSunset ? 0.28 : 0.0,
        dampSlow
      );

      (scene.background as THREE.Color).lerp(_targetFogColor, dampSlow);
      (scene.fog as THREE.FogExp2).color.lerp(_targetFogColor, dampSlow);

      windowDirLight.color.lerp(_targetDirColor, dampSlow);
      hemiLight.color.lerp(_targetHemiSky, dampSlow);
      hemiLight.groundColor.lerp(_targetHemiGround, dampSlow);

      const targetDirInt = isSleeping
        ? isNight
          ? 0.45
          : 0.65
        : isNight
        ? 0.72
        : isSunset
        ? 1.4
        : 1.82;
      const targetHemiInt = isSleeping ? 0.48 : isNight ? 0.56 : 0.94;
      const targetLampInt = isSleeping ? 1.55 : isNight ? 2.55 : isSunset ? 1.85 : 0.45;
      const targetFairyEmissive = isSleeping ? 1.35 : isNight ? 1.85 : isSunset ? 1.2 : 0.25;

      windowDirLight.intensity = THREE.MathUtils.lerp(windowDirLight.intensity, targetDirInt, dampSlow);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, targetHemiInt, dampSlow);
      lampPointLight.intensity = THREE.MathUtils.lerp(lampPointLight.intensity, targetLampInt, dampSlow);
      lampShadeMat.emissiveIntensity = THREE.MathUtils.lerp(
        lampShadeMat.emissiveIntensity,
        isNight || isSleeping ? 1.15 : isSunset ? 0.75 : 0.18,
        dampSlow
      );
      fairyBulbMat.emissiveIntensity =
        THREE.MathUtils.lerp(fairyBulbMat.emissiveIntensity, targetFairyEmissive, dampSlow) *
        (0.88 + 0.12 * Math.sin(elapsed * 2.6));

      romanceGlowLight.intensity = THREE.MathUtils.lerp(
        romanceGlowLight.intensity,
        activeMode === 'kiss' || activeMode === 'hug' ? 1.65 : 0.0,
        dampMed
      );

      // Sun & Moon positions in window
      sunMesh.visible = !isNight;
      moonMesh.visible = isNight || isSunset;
      if (!isNight) {
        const sunX = THREE.MathUtils.lerp(-0.92, 0.92, THREE.MathUtils.clamp(sunProgress, 0, 1));
        const sunY = isSunset ? 1.98 : 2.25 + Math.sin(sunProgress * Math.PI) * 0.85;
        sunMesh.position.set(sunX, sunY, wallZ - 0.58);
        sunMat.color.copy(isSunset ? _colorA.setHex(0xff8e63) : _colorA.setHex(0xffe596));
        sunHaloMat.color.copy(isSunset ? _colorB.setHex(0xff725e) : _colorB.setHex(0xffd67d));
        sunHalo.scale.setScalar(1.0 + Math.sin(elapsed * 1.8) * 0.06);
      }
      if (moonMesh.visible) {
        moonMesh.position.set(0.54, isSunset ? 2.85 : 2.92 + Math.sin(elapsed * 0.5) * 0.03, wallZ - 0.52);
        moonMesh.scale.setScalar(isNight ? 1.0 : 0.72);
      }

      // Drifting window clouds
      cloudMat.opacity = THREE.MathUtils.lerp(
        cloudMat.opacity,
        isNight ? 0.24 : isSunset ? 0.72 : 0.92,
        dampSlow
      );
      cloudMat.color.lerp(
        isNight
          ? _colorA.setHex(0x525d8a)
          : isSunset
          ? _colorA.setHex(0xffc0a8)
          : _colorA.setHex(0xffffff),
        dampSlow
      );
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.group.position.x += c.speed * dt;
        if (c.group.position.x > 1.85) c.group.position.x = -1.85;
        c.group.position.y = c.baseY + Math.sin(elapsed * 0.6 + i * 1.8) * 0.035;
      }

      sunbeamMat.opacity = THREE.MathUtils.lerp(
        sunbeamMat.opacity,
        isNight || isSleeping ? 0.0 : isSunset ? 0.08 : 0.11,
        dampSlow
      );
      sunbeamMat.color.lerp(isSunset ? _colorA.setHex(0xffa77d) : _colorA.setHex(0xfff4c9), dampSlow);

      // 2. Smooth Articulated Choreography for Waqas & Shajer
      for (let idx = 0; idx < kittens.length; idx++) {
        const k = kittens[idx];
        const isWaqas = k.id === 'waqas';
        const sign = isWaqas ? -1 : 1;

        // Target root position & yaw per mode
        let targetX = k.baseX;
        let targetY = 0.038;
        let targetZ = k.baseZ;
        let targetRotY = k.baseRotY;
        let targetBodyPitch = 0;
        let targetBodyRoll = 0;
        let targetHeadYaw = 0;
        let targetHeadPitch = 0;
        let targetHeadRoll = 0;
        let targetInnerPawPitch = 0;
        let targetInnerPawRoll = 0;

        if (activeMode === 'idle') {
          // Occasional loving glance toward each other
          const glanceCycle = Math.sin(elapsed * 0.42 + (isWaqas ? 0 : 0.2));
          if (glanceCycle > 0.55) {
            targetHeadYaw = -sign * 0.34 * ((glanceCycle - 0.55) / 0.45);
            targetHeadRoll = sign * 0.08;
          } else {
            targetHeadYaw = Math.sin(elapsed * 0.65 + idx * 1.9) * 0.09;
            targetHeadRoll = Math.sin(elapsed * 0.8 + idx) * 0.04;
          }
        } else if (activeMode === 'kiss') {
          // Glide face-to-face nose-to-nose on the rug
          targetX = sign * 0.365;
          targetZ = 0.36;
          targetRotY = -sign * 1.28;
          targetBodyPitch = 0.12;
          targetHeadPitch = 0.1 + Math.sin(elapsed * 3.4) * 0.03;
          targetHeadRoll = sign * 0.14;
          targetInnerPawPitch = -0.55;
        } else if (activeMode === 'hug') {
          // Snuggle closely side-by-side with wrapping paws & gentle sway
          const sway = Math.sin(elapsed * 2.2) * 0.055;
          targetX = sign * 0.305 + sway * 0.4;
          targetZ = 0.32;
          targetRotY = -sign * 0.34;
          targetBodyRoll = -sign * 0.12 + sway;
          targetHeadRoll = -sign * 0.22 + sway;
          targetHeadYaw = -sign * 0.26;
          targetInnerPawPitch = -0.92;
          targetInnerPawRoll = -sign * 0.52;
        } else if (activeMode === 'sleep') {
          // Curled up cheek-to-cheek inside the plush velvet cushion bed
          targetX = sign * 0.34;
          targetY = 0.14;
          targetZ = -1.32;
          targetRotY = -sign * 0.48;
          targetBodyPitch = 0.22;
          targetBodyRoll = -sign * 0.16;
          targetHeadPitch = 0.26;
          targetHeadRoll = -sign * 0.24;
        }

        // Playful hop offset when body is tapped
        let hopY = 0;
        let hopSquash = 1.0;
        if (k.hopTimer > 0) {
          k.hopTimer = Math.max(0, k.hopTimer - dt);
          const p = 1 - k.hopTimer / 0.65;
          hopY = Math.sin(p * Math.PI) * 0.34;
          hopSquash = 1.0 + Math.sin(p * Math.PI * 2) * 0.08;
        }

        // Petted head reaction tilt
        if (k.petTimer > 0) {
          k.petTimer = Math.max(0, k.petTimer - dt);
          targetHeadRoll += Math.sin(elapsed * 8.0) * 0.09;
          targetHeadPitch -= 0.08;
        }

        // Smooth exponential damping toward target pose
        k.root.position.x = THREE.MathUtils.lerp(k.root.position.x, targetX, dampMed);
        k.root.position.z = THREE.MathUtils.lerp(k.root.position.z, targetZ, dampMed);
        k.root.position.y = THREE.MathUtils.lerp(k.root.position.y, targetY, dampMed) + hopY;
        k.root.rotation.y = THREE.MathUtils.lerp(k.root.rotation.y, targetRotY, dampMed);

        // Keep contact shadow grounded even during a playful hop
        k.shadowMesh.position.y = 0.008 - hopY;
        const shadowScale = Math.max(0.65, 1.0 - hopY * 0.7);
        k.shadowMesh.scale.set(shadowScale, shadowScale, 1);

        // Soft organic breathing scale
        const breathFreq = isSleeping ? 1.45 : 2.4;
        const breathAmp = isSleeping ? 0.038 : 0.022;
        const breath = Math.sin(elapsed * breathFreq + idx * 1.1) * breathAmp;
        k.bodyGroup.scale.set(
          (1 + breath * 0.6) * (2 - hopSquash),
          (1 + breath) * hopSquash,
          1 + breath * 0.6
        );
        k.bodyGroup.rotation.x = THREE.MathUtils.lerp(k.bodyGroup.rotation.x, targetBodyPitch, dampFast);
        k.bodyGroup.rotation.z = THREE.MathUtils.lerp(k.bodyGroup.rotation.z, targetBodyRoll, dampFast);

        // Head animation
        k.headGroup.rotation.y = THREE.MathUtils.lerp(k.headGroup.rotation.y, targetHeadYaw, dampFast);
        k.headGroup.rotation.x = THREE.MathUtils.lerp(k.headGroup.rotation.x, targetHeadPitch, dampFast);
        k.headGroup.rotation.z = THREE.MathUtils.lerp(k.headGroup.rotation.z, targetHeadRoll, dampFast);

        // Inner & outer paw choreography
        const innerPaw = isWaqas ? k.rightPaw : k.leftPaw;
        const outerPaw = isWaqas ? k.leftPaw : k.rightPaw;
        innerPaw.rotation.x = THREE.MathUtils.lerp(innerPaw.rotation.x, targetInnerPawPitch, dampFast);
        innerPaw.rotation.z = THREE.MathUtils.lerp(innerPaw.rotation.z, targetInnerPawRoll, dampFast);
        outerPaw.rotation.x = THREE.MathUtils.lerp(
          outerPaw.rotation.x,
          k.hopTimer > 0 ? -0.45 : 0,
          dampFast
        );

        // Ear twitches & happy wiggles
        if (elapsed >= k.nextEarTwitchAt && k.earWiggleTimer <= 0 && !isSleeping) {
          k.earWiggleTimer = 0.38;
          k.nextEarTwitchAt = elapsed + 3.8 + Math.random() * 4.5;
        }
        let earAnim = 0;
        if (k.earWiggleTimer > 0) {
          k.earWiggleTimer = Math.max(0, k.earWiggleTimer - dt);
          earAnim = Math.sin(elapsed * 22.0) * 0.22 * Math.min(1, k.earWiggleTimer * 2.5);
        }
        k.leftEar.rotation.z = 0.32 + earAnim;
        k.rightEar.rotation.z = -0.32 - earAnim;

        // Tail sway (curves inward toward a heart silhouette in Hug mode!)
        const tailSpeed = k.hopTimer > 0 ? 11.0 : isSleeping ? 0.9 : 2.6;
        const tailAmp = isSleeping ? 0.06 : activeMode === 'hug' ? 0.1 : 0.24;
        const tailCenter = activeMode === 'hug' ? -sign * 0.42 : 0;
        k.tailPivot.rotation.y = THREE.MathUtils.lerp(
          k.tailPivot.rotation.y,
          tailCenter + Math.sin(elapsed * tailSpeed + idx * 1.4) * tailAmp,
          dampFast
        );

        // Natural blinking + happy smiling "^ ^" eyes + closed sleep eyes
        const isHappyClosed =
          k.petTimer > 0.1 || activeMode === 'kiss' || activeMode === 'hug';
        const eyesShut = isSleeping || isHappyClosed;

        if (!eyesShut) {
          if (elapsed >= k.nextBlinkAt && k.blinkTimer < 0) {
            k.blinkTimer = 0;
            k.nextBlinkAt = elapsed + 2.6 + Math.random() * 3.2;
          }
        } else {
          k.blinkTimer = -1;
        }

        let lidClose = 0;
        if (eyesShut) {
          lidClose = 1;
        } else if (k.blinkTimer >= 0) {
          k.blinkTimer += dt;
          if (k.blinkTimer >= 0.2) {
            k.blinkTimer = -1;
            lidClose = 0;
          } else {
            lidClose = Math.sin((k.blinkTimer / 0.2) * Math.PI);
          }
        }

        // Eyelid rotation: -Math.PI*0.52 (open tucked back) -> 0.08 (closed over eyeball)
        const lidAngle = THREE.MathUtils.lerp(-Math.PI * 0.54, 0.08, lidClose);
        k.leftEyelid.rotation.x = lidAngle;
        k.rightEyelid.rotation.x = lidAngle;

        // Show smiling lash arc when happy or peacefully sleeping
        const showArc = isHappyClosed || isSleeping;
        k.leftHappyArc.visible = showArc;
        k.rightHappyArc.visible = showArc;
        k.leftHappyArc.rotation.z = isSleeping ? Math.PI : 0; // peaceful U-curve in sleep, ^-smile when happy
        k.rightHappyArc.rotation.z = isSleeping ? Math.PI : 0;

        // Rosy blush glow boost
        const targetBlush =
          activeMode === 'kiss'
            ? 0.72
            : activeMode === 'hug' || k.petTimer > 0
            ? 0.62
            : isWaqas
            ? 0.22
            : 0.34;
        k.blushLevel = THREE.MathUtils.lerp(k.blushLevel, targetBlush, dampFast);
        (k.leftBlush.material as THREE.MeshBasicMaterial).opacity = k.blushLevel;
        (k.rightBlush.material as THREE.MeshBasicMaterial).opacity = k.blushLevel;
      }

      // Gentle ambient hearts during Kiss & Hug
      if (activeMode === 'kiss' || activeMode === 'hug') {
        hugHeartTimer -= dt;
        if (hugHeartTimer <= 0) {
          spawnHearts(0, 1.25, 0.38, 2, 0.65);
          hugHeartTimer = 0.55;
        }
      }

      // Update 3D glossy hearts
      for (let i = 0; i < hearts.length; i++) {
        const h = hearts[i];
        if (!h.active) continue;
        h.age += dt;
        if (h.age >= h.life) {
          h.active = false;
          h.mesh.visible = false;
          continue;
        }
        const t = h.age / h.life;
        h.mesh.position.x += (h.vel.x + Math.sin(elapsed * 4.5 + h.swayPhase) * 0.2) * dt;
        h.mesh.position.y += h.vel.y * dt;
        h.mesh.position.z += h.vel.z * dt;
        h.vel.y *= 1 - 0.35 * dt;
        h.mesh.rotation.x += h.spin.x * dt;
        h.mesh.rotation.y += h.spin.y * dt;
        h.mesh.rotation.z += h.spin.z * dt;
        const sc = t < 0.16 ? t / 0.16 : 1 - Math.pow((t - 0.16) / 0.84, 1.8);
        h.mesh.scale.setScalar(Math.max(0.001, h.baseScale * sc));
      }

      // Sleep Zzz floating sprites
      if (isSleeping) {
        nextSleepZAt -= dt;
        if (nextSleepZAt <= 0) {
          spawnSleepZ();
          nextSleepZAt = 0.95 + Math.random() * 0.5;
        }
      }
      for (let i = 0; i < zParticles.length; i++) {
        const zp = zParticles[i];
        if (!zp.active) continue;
        zp.age += dt;
        if (zp.age >= zp.life) {
          zp.active = false;
          zp.sprite.visible = false;
          continue;
        }
        const t = zp.age / zp.life;
        zp.sprite.position.set(
          zp.startX + Math.sin(t * Math.PI * 2) * 0.12 + zp.driftX * t,
          zp.startY + t * 1.2,
          zp.startZ
        );
        const sc = zp.baseScale * (0.72 + t * 0.62);
        zp.sprite.scale.set(sc, sc, 1);
        const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
        (zp.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, alpha * 0.92);
      }

      // Gentle OrbitControls target follow (shifts slightly back toward velvet bed when sleeping)
      const desiredTargetZ = isSleeping ? -0.95 : 0.15;
      const desiredTargetY = isSleeping ? 0.65 : 0.72;
      controls.target.z = THREE.MathUtils.lerp(controls.target.z, desiredTargetZ, dampSlow);
      controls.target.y = THREE.MathUtils.lerp(controls.target.y, desiredTargetY, dampSlow);
      controls.update();

      renderer.render(scene, camera);
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = window.requestAnimationFrame(tick);
    }
  }

  frameId = window.requestAnimationFrame(tick);

  return {
    setMode(mode: KittenSceneMode) {
      activeMode = mode;
      applySkyTargets();
    },

    setSkyState(phase: ISTSkyPhase, progress: number) {
      skyPhase = phase;
      sunProgress = progress;
      applySkyTargets();
    },

    triggerCelebration(kind: 'kiss' | 'hug' | 'sleep' | 'wake') {
      if (kind === 'kiss') {
        spawnHearts(0, 1.32, 0.42, 8, 0.95);
        hugHeartTimer = 0.4;
      } else if (kind === 'hug') {
        spawnHearts(0, 1.26, 0.38, 7, 0.9);
        hugHeartTimer = 0.45;
      } else if (kind === 'sleep') {
        nextSleepZAt = 0.15;
        spawnSleepZ();
      } else {
        waqas.hopTimer = 0.55;
        shajer.hopTimer = 0.55;
        spawnHearts(0, 1.15, 0.35, 5, 0.75);
      }
    },

    dispose() {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
      envRT.dispose();
      renderer.dispose();

      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    }
  };
}
