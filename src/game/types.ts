export type CharacterId = 'jason' | 'lucia';

export type Stance = 'standing' | 'crouching' | 'crawling' | 'cover';

export type WeaponId = 'fists' | 'pistol' | 'smg' | 'shotgun' | 'rifle';

export type VehicleKind = 'car' | 'pickup' | 'scooter' | 'boat' | 'heli';

export type WeatherMode = 'sunny' | 'sunset' | 'neon_rain';

export type RegionId =
  | 'vice_city'
  | 'leonida_keys'
  | 'grassrivers'
  | 'port_gellhorn'
  | 'ambrosia'
  | 'mount_kalaga';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type MapFilter =
  | 'all'
  | 'missions'
  | 'heists'
  | 'activities'
  | 'garages'
  | 'shops'
  | 'properties'
  | 'enterable';

export type HeistMask = 'balaclava' | 'flamingo' | 'tactical';
export type HeistApproach = 'stealth' | 'aggressive';
export type HeistEscape = 'car' | 'boat' | 'heli';

export interface HeistPlan {
  mask: HeistMask;
  approach: HeistApproach;
  escape: HeistEscape;
}

export interface PoliceMemory {
  faceKnown: boolean;
  outfitKnown: boolean;
  knownOutfitId: string;
  knownVehicleId: string | null;
  knownVehiclePlate: string | null;
  knownWeaponId: WeaponId | null;
}

export interface OutfitOption {
  id: string;
  name: string;
  shirtHex: number;
  pantsHex: number;
  capHex: number;
}

export interface CharacterStats {
  id: CharacterId;
  name: string;
  role: string;
  specialName: string;
  specialDesc: string;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  special: number;
  maxSpecial: number;
  armor: number;
  cash: number;
  bank: number;
  strengthLevel: number;
  outfitId: string;
  hairstyle: string;
  hasTattoo: boolean;
  wearingMask: boolean;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  role: string;
  damage: number;
  fireRate: number;
  range: number;
  spread: number;
  magSize: number;
  ammo: number;
  unlocked: boolean;
}

export interface VehicleSpec {
  id: string;
  model: string;
  brand: string;
  kind: VehicleKind;
  color: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  maxSpeed: number;
  accel: number;
  handling: number;
  massKg: number;
  fuel: number; // 0..100
  health: number; // 0..100
  hasGpsTracker: boolean;
  trunkWeapons: WeaponId[];
  trunkCash: number;
  accessLabel: string;
  alarmLabel: string;
  trackerLabel: string;
  resaleValue: number;
  registrationFee: number;
  turboLevel: number;
  armorLevel: number;
  plate: string;
}

export interface BuildingInfo {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  enterable: boolean; // dark blue (#1d4ed8) if true, light blue (#93c5fd) if false
  buildingType:
    | 'safehouse'
    | 'house'
    | 'supermarket'
    | 'gunshop'
    | 'tattoo'
    | 'barber'
    | 'gym'
    | 'club'
    | 'bank'
    | 'pawn'
    | 'hotel'
    | 'airport'
    | 'decor';
  hasSafe?: boolean;
  safeLooted?: boolean;
  safeAmount?: number;
  hasOwnerNpc?: boolean;
  backDoorScouted?: boolean;
}

export interface WorldLocation {
  id: string;
  name: string;
  region: RegionId;
  category: Exclude<MapFilter, 'all'>;
  x: number;
  z: number;
  icon: string;
  color: string;
  description: string;
  actionLabel?: string;
}

export interface MissionDef {
  id: string;
  code: string;
  title: string;
  giver: string;
  region: RegionId;
  x: number;
  z: number;
  rewardCash: number;
  summary: string;
  objectiveText: string;
  requiresHeistPlan?: boolean;
  targetType: 'steal_vehicle' | 'robbery' | 'heist_bank' | 'stealth_infiltrate' | 'delivery';
  targetX: number;
  targetZ: number;
}

export interface PropertyDef {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  z: number;
  price: number;
  incomePerDay: number;
  owned: boolean;
  description: string;
}

export interface SocialPost {
  id: string;
  author: string;
  handle: string;
  location: string;
  time: string;
  text: string;
  likes: number;
  tag: string;
}

export interface PhoneCall {
  caller: string;
  role: string;
  avatarColor: string;
  initials: string;
  subtitle: string;
  durationSec: number;
}

export interface FridgeItem {
  id: string;
  name: string;
  effectLabel: string;
  hpGain: number;
  staminaGain: number;
  specialGain: number;
  barColor: string;
}

export interface WitnessAlert {
  active: boolean;
  witnessName: string;
  timeRemaining: number;
  reason: string;
}

export interface HudSnapshot {
  phase: GamePhase;
  activeChar: CharacterId;
  jason: CharacterStats;
  lucia: CharacterStats;
  stance: Stance;
  inCover: boolean;
  wantedStars: number;
  policeAlertLabel: string;
  policeMemory: PoliceMemory;
  witnessAlert: WitnessAlert | null;
  activeDrones: number;
  activeHelis: number;
  weather: WeatherMode;
  regionId: RegionId;
  regionName: string;
  gameTimeStr: string;
  gameHour: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  inVehicle: VehicleSpec | null;
  nearbyVehicle: VehicleSpec | null;
  nearbyLocation: WorldLocation | null;
  nearbyBuilding: BuildingInfo | null;
  insideBuilding: BuildingInfo | null;
  nearbyGasStation: boolean;
  nearbyStealthPrompt: string | null;
  nearbyBodyHidePrompt: boolean;
  nearbyFridgePrompt: boolean;
  activeWeapon: WeaponSpec;
  weapons: WeaponSpec[];
  activeMission: MissionDef | null;
  completedMissionIds: string[];
  waypoint: { x: number; z: number; label: string } | null;
  activeCall: PhoneCall | null;
  toastText: string | null;
  toastTitle: string | null;
  specialActive: boolean;
  specialRemaining: number;
  compassMarkers: Array<{
    id: string;
    label: string;
    bearingDeg: number;
    distanceMiles: string;
    color: string;
  }>;
  heistPlan: HeistPlan;
  properties: PropertyDef[];
  buildings: BuildingInfo[];
  socialFeed: SocialPost[];
  fishCaught: number;
  gymReps: number;
  enemiesEliminated: number;
  stealthedCount: number;
  bodiesHidden: number;
  minimapEntities: Array<{
    x: number;
    z: number;
    kind: 'police' | 'drone' | 'vehicle' | 'target' | 'partner' | 'npc_crime' | 'heli';
    color: string;
  }>;
  gameoverReason: 'busted' | 'wasted' | 'heist_complete' | null;
}
