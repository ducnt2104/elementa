// ELEMENTA Reusable Three.js / WebGL2 React 3D Components
// Exports: ElementAtom3D, TcgBoard3D, MobaArena3DLayer, BoosterPack3D
// Each component auto-adapts to GraphicsQuality ('low' | 'medium' | 'high'),
// supports GLTF models with procedural PBR fallback, and degrades cleanly if WebGL is unavailable.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  attachStudioLighting,
  buildProceduralBoosterPack,
  buildProceduralElementAtom,
  computeElectronShells,
  disposeObject3D,
  getGraphicsQuality,
  GRAPHICS_QUALITY_PROFILES,
  isWebGL2Supported,
  loadModelWithFallback,
  resolveElementAccentHex,
  subscribeGraphicsQuality,
  type AtomSceneHandles,
  type BoosterPackHandles,
  type GraphicsQuality,
} from './threeCore';

// ============================================================================
// 1. ElementAtom3D — Interactive 3D Bohr / Orbital Atom Model (118 Elements)
// ============================================================================

export interface ElementAtom3DProps {
  /** Atomic number Z (1..118). Defaults to 11 (Sodium). */
  atomicNumber?: number;
  /** Element symbol displayed in overlay badge (e.g. 'Na', 'Au', 'U'). */
  symbol?: string;
  /** Optional Vietnamese/IUPAC display name. */
  name?: string;
  /** Chemical family category (e.g. 'ALKALI_METAL', 'HALOGEN', 'NOBLE_GAS'). */
  category?: string;
  /** Optional hex color override. */
  accentColor?: string;
  /** Optional external .glb/.gltf model URL (falls back to PBR Bohr atom automatically). */
  modelUrl?: string;
  width?: number | string;
  height?: number | string;
  /** Enable pointer drag to orbit the 3D atom (default true). */
  interactive?: boolean;
  /** Display compact electron shell breakdown pill (default true). */
  showShellInfo?: boolean;
  quality?: GraphicsQuality;
  className?: string;
}

