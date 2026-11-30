import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export type KittenActionMode = 'idle' | 'kiss' | 'hug' | 'sleep';
export type KittenIdentity = 'waqas' | 'shajer';
export type TouchZone = 'head' | 'body';
export type ISTSkyPhase = 'morning' | 'day' | 'sunset' | 'night';

export interface ISTTimeInfo {
  hour: number;
  minute: number;
  decimalHour: number;
  formattedTime: string;
  phase: ISTSkyPhase;
  phaseLabel: string;
}

export interface KittenTapEvent {
  kitten: KittenIdentity;
  zone: TouchZone;
  isSleeping: boolean;
}

export interface KittenWorldController {
  setActionMode: (mode: KittenActionMode) => void;
  getISTInfo: () => ISTTimeInfo;
  dispose: () => void;
}

interface KittenRig {
  id: KittenIdentity;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  headGroup: THREE.Group;
  earLeft: THREE.Group;
  earRight: THREE.Group;
  eyelidLeft: THREE.Mesh;
  eyelidRight: THREE.Mesh;
  happyArcLeft: THREE.Mesh;
  happyArcRight: THREE.Mesh;
  blushLeftMat: THREE.MeshBasicMaterial;
  blushRightMat: THREE.MeshBasicMaterial;
  pawFrontLeft: THREE.Group;
  pawFrontRight: THREE.Group;
  tailSegments: THREE.Group[];
  shadowDisc: THREE.Mesh;
  reactTimer: number;
  reactKind: TouchZone | null;
  blinkTimer: number;
  blinkPhase: number;
}

interface FloatingParticle {
  sprite: THREE.Sprite;
  velocity: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
  swayOffset: number;
  active: boolean;
}

// Module-scope reusable scratch objects (zero per-frame GC allocation)
const _pointer = new THREE.Vector2();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();
const _vec3 = new THREE.Vector3();

/** Compute real India Standard Time (Asia/Kolkata) cleanly */
export function computeCurrentIST(): ISTTimeInfo {
  const now = new Date();
  let hour = 12;
  let minute = 0;
  let formattedTime = '12:00 PM';

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: false
    }).formatToParts(now);

    const hPart = parts.find((p) => p.type === 'hour')?.value;
    const mPart = parts.find((p) => p.type === 'minute')?.value;
    hour = hPart ? parseInt(hPart, 10) % 24 : now.getHours();
    minute = mPart ? parseInt(mPart, 10) : now.getMinutes();

    formattedTime = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    }).format(now);
  } catch {
    // UTC + 5:30 fallback
    const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
    const istDate = new Date(utcMs + 5.5 * 3600000);
    hour = istDate.getHours();
    minute = istDate.getMinutes();
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    const ampm = hour >= 12 ? 'PM' : 'AM';
    formattedTime = `${h12}:${String(minute).padStart(2, '0')} ${ampm}`;
  }

  const decimalHour = hour + minute / 60;
  let phase: ISTSkyPhase = 'day';
  let phaseLabel = 'Sunlit Day';

  if (decimalHour >= 5.5 && decimalHour < 8.5) {
    phase = 'morning';
    phaseLabel = 'Soft Sunrise';
  } else if (decimalHour >= 8.5 && decimalHour < 16.75) {
    phase = 'day';
    phaseLabel = 'Warm Daylight';
  } else if (decimalHour >= 16.75 && decimalHour < 19.0) {
    phase = 'sunset';
    phaseLabel = 'Golden Sunset';
  } else {
    phase = 'night';
    phaseLabel = 'Moonlit Night';
  }

  return { hour, minute, decimalHour, formattedTime, phase, phaseLabel };
}

/** Detect software WebGL (SwiftShader / llvmpipe / WARP) cleanly */
function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

/** Procedural warm oak wood floor texture */
function createWoodFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#5c3c2e';
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const shade = 82 + (i % 3) * 9;
    ctx.fillStyle = `rgb(${shade + 22}, ${shade - 4}, ${shade - 18})`;
    ctx.fillRect(0, y + 1, 512, plankH - 2);

    // Subtle wood grain streaks
    ctx.strokeStyle = 'rgba(42, 22, 16, 0.16)';
    ctx.lineWidth = 1.4;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      const gy = y + 6 + g * (plankH / 6.5);
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(170, gy + ((i + g) % 2 ? 3 : -3), 340, gy - 2, 512, gy + 1);
      ctx.stroke();
    }

    // Plank seam
    ctx.fillStyle = 'rgba(28, 14, 10, 0.45)';
    ctx.fillRect(0, y, 512, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Procedural woven plush dusty-rose rug texture */
function createRugTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
  grad.addColorStop(0, '#c88b98');
  grad.addColorStop(0.65, '#a86978');
  grad.addColorStop(0.88, '#e7c6ce');
  grad.addColorStop(0.94, '#925464');
  grad.addColorStop(1, '#7a4453');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle woven concentric rings
  ctx.strokeStyle = 'rgba(255, 240, 244, 0.15)';
  ctx.lineWidth = 2;
  for (let r = 24; r < 248; r += 16) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Subtle heart stitch motif in center
  ctx.save();
  ctx.translate(256, 260);
  ctx.scale(1.5, 1.5);
  ctx.strokeStyle = 'rgba(255, 241, 242, 0.25)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.bezierCurveTo(-28, -2, -26, -24, -10, -24);
  ctx.bezierCurveTo(-2, -24, 0, -16, 0, -13);
  ctx.bezierCurveTo(0, -16, 2, -24, 10, -24);
  ctx.bezierCurveTo(26, -24, 28, -2, 0, 18);
  ctx.stroke();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Procedural soft fur canvas texture (cream-ginger tabby or snowy white-blush) */
function createFurTexture(kind: KittenIdentity, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'waqas') {
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#f3b77e');
    bg.addColorStop(0.45, '#f6cfa6');
    bg.addColorStop(1, '#fbe6cc');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Soft ginger tabby forehead / back stripes
    ctx.fillStyle = 'rgba(216, 126, 62, 0.34)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.ellipse(256, 60 + i * 52, 165 - (i % 2) * 30, 11, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Fine plush brush hairs
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.26)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 650; i++) {
      const x = (i * 73) % 512;
      const y = (i * 139) % 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3, y + 9);
      ctx.stroke();
    }
  } else {
    // Shajer: snowy cream-white with delicate soft blush shimmer
    const bg = ctx.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, '#fff9f8');
    bg.addColorStop(0.55, '#fff3f5');
    bg.addColorStop(1, '#fde4eb');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle rosy velvet fur wisps
    ctx.strokeStyle = 'rgba(244, 180, 198, 0.24)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 650; i++) {
      const x = (i * 97) % 512;
      const y = (i * 151) % 512;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 2, y + 9);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Procedural expressive glossy kitten eye texture */
