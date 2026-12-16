export type QualityTier = 'auto' | 'low' | 'balanced' | 'ultra';

export interface QualityPreset {
  id: Exclude<QualityTier, 'auto'>;
  label: string;
  antsPerColony: number;
  maxAntsPerColony: number;
  shadowMapSize: number;
  pixelRatioCap: number;
  maxCrumbs: number;
  pheromoneRes: number;
}

export const WORLD = {
  // 1 unit = 1 inch
  BASE_SIZE: 12.0,          // 12 in × 12 in (1 ft × 1 ft)
  DIRT_WALL_WIDTH: 3.0,     // 3 in dirt cutaway thickness on each side
  DIRT_HEIGHT: 3.6,         // 3.6 in dirt cutaway height
  PLINTH_HEIGHT: 0.55,      // Dark walnut gallery base below y = 0
  TERRACE_Y: 3.6,           // Top surface of dirt colony / mansion base
  HOUSE_MAX_CUBE: 11.4,     // Up to 12 in (1 ft) cube

  // Ground floor footprint (inside 12x12 terrace)
  GROUND_W: 8.8,
  GROUND_D: 7.8,
  GROUND_H: 3.7,

  // Second floor footprint
  UPPER_W: 7.6,
  UPPER_D: 6.6,
  UPPER_H: 3.2,

  // Roof ridge height above second floor
  ROOF_H: 3.5,

  // Timing
  KIOSK_IDLE_MS: 5 * 60 * 1000, // 5 minutes inactivity -> cinematic kiosk
  VECTOR_DIM: 64,
  VECTOR_UPSERT_INTERVAL_S: 1.8,
  DEFAULT_DEVOUR_MULTIPLIER: 1.0,
} as const;

export const QUALITY_PRESETS: Record<Exclude<QualityTier, 'auto'>, QualityPreset> = {
  low: {
    id: 'low',
    label: 'Mobile / Eco',
    antsPerColony: 75,
    maxAntsPerColony: 110,
    shadowMapSize: 1024,
    pixelRatioCap: 1.5,
    maxCrumbs: 220,
    pheromoneRes: 48,
  },
  balanced: {
    id: 'balanced',
    label: 'Balanced Desktop',
    antsPerColony: 180,
    maxAntsPerColony: 260,
    shadowMapSize: 2048,
    pixelRatioCap: 2.0,
    maxCrumbs: 500,
    pheromoneRes: 64,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra Colony',
    antsPerColony: 340,
    maxAntsPerColony: 500,
    shadowMapSize: 2048,
    pixelRatioCap: 2.0,
    maxCrumbs: 900,
    pheromoneRes: 80,
  },
};

export function detectAutoQuality(): Exclude<QualityTier, 'auto'> {
  if (typeof window === 'undefined') return 'balanced';
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 1;
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 760;
  const lowCores = (navigator.hardwareConcurrency || 4) <= 4;
  if (isTouch && smallScreen) return 'low';
  if (lowCores && smallScreen) return 'low';
  if ((navigator.hardwareConcurrency || 4) >= 10 && window.innerWidth >= 1400) return 'ultra';
  return 'balanced';
}
