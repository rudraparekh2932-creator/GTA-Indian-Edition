import { CityId } from './types';

export interface CityBlockFootprint {
  bx: number;
  bz: number;
  padW: number;
  padD: number;
  bi: number;
  bzi: number;
}

export interface CityConfig {
  id: CityId;
  label: string;
  titleMapHeading: string;
  waterLabel: string;
  waterHex: string;
  isCoastal: boolean;
  skyTopHex: string;
  skyHorizonHex: string;
  clearFogHex: number;
  clearSunHex: number;
  clearHemiSkyHex: number;
  clearHemiGroundHex: number;
  asphaltTintHex: number;
  roadCoordsX: number[];
  roadCoordsZ: number[];
  blockCentersX: number[];
  blockCentersZ: number[];
  outerBlockXThreshold: number;
  outerBlockZThreshold: number;
  innerPadW: number;
  outerPadW: number;
  innerPadD: number;
  outerPadD: number;
  promenadeZ: number;
  waterZ: number;
  westWaterX: number | null;
  airportGateX: number;
  spawnPos: { x: number; z: number; yaw: number };
  garagePos: { x: number; z: number };
  gunShopPos: { x: number; z: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  mapViewBox: string;
  statePlateCode: string;
}

export const CITY_CONFIGS: Record<CityId, CityConfig> = {
  mumbai: {
    id: 'mumbai',
    label: 'Mumbai',
    titleMapHeading: 'Mumbai Metropolis & Sea Link Map',
    waterLabel: 'ARABIAN SEA · MARINE DRIVE & SEA LINK',
    waterHex: '#0c4a6e',
    isCoastal: true,
    skyTopHex: '#1d4ed8',
    skyHorizonHex: '#93c5fd',
    clearFogHex: 0xb9d9f2,
    clearSunHex: 0xfff6e5,
    clearHemiSkyHex: 0x8cc9ff,
    clearHemiGroundHex: 0xd6bfa2,
    asphaltTintHex: 0xd4d4d8,
    roadCoordsX: [-96, -32, 32, 96],
    roadCoordsZ: [-96, -32, 32, 96],
    blockCentersX: [-128, -64, 0, 64, 128],
    blockCentersZ: [-128, -64, 0, 64],
    outerBlockXThreshold: 100,
    outerBlockZThreshold: 100,
    innerPadW: 46,
    outerPadW: 34,
    innerPadD: 46,
    outerPadD: 34,
    promenadeZ: 112,
    waterZ: 121.5,
    westWaterX: null,
    airportGateX: 168,
    spawnPos: { x: -14, z: 14, yaw: Math.PI * 0.25 },
    garagePos: { x: 17, z: -17 },
    gunShopPos: { x: -17, z: -17 },
    bounds: { minX: -135, maxX: 258, minZ: -140, maxZ: 146 },
    mapViewBox: '-152 -152 430 308',
    statePlateCode: 'MH',
  },
  delhi: {
    id: 'delhi',
    label: 'New Delhi',
    titleMapHeading: 'New Delhi Kartavya Path & Metro Map',
    waterLabel: 'YAMUNA RIVERFRONT · RAJGHAT',
    waterHex: '#115e59',
    isCoastal: false,
    skyTopHex: '#2563eb',
    skyHorizonHex: '#cbd5e1',
    clearFogHex: 0xc8d7e4,
    clearSunHex: 0xfff2dc,
    clearHemiSkyHex: 0x9ec5e8,
    clearHemiGroundHex: 0xd9b399,
    asphaltTintHex: 0xd6cfc8,
    roadCoordsX: [-144, -48, 48, 144],
    roadCoordsZ: [-138, -46, 46, 138],
    blockCentersX: [-192, -96, 0, 96, 192],
    blockCentersZ: [-184, -92, 0, 92],
    outerBlockXThreshold: 150,
    outerBlockZThreshold: 150,
    innerPadW: 68,
    outerPadW: 48,
    innerPadD: 64,
    outerPadD: 46,
    promenadeZ: 154,
    waterZ: 163.5,
    westWaterX: null,
    airportGateX: 238,
    spawnPos: { x: -24, z: 0, yaw: -Math.PI * 0.5 },
    garagePos: { x: 24, z: -24 },
    gunShopPos: { x: -24, z: 20 },
    bounds: { minX: -216, maxX: 330, minZ: -210, maxZ: 190 },
    mapViewBox: '-224 -218 570 416',
    statePlateCode: 'DL',
  },
  ahmedabad: {
    id: 'ahmedabad',
    label: 'Ahmedabad',
    titleMapHeading: 'Ahmedabad Pol Heritage & Sabarmati Map',
    waterLabel: 'SABARMATI RIVERFRONT & ATAL BRIDGE',
    waterHex: '#0f766e',
    isCoastal: false,
    skyTopHex: '#0284c7',
    skyHorizonHex: '#fde68a',
    clearFogHex: 0xdad2be,
    clearSunHex: 0xffe9be,
    clearHemiSkyHex: 0x9bd2f5,
    clearHemiGroundHex: 0xe3c398,
    asphaltTintHex: 0xdccbb8,
    roadCoordsX: [-120, -40, 40, 120],
    roadCoordsZ: [-78, -26, 26, 78],
    blockCentersX: [-160, -80, 0, 80, 160],
    blockCentersZ: [-104, -52, 0, 52],
    outerBlockXThreshold: 125,
    outerBlockZThreshold: 84,
    innerPadW: 58,
    outerPadW: 42,
    innerPadD: 35,
    outerPadD: 28,
    promenadeZ: 94,
    waterZ: 103.5,
    westWaterX: null,
    airportGateX: 202,
    spawnPos: { x: 14, z: 10, yaw: Math.PI * 0.75 },
    garagePos: { x: 22, z: -13 },
    gunShopPos: { x: -22, z: 10 },
    bounds: { minX: -182, maxX: 292, minZ: -128, maxZ: 130 },
    mapViewBox: '-192 -138 500 282',
    statePlateCode: 'GJ',
  },
  kochi: {
    id: 'kochi',
    label: 'Kochi',
    titleMapHeading: 'Fort Kochi Harbour & Backwaters Map',
    waterLabel: 'VEMBANAD BACKWATERS · ARABIAN HARBOUR',
    waterHex: '#065f46',
    isCoastal: true,
    skyTopHex: '#0284c7',
    skyHorizonHex: '#99f6e4',
    clearFogHex: 0xaed9d4,
    clearSunHex: 0xfff8e6,
    clearHemiSkyHex: 0x7dd3fc,
    clearHemiGroundHex: 0xb7d4b4,
    asphaltTintHex: 0xc8d2cd,
    roadCoordsX: [-72, -26, 26, 72],
    roadCoordsZ: [-76, -26, 26, 76],
    blockCentersX: [-49, 0, 49, 96],
    blockCentersZ: [-100, -51, 0, 51],
    outerBlockXThreshold: 80,
    outerBlockZThreshold: 82,
    innerPadW: 33,
    outerPadW: 30,
    innerPadD: 34,
    outerPadD: 30,
    promenadeZ: 88,
    waterZ: 97.5,
    westWaterX: -92,
    airportGateX: 144,
    spawnPos: { x: -13, z: -12, yaw: -Math.PI * 0.25 },
    garagePos: { x: 12.5, z: 10 },
    gunShopPos: { x: 12.5, z: -14 },
    bounds: { minX: -116, maxX: 232, minZ: -124, maxZ: 122 },
    mapViewBox: '-128 -134 378 272',
    statePlateCode: 'KL',
  },
};

export function getCityConfig(city: CityId): CityConfig {
  return CITY_CONFIGS[city] ?? CITY_CONFIGS.mumbai;
}

export function computeCityBlocks(city: CityId): CityBlockFootprint[] {
  const cfg = getCityConfig(city);
  const blocks: CityBlockFootprint[] = [];
  cfg.blockCentersX.forEach((bx, bi) => {
    cfg.blockCentersZ.forEach((bz, bzi) => {
      if (bx === 0 && bz === 0) return;
      const padW = Math.abs(bx) > cfg.outerBlockXThreshold ? cfg.outerPadW : cfg.innerPadW;
      const padD = Math.abs(bz) > cfg.outerBlockZThreshold ? cfg.outerPadD : cfg.innerPadD;

      // New Delhi: Split the central E-W band (bz === 0) North & South to carve out the green Kartavya Path ceremonial boulevard
      if (city === 'delhi' && bz === 0) {
        blocks.push({ bx, bz: -21, padW, padD: 24, bi, bzi });
        blocks.push({ bx, bz: 21, padW, padD: 24, bi, bzi: bzi + 10 });
        return;
      }

      blocks.push({ bx, bz, padW, padD, bi, bzi });
    });
  });
  return blocks;
}
