import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type KittenSceneMode = 'idle' | 'kiss' | 'hug' | 'sleep';
export type ISTSkyPhase = 'morning' | 'day' | 'sunset' | 'night';
export type KittenId = 'waqas' | 'shajer';
export type KittenZone = 'head' | 'body';

export interface KittenInteractionEvent {
  type: 'tap' | 'rub';
  kitten: KittenId;
  zone: KittenZone;
  mode: KittenSceneMode;
}

export interface KittenSpatial3DTextures {
  day: string;
  night: string;
  kiss: string;
  hug: string;
  sleep: string;
}

export interface KittenSpatial3DOptions {
  container: HTMLElement;
  textures: KittenSpatial3DTextures;
  initialMode: KittenSceneMode;
  initialSkyPhase: ISTSkyPhase;
  onInteract?: (event: KittenInteractionEvent) => void;
  onReady?: () => void;
}

export interface KittenSpatial3DController {
  setMode: (mode: KittenSceneMode) => void;
  setSkyPhase: (phase: ISTSkyPhase) => void;
  triggerCelebration: (kind: 'kiss' | 'hug' | 'sleep' | 'wake') => void;
  dispose: () => void;
}

type TexSlot = 0 | 1 | 2 | 3 | 4; // 0=day, 1=night, 2=kiss, 3=hug, 4=sleep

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
  driftX: number;
  baseScale: number;
}

// Module-scope scratch objects to avoid per-frame GC churn
const _ndc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _hitPoint = new THREE.Vector3();
const _lookTarget = new THREE.Vector3(0, 0, 0.28);

