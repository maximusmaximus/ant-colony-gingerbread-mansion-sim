export type ColonySide = 'north' | 'south' | 'west' | 'east';

export interface SpeciesConfig {
  id: number;
  key: 'leafcutter' | 'fire' | 'carpenter' | 'harvester';
  name: string;
  scientific: string;
  side: ColonySide;
  summary: string;
  specialty: string;
  chitinHex: number;
  chitinAccentHex: number;
  pheromoneHex: number;
  cssColor: string;
  chamberTintHex: number;
  chamberLabel: string;
  size: number;              // Base body length scale (inches)
  speed: number;             // Units per second
  digRate: number;           // Soil/gingerbread excavation rate
  biteRate: number;          // Edible devouring rate
  trailStrength: number;     // Pheromone deposit intensity
  trailSensitivity: number;  // Braitenberg antenna turn weight
  vectorReliance: number;    // Probability of Vectorize trajectory recall
  aggression: number;        // Tendency to skirmish rival ants
  loadCapacity: number;      // Crumb scale & food value per haul
  preferredFood: ('frosting' | 'gumdrop' | 'mm' | 'peppermint' | 'candycane' | 'gingerbread')[];
  casteWeights: {
    forager: number;
    excavator: number;
    soldier: number;
  };
}

export const SPECIES: SpeciesConfig[] = [
  {
    id: 0,
    key: 'leafcutter',
    name: 'Leafcutter',
    scientific: 'Atta cephalotes',
    side: 'north',
    summary: 'Emerald-olive fungus gardeners harvesting frosting and soft gumdrops.',
    specialty: 'Fungus Gardeners',
    chitinHex: 0x3b8f42,
    chitinAccentHex: 0x67c46d,
    pheromoneHex: 0x4ef27a,
    cssColor: '#4ed96e',
    chamberTintHex: 0x9de6b5,
    chamberLabel: 'Fungus Garden',
    size: 0.21,
    speed: 1.55,
    digRate: 0.95,
    biteRate: 1.15,
    trailStrength: 1.25,
    trailSensitivity: 1.3,
    vectorReliance: 0.42,
    aggression: 0.25,
    loadCapacity: 1.25,
    preferredFood: ['gumdrop', 'frosting', 'peppermint'],
    casteWeights: { forager: 0.62, excavator: 0.24, soldier: 0.14 },
  },
  {
    id: 1,
    key: 'fire',
    name: 'Fire',
    scientific: 'Solenopsis invicta',
    side: 'south',
    summary: 'Fast, aggressive crimson swarmers that rally into clusters over prized candy.',
    specialty: 'Aggressive Swarmers',
    chitinHex: 0xd93822,
    chitinAccentHex: 0xff6b47,
    pheromoneHex: 0xff5238,
    cssColor: '#ff5c42',
    chamberTintHex: 0xc95a38,
    chamberLabel: 'Warm Brood Nest',
    size: 0.17,
    speed: 2.05,
    digRate: 0.6,
    biteRate: 1.25,
    trailStrength: 0.95,
    trailSensitivity: 1.05,
    vectorReliance: 0.35,
    aggression: 0.92,
    loadCapacity: 0.85,
    preferredFood: ['mm', 'candycane', 'frosting'],
    casteWeights: { forager: 0.48, excavator: 0.14, soldier: 0.38 },
  },
  {
    id: 2,
    key: 'carpenter',
    name: 'Carpenter',
    scientific: 'Camponotus pennsylvanicus',
    side: 'west',
    summary: 'Large obsidian excavators carving expansive subterranean chambers and gingerbread walls.',
    specialty: 'Master Excavators',
    chitinHex: 0x262c38,
    chitinAccentHex: 0x5c7091,
    pheromoneHex: 0x6ba8ff,
    cssColor: '#75b0ff',
    chamberTintHex: 0x7d5d3d,
    chamberLabel: 'Carved Timber Gallery',
    size: 0.255,
    speed: 1.32,
    digRate: 1.85,
    biteRate: 1.55,
    trailStrength: 0.9,
    trailSensitivity: 0.95,
    vectorReliance: 0.48,
    aggression: 0.55,
    loadCapacity: 1.45,
    preferredFood: ['gingerbread', 'frosting', 'candycane'],
    casteWeights: { forager: 0.34, excavator: 0.48, soldier: 0.18 },
  },
  {
    id: 3,
    key: 'harvester',
    name: 'Harvester',
    scientific: 'Pogonomyrmex barbatus',
    side: 'east',
    summary: 'Burnished-amber trail optimizers leveraging vector memory for efficient candy highways.',
    specialty: 'Trail Optimizers',
    chitinHex: 0xc7842e,
    chitinAccentHex: 0xf2b955,
    pheromoneHex: 0xffc847,
    cssColor: '#ffc847',
    chamberTintHex: 0xd4a957,
    chamberLabel: 'Sugar Granary',
    size: 0.195,
    speed: 1.72,
    digRate: 0.78,
    biteRate: 1.2,
    trailStrength: 1.65,
    trailSensitivity: 1.65,
    vectorReliance: 0.72,
    aggression: 0.35,
    loadCapacity: 1.15,
    preferredFood: ['mm', 'peppermint', 'gumdrop'],
    casteWeights: { forager: 0.72, excavator: 0.18, soldier: 0.10 },
  },
];
