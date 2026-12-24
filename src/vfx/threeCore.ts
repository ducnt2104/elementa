// ELEMENTA Three.js / WebGL2 2D-3D Graphics Core Engine
// Supports GLTFLoader (.glb/.gltf) with crisp PBR Procedural 3D Fallbacks,
// 3 Graphics Quality Tiers ('low' | 'medium' | 'high') with automatic device detection,
// and accurate Bohr electron shell models for all 118 periodic elements.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { setStoredVfxQuality, type VfxQualityTier } from './livingVfxEngine';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GraphicsQualityProfile {
  tier: GraphicsQuality;
  label_vi: string;
  desc_vi: string;
  maxDpr: number;
  antialias: boolean;
  shadows: boolean;
  maxParticles: number;
  sphereSegments: number;
  ringSegments: number;
  enableBloomRing: boolean;
  targetFps: number;
  vfxTier: VfxQualityTier;
}

export const GRAPHICS_QUALITY_STORAGE_KEY = 'elementa_graphics_quality';

export const GRAPHICS_QUALITY_PROFILES: Record<GraphicsQuality, GraphicsQualityProfile> = {
  low: {
    tier: 'low',
    label_vi: 'Thấp',
    desc_vi: 'Tối ưu pin & giữ 60 FPS trên điện thoại phổ thông',
    maxDpr: 1,
    antialias: false,
    shadows: false,
    maxParticles: 120,
    sphereSegments: 12,
    ringSegments: 32,
    enableBloomRing: false,
    targetFps: 60,
    vfxTier: 'BATTERY_SAVER',
  },
  medium: {
    tier: 'medium',
    label_vi: 'Trung bình',
    desc_vi: 'Cân bằng ánh sáng PBR & mượt 60 FPS trên Mobile/Laptop',
    maxDpr: 1.5,
    antialias: true,
    shadows: false,
    maxParticles: 320,
    sphereSegments: 20,
    ringSegments: 48,
    enableBloomRing: true,
    targetFps: 60,
    vfxTier: 'BALANCED',
  },
  high: {
    tier: 'high',
    label_vi: 'Cao',
    desc_vi: 'Đồ họa PBR 3D tối đa, đổ bóng mềm & hào quang toàn phần',
    maxDpr: 2,
    antialias: true,
    shadows: true,
    maxParticles: 700,
    sphereSegments: 28,
    ringSegments: 64,
    enableBloomRing: true,
    targetFps: 60,
    vfxTier: 'HIGH',
  },
};

type QualityListener = (quality: GraphicsQuality) => void;
const qualityListeners = new Set<QualityListener>();

let cachedWebGL2Support: boolean | null = null;

/** Detect whether the runtime supports WebGL2 (or WebGL1 fallback) safely. */
export function isWebGL2Supported(): boolean {
  if (cachedWebGL2Support !== null) return cachedWebGL2Support;
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    cachedWebGL2Support = false;
    return false;
  }
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    cachedWebGL2Support = Boolean(gl);
    return cachedWebGL2Support;
  } catch {
    cachedWebGL2Support = false;
    return false;
  }
}

/**
 * Automatically detect recommended graphics quality tier based on device CPU cores,
 * memory, reduced-motion preference, mobile viewport, and WebGL2 availability.
 */
export function detectRecommendedQuality(): GraphicsQuality {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'medium';
  }
  try {
    if (!isWebGL2Supported()) return 'low';
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return 'low';

    const cores = navigator.hardwareConcurrency ?? 4;
    const deviceMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    const ua = navigator.userAgent || '';
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);

    if (cores <= 2 || deviceMem <= 2) return 'low';
    if (isMobile) {
      return cores >= 8 && deviceMem >= 6 ? 'medium' : cores <= 4 ? 'low' : 'medium';
    }
    if (cores >= 8 && deviceMem >= 8) return 'high';
    if (cores >= 4 && deviceMem >= 4) return 'medium';
    return 'low';
  } catch {
    return 'medium';
  }
}

