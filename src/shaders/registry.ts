import { SoundProfile, WORLD_BY_ID, WorldDefinition, WorldId } from '../types/worlds';
import { GOLDEN_DUNE_DESERT_FRAGMENT } from './nature/goldenDuneDesert';
import { MOONLIT_OCEAN_FRAGMENT } from './nature/moonlitOcean';
import { ARCTIC_AURORA_PEAKS_FRAGMENT } from './nature/arcticAuroraPeaks';
import { CLOUD_SEA_SUMMIT_FRAGMENT } from './nature/cloudSeaSummit';
import { MISTY_DAWN_FOREST_FRAGMENT } from './nature/mistyDawnForest';
import { TURQUOISE_GEOTHERMAL_SPRING_FRAGMENT } from './nature/turquoiseGeothermalSpring';
import { BLACK_HOLE_HORIZON_FRAGMENT } from './space/blackHoleHorizon';
import { MARS_DUST_CANYON_FRAGMENT } from './space/marsDustCanyon';
import { SATURN_RING_HORIZON_FRAGMENT } from './space/saturnRingHorizon';
import { VOLCANIC_MAGMA_WORLD_FRAGMENT } from './space/volcanicMagmaWorld';
import { SUB_ICE_ALIEN_OCEAN_FRAGMENT } from './space/subIceAlienOcean';
import { DEEP_SPACE_NEBULA_FRAGMENT } from './space/deepSpaceNebula';
import { BINARY_SUN_ALIEN_DUNES_FRAGMENT } from './space/binarySunAlienDunes';
import { DIAMOND_RAIN_GIANT_FRAGMENT } from './space/diamondRainGiant';
import { BIOLUMINESCENT_CRYSTAL_CAVE_FRAGMENT } from './fantasy/bioluminescentCrystalCave';
import { CYBERPUNK_NEON_RAIN_FRAGMENT } from './fantasy/cyberpunkNeonRain';
import { INFINITE_FRACTAL_VOID_FRAGMENT } from './fantasy/infiniteFractalVoid';
import { FLOATING_MIST_ISLES_FRAGMENT } from './fantasy/floatingMistIsles';
import { ENDLESS_MIRROR_HORIZON_FRAGMENT } from './fantasy/endlessMirrorHorizon';
import { PLACEHOLDER_WORLD_FRAGMENT } from './placeholder';

export interface WorldShaderEntry {
  world: WorldDefinition;
  fragmentSource: string;
  defaultCamPos: [number, number, number];
  defaultYawPitch: [number, number];
  walkSpeed: number;
  soundProfile: SoundProfile;
}

const BESPOKE_SHADERS: Partial<Record<WorldId, string>> = {
  // Nature (all 6 complete)
  'golden-dune-desert': GOLDEN_DUNE_DESERT_FRAGMENT,
  'moonlit-ocean': MOONLIT_OCEAN_FRAGMENT,
  'arctic-aurora-peaks': ARCTIC_AURORA_PEAKS_FRAGMENT,
  'cloud-sea-summit': CLOUD_SEA_SUMMIT_FRAGMENT,
  'misty-dawn-forest': MISTY_DAWN_FOREST_FRAGMENT,
  'turquoise-geothermal-spring': TURQUOISE_GEOTHERMAL_SPRING_FRAGMENT,
  // Space (all 8 complete)
  'black-hole-horizon': BLACK_HOLE_HORIZON_FRAGMENT,
  'mars-dust-canyon': MARS_DUST_CANYON_FRAGMENT,
  'saturn-ring-horizon': SATURN_RING_HORIZON_FRAGMENT,
  'volcanic-magma-world': VOLCANIC_MAGMA_WORLD_FRAGMENT,
  'sub-ice-alien-ocean': SUB_ICE_ALIEN_OCEAN_FRAGMENT,
  'deep-space-nebula': DEEP_SPACE_NEBULA_FRAGMENT,
  'binary-sun-alien-dunes': BINARY_SUN_ALIEN_DUNES_FRAGMENT,
  'diamond-rain-giant': DIAMOND_RAIN_GIANT_FRAGMENT,
  // Fantasy (all 5 complete)
  'bioluminescent-crystal-cave': BIOLUMINESCENT_CRYSTAL_CAVE_FRAGMENT,
  'cyberpunk-neon-rain': CYBERPUNK_NEON_RAIN_FRAGMENT,
  'infinite-fractal-void': INFINITE_FRACTAL_VOID_FRAGMENT,
  'floating-mist-isles': FLOATING_MIST_ISLES_FRAGMENT,
  'endless-mirror-horizon': ENDLESS_MIRROR_HORIZON_FRAGMENT,
};

export function getWorldShaderEntry(id: WorldId): WorldShaderEntry {
  const world = WORLD_BY_ID[id];
  return {
    world,
    fragmentSource: BESPOKE_SHADERS[id] ?? PLACEHOLDER_WORLD_FRAGMENT,
    defaultCamPos: world.defaultCamPos,
    defaultYawPitch: world.defaultYawPitch,
    walkSpeed: world.walkSpeed,
    soundProfile: world.soundProfile,
  };
}

export const FALLBACK_FRAGMENT_SHADER = PLACEHOLDER_WORLD_FRAGMENT;
