// ELEMENTA Three.js / WebGL2 2D-3D Graphics Engine Barrel
// Exports core GLTF + PBR engine, quality tiers, and all reusable React 3D views.

export {
  GRAPHICS_QUALITY_PROFILES,
  GRAPHICS_QUALITY_STORAGE_KEY,
  attachStudioLighting,
  buildProceduralBoosterPack,
  buildProceduralElementAtom,
  computeElectronShells,
  createBoosterFoilTexture,
  detectRecommendedQuality,
  disposeObject3D,
  getGraphicsQuality,
  graphicsQualityToVfxTier,
  isWebGL2Supported,
  loadModelWithFallback,
  resolveElementAccentHex,
  setGraphicsQuality,
  subscribeGraphicsQuality,
  vfxTierToGraphicsQuality,
  type AtomSceneHandles,
  type BoosterPackHandles,
  type GraphicsQuality,
  type GraphicsQualityProfile,
  type LoadedModelResult,
} from './threeCore';

export {
  BoosterPack3D,
  ElementAtom3D,
  MobaArena3DLayer,
  TcgBoard3D,
  type BoosterElementTheme,
  type BoosterPack3DProps,
  type ElementAtom3DProps,
  type MobaArena3DLayerProps,
  type MobaWeatherKind,
  type TcgBoard3DProps,
} from './ThreeSceneViews';