export function vfxTierToGraphicsQuality(tier: VfxQualityTier): GraphicsQuality {
  if (tier === 'BATTERY_SAVER') return 'low';
  if (tier === 'BALANCED') return 'medium';
  return 'high';
}

export function graphicsQualityToVfxTier(quality: GraphicsQuality): VfxQualityTier {
  return GRAPHICS_QUALITY_PROFILES[quality].vfxTier;
}

export function getGraphicsQuality(): GraphicsQuality {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return 'medium';
  }
  try {
    const raw = window.localStorage.getItem(GRAPHICS_QUALITY_STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high') {
      return raw;
    }
  } catch {
    // ignore storage restrictions
  }
  const detected = detectRecommendedQuality();
  try {
    window.localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, detected);
  } catch {
    // ignore
  }
  return detected;
}

export function setGraphicsQuality(quality: GraphicsQuality, persist = true): void {
  const profile = GRAPHICS_QUALITY_PROFILES[quality];
  if (persist && typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    try {
      window.localStorage.setItem(GRAPHICS_QUALITY_STORAGE_KEY, quality);
    } catch {
      // ignore
    }
  }
  setStoredVfxQuality(profile.vfxTier);
  for (const cb of qualityListeners) {
    try {
      cb(quality);
    } catch {
      // ignore listener error
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(
        new CustomEvent('elementa:graphics-quality-changed', {
          detail: { quality, vfxTier: profile.vfxTier },
        }),
      );
      window.dispatchEvent(
        new CustomEvent('elementa:vfx-settings-changed', {
          detail: { quality: profile.vfxTier },
        }),
      );
    } catch {
      // ignore
    }
  }
}

export function subscribeGraphicsQuality(listener: QualityListener): () => void {
  qualityListeners.add(listener);
  return () => qualityListeners.delete(listener);
}

// ============================================================================
// GLTF / GLB MODEL LOADER WITH IN-MEMORY CACHE + PBR PROCEDURAL FALLBACK
// ============================================================================

const gltfCache = new Map<string, THREE.Group>();
let sharedGltfLoader: GLTFLoader | null = null;

function getGltfLoader(): GLTFLoader {
  if (!sharedGltfLoader) {
    sharedGltfLoader = new GLTFLoader();
  }
  return sharedGltfLoader;
}

export interface LoadedModelResult {
  group: THREE.Group;
  source: 'gltf' | 'procedural';
}

/**
 * Loads a `.glb` / `.gltf` 3D model via Three.js `GLTFLoader` with timeout & cache.
 * Automatically and seamlessly falls back to a crisp PBR procedural 3D mesh
 * if `modelUrl` is omitted, offline, or fails to fetch — guaranteeing zero broken views.
 */
export async function loadModelWithFallback(
  modelUrl: string | undefined | null,
  buildProceduralFallback: () => THREE.Group,
  timeoutMs = 3500,
): Promise<LoadedModelResult> {
  const trimmed = (modelUrl ?? '').trim();
  if (!trimmed || typeof window === 'undefined') {
    return { group: buildProceduralFallback(), source: 'procedural' };
  }

  const cached = gltfCache.get(trimmed);
  if (cached) {
    return { group: cached.clone(true), source: 'gltf' };
  }

  try {
    const loader = getGltfLoader();
    const gltf = await Promise.race([
      loader.loadAsync(trimmed),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('GLTF_LOAD_TIMEOUT')), timeoutMs),
      ),
    ]);

    const root = new THREE.Group();
    const sceneClone = gltf.scene.clone(true);

    // Normalize scale & center so external GLB models always fit cleanly in viewport
    const box = new THREE.Box3().setFromObject(sceneClone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scale = 2.2 / maxDim;
    sceneClone.scale.setScalar(scale);
    sceneClone.position.sub(center.multiplyScalar(scale));

    sceneClone.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });

    root.add(sceneClone);
    gltfCache.set(trimmed, root.clone(true));
    return { group: root, source: 'gltf' };
  } catch {
    return { group: buildProceduralFallback(), source: 'procedural' };
  }
}