function createEyeTexture(kind: KittenIdentity, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Soft warm white sclera edge
  ctx.fillStyle = '#fff9f5';
  ctx.fillRect(0, 0, 256, 256);

  // Rich glossy iris
  const irisGrad = ctx.createRadialGradient(128, 134, 24, 128, 128, 118);
  if (kind === 'waqas') {
    irisGrad.addColorStop(0, '#4a2b13');
    irisGrad.addColorStop(0.52, '#9a5b25');
    irisGrad.addColorStop(0.84, '#d9964e');
    irisGrad.addColorStop(1, '#3b200d');
  } else {
    irisGrad.addColorStop(0, '#2d1828');
    irisGrad.addColorStop(0.5, '#6b3b5a');
    irisGrad.addColorStop(0.84, '#b8769a');
    irisGrad.addColorStop(1, '#26101f');
  }

  ctx.beginPath();
  ctx.arc(128, 128, 114, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Deep expressive dark pupil
  ctx.beginPath();
  ctx.arc(128, 128, 66, 0, Math.PI * 2);
  ctx.fillStyle = '#120a10';
  ctx.fill();

  // Big Pixar primary catchlight
  ctx.beginPath();
  ctx.arc(92, 92, 26, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fill();

  // Secondary sparkle catchlight
  ctx.beginPath();
  ctx.arc(164, 160, 12, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 245, 248, 0.85)';
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Soft radial contact shadow texture */
function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(22, 8, 18, 0.55)');
  grad.addColorStop(0.55, 'rgba(22, 8, 18, 0.22)');
  grad.addColorStop(1, 'rgba(22, 8, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/** Framed romantic heart wall art texture */
function createWallArtTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 256, 320);
  bg.addColorStop(0, '#2a1226');
  bg.addColorStop(1, '#4c1e38');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 320);

  // Subtle gold inner border
  ctx.strokeStyle = 'rgba(253, 230, 138, 0.48)';
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, 220, 284);

  // Glowing golden-rose intertwined hearts
  ctx.save();
  ctx.translate(128, 146);
  ctx.fillStyle = '#fb7185';
  ctx.shadowColor = '#fb7185';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(0, 44);
  ctx.bezierCurveTo(-68, -2, -62, -56, -24, -56);
  ctx.bezierCurveTo(-4, -56, 0, -34, 0, -28);
  ctx.bezierCurveTo(0, -34, 4, -56, 24, -56);
  ctx.bezierCurveTo(62, -56, 68, -2, 0, 44);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#fde68a';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('W & S', 128, 246);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Dynamic IST sky gradient canvas texture rendered behind the window */
function updateWindowSkyCanvas(
  ctx: CanvasRenderingContext2D,
  phase: ISTSkyPhase
): void {
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const grad = ctx.createLinearGradient(0, 0, 0, h);

  if (phase === 'morning') {
    grad.addColorStop(0, '#4c88c9');
    grad.addColorStop(0.55, '#f2a89b');
    grad.addColorStop(1, '#fde3b4');
  } else if (phase === 'day') {
    grad.addColorStop(0, '#3a8bd6');
    grad.addColorStop(0.6, '#7ec4f2');
    grad.addColorStop(1, '#d8f0ff');
  } else if (phase === 'sunset') {
    grad.addColorStop(0, '#2e2256');
    grad.addColorStop(0.45, '#b64a6c');
    grad.addColorStop(0.8, '#f18c6b');
    grad.addColorStop(1, '#ffd28e');
  } else {
    grad.addColorStop(0, '#07091c');
    grad.addColorStop(0.55, '#131636');
    grad.addColorStop(1, '#261a3f');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle distant soft skyline hills
  ctx.fillStyle =
    phase === 'night'
      ? 'rgba(10, 8, 24, 0.72)'
      : phase === 'sunset'
      ? 'rgba(54, 24, 48, 0.45)'
      : 'rgba(102, 146, 178, 0.3)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.76);
  ctx.quadraticCurveTo(w * 0.25, h * 0.66, w * 0.52, h * 0.77);
  ctx.quadraticCurveTo(w * 0.78, h * 0.85, w, h * 0.7);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

/** Sprite texture for 3D floating hearts and sleep Zzz */
function createParticleSpriteTexture(kind: 'heart' | 'zzz'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  if (kind === 'heart') {
    ctx.save();
    ctx.translate(64, 68);
    const grad = ctx.createLinearGradient(0, -40, 0, 38);
    grad.addColorStop(0, '#fda4af');
    grad.addColorStop(0.5, '#fb7185');
    grad.addColorStop(1, '#e11d48');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(251, 113, 133, 0.85)';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(0, 34);
    ctx.bezierCurveTo(-50, 0, -46, -42, -18, -42);
    ctx.bezierCurveTo(-3, -42, 0, -24, 0, -20);
    ctx.bezierCurveTo(0, -24, 3, -42, 18, -42);
    ctx.bezierCurveTo(46, -42, 50, 0, 0, 34);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#fde68a';
    ctx.shadowColor = 'rgba(253, 230, 138, 0.8)';
    ctx.shadowBlur = 10;
    ctx.font = 'italic bold 64px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('z', 64, 66);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Build a charming, stylized, articulated multi-part 3D kitten rig
 * (12+ sculpted sub-parts: torso, belly patch, head, muzzle cheeks, ears + inner ears,
 * glossy eyes + animated eyelids + happy smile arcs, blush discs, whiskers, articulated paws,
 * multi-segment tail, collar heart charm or satin ribbon bow).
 */
function buildKittenRig(
  id: KittenIdentity,
  maxAnisotropy: number,
  shadowTex: THREE.CanvasTexture,
  clickables: THREE.Object3D[]
): KittenRig {
  const isWaqas = id === 'waqas';
  const root = new THREE.Group();
  root.name = `kitten-${id}`;

  const scaleFactor = isWaqas ? 1.02 : 0.94;
  root.scale.setScalar(scaleFactor);

  // Soft grounded contact shadow disc
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.05),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.42
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.028;
  root.add(shadowDisc);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const furTex = createFurTexture(id, maxAnisotropy);
  const furMat = new THREE.MeshStandardMaterial({
    map: furTex,
    roughness: 0.84,
    metalness: 0.02
  });

  const accentFurMat = new THREE.MeshStandardMaterial({
    color: isWaqas ? 0xfff3e2 : 0xfff8fa,
    roughness: 0.88,
    metalness: 0.01
  });

  const innerEarMat = new THREE.MeshStandardMaterial({
    color: isWaqas ? 0xf6b3a8 : 0xf9b4cb,
    roughness: 0.72,
    metalness: 0.02
  });

  const noseMat = new THREE.MeshStandardMaterial({
    color: isWaqas ? 0xe9828c : 0xf47299,
    roughness: 0.35,
    metalness: 0.05
  });

  // 1. Torso (rounded plush sitting body)
  const torsoGeo = new THREE.SphereGeometry(0.36, 28, 22);
  torsoGeo.scale(0.95, 1.08, 1.02);
  const torso = new THREE.Mesh(torsoGeo, furMat);
  torso.position.set(0, 0.39, -0.02);
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyPivot.add(torso);

  // 2. Soft cream/blush chest & tummy oval
  const bellyGeo = new THREE.SphereGeometry(0.25, 22, 18);
  bellyGeo.scale(0.88, 1.02, 0.6);
  const belly = new THREE.Mesh(bellyGeo, accentFurMat);
  belly.position.set(0, 0.36, 0.22);
  bodyPivot.add(belly);

  // 3. Back haunches / paws (grounded flush on Y=0)
  const backPawGeo = new THREE.SphereGeometry(0.13, 16, 14);
  backPawGeo.scale(0.9, 0.65, 1.25);
  const backLeft = new THREE.Mesh(backPawGeo, accentFurMat);
  backLeft.position.set(-0.22, 0.09, 0.06);
  backLeft.castShadow = true;
  bodyPivot.add(backLeft);

  const backRight = new THREE.Mesh(backPawGeo, accentFurMat);
  backRight.position.set(0.22, 0.09, 0.06);
  backRight.castShadow = true;
  bodyPivot.add(backRight);

  // 4. Articulated Front Paws (used for waving & hugging)
  const buildFrontPaw = (side: -1 | 1) => {
    const pawGroup = new THREE.Group();
    pawGroup.position.set(side * 0.17, 0.36, 0.22);

    const limbGeo = new THREE.CapsuleGeometry(0.075, 0.22, 8, 14);
    const limb = new THREE.Mesh(limbGeo, furMat);
    limb.position.set(0, -0.14, 0.02);
    limb.castShadow = true;
    pawGroup.add(limb);

    const mittensGeo = new THREE.SphereGeometry(0.088, 14, 12);
    mittensGeo.scale(1.0, 0.72, 1.18);
    const mitten = new THREE.Mesh(mittensGeo, accentFurMat);
    mitten.position.set(0, -0.27, 0.05);
    mitten.castShadow = true;
    pawGroup.add(mitten);

    bodyPivot.add(pawGroup);
    return pawGroup;
  };

  const pawFrontLeft = buildFrontPaw(-1);
  const pawFrontRight = buildFrontPaw(1);

  // 5. Collar + Golden Heart Charm (Waqas) or Delicate Pearl Necklace (Shajer)
  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.24, 0.028, 12, 28),
    new THREE.MeshStandardMaterial({
      color: isWaqas ? 0xc84b68 : 0xf48fb1,
      roughness: 0.42,
      metalness: 0.12
    })
  );
  collar.rotation.x = Math.PI / 2 + 0.14;
  collar.position.set(0, 0.67, 0.03);
  bodyPivot.add(collar);

  const charm = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 16, 14),
    new THREE.MeshStandardMaterial({
      color: isWaqas ? 0xf6c95e : 0xffe4ec,
      roughness: 0.18,
      metalness: isWaqas ? 0.88 : 0.35
    })
  );
  charm.scale.set(1.05, 1.0, 0.65);
  charm.position.set(0, 0.62, 0.28);
  bodyPivot.add(charm);

  // 6. Articulated Curved Multi-Segment Tail
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Object3D = bodyPivot;
  const tailBasePos = new THREE.Vector3(0, 0.22, -0.32);

  for (let i = 0; i < 4; i++) {
    const segGroup = new THREE.Group();
    if (i === 0) {
      segGroup.position.copy(tailBasePos);
      segGroup.rotation.x = -0.45;
    } else {
      segGroup.position.set(0, 0.15, -0.05);
      segGroup.rotation.x = 0.22;
    }

    const r = 0.068 - i * 0.008;
    const segMesh = new THREE.Mesh(
      new THREE.CapsuleGeometry(r, 0.13, 8, 12),
      i === 3 ? accentFurMat : furMat
    );
    segMesh.position.set(0, 0.08, -0.02);
    segMesh.castShadow = true;
    segGroup.add(segMesh);

    tailParent.add(segGroup);
    tailSegments.push(segGroup);
    tailParent = segGroup;
  }

  // 7. Expressive Head Group
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.96, 0.06);
  bodyPivot.add(headGroup);

  const headGeo = new THREE.SphereGeometry(0.39, 32, 26);
  headGeo.scale(1.08, 0.96, 0.98);
  const headMesh = new THREE.Mesh(headGeo, furMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headGroup.add(headMesh);

  // Cute plush muzzle cheeks
  const cheekGeo = new THREE.SphereGeometry(0.115, 16, 14);
  cheekGeo.scale(1.15, 0.88, 0.82);
  const muzzleLeft = new THREE.Mesh(cheekGeo, accentFurMat);
  muzzleLeft.position.set(-0.085, -0.085, 0.34);
  headGroup.add(muzzleLeft);

  const muzzleRight = new THREE.Mesh(cheekGeo, accentFurMat);
  muzzleRight.position.set(0.085, -0.085, 0.34);
  headGroup.add(muzzleRight);

  // Tiny sculpted heart-pink nose
  const noseGeo = new THREE.SphereGeometry(0.044, 14, 12);
  noseGeo.scale(1.25, 0.85, 0.78);
  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.position.set(0, -0.03, 0.395);
  headGroup.add(nose);

  // Sweet curved smile line (W-shaped cat smile)
  const smileCurveL = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, -0.065, 0.395),
    new THREE.Vector3(-0.045, -0.115, 0.39),
    new THREE.Vector3(-0.095, -0.088, 0.375)
  );
  const smileCurveR = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, -0.065, 0.395),
    new THREE.Vector3(0.045, -0.115, 0.39),
    new THREE.Vector3(0.095, -0.088, 0.375)
  );
  const smileMat = new THREE.MeshBasicMaterial({ color: 0x5c2b36 });
  headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(smileCurveL, 10, 0.008, 6, false), smileMat));
  headGroup.add(new THREE.Mesh(new THREE.TubeGeometry(smileCurveR, 10, 0.008, 6, false), smileMat));

  // Delicate whiskers (3 per side)
  const whiskerMat = new THREE.MeshBasicMaterial({
    color: isWaqas ? 0xfff1dc : 0xf9dfe8,
    transparent: true,
    opacity: 0.78
  });
  [-1, 1].forEach((side) => {
    [-0.025, -0.065, -0.105].forEach((wy, idx) => {
      const wCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(side * 0.21, wy, 0.3),
        new THREE.Vector3(side * 0.35, wy + (idx === 0 ? 0.02 : -0.015), 0.28),
        new THREE.Vector3(side * 0.48, wy + (idx === 0 ? 0.04 : -0.04), 0.22)
      );
      const wMesh = new THREE.Mesh(
        new THREE.TubeGeometry(wCurve, 6, 0.0045, 5, false),
        whiskerMat
      );
      headGroup.add(wMesh);
    });
  });

  // 8. Expressive Glossy Eyes + Animated Eyelids + Happy Smile Arcs
  const eyeTex = createEyeTexture(id, maxAnisotropy);
  const eyeMat = new THREE.MeshPhysicalMaterial({
    map: eyeTex,
    roughness: 0.08,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06
  });

  const eyelidMat = new THREE.MeshStandardMaterial({
    color: isWaqas ? 0xf5caa0 : 0xfff4f7,
    roughness: 0.85
  });

  const happyArcMat = new THREE.MeshBasicMaterial({ color: 0x4a2030 });

  const buildEye = (side: -1 | 1) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.165, 0.045, 0.335);
    eyeGroup.rotation.y = side * 0.24;

    const eyeball = new THREE.Mesh(new THREE.SphereGeometry(0.088, 22, 18), eyeMat);
    eyeball.rotation.y = -Math.PI / 2;
    eyeGroup.add(eyeball);

    // Animated eyelid shell (scales Y from 0.01 open -> 1.04 closed)
    const eyelid = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      eyelidMat
    );
    eyelid.position.set(0, 0.012, 0.004);
    eyelid.scale.set(1.02, 0.02, 1.02);
    eyeGroup.add(eyelid);

    // Cute curved happy eye arc (^ ^) shown during purr / kiss / hug
    const happyCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.068, -0.012, 0.098),
      new THREE.Vector3(0, 0.052, 0.105),
      new THREE.Vector3(0.068, -0.012, 0.098)
    );
    const happyArc = new THREE.Mesh(
      new THREE.TubeGeometry(happyCurve, 12, 0.011, 6, false),
      happyArcMat
    );
    happyArc.visible = false;
    eyeGroup.add(happyArc);

    // Delicate feminine eyelashes for Shajer
    if (!isWaqas) {
      const lashCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(side * 0.05, 0.055, 0.072),
        new THREE.Vector3(side * 0.09, 0.075, 0.06),
        new THREE.Vector3(side * 0.115, 0.095, 0.042)
      );
      eyeGroup.add(
        new THREE.Mesh(new THREE.TubeGeometry(lashCurve, 6, 0.007, 5, false), happyArcMat)
      );
    }

    headGroup.add(eyeGroup);
    return { eyelid, happyArc };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  // 9. Rosy Blush Cheeks (fade smoothly brighter when petted/kissed/hugged)
  const blushGeo = new THREE.CircleGeometry(0.072, 18);
  const blushLeftMat = new THREE.MeshBasicMaterial({
    color: 0xff7597,
    transparent: true,
    opacity: isWaqas ? 0.16 : 0.34,
    depthWrite: false
  });
  const blushRightMat = blushLeftMat.clone();

  const blushLeft = new THREE.Mesh(blushGeo, blushLeftMat);
  blushLeft.position.set(-0.245, -0.06, 0.315);
  blushLeft.rotation.y = -0.58;
  headGroup.add(blushLeft);

  const blushRight = new THREE.Mesh(blushGeo, blushRightMat);
  blushRight.position.set(0.245, -0.06, 0.315);
  blushRight.rotation.y = 0.58;
  headGroup.add(blushRight);

  // 10. Pointed Sculpted Kitten Ears with Inner Pink Shells
  const buildEar = (side: -1 | 1) => {
    const earGroup = new THREE.Group();
    earGroup.position.set(side * 0.24, 0.29, 0.02);
    earGroup.rotation.z = -side * 0.32;
    earGroup.rotation.x = 0.1;

    const outerGeo = new THREE.ConeGeometry(0.145, 0.29, 18);
    outerGeo.scale(1.0, 1.0, 0.68);
    const outer = new THREE.Mesh(outerGeo, furMat);
    outer.position.y = 0.11;
    outer.castShadow = true;
    earGroup.add(outer);

    const innerGeo = new THREE.ConeGeometry(0.088, 0.2, 14);
    innerGeo.scale(1.0, 1.0, 0.52);
    const inner = new THREE.Mesh(innerGeo, innerEarMat);
    inner.position.set(0, 0.095, 0.042);
    earGroup.add(inner);

    headGroup.add(earGroup);
    return earGroup;
  };

  const earLeft = buildEar(-1);
  const earRight = buildEar(1);

  // 11. Signature Accessories: Hair Ribbon Bow for Shajer / Cute Soft Tuft for Waqas
  if (!isWaqas) {
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0.18, 0.34, 0.15);
    bowGroup.rotation.set(0.12, 0.24, -0.35);

    const bowMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      roughness: 0.36,
      metalness: 0.1
    });

    const loopGeo = new THREE.SphereGeometry(0.075, 14, 12);
    loopGeo.scale(1.28, 0.72, 0.55);
    const loopL = new THREE.Mesh(loopGeo, bowMat);
    loopL.position.x = -0.068;
    loopL.rotation.z = 0.2;
    bowGroup.add(loopL);

    const loopR = new THREE.Mesh(loopGeo, bowMat);
    loopR.position.x = 0.068;
    loopR.rotation.z = -0.2;
    bowGroup.add(loopR);

    const knot = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        roughness: 0.2,
        metalness: 0.7
      })
    );
    knot.position.z = 0.025;
    bowGroup.add(knot);
    headGroup.add(bowGroup);
  } else {
    // Playful soft cream-ginger hair tuft atop Waqas's head
    const tuftGeo = new THREE.ConeGeometry(0.065, 0.15, 10);
    const tuft = new THREE.Mesh(tuftGeo, furMat);
    tuft.position.set(-0.02, 0.38, 0.09);
    tuft.rotation.set(0.28, 0, 0.26);
    headGroup.add(tuft);
  }

  // 12. Simplified Invisible Raycast Proxy Meshes (fast accurate mobile touch zones)
  const headHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.47, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  headHit.userData = { kitten: id, zone: 'head' as TouchZone };
  headGroup.add(headHit);
  clickables.push(headHit);

  const bodyHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bodyHit.position.set(0, 0.38, 0);
  bodyHit.userData = { kitten: id, zone: 'body' as TouchZone };
  bodyPivot.add(bodyHit);
  clickables.push(bodyHit);

  return {
    id,
    root,
    bodyPivot,
    headGroup,
    earLeft,
    earRight,
    eyelidLeft: leftEye.eyelid,
    eyelidRight: rightEye.eyelid,
    happyArcLeft: leftEye.happyArc,
    happyArcRight: rightEye.happyArc,
    blushLeftMat,
    blushRightMat,
    pawFrontLeft,
    pawFrontRight,
    tailSegments,
    shadowDisc,
    reactTimer: 0,
    reactKind: null,
    blinkTimer: isWaqas ? 2.1 : 3.2,
    blinkPhase: 0
  };
}