function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const rendererStr = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|software|mesa offscreen|microsoft basic/i.test(rendererStr)) {
        return true;
      }
    }
  } catch {
    // ignore extension query failures
  }
  return false;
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
    bevelSegments: 5,
    steps: 1,
    bevelSize: 0.075,
    bevelThickness: 0.075,
    curveSegments: 22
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
    ctx.shadowColor = 'rgba(251, 191, 36, 0.85)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'italic 700 84px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(glyph, 64, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const RELIEF_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uModeA;
  uniform float uModeB;
  uniform float uBlend;
  uniform float uWaqasBreath;
  uniform float uShajerBreath;
  uniform vec2 uLookOffset;
  uniform vec2 uTouchUv;
  uniform float uTouchSquish;
  uniform float uWaqasLean;
  uniform float uShajerLean;

  varying vec2 vUv;
  varying float vDepth;
  varying vec3 vWorldPos;

  float gauss2D(vec2 p, vec2 c, vec2 r) {
    vec2 d = (p - c) / r;
    return exp(-dot(d, d));
  }

  float modeHeight(vec2 uv, float mode) {
    // Recessed arched window in upper center
    float windowArch = smoothstep(0.32, 0.06, length((uv - vec2(0.5, 0.78)) / vec2(0.24, 0.24)));
    float baseRoom = 0.14 - windowArch * 0.13;

    // Gentle forward floor curve near bottom
    float floorSlope = smoothstep(0.36, 0.0, uv.y) * 0.16;

    // Side curtains / cozy room edges slightly forward of window
    float sideCurtain = (smoothstep(0.24, 0.0, uv.x) + smoothstep(0.76, 1.0, uv.x)) * 0.12;

    float kittens = 0.0;

    if (mode < 1.5) {
      // Day (0) and Night (1) idle portrait
      float isNight = step(0.5, mode);
      vec2 wHead = mix(vec2(0.34, 0.49), vec2(0.36, 0.48), isNight);
      vec2 wBody = mix(vec2(0.33, 0.29), vec2(0.35, 0.28), isNight);
      vec2 sHead = mix(vec2(0.66, 0.48), vec2(0.66, 0.46), isNight);
      vec2 sBody = mix(vec2(0.67, 0.29), vec2(0.66, 0.27), isNight);

      float waqasDome =
        gauss2D(uv, wHead, vec2(0.155, 0.145)) * 0.56 +
        gauss2D(uv, wHead + vec2(0.015, -0.02), vec2(0.075, 0.07)) * 0.16 +
        gauss2D(uv, wBody, vec2(0.16, 0.18)) * 0.44;

      float shajerDome =
        gauss2D(uv, sHead, vec2(0.155, 0.145)) * 0.58 +
        gauss2D(uv, sHead + vec2(-0.015, -0.02), vec2(0.075, 0.07)) * 0.16 +
        gauss2D(uv, sBody, vec2(0.16, 0.18)) * 0.44;

      // Subtle breathing chest lift
      waqasDome += gauss2D(uv, wBody + vec2(0.0, 0.05), vec2(0.13, 0.13)) * uWaqasBreath * 0.045;
      shajerDome += gauss2D(uv, sBody + vec2(0.0, 0.05), vec2(0.13, 0.13)) * uShajerBreath * 0.045;

      // Subtle affectionate lean forward when petted
      waqasDome += gauss2D(uv, wHead, vec2(0.17, 0.16)) * uWaqasLean * 0.085;
      shajerDome += gauss2D(uv, sHead, vec2(0.17, 0.16)) * uShajerLean * 0.085;

      kittens = max(waqasDome, shajerDome);
    } else if (mode < 2.5) {
      // Kiss (2) — intimate close-up pair
      float leftHead = gauss2D(uv, vec2(0.32, 0.50), vec2(0.24, 0.23)) * 0.62;
      float rightHead = gauss2D(uv, vec2(0.68, 0.50), vec2(0.24, 0.23)) * 0.62;
      float noseCenter = gauss2D(uv, vec2(0.50, 0.46), vec2(0.15, 0.14)) * 0.24;
      float chestBreath = gauss2D(uv, vec2(0.50, 0.24), vec2(0.34, 0.20)) * (0.34 + uWaqasBreath * 0.04);
      kittens = max(max(leftHead, rightHead), chestBreath) + noseCenter;
    } else if (mode < 3.5) {
      // Hug (3) — cozy wrapped cheek-to-cheek pair
      float leftCat = gauss2D(uv, vec2(0.37, 0.46), vec2(0.22, 0.24)) * 0.58;
      float rightCat = gauss2D(uv, vec2(0.64, 0.46), vec2(0.22, 0.24)) * 0.58;
      float pawsCenter = gauss2D(uv, vec2(0.50, 0.30), vec2(0.22, 0.18)) * (0.48 + uShajerBreath * 0.045);
      kittens = max(max(leftCat, rightCat), pawsCenter);
    } else {
      // Sleep (4) — curled up in plush velvet round bed
      float cushion = gauss2D(uv, vec2(0.50, 0.25), vec2(0.42, 0.22)) * 0.34;
      float sleepingPair = gauss2D(uv, vec2(0.50, 0.34), vec2(0.28, 0.18)) * (0.52 + uWaqasBreath * 0.055);
      kittens = max(cushion, sleepingPair);
    }

    return baseRoom + floorSlope + sideCurtain + kittens;
  }

  void main() {
    vUv = uv;

    float hA = modeHeight(uv, uModeA);
    float hB = modeHeight(uv, uModeB);
    float depth = mix(hA, hB, uBlend);

    // Talking-Tom elastic dimple squish on tap/rub
    float touchDist = length((uv - uTouchUv) * vec2(1.0, 1.33));
    float dimple = exp(-touchDist * touchDist * 42.0) * uTouchSquish;
    depth -= dimple * 0.16;

    // Gentle living 3D breath sway
    vec3 displaced = position;
    displaced.z += depth * 0.72;

    // Subtle spatial head-tracking lean toward pointer
    float upperKittenMask = smoothstep(0.28, 0.54, uv.y) * smoothstep(0.76, 0.54, uv.y);
    displaced.x += uLookOffset.x * 0.032 * upperKittenMask * clamp(depth, 0.0, 1.0);
    displaced.y += uLookOffset.y * 0.024 * upperKittenMask * clamp(depth, 0.0, 1.0);

    vDepth = depth;
    vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
    vWorldPos = worldPos.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const RELIEF_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uTexA;
  uniform sampler2D uTexB;
  uniform float uModeA;
  uniform float uModeB;
  uniform float uBlend;
  uniform float uTime;
  uniform float uSkyPhase; // 0=morning, 1=day, 2=sunset, 3=night

  uniform float uWaqasBreath;
  uniform float uShajerBreath;
  uniform float uWaqasBlink;
  uniform float uShajerBlink;
  uniform float uWaqasHappy;
  uniform float uShajerHappy;
  uniform float uWaqasBlush;
  uniform float uShajerBlush;
  uniform float uWaqasEar;
  uniform float uShajerEar;

  uniform vec2 uLookOffset;
  uniform vec2 uTouchUv;
  uniform float uTouchSquish;
  uniform float uTouchGlow;

  varying vec2 vUv;
  varying float vDepth;
  varying vec3 vWorldPos;

  float gauss2D(vec2 p, vec2 c, vec2 r) {
    vec2 d = (p - c) / r;
    return exp(-dot(d, d));
  }

  // Applies Live2D-style animated UV warping + natural fur eyelid blink for a given mode
  vec3 sampleAnimatedScene(sampler2D tex, vec2 baseUv, float mode) {
    vec2 uv = baseUv;
    float eyelidShadow = 0.0;
    float blushAmount = 0.0;

    // 1. Elastic plush touch squish (subtle, crisp, never tears edges)
    vec2 tDelta = uv - uTouchUv;
    float tDist = length(tDelta * vec2(1.0, 1.33));
    float squishEnv = exp(-tDist * tDist * 52.0);
    uv -= tDelta * squishEnv * uTouchSquish * 0.095;

    if (mode < 1.5) {
      float isNight = step(0.5, mode);

      // Calibrated Day & Night anchors (UV: u 0..1 left->right, v 0..1 bottom->top)
      vec2 wHead = mix(vec2(0.34, 0.49), vec2(0.36, 0.48), isNight);
      vec2 wBody = mix(vec2(0.33, 0.29), vec2(0.35, 0.28), isNight);
      vec2 wTail = mix(vec2(0.14, 0.22), vec2(0.16, 0.21), isNight);
      vec2 wEyeL = mix(vec2(0.305, 0.483), vec2(0.315, 0.468), isNight);
      vec2 wEyeR = mix(vec2(0.415, 0.495), vec2(0.435, 0.474), isNight);
      vec2 wCheekL = mix(vec2(0.27, 0.45), vec2(0.27, 0.43), isNight);
      vec2 wCheekR = mix(vec2(0.43, 0.46), vec2(0.45, 0.43), isNight);
      vec2 wEarL = mix(vec2(0.22, 0.56), vec2(0.24, 0.56), isNight);
      vec2 wEarR = mix(vec2(0.44, 0.59), vec2(0.46, 0.58), isNight);

      vec2 sHead = mix(vec2(0.66, 0.48), vec2(0.66, 0.46), isNight);
      vec2 sBody = mix(vec2(0.67, 0.29), vec2(0.66, 0.27), isNight);
      vec2 sTail = mix(vec2(0.85, 0.22), vec2(0.85, 0.21), isNight);
      vec2 sEyeL = mix(vec2(0.590, 0.490), vec2(0.585, 0.468), isNight);
      vec2 sEyeR = mix(vec2(0.705, 0.478), vec2(0.705, 0.452), isNight);
      vec2 sCheekL = mix(vec2(0.57, 0.45), vec2(0.55, 0.42), isNight);
      vec2 sCheekR = mix(vec2(0.74, 0.44), vec2(0.74, 0.41), isNight);
      vec2 sEarL = mix(vec2(0.56, 0.57), vec2(0.56, 0.56), isNight);
      vec2 sEarR = mix(vec2(0.79, 0.54), vec2(0.78, 0.53), isNight);

      // Independent gentle chest breathing
      float wChest = gauss2D(uv, wBody + vec2(0.0, 0.04), vec2(0.14, 0.14));
      uv.y -= wChest * uWaqasBreath * 0.0085;
      uv.x -= (uv.x - wBody.x) * wChest * uWaqasBreath * 0.018;

      float sChest = gauss2D(uv, sBody + vec2(0.0, 0.04), vec2(0.14, 0.14));
      uv.y -= sChest * uShajerBreath * 0.0085;
      uv.x -= (uv.x - sBody.x) * sChest * uShajerBreath * 0.018;

      // Living head sway + affectionate gaze tracking toward pointer
      float wHeadMask = gauss2D(uv, wHead, vec2(0.165, 0.155));
      float sHeadMask = gauss2D(uv, sHead, vec2(0.165, 0.155));

      float idleSwayW = sin(uTime * 1.05) * 0.0045;
      float idleSwayS = sin(uTime * 1.15 + 1.4) * 0.0045;

      vec2 wTilt = vec2(uLookOffset.x * 0.009 + idleSwayW, uLookOffset.y * 0.007 + uWaqasBreath * 0.004);
      vec2 sTilt = vec2(uLookOffset.x * 0.009 + idleSwayS, uLookOffset.y * 0.007 + uShajerBreath * 0.004);

      uv -= wTilt * wHeadMask;
      uv -= sTilt * sHeadMask;

      // Subtle ear twitch
      float wEarMask = max(gauss2D(uv, wEarL, vec2(0.06, 0.07)), gauss2D(uv, wEarR, vec2(0.06, 0.07)));
      float sEarMask = max(gauss2D(uv, sEarL, vec2(0.06, 0.07)), gauss2D(uv, sEarR, vec2(0.06, 0.07)));
      uv.y += wEarMask * uWaqasEar * 0.009;
      uv.x += wEarMask * uWaqasEar * 0.006;
      uv.y += sEarMask * uShajerEar * 0.009;
      uv.x -= sEarMask * uShajerEar * 0.006;

      // Soft fluffy tail wag
      float wTailMask = gauss2D(uv, wTail, vec2(0.085, 0.085));
      float sTailMask = gauss2D(uv, sTail, vec2(0.085, 0.085));
      uv.x += sin(uTime * 2.4) * 0.0085 * wTailMask;
      uv.y += cos(uTime * 2.4) * 0.004 * wTailMask;
      uv.x += sin(uTime * 2.7 + 1.2) * 0.0085 * sTailMask;
      uv.y += cos(uTime * 2.7 + 1.2) * 0.004 * sTailMask;

      // Natural Live2D eyelid blink + happy petting smile-squint
      float wClose = clamp(max(uWaqasBlink, uWaqasHappy * 0.92), 0.0, 1.0);
      float sClose = clamp(max(uShajerBlink, uShajerHappy * 0.92), 0.0, 1.0);

      // Helper logic unrolled for each eye ellipse so fur sweeps cleanly over the iris
      vec2 eRadW = vec2(0.032, 0.025);
      vec2 eRadS = vec2(0.034, 0.026);

      // Waqas Left Eye
      {
        vec2 d = (uv - wEyeL) / eRadW;
        float r2 = dot(d, d);
        if (r2 < 1.35 && wClose > 0.01) {
          float mask = smoothstep(1.35, 0.25, r2) * wClose;
          float archCurve = (1.0 - clamp(d.x * d.x, 0.0, 1.0)) * 0.005 * uWaqasHappy;
          float targetY = wEyeL.y + eRadW.y * (1.12 - 0.18 * uWaqasHappy);
          uv.y = mix(uv.y, targetY - archCurve, mask);
          float seam = exp(-pow((baseUv.y - (wEyeL.y - 0.003 + archCurve)) / 0.0042, 2.0));
          eyelidShadow += seam * smoothstep(1.0, 0.15, abs(d.x)) * mask * 0.36;
        }
      }
      // Waqas Right Eye
      {
        vec2 d = (uv - wEyeR) / eRadW;
        float r2 = dot(d, d);
        if (r2 < 1.35 && wClose > 0.01) {
          float mask = smoothstep(1.35, 0.25, r2) * wClose;
          float archCurve = (1.0 - clamp(d.x * d.x, 0.0, 1.0)) * 0.005 * uWaqasHappy;
          float targetY = wEyeR.y + eRadW.y * (1.12 - 0.18 * uWaqasHappy);
          uv.y = mix(uv.y, targetY - archCurve, mask);
          float seam = exp(-pow((baseUv.y - (wEyeR.y - 0.003 + archCurve)) / 0.0042, 2.0));
          eyelidShadow += seam * smoothstep(1.0, 0.15, abs(d.x)) * mask * 0.36;
        }
      }
      // Shajer Left Eye
      {
        vec2 d = (uv - sEyeL) / eRadS;
        float r2 = dot(d, d);
        if (r2 < 1.35 && sClose > 0.01) {
          float mask = smoothstep(1.35, 0.25, r2) * sClose;
          float archCurve = (1.0 - clamp(d.x * d.x, 0.0, 1.0)) * 0.0055 * uShajerHappy;
          float targetY = sEyeL.y + eRadS.y * (1.14 - 0.18 * uShajerHappy);
          uv.y = mix(uv.y, targetY - archCurve, mask);
          float seam = exp(-pow((baseUv.y - (sEyeL.y - 0.003 + archCurve)) / 0.0042, 2.0));
          eyelidShadow += seam * smoothstep(1.0, 0.15, abs(d.x)) * mask * 0.34;
        }
      }
      // Shajer Right Eye
      {
        vec2 d = (uv - sEyeR) / eRadS;
        float r2 = dot(d, d);
        if (r2 < 1.35 && sClose > 0.01) {
          float mask = smoothstep(1.35, 0.25, r2) * sClose;
          float archCurve = (1.0 - clamp(d.x * d.x, 0.0, 1.0)) * 0.0055 * uShajerHappy;
          float targetY = sEyeR.y + eRadS.y * (1.14 - 0.18 * uShajerHappy);
          uv.y = mix(uv.y, targetY - archCurve, mask);
          float seam = exp(-pow((baseUv.y - (sEyeR.y - 0.003 + archCurve)) / 0.0042, 2.0));
          eyelidShadow += seam * smoothstep(1.0, 0.15, abs(d.x)) * mask * 0.34;
        }
      }

      // Rosy cheek blush glow when petted/rubbed
      float wCheek = max(gauss2D(baseUv, wCheekL, vec2(0.048, 0.032)), gauss2D(baseUv, wCheekR, vec2(0.048, 0.032)));
      float sCheek = max(gauss2D(baseUv, sCheekL, vec2(0.050, 0.033)), gauss2D(baseUv, sCheekR, vec2(0.050, 0.033)));
      blushAmount = wCheek * uWaqasBlush + sCheek * uShajerBlush;
    } else if (mode < 2.5) {
      // Kiss mode — gentle tender lean & soft heartbeat pulse
      float pulse = sin(uTime * 2.4) * 0.006;
      float pairMask = gauss2D(uv, vec2(0.50, 0.46), vec2(0.38, 0.32));
      uv.y -= pairMask * pulse;
      uv.x -= (uv.x - 0.50) * pairMask * (0.008 + sin(uTime * 1.9) * 0.005);
      blushAmount = (gauss2D(baseUv, vec2(0.32, 0.42), vec2(0.075, 0.055)) +
                     gauss2D(baseUv, vec2(0.68, 0.42), vec2(0.075, 0.055))) * (0.28 + 0.15 * sin(uTime * 2.2));
    } else if (mode < 3.5) {
      // Hug mode — cozy rhythmic sway & warm cuddle squeeze
      float sway = sin(uTime * 1.65) * 0.007;
      float pairMask = gauss2D(uv, vec2(0.50, 0.42), vec2(0.34, 0.32));
      uv.x -= sway * pairMask;
      uv.y -= uShajerBreath * 0.0075 * pairMask;
      blushAmount = gauss2D(baseUv, vec2(0.50, 0.44), vec2(0.18, 0.10)) * 0.18;
    } else {
      // Sleep mode — slow deep peaceful breathing rise & fall
      float sleepMask = gauss2D(uv, vec2(0.50, 0.35), vec2(0.32, 0.22));
      uv.y -= uWaqasBreath * 0.0115 * sleepMask;
      uv.x -= (uv.x - 0.50) * uWaqasBreath * 0.012 * sleepMask;
    }

    uv = clamp(uv, vec2(0.002), vec2(0.998));
    vec3 col = texture2D(tex, uv).rgb;

    // Apply natural warm-brown curved eyelash fold during blink / happy squint
    col = mix(col, col * vec3(0.42, 0.32, 0.28), clamp(eyelidShadow, 0.0, 0.55));

    // Apply soft rosy Pixar cheek blush bloom
    vec3 blushTint = vec3(1.0, 0.48, 0.58);
    col = mix(col, col * 0.72 + blushTint * 0.46, clamp(blushAmount * 0.52, 0.0, 0.44));

    return col;
  }

  void main() {
    vec3 colA = sampleAnimatedScene(uTexA, vUv, uModeA);
    vec3 colB = sampleAnimatedScene(uTexB, vUv, uModeB);

    // Dreamy soft crossfade with subtle warm rose-gold shimmer wave at midpoint
    float smoothT = smoothstep(0.0, 1.0, uBlend);
    vec3 color = mix(colA, colB, smoothT);

    float transitionWave = sin(smoothT * 3.14159265);
    color += vec3(0.11, 0.065, 0.085) * transitionWave * (0.4 + 0.6 * smoothstep(0.2, 0.85, vDepth));

    // Real-time IST atmospheric lighting nuances (applied subtly so Pixar colors stay razor crisp)
    float activeMode = mix(uModeA, uModeB, smoothT);
    if (activeMode < 1.5) {
      // Morning sunrise soft golden shafts
      if (uSkyPhase < 0.5) {
        float beam = smoothstep(0.35, 0.92, vUv.y) * (0.5 + 0.5 * sin(vUv.x * 7.0 - vUv.y * 2.5 + uTime * 0.45));
        color += vec3(0.075, 0.048, 0.022) * beam;
      } else if (uSkyPhase < 1.5) {
        // Sunlit day: gentle drifting warm window sunbeams
        float beam = smoothstep(0.42, 0.96, vUv.y) * (0.5 + 0.5 * sin(vUv.x * 6.0 - vUv.y * 2.2 + uTime * 0.35));
        color += vec3(0.045, 0.038, 0.024) * beam;
      } else if (uSkyPhase < 2.5) {
        // Golden sunset hour cast
        float sunsetGrad = smoothstep(0.15, 0.95, vUv.y);
        color = mix(color, color * vec3(1.09, 0.93, 0.86) + vec3(0.05, 0.015, 0.01), sunsetGrad * 0.55);
      } else {
        // Starry night: warm fairy-light breath & gentle moonlit window sparkle
        float fairyGlow = (0.5 + 0.5 * sin(uTime * 1.9 + vUv.x * 11.0)) * smoothstep(0.55, 0.95, vUv.y);
        color += vec3(0.032, 0.024, 0.012) * fairyGlow;
      }
    }

    // Subtle interactive warm pet-touch glow under fingertip
    float tDist = length((vUv - uTouchUv) * vec2(1.0, 1.33));
    float petHalo = exp(-tDist * tDist * 48.0) * uTouchGlow;
    color += vec3(0.14, 0.085, 0.11) * petHalo;

    // Delicate 3D sculpted rim sheen using screen-space depth gradient
    vec3 dPosX = dFdx(vWorldPos);
    vec3 dPosY = dFdy(vWorldPos);
    vec3 surfNorm = normalize(cross(dPosX, dPosY));
    vec3 lightDir = normalize(vec3(uLookOffset.x * 0.7 + 0.25, uLookOffset.y * 0.5 + 0.55, 0.82));
    float spec = pow(max(dot(surfNorm, lightDir), 0.0), 10.0) * smoothstep(0.28, 0.75, vDepth);
    color += vec3(0.045, 0.038, 0.042) * spec;

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const BOKEH_VERTEX_SHADER = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 0.55 + aPhase) * 0.14;
    pos.x += cos(uTime * 0.42 + aPhase * 1.3) * 0.11;

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aScale * uPixelRatio * (180.0 / max(-mvPos.z, 1.0));
    vAlpha = 0.28 + 0.52 * (0.5 + 0.5 * sin(uTime * 1.45 + aPhase * 2.1));
  }
`;

const BOKEH_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    float glow = pow(1.0 - d * 2.0, 2.2);
    gl_FragColor = vec4(uColor, glow * vAlpha * 0.72);
  }
`;

function resolveTargetSlot(mode: KittenSceneMode, skyPhase: ISTSkyPhase): TexSlot {
  if (mode === 'kiss') return 2;
  if (mode === 'hug') return 3;
  if (mode === 'sleep') return 4;
  return skyPhase === 'night' ? 1 : 0;
}

function skyPhaseToFloat(phase: ISTSkyPhase): number {
  if (phase === 'morning') return 0.0;
  if (phase === 'day') return 1.0;
  if (phase === 'sunset') return 2.0;
  return 3.0;
}

export function mountKittenSpatial3D(
  options: KittenSpatial3DOptions
): KittenSpatial3DController | null {
  const { container, textures, initialMode, initialSkyPhase, onInteract, onReady } = options;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
  } catch {
    return null;
  }

  const isSoftwareGl = detectSoftwareWebGL(renderer);
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.setClearColor(0x1c0f1d, 1);

  const canvas = renderer.domElement;
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.touchAction = 'none';
  container.innerHTML = '';
  container.appendChild(canvas);

  const scene = new THREE.Scene();

  // Subtle PMREM environment for gleaming 3D extruded beveled hearts
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envTarget = pmrem.fromScene(envScene, 0.04);
  scene.environment = envTarget.texture;
  envScene.dispose();

  const camera = new THREE.PerspectiveCamera(36, 0.75, 0.1, 30);
  let baseCameraZ = 5.38;
  camera.position.set(0, 0, baseCameraZ);

  // Lights for 3D foreground beveled hearts
  const hemiLight = new THREE.HemisphereLight(0xfff1f2, 0x3b1739, 0.9);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.85);
  keyLight.position.set(2.4, 3.6, 4.2);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0xfda4af, 2.2, 12, 1.6);
  rimLight.position.set(-2.2, 1.4, 2.8);
  scene.add(rimLight);

  // Load all 5 studio textures with crisp anisotropy & SRGB color space
  const loader = new THREE.TextureLoader();
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const texUrls: [string, string, string, string, string] = [
    textures.day,
    textures.night,
    textures.kiss,
    textures.hug,
    textures.sleep
  ];

  let loadedCount = 0;
  let notifiedReady = false;
  const loadedTextures: THREE.Texture[] = texUrls.map((url) => {
    const tex = loader.load(url, () => {
      loadedCount += 1;
      if (!notifiedReady && loadedCount >= 1) {
        notifiedReady = true;
        onReady?.();
      }
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    return tex;
  });

  // Main 3D Depth-Sculpted Relief Mesh
  const reliefGeo = new THREE.PlaneGeometry(3.0, 4.0, 96, 128);
  let currentMode: KittenSceneMode = initialMode;
  let currentSkyPhase: ISTSkyPhase = initialSkyPhase;
  let slotA: TexSlot = resolveTargetSlot(currentMode, currentSkyPhase);
  let slotB: TexSlot = slotA;
  let blendProgress = 1.0;

  const reliefUniforms = {
    uTexA: { value: loadedTextures[slotA] },
    uTexB: { value: loadedTextures[slotB] },
    uModeA: { value: slotA as number },
    uModeB: { value: slotB as number },
    uBlend: { value: 1.0 },
    uTime: { value: 0.0 },
    uSkyPhase: { value: skyPhaseToFloat(currentSkyPhase) },

    uWaqasBreath: { value: 0.0 },
    uShajerBreath: { value: 0.0 },
    uWaqasBlink: { value: 0.0 },
    uShajerBlink: { value: 0.0 },
    uWaqasHappy: { value: 0.0 },
    uShajerHappy: { value: 0.0 },
    uWaqasBlush: { value: 0.0 },
    uShajerBlush: { value: 0.0 },
    uWaqasEar: { value: 0.0 },
    uShajerEar: { value: 0.0 },
    uWaqasLean: { value: 0.0 },
    uShajerLean: { value: 0.0 },

    uLookOffset: { value: new THREE.Vector2(0, 0) },
    uTouchUv: { value: new THREE.Vector2(0.5, 0.5) },
    uTouchSquish: { value: 0.0 },
    uTouchGlow: { value: 0.0 }
  };

  const reliefMat = new THREE.ShaderMaterial({
    uniforms: reliefUniforms,
    vertexShader: RELIEF_VERTEX_SHADER,
    fragmentShader: RELIEF_FRAGMENT_SHADER
  });

  const reliefMesh = new THREE.Mesh(reliefGeo, reliefMat);
  scene.add(reliefMesh);

  // 3D Ambient Floating Bokeh / Sunbeam Dust / Fairy-Light Orbs in foreground depth
  const bokehCount = 46;
  const bokehPositions = new Float32Array(bokehCount * 3);
  const bokehScales = new Float32Array(bokehCount);
  const bokehPhases = new Float32Array(bokehCount);
  for (let i = 0; i < bokehCount; i++) {
    bokehPositions[i * 3] = (Math.random() - 0.5) * 3.1;
    bokehPositions[i * 3 + 1] = (Math.random() - 0.45) * 3.8;
    bokehPositions[i * 3 + 2] = 0.65 + Math.random() * 1.45;
    bokehScales[i] = 0.22 + Math.random() * 0.46;
    bokehPhases[i] = Math.random() * Math.PI * 2;
  }
  const bokehGeo = new THREE.BufferGeometry();
  bokehGeo.setAttribute('position', new THREE.BufferAttribute(bokehPositions, 3));
  bokehGeo.setAttribute('aScale', new THREE.BufferAttribute(bokehScales, 1));
  bokehGeo.setAttribute('aPhase', new THREE.BufferAttribute(bokehPhases, 1));

  const bokehColorTarget = new THREE.Color(0xffe7b8);
  const bokehMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uColor: { value: new THREE.Color(0xffe7b8) }
    },
    vertexShader: BOKEH_VERTEX_SHADER,
    fragmentShader: BOKEH_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const bokehPoints = new THREE.Points(bokehGeo, bokehMat);
  scene.add(bokehPoints);

  // Pool of 18 gleaming 3D beveled glossy hearts
  const heartGeo = createHeartGeometry();
  const heartMaterials = [
    new THREE.MeshPhysicalMaterial({
      color: 0xf43f5e,
      emissive: 0x6b0f26,
      emissiveIntensity: 0.45,
      metalness: 0.22,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0xfb7185,
      emissive: 0x7c1d38,
      emissiveIntensity: 0.42,
      metalness: 0.18,
      roughness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1
    }),
    new THREE.MeshPhysicalMaterial({
      color: 0xfbbf24,
      emissive: 0x78350f,
      emissiveIntensity: 0.38,
      metalness: 0.42,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08
    })
  ];

  const hearts: HeartParticle[] = [];
  for (let i = 0; i < 18; i++) {
    const mesh = new THREE.Mesh(heartGeo, heartMaterials[i % heartMaterials.length]);
    mesh.visible = false;
    scene.add(mesh);
    hearts.push({
      mesh,
      active: false,
      age: 0,
      life: 1.5,
      vel: new THREE.Vector3(),
      spin: new THREE.Vector3(),
      baseScale: 0.2,
      swayPhase: Math.random() * Math.PI * 2
    });
  }

  // Pool of 6 3D golden Zzz sprites for Sleep mode
  const zTexSmall = createZzzTexture('z');
  const zTexLarge = createZzzTexture('Z');
  const zParticles: ZzzParticle[] = [];
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.SpriteMaterial({
      map: i % 2 === 0 ? zTexSmall : zTexLarge,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.visible = false;
    scene.add(sprite);
    zParticles.push({
      sprite,
      active: false,
      age: 0,
      life: 3.1,
      startX: 0,
      startY: 0,
      driftX: 0,
      baseScale: 0.22
    });
  }

  function spawn3DHearts(worldX: number, worldY: number, count: number, spread = 0.65) {
    let spawned = 0;
    for (let i = 0; i < hearts.length && spawned < count; i++) {
      const h = hearts[i];
      if (!h.active) {
        h.active = true;
        h.age = 0;
        h.life = 1.25 + Math.random() * 0.75;
        h.baseScale = 0.15 + Math.random() * 0.14;
        h.swayPhase = Math.random() * Math.PI * 2;
        h.mesh.position.set(
          worldX + (Math.random() - 0.5) * 0.35,
          worldY + (Math.random() - 0.5) * 0.2,
          0.95 + Math.random() * 0.45
        );
        h.mesh.rotation.set(
          (Math.random() - 0.5) * 0.4,
          (Math.random() - 0.5) * 0.7,
          (Math.random() - 0.5) * 0.35
        );
        h.vel.set(
          (Math.random() - 0.5) * spread,
          0.65 + Math.random() * 0.65,
          0.22 + Math.random() * 0.35
        );
        h.spin.set(
          (Math.random() - 0.5) * 1.2,
          (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 2.2),
          (Math.random() - 0.5) * 0.9
        );
        h.mesh.scale.setScalar(0.01);
        h.mesh.visible = true;
        spawned++;
      }
    }
  }

  function spawnSleepZ() {
    for (let i = 0; i < zParticles.length; i++) {
      const zp = zParticles[i];
      if (!zp.active) {
        zp.active = true;
        zp.age = 0;
        zp.life = 2.9 + Math.random() * 0.6;
        zp.startX = (Math.random() - 0.5) * 0.55;
        zp.startY = -0.15 + Math.random() * 0.18;
        zp.driftX = (Math.random() > 0.5 ? 1 : -1) * (0.18 + Math.random() * 0.16);
        zp.baseScale = 0.22 + Math.random() * 0.1;
        zp.sprite.position.set(zp.startX, zp.startY, 1.12);
        zp.sprite.visible = true;
        break;
      }
    }
  }

  function updateBokehTheme() {
    if (currentMode === 'kiss' || currentMode === 'hug') {
      bokehColorTarget.setHex(0xffb4c8);
    } else if (currentMode === 'sleep' || currentSkyPhase === 'night') {
      bokehColorTarget.setHex(0xfde68a);
    } else if (currentSkyPhase === 'sunset') {
      bokehColorTarget.setHex(0xfdba74);
    } else {
      bokehColorTarget.setHex(0xfff3d1);
    }
  }
  updateBokehTheme();

  function transitionToSlot(nextSlot: TexSlot) {
    if (nextSlot === slotB && blendProgress >= 0.999) return;
    if (nextSlot === slotB) return;

    slotA = slotB;
    slotB = nextSlot;
    blendProgress = 0.0;

    reliefUniforms.uTexA.value = loadedTextures[slotA];
    reliefUniforms.uTexB.value = loadedTextures[slotB];
    reliefUniforms.uModeA.value = slotA;
    reliefUniforms.uModeB.value = slotB;
    reliefUniforms.uBlend.value = 0.0;
  }

  // Interactive camera & animation state
  const targetLook = new THREE.Vector2(0, 0);
  const currentLook = new THREE.Vector2(0, 0);
  const dragOrbit = new THREE.Vector2(0, 0);
  const currentOrbit = new THREE.Vector2(0, 0);

  // Spring physics for elastic touch squish
  let squishVal = 0;
  let squishVel = 0;
  let touchGlowVal = 0;

  // Kitten emotional & micro-animation states
  let waqasHappyTarget = 0;
  let shajerHappyTarget = 0;
  let waqasBlushTarget = 0;
  let shajerBlushTarget = 0;
  let waqasLeanTarget = 0;
  let shajerLeanTarget = 0;

  let nextWaqasBlinkAt = 1.6 + Math.random() * 2.2;
  let nextShajerBlinkAt = 2.4 + Math.random() * 2.4;
  let waqasBlinkTimer = -1;
  let shajerBlinkTimer = -1;
  let nextWaqasEarAt = 3.2 + Math.random() * 3.0;
  let nextShajerEarAt = 4.6 + Math.random() * 3.0;
  let waqasEarTimer = -1;
  let shajerEarTimer = -1;
  let nextSleepZAt = 0.4;

  // Pointer gesture tracking (tap vs rub-pet vs 3D camera drag)
  let pointerActive = false;
  let pointerDownX = 0;
  let pointerDownY = 0;
  let pointerPrevX = 0;
  let pointerPrevY = 0;
  let totalDragDist = 0;
  let isRubbingKitten = false;
  let activeRubKitten: KittenId | null = null;
  let lastRubEmitMs = 0;
  let lastRubHeartMs = 0;

  function raycastStage(clientX: number, clientY: number): { uv: THREE.Vector2; point: THREE.Vector3 } | null {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObject(reliefMesh, false);
    if (hits.length > 0 && hits[0].uv) {
      _hitPoint.copy(hits[0].point);
      return { uv: hits[0].uv.clone(), point: _hitPoint.clone() };
    }
    return null;
  }

  function classifyKittenUv(uv: THREE.Vector2): { onKitten: boolean; kitten: KittenId; zone: KittenZone } {
    // Upper room window/ceiling above y=0.68 is background for 3D camera orbiting
    const maxY = currentMode === 'idle' ? 0.68 : 0.78;
    if (uv.y > maxY || uv.y < 0.04) {
      return { onKitten: false, kitten: uv.x < 0.5 ? 'waqas' : 'shajer', zone: 'head' };
    }
    const kitten: KittenId = uv.x < 0.5 ? 'waqas' : 'shajer';
    const zone: KittenZone = uv.y >= 0.38 ? 'head' : 'body';
    return { onKitten: true, kitten, zone };
  }

  function applyKittenReaction(kitten: KittenId, uv: THREE.Vector2, intensity: number) {
    reliefUniforms.uTouchUv.value.copy(uv);
    squishVel += 9.5 * intensity;
    touchGlowVal = Math.min(1.0, touchGlowVal + 0.7 * intensity);

    if (kitten === 'waqas') {
      waqasHappyTarget = 1.0;
      waqasBlushTarget = Math.min(1.0, waqasBlushTarget + 0.75 * intensity);
      waqasLeanTarget = 1.0;
    } else {
      shajerHappyTarget = 1.0;
      shajerBlushTarget = Math.min(1.0, shajerBlushTarget + 0.75 * intensity);
      shajerLeanTarget = 1.0;
    }
  }

  const onPointerDown = (e: PointerEvent) => {
    pointerActive = true;
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
    pointerPrevX = e.clientX;
    pointerPrevY = e.clientY;
    totalDragDist = 0;
    isRubbingKitten = false;
    activeRubKitten = null;

    const hit = raycastStage(e.clientX, e.clientY);
    if (hit) {
      const info = classifyKittenUv(hit.uv);
      if (info.onKitten) {
        activeRubKitten = info.kitten;
        reliefUniforms.uTouchUv.value.copy(hit.uv);
        touchGlowVal = Math.max(touchGlowVal, 0.45);
      }
    }

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    targetLook.set(THREE.MathUtils.clamp(nx, -1, 1), THREE.MathUtils.clamp(ny, -1, 1));

    if (!pointerActive) return;

    const dx = e.clientX - pointerPrevX;
    const dy = e.clientY - pointerPrevY;
    const stepDist = Math.hypot(dx, dy);
    totalDragDist += stepDist;
    pointerPrevX = e.clientX;
    pointerPrevY = e.clientY;

    const hit = raycastStage(e.clientX, e.clientY);
    if (activeRubKitten && hit) {
      const info = classifyKittenUv(hit.uv);
      if (info.onKitten && totalDragDist > 10) {
        isRubbingKitten = true;
        reliefUniforms.uTouchUv.value.copy(hit.uv);
        touchGlowVal = 0.85;
        squishVel = Math.min(squishVel + 1.1, 4.2);

        if (info.kitten === 'waqas') {
          waqasHappyTarget = 1.0;
          waqasBlushTarget = 1.0;
          waqasLeanTarget = 1.0;
        } else {
          shajerHappyTarget = 1.0;
          shajerBlushTarget = 1.0;
          shajerLeanTarget = 1.0;
        }

        // Gentle camera micro-follow while petting
        dragOrbit.x = THREE.MathUtils.clamp(dragOrbit.x + (dx / rect.width) * 0.55, -0.45, 0.45);
        dragOrbit.y = THREE.MathUtils.clamp(dragOrbit.y - (dy / rect.height) * 0.42, -0.32, 0.32);

        const nowMs = performance.now();
        if (nowMs - lastRubHeartMs > 230) {
          lastRubHeartMs = nowMs;
          spawn3DHearts(hit.point.x, hit.point.y, 2, 0.48);
        }
        if (nowMs - lastRubEmitMs > 1250) {
          lastRubEmitMs = nowMs;
          onInteract?.({
            type: 'rub',
            kitten: info.kitten,
            zone: info.zone,
            mode: currentMode
          });
        }
        return;
      }
    }

    // Background drag smoothly orbits the 3D camera to reveal volumetric room parallax
    dragOrbit.x = THREE.MathUtils.clamp(dragOrbit.x + (dx / rect.width) * 1.45, -0.85, 0.85);
    dragOrbit.y = THREE.MathUtils.clamp(dragOrbit.y - (dy / rect.height) * 1.15, -0.62, 0.62);
  };

  const onPointerUp = (e: PointerEvent) => {
    if (!pointerActive) return;
    pointerActive = false;

    try {
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const totalDist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (!isRubbingKitten && totalDist <= 14) {
      const hit = raycastStage(e.clientX, e.clientY);
      if (hit) {
        const info = classifyKittenUv(hit.uv);
        if (info.onKitten) {
          applyKittenReaction(info.kitten, hit.uv, 1.0);
          spawn3DHearts(hit.point.x, hit.point.y, info.zone === 'head' ? 5 : 4, 0.72);
          onInteract?.({
            type: 'tap',
            kitten: info.kitten,
            zone: info.zone,
            mode: currentMode
          });
        }
      }
    }

    isRubbingKitten = false;
    activeRubKitten = null;
  };

  const onPointerLeave = () => {
    targetLook.set(0, 0);
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', onPointerLeave);

  // Responsive viewport sizing with zero edge clipping
  const updateViewport = () => {
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const aspect = width / height;

    renderer.setSize(width, height, false);
    camera.aspect = aspect;

    // Cover 3.0 x 4.0 relief plane cleanly with 1.15x parallax overshoot margin
    const margin = 1.15;
    const planeW = 3.0;
    const planeH = 4.0;
    const maxVisH = Math.min(planeH / margin, (planeW / margin) / Math.max(0.45, aspect));
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
    baseCameraZ = (maxVisH * 0.5) / tanHalfFov;

    camera.updateProjectionMatrix();
    bokehMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
  };

  updateViewport();
  const resizeObserver = new ResizeObserver(() => updateViewport());
  resizeObserver.observe(container);

  // WebGL context loss resilience
  let contextLost = false;
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    updateViewport();
  };
  canvas.addEventListener('webglcontextlost', onContextLost);
  canvas.addEventListener('webglcontextrestored', onContextRestored);

  // Render loop with safe software-WebGL pacing & zero-GC updates
  let disposed = false;
  let rafId = 0;
  let timerId = 0;
  let lastMs = performance.now();
  let elapsed = 0;

  const scheduleNextFrame = () => {
    if (disposed) return;
    if (isSoftwareGl) {
      timerId = window.setTimeout(() => {
        rafId = window.requestAnimationFrame(tick);
      }, 16);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const tick = (nowMs: number) => {
    if (disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;

    if (!contextLost) {
      elapsed += dt;
      reliefUniforms.uTime.value = elapsed;
      bokehMat.uniforms.uTime.value = elapsed;

      // Smooth crossfade transition between textures
      if (blendProgress < 1.0) {
        blendProgress = Math.min(1.0, blendProgress + dt / 0.62);
        reliefUniforms.uBlend.value = blendProgress;
      }

      // Smooth bokeh color adaptation
      bokehMat.uniforms.uColor.value.lerp(bokehColorTarget, 1 - Math.exp(-3.5 * dt));

      // Independent organic breathing
      const isSleeping = currentMode === 'sleep';
      const breathSpeedW = isSleeping ? 1.25 : 2.15;
      const breathSpeedS = isSleeping ? 1.25 : 2.38;
      reliefUniforms.uWaqasBreath.value = Math.sin(elapsed * breathSpeedW) * 0.5 + 0.5;
      reliefUniforms.uShajerBreath.value = Math.sin(elapsed * breathSpeedS + 0.9) * 0.5 + 0.5;

      // Natural blinking schedules (staggered between Waqas and Shajer)
      if (currentMode === 'idle') {
        if (elapsed >= nextWaqasBlinkAt && waqasBlinkTimer < 0) {
          waqasBlinkTimer = 0;
          nextWaqasBlinkAt = elapsed + 2.8 + Math.random() * 3.4;
        }
        if (elapsed >= nextShajerBlinkAt && shajerBlinkTimer < 0) {
          shajerBlinkTimer = 0;
          nextShajerBlinkAt = elapsed + 3.1 + Math.random() * 3.6;
        }

        if (waqasBlinkTimer >= 0) {
          waqasBlinkTimer += dt;
          const dur = 0.21;
          if (waqasBlinkTimer >= dur) {
            waqasBlinkTimer = -1;
            reliefUniforms.uWaqasBlink.value = 0;
          } else {
            reliefUniforms.uWaqasBlink.value = Math.sin((waqasBlinkTimer / dur) * Math.PI);
          }
        }
        if (shajerBlinkTimer >= 0) {
          shajerBlinkTimer += dt;
          const dur = 0.22;
          if (shajerBlinkTimer >= dur) {
            shajerBlinkTimer = -1;
            reliefUniforms.uShajerBlink.value = 0;
          } else {
            reliefUniforms.uShajerBlink.value = Math.sin((shajerBlinkTimer / dur) * Math.PI);
          }
        }

        // Cute ear twitches
        if (elapsed >= nextWaqasEarAt && waqasEarTimer < 0) {
          waqasEarTimer = 0;
          nextWaqasEarAt = elapsed + 4.5 + Math.random() * 4.2;
        }
        if (elapsed >= nextShajerEarAt && shajerEarTimer < 0) {
          shajerEarTimer = 0;
          nextShajerEarAt = elapsed + 5.2 + Math.random() * 4.5;
        }
        if (waqasEarTimer >= 0) {
          waqasEarTimer += dt;
          if (waqasEarTimer >= 0.34) {
            waqasEarTimer = -1;
            reliefUniforms.uWaqasEar.value = 0;
          } else {
            reliefUniforms.uWaqasEar.value = Math.sin((waqasEarTimer / 0.34) * Math.PI * 2.0);
          }
        }
        if (shajerEarTimer >= 0) {
          shajerEarTimer += dt;
          if (shajerEarTimer >= 0.34) {
            shajerEarTimer = -1;
            reliefUniforms.uShajerEar.value = 0;
          } else {
            reliefUniforms.uShajerEar.value = Math.sin((shajerEarTimer / 0.34) * Math.PI * 2.0);
          }
        }
      } else {
        reliefUniforms.uWaqasBlink.value = 0;
        reliefUniforms.uShajerBlink.value = 0;
        reliefUniforms.uWaqasEar.value = 0;
        reliefUniforms.uShajerEar.value = 0;
      }

      // Decay happy squint, rosy blush, and affectionate lean smoothly
      const decayRate = isRubbingKitten ? 0.35 : 1.15;
      waqasHappyTarget = Math.max(0, waqasHappyTarget - dt * decayRate);
      shajerHappyTarget = Math.max(0, shajerHappyTarget - dt * decayRate);
      waqasBlushTarget = Math.max(0, waqasBlushTarget - dt * 0.45);
      shajerBlushTarget = Math.max(0, shajerBlushTarget - dt * 0.45);
      waqasLeanTarget = Math.max(0, waqasLeanTarget - dt * 0.9);
      shajerLeanTarget = Math.max(0, shajerLeanTarget - dt * 0.9);

      const smoothEmotion = 1 - Math.exp(-8.5 * dt);
      reliefUniforms.uWaqasHappy.value = THREE.MathUtils.lerp(
        reliefUniforms.uWaqasHappy.value,
        waqasHappyTarget,
        smoothEmotion
      );
      reliefUniforms.uShajerHappy.value = THREE.MathUtils.lerp(
        reliefUniforms.uShajerHappy.value,
        shajerHappyTarget,
        smoothEmotion
      );
      reliefUniforms.uWaqasBlush.value = THREE.MathUtils.lerp(
        reliefUniforms.uWaqasBlush.value,
        waqasBlushTarget,
        smoothEmotion
      );
      reliefUniforms.uShajerBlush.value = THREE.MathUtils.lerp(
        reliefUniforms.uShajerBlush.value,
        shajerBlushTarget,
        smoothEmotion
      );
      reliefUniforms.uWaqasLean.value = THREE.MathUtils.lerp(
        reliefUniforms.uWaqasLean.value,
        waqasLeanTarget,
        smoothEmotion
      );
      reliefUniforms.uShajerLean.value = THREE.MathUtils.lerp(
        reliefUniforms.uShajerLean.value,
        shajerLeanTarget,
        smoothEmotion
      );

      // Underdamped spring physics for Talking-Tom plush squish
      const stiffness = 125;
      const damping = 11.5;
      const accel = -stiffness * squishVal - damping * squishVel;
      squishVel += accel * dt;
      squishVal += squishVel * dt;
      if (Math.abs(squishVal) < 0.0005 && Math.abs(squishVel) < 0.0005) {
        squishVal = 0;
        squishVel = 0;
      }
      reliefUniforms.uTouchSquish.value = THREE.MathUtils.clamp(squishVal, -0.45, 0.85);

      touchGlowVal = Math.max(0, touchGlowVal - dt * (isRubbingKitten ? 0.6 : 1.9));
      reliefUniforms.uTouchGlow.value = touchGlowVal;

      // Damped 3D spatial camera parallax (living idle drift + pointer look + drag orbit)
      if (!pointerActive) {
        dragOrbit.multiplyScalar(Math.exp(-3.4 * dt));
      }
      const lookSmooth = 1 - Math.exp(-5.5 * dt);
      currentLook.lerp(targetLook, lookSmooth);
      currentOrbit.lerp(dragOrbit, 1 - Math.exp(-7.5 * dt));

      const idleDriftX = Math.sin(elapsed * 0.55) * 0.085;
      const idleDriftY = Math.cos(elapsed * 0.42) * 0.05;

      const camX = idleDriftX + currentLook.x * 0.22 + currentOrbit.x * 0.48;
      const camY = idleDriftY + currentLook.y * 0.14 + currentOrbit.y * 0.34;
      const zoomBreath = currentMode === 'kiss' ? -0.14 : currentMode === 'hug' ? -0.1 : 0;

      camera.position.set(camX, camY, baseCameraZ + zoomBreath);
      camera.lookAt(_lookTarget);
      reliefUniforms.uLookOffset.value.set(
        THREE.MathUtils.clamp(currentLook.x + currentOrbit.x * 0.8, -1.2, 1.2),
        THREE.MathUtils.clamp(currentLook.y + currentOrbit.y * 0.8, -1.2, 1.2)
      );

      // Update 3D glossy extruded hearts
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
        h.mesh.position.x += (h.vel.x + Math.sin(elapsed * 4.2 + h.swayPhase) * 0.24) * dt;
        h.mesh.position.y += h.vel.y * dt;
        h.mesh.position.z += h.vel.z * dt;
        h.vel.y *= 1 - 0.32 * dt;

        h.mesh.rotation.x += h.spin.x * dt;
        h.mesh.rotation.y += h.spin.y * dt;
        h.mesh.rotation.z += h.spin.z * dt;

        // Pop in crisply then fade-scale out cleanly
        const scaleCurve = t < 0.18 ? t / 0.18 : 1.0 - Math.pow((t - 0.18) / 0.82, 1.8);
        h.mesh.scale.setScalar(Math.max(0.001, h.baseScale * scaleCurve));
      }

      // Sleep mode 3D floating Zzz sprites
      if (isSleeping) {
        nextSleepZAt -= dt;
        if (nextSleepZAt <= 0) {
          spawnSleepZ();
          nextSleepZAt = 0.95 + Math.random() * 0.45;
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
        zp.sprite.position.x = zp.startX + Math.sin(t * Math.PI * 2.0) * 0.12 + zp.driftX * t;
        zp.sprite.position.y = zp.startY + t * 1.15;
        const sc = zp.baseScale * (0.72 + t * 0.58);
        zp.sprite.scale.set(sc, sc, 1);
        const alpha = t < 0.2 ? t / 0.2 : 1.0 - (t - 0.2) / 0.8;
        (zp.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, alpha * 0.92);
      }

      renderer.render(scene, camera);
    }

    scheduleNextFrame();
  };

  rafId = window.requestAnimationFrame(tick);

  return {
    setMode(mode: KittenSceneMode) {
      currentMode = mode;
      const nextSlot = resolveTargetSlot(currentMode, currentSkyPhase);
      transitionToSlot(nextSlot);
      updateBokehTheme();
    },

    setSkyPhase(phase: ISTSkyPhase) {
      currentSkyPhase = phase;
      reliefUniforms.uSkyPhase.value = skyPhaseToFloat(phase);
      if (currentMode === 'idle') {
        transitionToSlot(resolveTargetSlot(currentMode, currentSkyPhase));
      }
      updateBokehTheme();
    },

    triggerCelebration(kind: 'kiss' | 'hug' | 'sleep' | 'wake') {
      if (kind === 'kiss') {
        squishVel += 5.5;
        reliefUniforms.uTouchUv.value.set(0.5, 0.48);
        touchGlowVal = 0.9;
        spawn3DHearts(0, 0.15, 9, 1.1);
      } else if (kind === 'hug') {
        squishVel += 5.2;
        reliefUniforms.uTouchUv.value.set(0.5, 0.44);
        touchGlowVal = 0.85;
        spawn3DHearts(0, 0.05, 8, 1.05);
      } else if (kind === 'sleep') {
        nextSleepZAt = 0.08;
        spawnSleepZ();
      } else {
        spawn3DHearts(0, 0.1, 4, 0.75);
      }
    },

    dispose() {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);

      resizeObserver.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);

      reliefGeo.dispose();
      reliefMat.dispose();
      bokehGeo.dispose();
      bokehMat.dispose();
      heartGeo.dispose();
      heartMaterials.forEach((m) => m.dispose());
      loadedTextures.forEach((t) => t.dispose());
      zTexSmall.dispose();
      zTexLarge.dispose();
      zParticles.forEach((zp) => (zp.sprite.material as THREE.SpriteMaterial).dispose());
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();

      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    }
  };
}