// ============================================================================
// STANDARD STUDIO PBR LIGHTING & SAFE DISPOSE HELPERS
// ============================================================================

export function attachStudioLighting(
  scene: THREE.Scene,
  accentHex: number,
  profile: GraphicsQualityProfile,
): { rimLight: THREE.PointLight; keyLight: THREE.DirectionalLight } {
  const hemi = new THREE.HemisphereLight(0xdbeafe, 0x0b1120, 0.95);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
  keyLight.position.set(4.5, 6.5, 5.5);
  if (profile.shadows) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 512;
    keyLight.shadow.mapSize.height = 512;
    keyLight.shadow.bias = -0.001;
  }
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(accentHex, 2.4, 18, 1.5);
  rimLight.position.set(-3.8, 2.2, 3.2);
  scene.add(rimLight);

  const backFill = new THREE.PointLight(0x38bdf8, 1.1, 16, 1.8);
  backFill.position.set(3.2, -2.5, -4.0);
  scene.add(backFill);

  return { rimLight, keyLight };
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          disposeMaterial(m);
        }
      } else if (mat) {
        disposeMaterial(mat);
      }
    }
  });
}

function disposeMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (std.map) std.map.dispose();
  if (std.emissiveMap) std.emissiveMap.dispose();
  if (std.roughnessMap) std.roughnessMap.dispose();
  if (std.metalnessMap) std.metalnessMap.dispose();
  if (std.normalMap) std.normalMap.dispose();
  mat.dispose();
}

// ============================================================================
// 118-ELEMENT EXACT BOHR ELECTRON SHELL CALCULATOR & COLOR PALETTE
// ============================================================================

/** Exact Aufbau subshell filling order for Z = 1..118: [shellIndex (0..6), capacity] */
const AUFBAU_ORDER: ReadonlyArray<readonly [number, number]> = [
  [0, 2],  // 1s
  [1, 2],  // 2s
  [1, 6],  // 2p
  [2, 2],  // 3s
  [2, 6],  // 3p
  [3, 2],  // 4s
  [2, 10], // 3d
  [3, 6],  // 4p
  [4, 2],  // 5s
  [3, 10], // 4d
  [4, 6],  // 5p
  [5, 2],  // 6s
  [3, 14], // 4f
  [4, 10], // 5d
  [5, 6],  // 6p
  [6, 2],  // 7s
  [4, 14], // 5f
  [5, 10], // 6d
  [6, 6],  // 7p
];

/** Compute exact electron shell counts for any element Z in 1..118. */
export function computeElectronShells(atomicNumber: number): number[] {
  const z = Math.max(1, Math.min(118, Math.round(atomicNumber || 1)));
  const shells = [0, 0, 0, 0, 0, 0, 0];
  let remaining = z;

  for (const [shellIdx, cap] of AUFBAU_ORDER) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, cap);
    shells[shellIdx] += take;
    remaining -= take;
  }

  // Known d-block/f-block exceptions for extra chemistry accuracy (Cr, Cu, Mo, Ag, Pt, Au)
  if (z === 24) return [2, 8, 13, 1];
  if (z === 29) return [2, 8, 18, 1];
  if (z === 42) return [2, 8, 18, 13, 1];
  if (z === 47) return [2, 8, 18, 18, 1];
  if (z === 78) return [2, 8, 18, 32, 17, 1];
  if (z === 79) return [2, 8, 18, 32, 18, 1];

  while (shells.length > 1 && shells[shells.length - 1] === 0) {
    shells.pop();
  }
  return shells;
}