export const ElementAtom3D: React.FC<ElementAtom3DProps> = ({
  atomicNumber = 11,
  symbol = 'Na',
  name,
  category,
  accentColor,
  modelUrl,
  width = '100%',
  height = 240,
  interactive = true,
  showShellInfo = true,
  quality: qualityProp,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [globalQuality, setGlobalQuality] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const [webglFailed, setWebglFailed] = useState<boolean>(() => !isWebGL2Supported());

  const activeQuality = qualityProp ?? globalQuality;
  const accent = useMemo(
    () => accentColor || resolveElementAccentHex(category, atomicNumber),
    [accentColor, category, atomicNumber],
  );
  const shells = useMemo(() => computeElectronShells(atomicNumber), [atomicNumber]);

  const dragRef = useRef({ down: false, lastX: 0, lastY: 0, rotX: 0.18, rotY: 0 });

  useEffect(() => subscribeGraphicsQuality(setGlobalQuality), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    const profile = GRAPHICS_QUALITY_PROFILES[activeQuality];
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: profile.antialias,
        alpha: true,
        powerPreference: activeQuality === 'low' ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxDpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = profile.shadows;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 60);
    const shellSpan = Math.max(1, shells.length);
    camera.position.set(0, 0.45, 3.6 + shellSpan * 0.62);
    camera.lookAt(0, 0, 0);

    const accentInt = new THREE.Color(accent).getHex();
    attachStudioLighting(scene, accentInt, profile);

    let atomHandles: AtomSceneHandles | null = null;
    let activeGroup: THREE.Group | null = null;
    let alive = true;
    let rafId = 0;

    void loadModelWithFallback(modelUrl, () => {
      atomHandles = buildProceduralElementAtom(atomicNumber, accent, profile);
      return atomHandles.root;
    }).then(({ group }) => {
      if (!alive) {
        disposeObject3D(group);
        return;
      }
      activeGroup = group;
      scene.add(group);
    });

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(120, Math.floor(rect.width));
      const h = Math.max(120, Math.floor(rect.height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();

    const resizeObs =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    resizeObs?.observe(container);

    const startTs = performance.now();
    const animate = (now: number) => {
      if (!alive) return;
      const t = (now - startTs) * 0.001;

      if (activeGroup) {
        if (!dragRef.current.down) {
          dragRef.current.rotY += 0.006;
        }
        activeGroup.rotation.y = dragRef.current.rotY;
        activeGroup.rotation.x = dragRef.current.rotX;
      }

      if (atomHandles) {
        atomHandles.nucleusGroup.rotation.y = t * 0.9;
        atomHandles.nucleusGroup.rotation.x = Math.sin(t * 0.7) * 0.35;
        const pulse = 1 + Math.sin(t * 2.8) * 0.04;
        atomHandles.haloRing.scale.setScalar(pulse);
        for (const sh of atomHandles.shellGroups) {
          sh.group.rotateOnAxis(sh.axis, 0.014 * sh.speed);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      if (activeGroup) {
        scene.remove(activeGroup);
        disposeObject3D(activeGroup);
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [atomicNumber, accent, modelUrl, activeQuality, shells.length, webglFailed]);

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-slate-700/70 bg-gradient-to-b from-slate-950 via-slate-900/95 to-slate-950 select-none ${
        interactive ? 'cursor-grab active:cursor-grabbing' : ''
      } ${className}`}
      style={{ width, height }}
      onPointerDown={(e) => {
        if (!interactive) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current.down = true;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
      }}
      onPointerMove={(e) => {
        if (!interactive || !dragRef.current.down) return;
        const dx = e.clientX - dragRef.current.lastX;
        const dy = e.clientY - dragRef.current.lastY;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        dragRef.current.rotY += dx * 0.012;
        dragRef.current.rotX = Math.max(-1.2, Math.min(1.2, dragRef.current.rotX + dy * 0.01));
      }}
      onPointerUp={() => {
        dragRef.current.down = false;
      }}
      onPointerCancel={() => {
        dragRef.current.down = false;
      }}
    >
      {/* Crisp SVG Orbital Fallback if WebGL2 unavailable */}
      {webglFailed ? (
        <div className="flex h-full w-full items-center justify-center">
          <svg viewBox="0 0 200 200" className="h-44 w-44">
            <defs>
              <radialGradient id={`atomCore-${atomicNumber}`}>
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="45%" stopColor={accent} />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>
            </defs>
            {shells.slice(0, 5).map((_, idx) => (
              <ellipse
                key={idx}
                cx="100"
                cy="100"
                rx={30 + idx * 14}
                ry={16 + idx * 10}
                fill="none"
                stroke={accent}
                strokeOpacity="0.65"
                strokeWidth="1.4"
                transform={`rotate(${idx * 34} 100 100)`}
              />
            ))}
            <circle cx="100" cy="100" r="18" fill={`url(#atomCore-${atomicNumber})`} />
          </svg>
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full" />
      )}

      {/* Compact Elemental Telemetry Overlay */}
      <div className="pointer-events-none absolute top-2.5 left-3 flex items-center gap-2">
        <span
          className="rounded-lg border px-2 py-0.5 font-mono text-xs font-black backdrop-blur-sm"
          style={{
            borderColor: `${accent}88`,
            backgroundColor: `${accent}22`,
            color: '#f8fafc',
          }}
        >
          Z={atomicNumber} · {symbol}
        </span>
        {name && (
          <span className="text-xs font-bold text-slate-300 drop-shadow">{name}</span>
        )}
      </div>

      {showShellInfo && (
        <div className="pointer-events-none absolute bottom-2 left-3 right-3 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-300/90">
          <span className="rounded bg-slate-950/75 px-2 py-0.5 border border-slate-700/70">
            Lớp e⁻: [{shells.join(' · ')}]
          </span>
          {interactive && (
            <span className="rounded bg-slate-950/75 px-2 py-0.5 border border-slate-700/70 text-slate-400">
              Kéo để xoay 3D
            </span>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 2. TcgBoard3D — Angled 3D Holographic TCG Arena Backdrop & Summon Ring
// ============================================================================

export interface TcgBoard3DProps {
  /** Active playmat/theme ID to tint the holographic arena. */
  themeId?: string;
  /** Active Field Spell environment (e.g. 'reactor', 'acid_sea', 'cryo_pole', 'lab'). */
  fieldElement?: string;
  /** Increment to trigger a dramatic 3D summon ring expansion surge. */
  summonPulseKey?: number;
  /** Hex color for summon ring surge (default '#38bdf8'). */
  summonColor?: string;
  /** Intensifies rim energy & ember speed during climax (LP < 2500 / Boss summon). */
  climaxMode?: boolean;
  quality?: GraphicsQuality;
  className?: string;
}

function resolveTcgBoardPalette(themeId?: string, fieldElement?: string): { primary: number; secondary: number } {
  const key = `${themeId ?? ''} ${fieldElement ?? ''}`.toLowerCase();
  if (key.includes('lava') || key.includes('volcan') || key.includes('reactor') || key.includes('thermite')) {
    return { primary: 0xf97316, secondary: 0xef4444 };
  }
  if (key.includes('cryo') || key.includes('ice') || key.includes('băng')) {
    return { primary: 0x7dd3fc, secondary: 0x38bdf8 };
  }
  if (key.includes('acid') || key.includes('axit') || key.includes('halogen')) {
    return { primary: 0x84cc16, secondary: 0x10b981 };
  }
  if (key.includes('gold') || key.includes('alchem') || key.includes('hoàng kim')) {
    return { primary: 0xfbbf24, secondary: 0xf59e0b };
  }
  if (key.includes('quantum') || key.includes('cosmos') || key.includes('nebula')) {
    return { primary: 0xa78bfa, secondary: 0x22d3ee };
  }
  return { primary: 0x38bdf8, secondary: 0x6366f1 };
}

export const TcgBoard3D: React.FC<TcgBoard3DProps> = ({
  themeId = 'cyberpunk_lab',
  fieldElement,
  summonPulseKey = 0,
  summonColor = '#38bdf8',
  climaxMode = false,
  quality: qualityProp,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pulseStateRef = useRef({ progress: 1, color: summonColor });
  const [globalQuality, setGlobalQuality] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const [webglFailed, setWebglFailed] = useState<boolean>(() => !isWebGL2Supported());

  const activeQuality = qualityProp ?? globalQuality;

  useEffect(() => subscribeGraphicsQuality(setGlobalQuality), []);

  useEffect(() => {
    if (summonPulseKey > 0) {
      pulseStateRef.current = { progress: 0, color: summonColor };
    }
  }, [summonPulseKey, summonColor]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    const profile = GRAPHICS_QUALITY_PROFILES[activeQuality];
    const palette = resolveTcgBoardPalette(themeId, fieldElement);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: profile.antialias,
        alpha: true,
        powerPreference: activeQuality === 'low' ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxDpr));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.1, 80);
    camera.position.set(0, 7.2, 8.6);
    camera.lookAt(0, 0, -0.4);

    attachStudioLighting(scene, palette.primary, profile);

    // Holographic angled grid deck
    const grid = new THREE.GridHelper(18, 18, palette.primary, palette.secondary);
    grid.position.y = -0.05;
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = climaxMode ? 0.42 : 0.28;
    scene.add(grid);

    // 5+5 Monster & Spell Zone holo outlines
    const zoneGroup = new THREE.Group();
    const zoneGeo = new THREE.PlaneGeometry(1.35, 1.85);
    const zoneEdges = new THREE.EdgesGeometry(zoneGeo);
    const zoneMat = new THREE.LineBasicMaterial({
      color: palette.primary,
      transparent: true,
      opacity: 0.45,
    });
    for (const zRow of [-2.4, -0.8, 0.8, 2.4]) {
      for (let col = -2; col <= 2; col++) {
        const line = new THREE.LineSegments(zoneEdges, zoneMat);
        line.rotation.x = -Math.PI / 2;
        line.position.set(col * 1.75, 0.01, zRow);
        zoneGroup.add(line);
      }
    }
    scene.add(zoneGroup);

    // Dual Center Holographic Summon Rings
    const outerRingGeo = new THREE.TorusGeometry(2.6, 0.04, 10, profile.ringSegments);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: climaxMode ? 0xf43f5e : palette.primary,
      transparent: true,
      opacity: 0.55,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.04;
    scene.add(outerRing);

    const innerRingGeo = new THREE.TorusGeometry(1.7, 0.03, 10, profile.ringSegments);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: palette.secondary,
      transparent: true,
      opacity: 0.45,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.06;
    scene.add(innerRing);

    // Expanding summon pulse shockwave ring
    const pulseRingGeo = new THREE.TorusGeometry(1.0, 0.06, 10, profile.ringSegments);
    const pulseRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(summonColor),
      transparent: true,
      opacity: 0,
    });
    const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.14;
    scene.add(pulseRing);

    // Instanced floating quantum energy motes
    const moteCount = Math.min(profile.maxParticles, activeQuality === 'low' ? 35 : 95);
    const moteGeo = new THREE.OctahedronGeometry(0.065, 0);
    const moteMat = new THREE.MeshBasicMaterial({
      color: climaxMode ? 0xfbbf24 : palette.primary,
      transparent: true,
      opacity: 0.72,
    });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
      x: (((i * 73) % 100) / 100 - 0.5) * 14,
      y: (((i * 37) % 100) / 100) * 3.8,
      z: (((i * 53) % 100) / 100 - 0.5) * 9,
      speed: 0.35 + ((i * 17) % 10) * 0.06,
      phase: i * 0.7,
    }));
    scene.add(motes);

    const dummy = new THREE.Object3D();

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(160, Math.floor(rect.width));
      const h = Math.max(120, Math.floor(rect.height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const resizeObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    resizeObs?.observe(container);

    let alive = true;
    let rafId = 0;
    let lastTs = performance.now();

    const animate = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - lastTs) * 0.001);
      lastTs = now;
      const t = now * 0.001;

      outerRing.rotation.z = t * (climaxMode ? 0.55 : 0.22);
      innerRing.rotation.z = -t * (climaxMode ? 0.8 : 0.35);

      if (pulseStateRef.current.progress < 1) {
        pulseStateRef.current.progress = Math.min(1, pulseStateRef.current.progress + dt * 1.45);
        const p = pulseStateRef.current.progress;
        pulseRingMat.color.set(pulseStateRef.current.color);
        pulseRing.scale.setScalar(0.8 + p * 4.2);
        pulseRingMat.opacity = (1 - p) * 0.9;
      } else {
        pulseRingMat.opacity = 0;
      }

      const speedMul = climaxMode ? 2.1 : 1.0;
      for (let i = 0; i < moteCount; i++) {
        const s = moteSeeds[i];
        const y = ((s.y + t * s.speed * speedMul) % 4.2) + 0.15;
        dummy.position.set(s.x + Math.sin(t + s.phase) * 0.25, y, s.z);
        dummy.rotation.set(t + s.phase, t * 1.2, 0);
        const sc = 0.65 + Math.sin(t * 2 + s.phase) * 0.35;
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        motes.setMatrixAt(i, dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      disposeObject3D(scene);
      zoneGeo.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [themeId, fieldElement, climaxMode, activeQuality, webglFailed, summonColor]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {webglFailed ? (
        <div
          className="h-full w-full opacity-45"
          style={{
            background:
              'radial-gradient(circle at 50% 55%, rgba(56,189,248,0.22), rgba(11,15,25,0) 68%)',
          }}
        />
      ) : (
        <div ref={containerRef} className="h-full w-full" />
      )}
    </div>
  );
};

// ============================================================================
// 3. MobaArena3DLayer — Lightweight 3D Ambient Crystal / Weather / Nexus Overlay
// ============================================================================

export type MobaWeatherKind =
  | 'clear'
  | 'quantum_dust'
  | 'aurora'
  | 'meteor'
  | 'acid_rain'
  | 'lava_embers'
  | 'cryo_snow';

export interface MobaArena3DLayerProps {
  weather?: MobaWeatherKind;
  climaxMode?: boolean;
  /** 0..1 Nexus remaining HP ratio (turns beacons crimson when < 0.35). */
  nexusHealthRatio?: number;
  quality?: GraphicsQuality;
  className?: string;
}

const WEATHER_COLORS: Record<MobaWeatherKind, number> = {
  clear: 0x38bdf8,
  quantum_dust: 0xa78bfa,
  aurora: 0x2dd4bf,
  meteor: 0xf97316,
  acid_rain: 0x84cc16,
  lava_embers: 0xef4444,
  cryo_snow: 0xbae6fd,
};

export const MobaArena3DLayer: React.FC<MobaArena3DLayerProps> = ({
  weather = 'quantum_dust',
  climaxMode = false,
  nexusHealthRatio = 1,
  quality: qualityProp,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [globalQuality, setGlobalQuality] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const [webglFailed, setWebglFailed] = useState<boolean>(() => !isWebGL2Supported());

  const activeQuality = qualityProp ?? globalQuality;

  useEffect(() => subscribeGraphicsQuality(setGlobalQuality), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    const profile = GRAPHICS_QUALITY_PROFILES[activeQuality];
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false,
        alpha: true,
        powerPreference: activeQuality === 'low' ? 'low-power' : 'default',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Math.min(1.5, profile.maxDpr)));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 60);
    camera.position.set(0, 5, 10);
    camera.lookAt(0, 0, 0);

    const weatherColor = WEATHER_COLORS[weather] ?? 0x38bdf8;
    const dangerColor = nexusHealthRatio < 0.35 || climaxMode ? 0xf43f5e : weatherColor;
    attachStudioLighting(scene, dangerColor, profile);

    // 4 Corner Floating Elemental Nexus Crystals
    const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: dangerColor,
      emissive: dangerColor,
      emissiveIntensity: climaxMode ? 0.95 : 0.45,
      metalness: 0.78,
      roughness: 0.18,
      transparent: true,
      opacity: 0.72,
    });
    const crystalPositions: Array<[number, number, number]> = [
      [-5.8, 2.0, -2.5],
      [5.8, 2.0, -2.5],
      [-6.2, -1.8, -1.5],
      [6.2, -1.8, -1.5],
    ];
    const crystals = crystalPositions.map(([x, y, z]) => {
      const m = new THREE.Mesh(crystalGeo, crystalMat);
      m.position.set(x, y, z);
      scene.add(m);
      return m;
    });

    // Instanced weather particles
    const count = activeQuality === 'low' ? 40 : activeQuality === 'medium' ? 110 : 190;
    const pGeo =
      weather === 'acid_rain' || weather === 'meteor'
        ? new THREE.CylinderGeometry(0.015, 0.015, 0.35, 5)
        : new THREE.OctahedronGeometry(0.055, 0);
    const pMat = new THREE.MeshBasicMaterial({
      color: weatherColor,
      transparent: true,
      opacity: 0.65,
    });
    const instanced = new THREE.InstancedMesh(pGeo, pMat, count);
    const seeds = Array.from({ length: count }, (_, i) => ({
      x: (((i * 89) % 100) / 100 - 0.5) * 16,
      y: (((i * 41) % 100) / 100 - 0.5) * 9,
      z: (((i * 29) % 100) / 100 - 0.5) * 6,
      vy: weather === 'lava_embers' ? 1.4 : weather === 'acid_rain' || weather === 'meteor' ? -4.2 : -0.65,
      vx: weather === 'meteor' ? -2.2 : weather === 'aurora' ? 0.9 : 0.15,
      phase: i * 0.55,
    }));
    scene.add(instanced);
    const dummy = new THREE.Object3D();

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(160, Math.floor(rect.width));
      const h = Math.max(120, Math.floor(rect.height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const resizeObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    resizeObs?.observe(container);

    let alive = true;
    let rafId = 0;
    const animate = (now: number) => {
      if (!alive) return;
      const t = now * 0.001;

      crystals.forEach((c, idx) => {
        c.rotation.y = t * (0.9 + idx * 0.15);
        c.position.y = crystalPositions[idx][1] + Math.sin(t * 2 + idx) * 0.25;
      });

      const boost = climaxMode ? 1.5 : 1.0;
      for (let i = 0; i < count; i++) {
        const s = seeds[i];
        let y = (s.y + t * s.vy * boost) % 9;
        if (y < -4.5) y += 9;
        if (y > 4.5) y -= 9;
        let x = (s.x + t * s.vx * boost + Math.sin(t + s.phase) * 0.2) % 16;
        if (x < -8) x += 16;
        if (x > 8) x -= 16;
        dummy.position.set(x, y, s.z);
        if (weather === 'meteor') {
          dummy.rotation.set(0, 0, -0.5);
        } else {
          dummy.rotation.set(t + s.phase, t * 0.7, 0);
        }
        dummy.scale.setScalar(0.7 + Math.sin(t * 2 + s.phase) * 0.3);
        dummy.updateMatrix();
        instanced.setMatrixAt(i, dummy.matrix);
      }
      instanced.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [weather, climaxMode, nexusHealthRatio, activeQuality, webglFailed]);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
    >
      {!webglFailed && <div ref={containerRef} className="h-full w-full" />}
    </div>
  );
};

// ============================================================================
// 4. BoosterPack3D — Floating Reflective Metallic 3D Booster Pack Mesh
// ============================================================================

export type BoosterElementTheme =
  | 'quantum'
  | 'alkali'
  | 'halogen'
  | 'transition'
  | 'acid'
  | 'organic'
  | 'radioactive'
  | 'noble';

export interface BoosterPack3DProps {
  packName?: string;
  elementTheme?: BoosterElementTheme;
  rarityGlow?: 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'MythicIsotope';
  /** 0..1 tear progress — peels the top foil strip and brightens inner energy seam. */
  tearProgress?: number;
  isTearing?: boolean;
  isBursting?: boolean;
  modelUrl?: string;
  quality?: GraphicsQuality;
  className?: string;
}

const PACK_THEME_PALETTE: Record<BoosterElementTheme, { primary: string; secondary: string }> = {
  quantum: { primary: '#0284c7', secondary: '#4f46e5' },
  alkali: { primary: '#ea580c', secondary: '#b91c1c' },
  halogen: { primary: '#16a34a', secondary: '#0f766e' },
  transition: { primary: '#2563eb', secondary: '#475569' },
  acid: { primary: '#65a30d', secondary: '#0d9488' },
  organic: { primary: '#7c3aed', secondary: '#be185d' },
  radioactive: { primary: '#e11d48', secondary: '#ca8a04' },
  noble: { primary: '#9333ea', secondary: '#06b6d4' },
};

const RARITY_GLOW_HEX: Record<NonNullable<BoosterPack3DProps['rarityGlow']>, string> = {
  Common: '#94a3b8',
  Rare: '#38bdf8',
  Epic: '#c084fc',
  Legendary: '#fbbf24',
  MythicIsotope: '#f43f5e',
};

export const BoosterPack3D: React.FC<BoosterPack3DProps> = ({
  packName = 'Gói Nguyên Tố',
  elementTheme = 'quantum',
  rarityGlow = 'Rare',
  tearProgress = 0,
  isTearing = false,
  isBursting = false,
  modelUrl,
  quality: qualityProp,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ tearProgress, isTearing, isBursting });
  const [globalQuality, setGlobalQuality] = useState<GraphicsQuality>(() => getGraphicsQuality());
  const [webglFailed, setWebglFailed] = useState<boolean>(() => !isWebGL2Supported());

  stateRef.current = { tearProgress, isTearing, isBursting };
  const activeQuality = qualityProp ?? globalQuality;
  const palette = PACK_THEME_PALETTE[elementTheme] ?? PACK_THEME_PALETTE.quantum;
  const rarityHex = RARITY_GLOW_HEX[rarityGlow] ?? '#38bdf8';

  useEffect(() => subscribeGraphicsQuality(setGlobalQuality), []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    const profile = GRAPHICS_QUALITY_PROFILES[activeQuality];
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: profile.antialias,
        alpha: true,
        powerPreference: activeQuality === 'low' ? 'low-power' : 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.maxDpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 40);
    camera.position.set(0, 0.2, 5.2);
    camera.lookAt(0, 0, 0);

    const { rimLight } = attachStudioLighting(scene, new THREE.Color(rarityHex).getHex(), profile);

    let handles: BoosterPackHandles | null = null;
    let activeGroup: THREE.Group | null = null;
    let alive = true;
    let rafId = 0;

    void loadModelWithFallback(modelUrl, () => {
      handles = buildProceduralBoosterPack(
        packName,
        palette.primary,
        palette.secondary,
        rarityHex,
        profile,
      );
      return handles.root;
    }).then(({ group }) => {
      if (!alive) {
        disposeObject3D(group);
        return;
      }
      activeGroup = group;
      scene.add(group);
    });

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(140, Math.floor(rect.width));
      const h = Math.max(180, Math.floor(rect.height));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    syncSize();
    const resizeObs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    resizeObs?.observe(container);

    const startTs = performance.now();
    const animate = (now: number) => {
      if (!alive) return;
      const t = (now - startTs) * 0.001;
      const { tearProgress: tp, isTearing: tearing, isBursting: bursting } = stateRef.current;

      if (activeGroup) {
        // Floating hover + metallic sheen oscillation + tension vibration while tearing
        const floatY = Math.sin(t * 2.2) * 0.12;
        const shakeX = tearing ? Math.sin(t * 68) * tp * 0.08 : 0;
        const shakeY = tearing ? Math.cos(t * 54) * tp * 0.06 : 0;
        activeGroup.position.set(shakeX, floatY + shakeY, 0);
        activeGroup.rotation.y = tearing ? Math.sin(t * 4) * 0.14 : Math.sin(t * 1.1) * 0.28;
        activeGroup.rotation.x = Math.cos(t * 1.3) * 0.07;

        const targetScale = bursting ? 1.22 : 1 + tp * 0.08;
        activeGroup.scale.setScalar(targetScale);
      }

      if (handles) {
        // Peel top foil strip smoothly as user drags energy beam across
        handles.topStripMesh.position.x = tp * 0.95;
        handles.topStripMesh.position.y = 1.18 + tp * 0.42;
        handles.topStripMesh.rotation.z = -tp * 0.48;

        // Inner tear seam glow intensifies dramatically
        handles.seamLightMesh.scale.set(1 + tp * 0.4, 1 + tp * 3.8, 1);
        const seamMat = handles.seamLightMesh.material as THREE.MeshBasicMaterial;
        seamMat.opacity = Math.min(1, 0.18 + tp * 0.92);

        // Rotating rarity halo ring
        handles.auraRing.rotation.z = t * (0.8 + tp * 3.5);
        handles.auraRing.scale.setScalar(1 + tp * 0.28 + Math.sin(t * 3) * 0.04);
      }

      rimLight.intensity = 2.4 + tp * 4.5 + (bursting ? 4 : 0);

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      resizeObs?.disconnect();
      if (activeGroup) {
        scene.remove(activeGroup);
        disposeObject3D(activeGroup);
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [packName, palette.primary, palette.secondary, rarityHex, modelUrl, activeQuality, webglFailed]);

  return (
    <div className={`relative h-full w-full select-none ${className}`}>
      {webglFailed ? (
        <div
          className="flex h-full w-full flex-col items-center justify-center rounded-2xl border-2 p-4 text-center shadow-2xl"
          style={{
            borderColor: rarityHex,
            background: `linear-gradient(145deg, ${palette.primary}, #0b1120 55%, ${palette.secondary})`,
            boxShadow: `0 0 36px ${rarityHex}66`,
          }}
        >
          <div className="text-lg font-black tracking-widest text-white">ELEMENTA</div>
          <div className="mt-1 text-xs font-bold text-slate-200">{packName}</div>
        </div>
      ) : (
        <div ref={containerRef} className="h-full w-full" />
      )}
    </div>
  );
};
