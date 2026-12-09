import { AlloyRimStyleId, NeonBodyColorId } from './respray';

export type GamePhase = 'title' | 'playing' | 'paused' | 'busted';

export type VehicleKind = 'auto' | 'taxi' | 'suv' | 'bullet' | 'police' | 'police_suv';

export type CameraViewMode = 'third' | 'first';

export type WeatherKind = 'dusk' | 'clear' | 'monsoon' | 'night';

export type CityId = 'mumbai' | 'delhi' | 'ahmedabad' | 'kochi';

export type WeaponId = 'melee' | 'pistol' | 'rifle' | 'rpg';

export type DeathCause =
  | 'busted'
  | 'gunfire'
  | 'drowned'
  | 'explosion'
  | 'traffic'
  | 'crash';

export interface MissionInfo {
  title: string;
  pickupLabel: string;
  dropoffLabel: string;
  stage: 'pickup' | 'dropoff';
  reward: number;
  distanceMeters: number;
  targetX: number;
  targetZ: number;
}

export interface MapLandmark {
  name: string;
  x: number;
  z: number;
}

export interface MinimapBlip {
  x: number;
  z: number;
  kind:
    | 'mission'
    | 'police'
    | 'vehicle'
    | 'chai'
    | 'airport'
    | 'barricade'
    | 'garage'
    | 'gunshop';
}

export interface HudSnapshot {
  phase: GamePhase;
  mode: 'foot' | 'vehicle';
  cameraMode: CameraViewMode;
  weather: WeatherKind;
  city: CityId;
  airportCode: string;
  airportName: string;
  atAirportGate: boolean;
  airportGateX: number;
  airportGateZ: number;
  atGarage: boolean;
  garageX: number;
  garageZ: number;
  garageVehicleKind: 'auto' | 'taxi' | null;
  garageVehicleName: string | null;
  garageBodyColor: NeonBodyColorId;
  garageRimStyle: AlloyRimStyleId;
  garageLicensePlate: string;
  atGunShop: boolean;
  gunShopX: number;
  gunShopZ: number;
  vehicleName: string;
  vehicleKind: VehicleKind | null;
  nearbyVehicleName: string | null;
  speedKmh: number;
  health: number;
  maxHealth: number;
  cash: number;
  wantedStars: number;
  wantedCooldownRatio: number;
  boostCharge: number;
  missionsCompleted: number;
  kills: number;
  weaponId: WeaponId;
  weaponName: string;
  ammo: number | null;
  ammoCounts: Record<'pistol' | 'rifle' | 'rpg', number>;
  gunUpgrades: Record<'pistol' | 'rifle' | 'rpg', boolean>;
  deathCause: DeathCause | null;
  mission: MissionInfo | null;
  bannerText: string | null;
  muted: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  blips: MinimapBlip[];
  landmarks: MapLandmark[];
}

export interface InputState {
  moveX: number; // -1 left, +1 right
  moveY: number; // +1 forward/gas, -1 reverse/brake
  sprint: boolean;
  handbrake: boolean;
  boost: boolean;
  fire: boolean;
}