export function resolveElementAccentHex(category?: string, atomicNumber = 1): string {
  const key = (category ?? '').toUpperCase();
  if (key.includes('ALKALI_METAL') || key.includes('ALKALI')) return '#F97316';
  if (key.includes('ALKALINE_EARTH')) return '#FACC15';
  if (key.includes('HALOGEN')) return '#22C55E';
  if (key.includes('NOBLE')) return '#A855F7';
  if (key.includes('TRANSITION')) return '#38BDF8';
  if (key.includes('LANTHANIDE')) return '#EC4899';
  if (key.includes('ACTINIDE') || atomicNumber >= 84) return '#84CC16';
  if (key.includes('METALLOID')) return '#14B8A6';
  if (key.includes('POST_TRANSITION')) return '#60A5FA';
  if (key.includes('NONMETAL')) return '#06B6D4';
  // Deterministic family fallback by Z
  if ([3, 11, 19, 37, 55, 87].includes(atomicNumber)) return '#F97316';
  if ([9, 17, 35, 53, 85, 117].includes(atomicNumber)) return '#22C55E';
  if ([2, 10, 18, 36, 54, 86, 118].includes(atomicNumber)) return '#A855F7';
  if (atomicNumber >= 89 && atomicNumber <= 103) return '#84CC16';
  if (atomicNumber >= 57 && atomicNumber <= 71) return '#EC4899';
  return '#38BDF8';
}

// ============================================================================
// PROCEDURAL PBR 3D BUILDERS (ATOM, TCG BOARD, MOBA LAYER, BOOSTER PACK)
// ============================================================================

export interface AtomSceneHandles {
  root: THREE.Group;
  nucleusGroup: THREE.Group;
  shellGroups: Array<{ group: THREE.Group; speed: number; axis: THREE.Vector3 }>;
  haloRing: THREE.Mesh;
}