/**
 * Mount the full 3D Kitten Bedroom Sanctuary inside a dedicated ref container.
 */
export function mountKittenSanctuary(
  container: HTMLDivElement,
  callbacks: {
    onTapKitten: (event: KittenTapEvent) => void;
    onISTUpdate: (info: ISTTimeInfo) => void;
    onWebGLError?: () => void;
  }
): KittenWorldController {
  const isSoftwareGl = detectSoftwareWebGL();
  let disposed = false;
  let frameId = 0;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false
    });
  } catch {
    callbacks.onWebGLError?.();
    return {
      setActionMode: () => {},
      getISTInfo: computeCurrentIST,
      dispose: () => {}
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const initialWidth = Math.max(container.clientWidth, 300);
  const initialHeight = Math.max(container.clientHeight, 300);
  renderer.setSize(initialWidth, initialHeight);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.touchAction = 'none';
  container.appendChild(renderer.domElement);

  const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b101c);
  scene.fog = new THREE.FogExp2(0x1b101c, 0.045);

  // Studio environment reflections (zero external HDRI)
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();

  // Camera & Constrained OrbitControls
  const camera = new THREE.PerspectiveCamera(42, initialWidth / initialHeight, 0.1, 40);
  camera.position.set(0, 2.05, 5.15);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.85, -0.15);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.06;
  controls.enablePan = false;
  controls.minDistance = 3.1;
  controls.maxDistance = 6.6;
  controls.minPolarAngle = Math.PI * 0.22;
  controls.maxPolarAngle = Math.PI * 0.49;
  controls.minAzimuthAngle = -Math.PI * 0.34;
  controls.maxAzimuthAngle = Math.PI * 0.34;
  controls.update();

  // =========================================================================
  // LIGHTING RIG (Dynamic IST Day / Sunset / Night)
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0xffe9dc, 0x452635, 0.95);
  scene.add(hemiLight);

  const windowKeyLight = new THREE.DirectionalLight(0xfff1d6, 1.55);
  windowKeyLight.position.set(0.8, 3.6, -2.5);
  windowKeyLight.castShadow = !isSoftwareGl;
  windowKeyLight.shadow.mapSize.set(1024, 1024);
  windowKeyLight.shadow.camera.near = 0.5;
  windowKeyLight.shadow.camera.far = 14;
  windowKeyLight.shadow.camera.left = -4.2;
  windowKeyLight.shadow.camera.right = 4.2;
  windowKeyLight.shadow.camera.top = 4.2;
  windowKeyLight.shadow.camera.bottom = -4.2;
  windowKeyLight.shadow.bias = -0.0005;
  windowKeyLight.shadow.normalBias = 0.025;
  scene.add(windowKeyLight);

  // Soft front fill light so kitten faces stay luminous and legible at night too
  const frontFillLight = new THREE.DirectionalLight(0xffdce8, 0.65);
  frontFillLight.position.set(-2.2, 2.8, 4.2);
  scene.add(frontFillLight);

  // Cozy warm bedside lamp PointLight
  const lampLight = new THREE.PointLight(0xffb56b, 1.4, 9.5, 1.6);
  lampLight.position.set(2.05, 1.42, -1.65);
  scene.add(lampLight);

  // Soft romantic glow light that warms up during Hug / Kiss
  const romanceGlowLight = new THREE.PointLight(0xfb7185, 0, 5.5, 1.8);
  romanceGlowLight.position.set(0, 1.15, 0.6);
  scene.add(romanceGlowLight);

  // =========================================================================
  // COZY ROMANTIC BEDROOM ENVIRONMENT
  // =========================================================================
  const roomGroup = new THREE.Group();
  scene.add(roomGroup);

  const floorTex = createWoodFloorTexture(maxAnisotropy);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.04
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(11, 10), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  roomGroup.add(floor);

  // Plush woven dusty-rose circular rug (offset +0.02 on Y to prevent Z-fighting)
  const rugTex = createRugTexture(maxAnisotropy);
  const rug = new THREE.Mesh(
    new THREE.CylinderGeometry(2.05, 2.08, 0.036, 48),
    new THREE.MeshStandardMaterial({
      map: rugTex,
      roughness: 0.94,
      metalness: 0.0
    })
  );
  rug.position.set(0, 0.018, 0.12);
  rug.receiveShadow = true;
  roomGroup.add(rug);

  // Soft blush-ivory bedroom walls with window opening on back wall (z = -2.55)
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x3b2434,
    roughness: 0.88,
    metalness: 0.02
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xf5e6ea,
    roughness: 0.52,
    metalness: 0.04
  });

  // Back wall assembled around the central window opening (x in [-1.35, 1.35], y in [1.35, 3.25])
  const backLower = new THREE.Mesh(new THREE.BoxGeometry(11, 1.35, 0.2), wallMat);
  backLower.position.set(0, 0.675, -2.55);
  backLower.receiveShadow = true;
  roomGroup.add(backLower);

  const backUpper = new THREE.Mesh(new THREE.BoxGeometry(11, 1.5, 0.2), wallMat);
  backUpper.position.set(0, 4.0, -2.55);
  roomGroup.add(backUpper);

  const backLeft = new THREE.Mesh(new THREE.BoxGeometry(4.15, 1.9, 0.2), wallMat);
  backLeft.position.set(-3.425, 2.3, -2.55);
  backLeft.receiveShadow = true;
  roomGroup.add(backLeft);

  const backRight = new THREE.Mesh(new THREE.BoxGeometry(4.15, 1.9, 0.2), wallMat);
  backRight.position.set(3.425, 2.3, -2.55);
  backRight.receiveShadow = true;
  roomGroup.add(backRight);

  // Side walls to enclose cozy bedroom cleanly
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5.2, 10), wallMat);
  leftWall.position.set(-4.3, 2.6, 0.5);
  leftWall.receiveShadow = true;
  roomGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 5.2, 10), wallMat);
  rightWall.position.set(4.3, 2.6, 0.5);
  rightWall.receiveShadow = true;
  roomGroup.add(rightWall);

  // Baseboard trim
  const baseboard = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.16, 0.08), trimMat);
  baseboard.position.set(0, 0.08, -2.42);
  roomGroup.add(baseboard);

  // Mullioned Bedroom Window Frame + Sill + Flowing Curtains
  const windowFrameGroup = new THREE.Group();
  windowFrameGroup.position.set(0, 2.3, -2.45);
  roomGroup.add(windowFrameGroup);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(2.95, 0.1, 0.34), trimMat);
  sill.position.set(0, -0.96, 0.06);
  sill.castShadow = true;
  sill.receiveShadow = true;
  windowFrameGroup.add(sill);

  const topTrim = new THREE.Mesh(new THREE.BoxGeometry(2.92, 0.11, 0.22), trimMat);
  topTrim.position.set(0, 0.96, 0.03);
  windowFrameGroup.add(topTrim);

  const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.96, 0.22), trimMat);
  leftTrim.position.set(-1.38, 0, 0.03);
  windowFrameGroup.add(leftTrim);

  const rightTrim = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.96, 0.22), trimMat);
  rightTrim.position.set(1.38, 0, 0.03);
  windowFrameGroup.add(rightTrim);

  // Window cross mullions
  const vMullion = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.88, 0.09), trimMat);
  windowFrameGroup.add(vMullion);
  const hMullion = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.055, 0.09), trimMat);
  hMullion.position.y = 0.05;
  windowFrameGroup.add(hMullion);

  // Sheer soft blush curtains flanking the window
  const curtainMat = new THREE.MeshStandardMaterial({
    color: 0xe6b5c4,
    roughness: 0.9,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  [-1, 1].forEach((side) => {
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 2.55, 14, 1, true), curtainMat);
    curtain.scale.set(0.65, 1, 0.55);
    curtain.position.set(side * 1.54, -0.18, 0.14);
    curtain.castShadow = true;
    windowFrameGroup.add(curtain);
  });

  // Curtain rod
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 3.6, 12),
    new THREE.MeshStandardMaterial({ color: 0xe7c27c, roughness: 0.25, metalness: 0.8 })
  );
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, 1.12, 0.16);
  windowFrameGroup.add(rod);

  // =========================================================================
  // EXTERIOR IST SKY RIG (Sun + Clouds by Day, Crescent Moon + Stars at Night)
  // =========================================================================
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 512;
  skyCanvas.height = 384;
  const skyCtx = skyCanvas.getContext('2d')!;
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;

  const skyBackdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(5.6, 3.8),
    new THREE.MeshBasicMaterial({ map: skyTex })
  );
  skyBackdrop.position.set(0, 2.35, -3.55);
  roomGroup.add(skyBackdrop);

  // Sun orb + soft halo
  const sunGroup = new THREE.Group();
  sunGroup.position.set(0.55, 2.75, -3.25);
  const sunCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 22, 18),
    new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
  );
  const sunHalo = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.34,
      depthWrite: false
    })
  );
  sunGroup.add(sunCore, sunHalo);
  roomGroup.add(sunGroup);

  // Puffy drifting daytime clouds outside window
  const cloudsGroup = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.85
  });
  const makeCloud = (x: number, y: number, scale: number) => {
    const cg = new THREE.Group();
    const parts = [
      [0, 0, 0.22],
      [-0.2, -0.04, 0.16],
      [0.21, -0.05, 0.17],
      [0.08, 0.1, 0.15]
    ];
    parts.forEach(([px, py, r]) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
      puff.position.set(px, py, 0);
      puff.scale.set(1.2, 0.78, 0.45);
      cg.add(puff);
    });
    cg.position.set(x, y, -3.22);
    cg.scale.setScalar(scale);
    cloudsGroup.add(cg);
    return cg;
  };
  const cloud1 = makeCloud(-0.85, 2.68, 0.9);
  const cloud2 = makeCloud(0.75, 2.15, 0.72);
  roomGroup.add(cloudsGroup);

  // Glowing Crescent Moon outside window at night
  const moonGroup = new THREE.Group();
  moonGroup.position.set(0.68, 2.78, -3.22);
  const moonDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.22, 26),
    new THREE.MeshBasicMaterial({ color: 0xfef3c7 })
  );
  const moonCutout = new THREE.Mesh(
    new THREE.CircleGeometry(0.19, 24),
    new THREE.MeshBasicMaterial({ color: 0x101330 })
  );
  moonCutout.position.set(0.085, 0.055, 0.01);
  const moonHalo = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 26),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.22,
      depthWrite: false
    })
  );
  moonHalo.position.z = -0.01;
  moonGroup.add(moonHalo, moonDisc, moonCutout);
  roomGroup.add(moonGroup);

  // InstancedMesh Twinkling Starfield outside window (36 stars)
  const starCount = 36;
  const starMat = new THREE.MeshBasicMaterial({
    color: 0xfff8dc,
    transparent: true,
    opacity: 0.9
  });
  const starsMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(0.022, 8), starMat, starCount);
  const starMatrix = new THREE.Matrix4();
  const starSeeds: { x: number; y: number; phase: number; s: number }[] = [];
  for (let i = 0; i < starCount; i++) {
    const sx = -1.6 + ((i * 97) % 100) / 100 * 3.2;
    const sy = 1.65 + ((i * 53) % 100) / 100 * 1.65;
    const s = 0.65 + ((i * 29) % 10) * 0.08;
    starSeeds.push({ x: sx, y: sy, phase: i * 0.7, s });
    starMatrix.makeTranslation(sx, sy, -3.35);
    starsMesh.setMatrixAt(i, starMatrix);
  }
  starsMesh.instanceMatrix.needsUpdate = true;
  starsMesh.computeBoundingSphere();
  roomGroup.add(starsMesh);

  // =========================================================================
  // COZY BEDROOM FURNITURE: CUSHION PET BED, NIGHTSTAND LAMP, FAIRY LIGHTS, ART
  // =========================================================================
  // Cozy Velvet Cushion Bed (where both kittens curl up together for Sleep)
  const bedGroup = new THREE.Group();
  bedGroup.position.set(0, 0.036, -1.22);
  roomGroup.add(bedGroup);

  const bedOuterMat = new THREE.MeshStandardMaterial({
    color: 0x6b2f48,
    roughness: 0.88,
    metalness: 0.02
  });
  const bedInnerMat = new THREE.MeshStandardMaterial({
    color: 0xfce7ee,
    roughness: 0.92,
    metalness: 0.0
  });

  const bedRim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.21, 18, 42), bedOuterMat);
  bedRim.rotation.x = Math.PI / 2;
  bedRim.scale.set(1.22, 0.86, 0.92);
  bedRim.position.y = 0.19;
  bedRim.castShadow = true;
  bedRim.receiveShadow = true;
  bedGroup.add(bedRim);

  const bedMattress = new THREE.Mesh(new THREE.CylinderGeometry(0.94, 0.98, 0.16, 36), bedInnerMat);
  bedMattress.scale.set(1.2, 1, 0.84);
  bedMattress.position.y = 0.11;
  bedMattress.receiveShadow = true;
  bedGroup.add(bedMattress);

  // Cute accent throw pillow tucked at the back of the bed
  const pillow = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0xf48fb1, roughness: 0.86 })
  );
  pillow.scale.set(1.5, 0.72, 0.7);
  pillow.position.set(0, 0.31, -0.58);
  pillow.rotation.x = 0.22;
  pillow.castShadow = true;
  bedGroup.add(pillow);

  // Bedside Nightstand + Warm Glowing Lamp (Right side of room)
  const nightstandGroup = new THREE.Group();
  nightstandGroup.position.set(2.15, 0, -1.78);
  roomGroup.add(nightstandGroup);

  const woodDarkMat = new THREE.MeshStandardMaterial({
    color: 0x4b2e26,
    roughness: 0.62,
    metalness: 0.06
  });
  const standBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.86, 0.76), woodDarkMat);
  standBody.position.y = 0.43;
  standBody.castShadow = true;
  standBody.receiveShadow = true;
  nightstandGroup.add(standBody);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xe7c27c,
    roughness: 0.24,
    metalness: 0.86
  });
  const drawerKnob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 10), brassMat);
  drawerKnob.position.set(0, 0.56, 0.4);
  nightstandGroup.add(drawerKnob);

  // Lamp base + warm shade
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.34, 16), brassMat);
  lampBase.position.y = 1.03;
  lampBase.castShadow = true;
  nightstandGroup.add(lampBase);

  const lampShadeMat = new THREE.MeshStandardMaterial({
    color: 0xffe4c4,
    emissive: 0xffa952,
    emissiveIntensity: 0.65,
    roughness: 0.7
  });
  const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.29, 0.36, 20, 1, true), lampShadeMat);
  lampShade.position.y = 1.36;
  lampShade.material.side = THREE.DoubleSide;
  nightstandGroup.add(lampShade);

  // Framed Heart Art ("W & S") on Left Back Wall
  const artGroup = new THREE.Group();
  artGroup.position.set(-2.35, 2.25, -2.42);
  roomGroup.add(artGroup);

  const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.12, 0.06), brassMat);
  artGroup.add(frameOuter);
  const artTex = createWallArtTexture(maxAnisotropy);
  const artCanvasMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.8, 1.0),
    new THREE.MeshStandardMaterial({ map: artTex, roughness: 0.45 })
  );
  artCanvasMesh.position.z = 0.036;
  artGroup.add(artCanvasMesh);

  // Cozy Potted Plant on Left Floor Corner
  const potGroup = new THREE.Group();
  potGroup.position.set(-2.35, 0, -1.78);
  roomGroup.add(potGroup);
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.18, 0.36, 16),
    new THREE.MeshStandardMaterial({ color: 0xd99b8c, roughness: 0.78 })
  );
  pot.position.y = 0.18;
  pot.castShadow = true;
  potGroup.add(pot);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f8a68, roughness: 0.65 });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), leafMat);
    leaf.scale.set(0.65, 1.55, 0.25);
    leaf.position.set(Math.cos(angle) * 0.16, 0.48 + (i % 2) * 0.08, Math.sin(angle) * 0.16);
    leaf.rotation.set(Math.sin(angle) * 0.55, angle, -Math.cos(angle) * 0.55);
    potGroup.add(leaf);
  }

  // Hanging Warm Fairy Lights draped gracefully above the window
  const fairyCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-2.6, 3.45, -2.32),
    new THREE.Vector3(0, 3.05, -2.26),
    new THREE.Vector3(2.6, 3.45, -2.32)
  );
  const fairyWire = new THREE.Mesh(
    new THREE.TubeGeometry(fairyCurve, 28, 0.008, 6, false),
    new THREE.MeshBasicMaterial({ color: 0x47333d })
  );
  roomGroup.add(fairyWire);

  const fairyBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffc86b,
    emissiveIntensity: 1.5,
    roughness: 0.2
  });
  const fairyBulbs: THREE.Mesh[] = [];
  for (let i = 0; i <= 12; i++) {
    const pt = fairyCurve.getPoint(i / 12);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), fairyBulbMat);
    bulb.position.set(pt.x, pt.y - 0.04, pt.z);
    roomGroup.add(bulb);
    fairyBulbs.push(bulb);
  }

  // =========================================================================
  // BUILD BOTH ARTICULATED 3D KITTENS (WAQAS & SHAJER)
  // =========================================================================
  const clickables: THREE.Object3D[] = [];
  const shadowTex = createContactShadowTexture();

  const waqas = buildKittenRig('waqas', maxAnisotropy, shadowTex, clickables);
  waqas.root.position.set(-0.78, 0.036, 0.24);
  waqas.root.rotation.y = 0.22;
  scene.add(waqas.root);

  const shajer = buildKittenRig('shajer', maxAnisotropy, shadowTex, clickables);
  shajer.root.position.set(0.78, 0.036, 0.24);
  shajer.root.rotation.y = -0.22;
  scene.add(shajer.root);

  // =========================================================================
  // POOLED 3D FLOATING HEART & SLEEP Zzz PARTICLES
  // =========================================================================
  const heartTex = createParticleSpriteTexture('heart');
  const zzzTex = createParticleSpriteTexture('zzz');

  const heartPool: FloatingParticle[] = [];
  const zzzPool: FloatingParticle[] = [];

  for (let i = 0; i < 18; i++) {
    const mat = new THREE.SpriteMaterial({
      map: heartTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    heartPool.push({
      sprite,
      velocity: new THREE.Vector3(),
      age: 0,
      maxAge: 1.8,
      baseScale: 0.28,
      swayOffset: i * 1.1,
      active: false
    });
  }

  for (let i = 0; i < 8; i++) {
    const mat = new THREE.SpriteMaterial({
      map: zzzTex,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    zzzPool.push({
      sprite,
      velocity: new THREE.Vector3(),
      age: 0,
      maxAge: 2.4,
      baseScale: 0.24,
      swayOffset: i * 1.4,
      active: false
    });
  }

  const spawnHearts = (x: number, y: number, z: number, count = 4) => {
    let spawned = 0;
    for (let i = 0; i < heartPool.length && spawned < count; i++) {
      const p = heartPool[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.maxAge = 1.45 + Math.random() * 0.65;
        p.baseScale = 0.22 + Math.random() * 0.14;
        p.sprite.position.set(
          x + (Math.random() - 0.5) * 0.42,
          y + Math.random() * 0.2,
          z + (Math.random() - 0.5) * 0.28
        );
        p.velocity.set(
          (Math.random() - 0.5) * 0.28,
          0.62 + Math.random() * 0.35,
          (Math.random() - 0.5) * 0.14
        );
        p.sprite.visible = true;
        spawned++;
      }
    }
  };

  const spawnZzz = (x: number, y: number, z: number) => {
    for (let i = 0; i < zzzPool.length; i++) {
      const p = zzzPool[i];
      if (!p.active) {
        p.active = true;
        p.age = 0;
        p.maxAge = 2.3;
        p.baseScale = 0.22 + Math.random() * 0.08;
        p.sprite.position.set(x + (Math.random() - 0.5) * 0.3, y, z);
        p.velocity.set(0.08 + Math.random() * 0.08, 0.38, 0.02);
        p.sprite.visible = true;
        break;
      }
    }
  };

  // =========================================================================
  // LIVE IST DAY & NIGHT ATMOSPHERE UPDATER
  // =========================================================================
  let currentIST = computeCurrentIST();
  let lastPaintedPhase: ISTSkyPhase | null = null;

  const applyISTAtmosphere = (info: ISTTimeInfo) => {
    currentIST = info;
    if (lastPaintedPhase !== info.phase) {
      updateWindowSkyCanvas(skyCtx, info.phase);
      skyTex.needsUpdate = true;
      lastPaintedPhase = info.phase;
    }

    const isNight = info.phase === 'night';
    const isSunset = info.phase === 'sunset';
    const isMorning = info.phase === 'morning';

    // Show sun + clouds in daytime/morning/sunset; moon + stars at night
    sunGroup.visible = !isNight;
    cloudsGroup.visible = !isNight;
    moonGroup.visible = isNight;
    starsMesh.visible = isNight;

    // Position sun smoothly across the window arc from 6 AM to 7 PM IST
    if (!isNight) {
      const dayT = THREE.MathUtils.clamp((info.decimalHour - 6) / 13, 0, 1);
      sunGroup.position.x = THREE.MathUtils.lerp(-0.92, 0.92, dayT);
      sunGroup.position.y = 1.92 + Math.sin(dayT * Math.PI) * 1.02;
      (sunCore.material as THREE.MeshBasicMaterial).color.setHex(
        isSunset ? 0xff9b6a : isMorning ? 0xffe4a1 : 0xfff7c2
      );
      (sunHalo.material as THREE.MeshBasicMaterial).color.setHex(
        isSunset ? 0xfb7185 : 0xfde68a
      );
    }

    // Room lighting temperatures
    if (isNight) {
      scene.background = _colorA.setHex(0x160c1a).clone();
      (scene.fog as THREE.FogExp2).color.setHex(0x160c1a);
      wallMat.color.setHex(0x372135);
      hemiLight.color.setHex(0x7c86c4);
      hemiLight.groundColor.setHex(0x3a1e2e);
      hemiLight.intensity = 0.72;
      windowKeyLight.color.setHex(0xa8c0ff);
      windowKeyLight.intensity = 0.75;
      frontFillLight.color.setHex(0xffd2be);
      frontFillLight.intensity = 0.78;
      lampLight.intensity = 2.15;
      lampShadeMat.emissiveIntensity = 1.1;
      fairyBulbMat.emissiveIntensity = 2.1;
    } else if (isSunset) {
      scene.background = _colorA.setHex(0x2c1726).clone();
      (scene.fog as THREE.FogExp2).color.setHex(0x2c1726);
      wallMat.color.setHex(0x523142);
      hemiLight.color.setHex(0xffb79a);
      hemiLight.groundColor.setHex(0x522a3a);
      hemiLight.intensity = 0.92;
      windowKeyLight.color.setHex(0xffa06b);
      windowKeyLight.intensity = 1.45;
      frontFillLight.color.setHex(0xffe0d6);
      frontFillLight.intensity = 0.68;
      lampLight.intensity = 1.4;
      lampShadeMat.emissiveIntensity = 0.8;
      fairyBulbMat.emissiveIntensity = 1.5;
    } else if (isMorning) {
      scene.background = _colorA.setHex(0x2b1d2b).clone();
      (scene.fog as THREE.FogExp2).color.setHex(0x2b1d2b);
      wallMat.color.setHex(0x5a3b4c);
      hemiLight.color.setHex(0xffe7d4);
      hemiLight.groundColor.setHex(0x583440);
      hemiLight.intensity = 1.05;
      windowKeyLight.color.setHex(0xffe1b0);
      windowKeyLight.intensity = 1.6;
      frontFillLight.color.setHex(0xfff1ea);
      frontFillLight.intensity = 0.72;
      lampLight.intensity = 0.55;
      lampShadeMat.emissiveIntensity = 0.3;
      fairyBulbMat.emissiveIntensity = 0.65;
    } else {
      // Bright warm daylight
      scene.background = _colorA.setHex(0x2e2130).clone();
      (scene.fog as THREE.FogExp2).color.setHex(0x2e2130);
      wallMat.color.setHex(0x644556);
      hemiLight.color.setHex(0xfff5eb);
      hemiLight.groundColor.setHex(0x5d3944);
      hemiLight.intensity = 1.15;
      windowKeyLight.color.setHex(0xfff5dc);
      windowKeyLight.intensity = 1.85;
      frontFillLight.color.setHex(0xfff4f7);
      frontFillLight.intensity = 0.76;
      lampLight.intensity = 0.25;
      lampShadeMat.emissiveIntensity = 0.14;
      fairyBulbMat.emissiveIntensity = 0.35;
    }

    callbacks.onISTUpdate(info);
  };

  applyISTAtmosphere(currentIST);
  const istInterval = window.setInterval(() => {
    applyISTAtmosphere(computeCurrentIST());
  }, 30000);

  // =========================================================================
  // INTERACTIVE TOUCH / CLICK RAYCASTING (Talking Tom Style)
  // =========================================================================
  const raycaster = new THREE.Raycaster();
  let pointerDownX = 0;
  let pointerDownY = 0;
  let activeMode: KittenActionMode = 'idle';
  let actionTimer = 0;
  let zzzTimer = 0;
  let kissHeartTimer = 0;

  const onPointerDown = (e: PointerEvent) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };

  const onPointerUp = (e: PointerEvent) => {
    // Ignore drags (OrbitControls rotations)
    const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dist > 10) return;

    const rect = renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(_pointer, camera);
    const hits = raycaster.intersectObjects(clickables, false);
    if (hits.length > 0) {
      const hitData = hits[0].object.userData as {
        kitten?: KittenIdentity;
        zone?: TouchZone;
      };
      if (hitData.kitten && hitData.zone) {
        const rig = hitData.kitten === 'waqas' ? waqas : shajer;
        rig.reactTimer = 1.35;
        rig.reactKind = hitData.zone;

        // Spawn 3D floating hearts right above the touched kitten
        rig.headGroup.getWorldPosition(_vec3);
        spawnHearts(_vec3.x, _vec3.y + 0.38, _vec3.z, activeMode === 'sleep' ? 2 : 5);

        callbacks.onTapKitten({
          kitten: hitData.kitten,
          zone: hitData.zone,
          isSleeping: activeMode === 'sleep'
        });
      }
    }
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // =========================================================================
  // RESIZE & WEBGL CONTEXT LOSS SAFETY
  // =========================================================================
  const handleResize = () => {
    if (disposed) return;
    const w = Math.max(container.clientWidth, 240);
    const h = Math.max(container.clientHeight, 240);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };

  const resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(container);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(frameId);
    window.clearTimeout(frameId);
  };
  const onContextRestored = () => {
    if (!disposed) {
      clock.getDelta();
      tick();
    }
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // =========================================================================
  // ANIMATION LOOP (Smooth Damped Spring Kinematics + Software WebGL Pacing)
  // =========================================================================
  const clock = new THREE.Clock();

  const updateKittenRig = (
    rig: KittenRig,
    elapsed: number,
    dt: number,
    targetX: number,
    targetY: number,
    targetZ: number,
    targetRotY: number,
    headPitchTarget: number,
    headYawTarget: number,
    headRollTarget: number,
    pawLeftTargetRot: [number, number, number],
    pawRightTargetRot: [number, number, number],
    tailSwishSpeed: number,
    tailSwishAmp: number,
    forceHappyEyes: boolean,
    forceClosedEyes: boolean,
    blushBoost: number
  ) => {
    const isReacting = rig.reactTimer > 0;
    if (isReacting) {
      rig.reactTimer = Math.max(0, rig.reactTimer - dt);
    }

    const dampK = 5.2;
    rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetX, dampK, dt);
    rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, targetZ, dampK, dt);
    rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, targetRotY, dampK, dt);

    // Playful bounce when belly-tapped or gentle breathing
    let bounceY = 0;
    let bodySquashY = 1 + Math.sin(elapsed * (forceClosedEyes ? 1.5 : 2.6) + (rig.id === 'shajer' ? 0.8 : 0)) * 0.022;
    if (isReacting && rig.reactKind === 'body' && !forceClosedEyes) {
      const p = Math.sin((rig.reactTimer / 1.35) * Math.PI * 2);
      bounceY = Math.max(0, p) * 0.22;
      bodySquashY = 1 + p * 0.08;
    }

    rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, targetY + bounceY, 9, dt);
    rig.bodyPivot.scale.y = THREE.MathUtils.damp(rig.bodyPivot.scale.y, bodySquashY, 8, dt);

    // Sleep curl lowers body slightly onto the soft bed mattress
    const bodyPitchTarget = forceClosedEyes ? 0.34 : 0;
    rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, bodyPitchTarget, 4.5, dt);

    // Head kinematics + tactile head-pat wiggle
    let extraHeadRoll = 0;
    let extraHeadPitch = 0;
    if (isReacting && rig.reactKind === 'head') {
      extraHeadRoll = Math.sin(elapsed * 14) * 0.16;
      extraHeadPitch = -0.1;
    }

    rig.headGroup.rotation.x = THREE.MathUtils.damp(
      rig.headGroup.rotation.x,
      headPitchTarget + extraHeadPitch,
      7,
      dt
    );
    rig.headGroup.rotation.y = THREE.MathUtils.damp(rig.headGroup.rotation.y, headYawTarget, 6, dt);
    rig.headGroup.rotation.z = THREE.MathUtils.damp(
      rig.headGroup.rotation.z,
      headRollTarget + extraHeadRoll,
      7,
      dt
    );

    // Cute ear wiggle when petted or occasional autonomous ear twitch
    const earWiggle = isReacting
      ? Math.sin(elapsed * 20) * 0.22
      : Math.sin(elapsed * 1.4 + (rig.id === 'waqas' ? 0 : 2.2)) > 0.96
      ? 0.12
      : 0;
    rig.earLeft.rotation.z = THREE.MathUtils.damp(rig.earLeft.rotation.z, 0.32 + earWiggle, 12, dt);
    rig.earRight.rotation.z = THREE.MathUtils.damp(rig.earRight.rotation.z, -0.32 - earWiggle, 12, dt);

    // Articulated front paws
    rig.pawFrontLeft.rotation.x = THREE.MathUtils.damp(rig.pawFrontLeft.rotation.x, pawLeftTargetRot[0], 6, dt);
    rig.pawFrontLeft.rotation.y = THREE.MathUtils.damp(rig.pawFrontLeft.rotation.y, pawLeftTargetRot[1], 6, dt);
    rig.pawFrontLeft.rotation.z = THREE.MathUtils.damp(rig.pawFrontLeft.rotation.z, pawLeftTargetRot[2], 6, dt);

    rig.pawFrontRight.rotation.x = THREE.MathUtils.damp(rig.pawFrontRight.rotation.x, pawRightTargetRot[0], 6, dt);
    rig.pawFrontRight.rotation.y = THREE.MathUtils.damp(rig.pawFrontRight.rotation.y, pawRightTargetRot[1], 6, dt);
    rig.pawFrontRight.rotation.z = THREE.MathUtils.damp(rig.pawFrontRight.rotation.z, pawRightTargetRot[2], 6, dt);

    // Smoothly waving articulated multi-segment tail
    const boostSpeed = isReacting ? tailSwishSpeed * 2.1 : tailSwishSpeed;
    rig.tailSegments.forEach((seg, idx) => {
      const wave = Math.sin(elapsed * boostSpeed - idx * 0.65 + (rig.id === 'shajer' ? 1.1 : 0)) * tailSwishAmp;
      seg.rotation.z = THREE.MathUtils.damp(seg.rotation.z, wave, 8, dt);
    });

    // Natural Blinking, Happy Smile Eyes (^ ^), or Peaceful Sleeping Eyelids
    const showHappy = forceHappyEyes || (isReacting && !forceClosedEyes);
    if (showHappy) {
      rig.eyelidLeft.scale.y = THREE.MathUtils.damp(rig.eyelidLeft.scale.y, 1.02, 14, dt);
      rig.eyelidRight.scale.y = THREE.MathUtils.damp(rig.eyelidRight.scale.y, 1.02, 14, dt);
      rig.happyArcLeft.visible = true;
      rig.happyArcRight.visible = true;
    } else if (forceClosedEyes) {
      rig.eyelidLeft.scale.y = THREE.MathUtils.damp(rig.eyelidLeft.scale.y, 1.04, 8, dt);
      rig.eyelidRight.scale.y = THREE.MathUtils.damp(rig.eyelidRight.scale.y, 1.04, 8, dt);
      rig.happyArcLeft.visible = false;
      rig.happyArcRight.visible = false;
    } else {
      rig.happyArcLeft.visible = false;
      rig.happyArcRight.visible = false;
      rig.blinkTimer -= dt;
      if (rig.blinkTimer <= 0) {
        rig.blinkPhase = 0.16;
        rig.blinkTimer = 2.6 + Math.random() * 2.8;
      }
      if (rig.blinkPhase > 0) {
        rig.blinkPhase = Math.max(0, rig.blinkPhase - dt);
        const blinkCurve = Math.sin((rig.blinkPhase / 0.16) * Math.PI);
        rig.eyelidLeft.scale.y = 0.02 + blinkCurve * 1.02;
        rig.eyelidRight.scale.y = 0.02 + blinkCurve * 1.02;
      } else {
        rig.eyelidLeft.scale.y = THREE.MathUtils.damp(rig.eyelidLeft.scale.y, 0.02, 16, dt);
        rig.eyelidRight.scale.y = THREE.MathUtils.damp(rig.eyelidRight.scale.y, 0.02, 16, dt);
      }
    }

    // Cheek blush radiance
    const baseBlush = rig.id === 'waqas' ? 0.18 : 0.34;
    const targetBlush = Math.min(0.86, baseBlush + blushBoost + (isReacting ? 0.42 : 0));
    rig.blushLeftMat.opacity = THREE.MathUtils.damp(rig.blushLeftMat.opacity, targetBlush, 6, dt);
    rig.blushRightMat.opacity = THREE.MathUtils.damp(rig.blushRightMat.opacity, targetBlush, 6, dt);
  };

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 6);
  }

  function tick() {
    if (disposed) return;

    const dt = Math.min(clock.getDelta(), 0.06);
    const elapsed = clock.getElapsedTime();

    if (activeMode === 'kiss' || activeMode === 'hug') {
      actionTimer += dt;
    }

    // Subtle exterior cloud drift & twinkling stars
    if (cloudsGroup.visible) {
      cloud1.position.x = -0.85 + Math.sin(elapsed * 0.14) * 0.32;
      cloud2.position.x = 0.72 + Math.cos(elapsed * 0.11) * 0.28;
    }
    if (starsMesh.visible) {
      for (let i = 0; i < starCount; i++) {
        const s = starSeeds[i];
        const pulse = s.s * (0.7 + 0.4 * Math.sin(elapsed * 2.2 + s.phase));
        starMatrix.makeTranslation(s.x, s.y, -3.35);
        starMatrix.scale(_vec3.set(pulse, pulse, 1));
        starsMesh.setMatrixAt(i, starMatrix);
      }
      starsMesh.instanceMatrix.needsUpdate = true;
    }

    // Gentle warm shimmer on fairy lights
    fairyBulbMat.emissiveIntensity = THREE.MathUtils.damp(
      fairyBulbMat.emissiveIntensity,
      (currentIST.phase === 'night' || activeMode === 'sleep' ? 2.1 : 0.65) +
        Math.sin(elapsed * 2.4) * 0.25,
      4,
      dt
    );

    // Warm romantic point light blooms during Kiss / Hug
    const targetRomance = activeMode === 'kiss' ? 1.55 : activeMode === 'hug' ? 1.15 : 0;
    romanceGlowLight.intensity = THREE.MathUtils.damp(romanceGlowLight.intensity, targetRomance, 4, dt);

    // Pose targets based on activeMode ('idle' | 'kiss' | 'hug' | 'sleep')
    if (activeMode === 'kiss') {
      const lean = Math.sin(Math.min(actionTimer, 3.0) * 2.4) * 0.04;
      updateKittenRig(
        waqas,
        elapsed,
        dt,
        -0.37,
        0.036,
        0.32,
        1.18,
        0.08 + lean,
        0.18,
        -0.12,
        [0, 0, 0],
        [-0.75, 0.22, -0.2],
        4.6,
        0.26,
        true,
        false,
        0.52
      );
      updateKittenRig(
        shajer,
        elapsed,
        dt,
        0.37,
        0.036,
        0.32,
        -1.18,
        0.06 + lean,
        -0.18,
        0.12,
        [-0.75, -0.22, 0.2],
        [0, 0, 0],
        4.8,
        0.26,
        true,
        false,
        0.52
      );

      kissHeartTimer += dt;
      if (kissHeartTimer > 0.36) {
        kissHeartTimer = 0;
        spawnHearts(0, 1.38, 0.36, 2);
      }
    } else if (activeMode === 'hug') {
      const sway = Math.sin(elapsed * 2.6) * 0.08;
      updateKittenRig(
        waqas,
        elapsed,
        dt,
        -0.29,
        0.036,
        0.28,
        0.38,
        0.05,
        0.28,
        -0.16 + sway,
        [-0.35, 0, 0.1],
        [-1.08, 0.42, -0.58],
        3.4,
        0.2,
        true,
        false,
        0.46
      );
      updateKittenRig(
        shajer,
        elapsed,
        dt,
        0.29,
        0.036,
        0.28,
        -0.38,
        0.05,
        -0.28,
        0.16 + sway,
        [-1.08, -0.42, 0.58],
        [-0.35, 0, -0.1],
        3.6,
        0.2,
        true,
        false,
        0.46
      );

      kissHeartTimer += dt;
      if (kissHeartTimer > 0.55) {
        kissHeartTimer = 0;
        spawnHearts(0, 1.4, 0.3, 1);
      }
    } else if (activeMode === 'sleep') {
      // Snuggled together peacefully on the cozy cushioned bedroom bed
      updateKittenRig(
        waqas,
        elapsed,
        dt,
        -0.38,
        0.14,
        -1.16,
        0.45,
        0.24,
        0.22,
        -0.18,
        [-0.62, 0, 0.14],
        [-0.65, 0, -0.18],
        0.9,
        0.06,
        false,
        true,
        0.12
      );
      updateKittenRig(
        shajer,
        elapsed,
        dt,
        0.38,
        0.14,
        -1.16,
        -0.45,
        0.26,
        -0.22,
        0.18,
        [-0.65, 0, 0.18],
        [-0.62, 0, -0.14],
        0.85,
        0.06,
        false,
        true,
        0.14
      );

      zzzTimer += dt;
      if (zzzTimer > 1.25) {
        zzzTimer = 0;
        spawnZzz((Math.random() > 0.5 ? 0.32 : -0.32), 1.3, -1.12);
      }
    } else {
      // Lifelike Idle: Sitting warmly on the plush rug, occasional loving glances at each other
      const glanceWave = Math.sin(elapsed * 0.42);
      const lookAtEachOther = glanceWave > 0.55 ? (glanceWave - 0.55) / 0.45 : 0;

      updateKittenRig(
        waqas,
        elapsed,
        dt,
        -0.76,
        0.036,
        0.24,
        0.22,
        Math.sin(elapsed * 1.1) * 0.04,
        0.1 + lookAtEachOther * 0.34,
        Math.sin(elapsed * 0.9) * 0.05,
        [0, 0, 0],
        [0, 0, 0],
        2.1,
        0.18,
        false,
        false,
        0
      );

      updateKittenRig(
        shajer,
        elapsed,
        dt,
        0.76,
        0.036,
        0.24,
        -0.22,
        Math.cos(elapsed * 1.05) * 0.04,
        -0.1 - lookAtEachOther * 0.34,
        -Math.sin(elapsed * 0.85) * 0.05,
        [0, 0, 0],
        [0, 0, 0],
        2.25,
        0.19,
        false,
        false,
        0
      );
    }

    // Update pooled 3D floating hearts & Zzz particles
    const stepPool = (pool: FloatingParticle[]) => {
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) continue;
        p.age += dt;
        if (p.age >= p.maxAge) {
          p.active = false;
          p.sprite.visible = false;
          continue;
        }
        const t = p.age / p.maxAge;
        p.sprite.position.x += (p.velocity.x + Math.sin(elapsed * 3.5 + p.swayOffset) * 0.12) * dt;
        p.sprite.position.y += p.velocity.y * dt;
        p.sprite.position.z += p.velocity.z * dt;

        const fade = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
        p.sprite.material.opacity = Math.max(0, fade * 0.95);
        const s = p.baseScale * (0.75 + t * 0.55);
        p.sprite.scale.set(s, s, 1);
      }
    };
    stepPool(heartPool);
    stepPool(zzzPool);

    // Smooth gentle lamp dimming during Sleep mode
    const baseLamp =
      currentIST.phase === 'night'
        ? 2.15
        : currentIST.phase === 'sunset'
        ? 1.4
        : currentIST.phase === 'morning'
        ? 0.55
        : 0.25;
    lampLight.intensity = THREE.MathUtils.damp(
      lampLight.intensity,
      activeMode === 'sleep' ? Math.max(1.35, baseLamp * 0.85) : baseLamp,
      3.5,
      dt
    );

    if (controls.enableDamping) {
      controls.update();
    }
    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  tick();

  return {
    setActionMode(mode: KittenActionMode) {
      activeMode = mode;
      actionTimer = 0;
      kissHeartTimer = 0;
      zzzTimer = 0;
      if (mode === 'kiss') {
        spawnHearts(0, 1.32, 0.34, 6);
      } else if (mode === 'hug') {
        spawnHearts(0, 1.36, 0.3, 4);
      } else if (mode === 'sleep') {
        spawnZzz(0, 1.25, -1.1);
      }
    },
    getISTInfo() {
      return currentIST;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.clearInterval(istInterval);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();

      // Dispose all geometries, materials, and textures
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        } else if ((obj as THREE.Sprite).isSprite) {
          (obj as THREE.Sprite).material?.dispose();
        }
      });

      envTex.dispose();
      floorTex.dispose();
      rugTex.dispose();
      skyTex.dispose();
      artTex.dispose();
      shadowTex.dispose();
      heartTex.dispose();
      zzzTex.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    }
  };
}