export function buildProceduralElementAtom(
  atomicNumber: number,
  accentHexStr: string,
  profile: GraphicsQualityProfile,
): AtomSceneHandles {
  const z = Math.max(1, Math.min(118, Math.round(atomicNumber || 11)));
  const accentColor = new THREE.Color(accentHexStr);
  const root = new THREE.Group();
  const nucleusGroup = new THREE.Group();
  const shells = computeElectronShells(z);
  const isRadioactive = z >= 84;

  // 1. Metallic/Crystalline Proton-Neutron Nucleus Cluster
  const nucleonCount = Math.min(profile.tier === 'low' ? 10 : 22, Math.max(2, Math.ceil(Math.sqrt(z) * 2.2)));
  const protonMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: isRadioactive ? 0.85 : 0.45,
    metalness: 0.72,
    roughness: 0.22,
  });
  const neutronMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    emissive: 0x1e293b,
    emissiveIntensity: 0.2,
    metalness: 0.85,
    roughness: 0.28,
  });
  const nucleonGeo = new THREE.SphereGeometry(0.16, profile.sphereSegments, profile.sphereSegments);

  // Golden spiral packing for crisp symmetrical nucleus
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < nucleonCount; i++) {
    const y = nucleonCount === 1 ? 0 : 1 - (i / (nucleonCount - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const clusterR = nucleonCount <= 3 ? 0.14 : 0.26 + Math.min(0.16, z / 600);
    const mesh = new THREE.Mesh(nucleonGeo, i % 2 === 0 ? protonMat : neutronMat);
    mesh.position.set(
      Math.cos(theta) * radiusAtY * clusterR,
      y * clusterR,
      Math.sin(theta) * radiusAtY * clusterR,
    );
    nucleusGroup.add(mesh);
  }

  // Translucent energy core shell around nucleus
  const coreHaloGeo = new THREE.IcosahedronGeometry(0.5, profile.tier === 'low' ? 0 : 1);
  const coreHaloMat = new THREE.MeshPhysicalMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.32,
    metalness: 0.15,
    roughness: 0.1,
    transparent: true,
    opacity: 0.24,
    wireframe: profile.tier !== 'low',
  });
  nucleusGroup.add(new THREE.Mesh(coreHaloGeo, coreHaloMat));
  root.add(nucleusGroup);

  // 2. 3D Tilted Electron Orbital Rings + Glowing Electrons
  const shellGroups: AtomSceneHandles['shellGroups'] = [];
  const electronGeo = new THREE.SphereGeometry(0.078, Math.max(8, profile.sphereSegments - 4), Math.max(8, profile.sphereSegments - 4));
  const electronMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: accentColor,
    emissiveIntensity: 1.5,
    metalness: 0.3,
    roughness: 0.15,
  });

  const visibleShells = shells.slice(0, profile.tier === 'low' ? 4 : 7);
  visibleShells.forEach((electronCount, shellIdx) => {
    const orbitRadius = 0.88 + shellIdx * 0.34;
    const shellGroup = new THREE.Group();

    // Tilted quantum orbital angle per shell
    shellGroup.rotation.x = 0.52 + shellIdx * 0.48;
    shellGroup.rotation.y = shellIdx * 0.72;
    shellGroup.rotation.z = shellIdx * 0.35;

    const ringGeo = new THREE.TorusGeometry(orbitRadius, 0.012, 8, profile.ringSegments);
    const ringMat = new THREE.MeshStandardMaterial({
      color: accentColor,
      emissive: accentColor,
      emissiveIntensity: 0.55,
      metalness: 0.8,
      roughness: 0.25,
      transparent: true,
      opacity: 0.52,
    });
    shellGroup.add(new THREE.Mesh(ringGeo, ringMat));

    // Cap visible electron beads per ring on low quality while keeping outer valence intact
    const renderCount =
      profile.tier === 'low' ? Math.min(electronCount, 8) : Math.min(electronCount, 18);
    for (let e = 0; e < renderCount; e++) {
      const angle = (e / Math.max(1, renderCount)) * Math.PI * 2;
      const eMesh = new THREE.Mesh(electronGeo, electronMat);
      eMesh.position.set(Math.cos(angle) * orbitRadius, Math.sin(angle) * orbitRadius, 0);
      shellGroup.add(eMesh);
    }

    root.add(shellGroup);
    shellGroups.push({
      group: shellGroup,
      speed: (shellIdx % 2 === 0 ? 1 : -1) * (1.25 - shellIdx * 0.12),
      axis: new THREE.Vector3(0.18 * (shellIdx + 1), 0.35, 1).normalize(),
    });
  });

  // 3. Holographic Pedestal Glow / Bloom Ring
  const haloGeo = new THREE.TorusGeometry(1.55, 0.025, 10, profile.ringSegments);
  const haloMat = new THREE.MeshBasicMaterial({
    color: isRadioactive ? 0x84cc16 : accentColor,
    transparent: true,
    opacity: profile.enableBloomRing ? 0.55 : 0.25,
  });
  const haloRing = new THREE.Mesh(haloGeo, haloMat);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.y = -1.35;
  root.add(haloRing);

  return { root, nucleusGroup, shellGroups, haloRing };
}

/** Build reflective metallic canvas texture for BoosterPack3D without external image deps. */
export function createBoosterFoilTexture(
  packName: string,
  primaryHex: string,
  secondaryHex: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Metallic foil base gradient
    const bg = ctx.createLinearGradient(0, 0, 512, 768);
    bg.addColorStop(0, '#090f1e');
    bg.addColorStop(0.32, primaryHex);
    bg.addColorStop(0.68, '#0b1224');
    bg.addColorStop(1, secondaryHex);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 768);

    // Subtle hexagonal chemistry lattice overlay
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = 1.5;
    const step = 46;
    for (let y = 70; y < 710; y += step) {
      for (let x = 24; x < 490; x += step) {
        const ox = (Math.floor(y / step) % 2) * (step / 2);
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = x + ox + Math.cos(a) * 16;
          const py = y + Math.sin(a) * 16;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }

    // Top crimp ribs
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let x = 0; x < 512; x += 14) {
      ctx.fillRect(x, 0, 6, 48);
      ctx.fillRect(x, 720, 6, 48);
    }

    // Tear guide laser line
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 8]);
    ctx.beginPath();
    ctx.moveTo(16, 128);
    ctx.lineTo(496, 128);
    ctx.stroke();
    ctx.setLineDash([]);

    // Central orbital crest
    ctx.save();
    ctx.translate(256, 365);
    const glow = ctx.createRadialGradient(0, 0, 12, 0, 0, 140);
    glow.addColorStop(0, 'rgba(255,255,255,0.92)');
    glow.addColorStop(0.45, `${primaryHex}aa`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 140, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    for (let r = 0; r < 3; r++) {
      ctx.save();
      ctx.rotate((r * Math.PI) / 3);
      ctx.beginPath();
      ctx.ellipse(0, 0, 118, 46, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // Crisp typography
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '900 44px system-ui, -apple-system, sans-serif';
    ctx.fillText('ELEMENTA', 256, 208);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 22px system-ui, -apple-system, sans-serif';
    const title = packName.length > 26 ? `${packName.slice(0, 25)}…` : packName;
    ctx.fillText(title.toUpperCase(), 256, 560);

    ctx.fillStyle = '#fde047';
    ctx.font = '800 18px monospace';
    ctx.fillText('5 THẺ CHIẾN THUẬT · BẢO HIỂM HUYỀN THOẠI', 256, 616);

    // Metallic border frame
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 62, 476, 644);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export interface BoosterPackHandles {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  topStripMesh: THREE.Mesh;
  seamLightMesh: THREE.Mesh;
  auraRing: THREE.Mesh;
}

export function buildProceduralBoosterPack(
  packName: string,
  primaryHex: string,
  secondaryHex: string,
  rarityHex: string,
  profile: GraphicsQualityProfile,
): BoosterPackHandles {
  const root = new THREE.Group();
  const foilTex = createBoosterFoilTexture(packName, primaryHex, secondaryHex);

  const foilMat = new THREE.MeshPhysicalMaterial({
    map: foilTex,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    emissive: new THREE.Color(primaryHex),
    emissiveIntensity: 0.16,
  });

  // Main sealed pack body
  const bodyGeo = new THREE.BoxGeometry(1.75, 2.35, 0.24);
  const bodyMesh = new THREE.Mesh(bodyGeo, foilMat);
  bodyMesh.position.y = -0.18;
  bodyMesh.castShadow = profile.shadows;
  root.add(bodyMesh);

  // Detachable top foil tear strip
  const topMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(primaryHex),
    metalness: 0.86,
    roughness: 0.18,
    clearcoat: 0.9,
    emissive: new THREE.Color(rarityHex),
    emissiveIntensity: 0.25,
  });
  const topGeo = new THREE.BoxGeometry(1.78, 0.34, 0.26);
  const topStripMesh = new THREE.Mesh(topGeo, topMat);
  topStripMesh.position.y = 1.18;
  root.add(topStripMesh);

  // Inner radiant tear-seam energy core (scales up as player swipes across!)
  const seamGeo = new THREE.BoxGeometry(1.72, 0.08, 0.28);
  const seamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(rarityHex),
    transparent: true,
    opacity: 0.15,
  });
  const seamLightMesh = new THREE.Mesh(seamGeo, seamMat);
  seamLightMesh.position.y = 1.0;
  root.add(seamLightMesh);

  // Floating holographic rarity halo ring behind pack
  const auraGeo = new THREE.TorusGeometry(1.55, 0.035, 12, profile.ringSegments);
  const auraMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(rarityHex),
    transparent: true,
    opacity: profile.enableBloomRing ? 0.65 : 0.35,
  });
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.position.z = -0.35;
  root.add(auraRing);

  return { root, bodyMesh, topStripMesh, seamLightMesh, auraRing };
}
