import type {
  HeistPlan,
  PoliceMemory,
  SocialPost,
  Stance,
  VehicleKind,
  WeatherMode,
} from './types';

export interface WantedTactics {
  stars: number;
  dispatchPatrols: boolean;
  deployRoadblocks: boolean;
  deploySwat: boolean;
  deployHelis: boolean;
  deployDrones: boolean;
  maxPoliceUnits: number;
  maxDrones: number;
  maxHelis: number;
  alertLabel: string;
}

export function clampDt(rawDt: number): number {
  if (!Number.isFinite(rawDt) || rawDt <= 0) return 0.016;
  return Math.min(rawDt, 0.05);
}

export function computeWantedTactics(stars: number): WantedTactics {
  const s = Math.max(0, Math.min(6, Math.round(stars)));
  if (s === 0) {
    return {
      stars: 0,
      dispatchPatrols: false,
      deployRoadblocks: false,
      deploySwat: false,
      deployHelis: false,
      deployDrones: false,
      maxPoliceUnits: 0,
      maxDrones: 0,
      maxHelis: 0,
      alertLabel: 'Tinch',
    };
  }
  if (s <= 2) {
    return {
      stars: s,
      dispatchPatrols: true,
      deployRoadblocks: false,
      deploySwat: false,
      deployHelis: false,
      deployDrones: false,
      maxPoliceUnits: s === 1 ? 2 : 3,
      maxDrones: 0,
      maxHelis: 0,
      alertLabel: s === 1 ? '1 Yulduz: Oson qochish' : '2 Yulduz: Shahar patrullari',
    };
  }
  if (s === 3) {
    return {
      stars: 3,
      dispatchPatrols: true,
      deployRoadblocks: true,
      deploySwat: false,
      deployHelis: false,
      deployDrones: false,
      maxPoliceUnits: 4,
      maxDrones: 0,
      maxHelis: 0,
      alertLabel: "3 Yulduz: Yo'l to'siqlari o'rnatildi",
    };
  }
  if (s === 4) {
    return {
      stars: 4,
      dispatchPatrols: true,
      deployRoadblocks: true,
      deploySwat: true,
      deployHelis: false,
      deployDrones: true,
      maxPoliceUnits: 5,
      maxDrones: 1,
      maxHelis: 0,
      alertLabel: '4 Yulduz: SWAT va Dron kuzatuvi',
    };
  }
  return {
    stars: s,
    dispatchPatrols: true,
    deployRoadblocks: true,
    deploySwat: true,
    deployHelis: true,
    deployDrones: true,
    maxPoliceUnits: s === 5 ? 6 : 7,
    maxDrones: s === 5 ? 2 : 3,
    maxHelis: s === 6 ? 1 : 0,
    alertLabel:
      s === 6
        ? "6 YULDUZ: Maxsus kuchlar, Vertolyot, Yo'l to'siqlari va Dronlar"
        : '5 YULDUZ: Taktik guruhlar va Dronlar',
  };
}

export function hasWitnessSeenCrime(params: {
  playerX: number;
  playerZ: number;
  witnesses: Array<{ x: number; z: number; knockedOut: boolean; hidden: boolean }>;
  sightRadius: number;
}): boolean {
  return params.witnesses.some(
    (w) =>
      !w.knockedOut &&
      !w.hidden &&
      Math.hypot(w.x - params.playerX, w.z - params.playerZ) <= params.sightRadius
  );
}

export function evaluatePoliceRecognition(params: {
  memory: PoliceMemory;
  currentOutfitId: string;
  wearingMask: boolean;
  currentVehicleId: string | null;
}): { recognized: boolean; reason: string | null } {
  if (!params.wearingMask && params.memory.faceKnown) {
    return { recognized: true, reason: 'Politsiya yuzingizni tanidi!' };
  }
  if (params.memory.outfitKnown && params.memory.knownOutfitId === params.currentOutfitId) {
    return { recognized: true, reason: 'Politsiya kiyimingizdan tanidi!' };
  }
  if (
    params.currentVehicleId &&
    params.memory.knownVehicleId &&
    params.memory.knownVehicleId === params.currentVehicleId
  ) {
    return { recognized: true, reason: 'Politsiya mashina raqamingizni tanidi!' };
  }
  return { recognized: false, reason: null };
}

export function calculateVisibilityRadius(stance: Stance, isMoving: boolean): number {
  const base =
    stance === 'crawling'
      ? 7
      : stance === 'crouching' || stance === 'cover'
        ? 11
        : 18;
  return isMoving ? base + 3 : base;
}

export function canStealthTakedown(params: {
  playerX: number;
  playerZ: number;
  stance: Stance;
  enemyX: number;
  enemyZ: number;
  enemyYaw: number;
  enemyAlerted: boolean;
}): boolean {
  if (params.enemyAlerted) return false;
  const dx = params.playerX - params.enemyX;
  const dz = params.playerZ - params.enemyZ;
  const dist = Math.hypot(dx, dz);
  if (dist > 2.8 || dist < 0.2) return false;

  const fx = Math.sin(params.enemyYaw);
  const fz = Math.cos(params.enemyYaw);
  const toPlayerX = dx / dist;
  const toPlayerZ = dz / dist;
  const dot = fx * toPlayerX + fz * toPlayerZ;
  return dot < 0.25 || params.stance === 'crawling' || params.stance === 'crouching';
}

export function computeDamageWithCover(
  rawDamage: number,
  inCover: boolean,
  armor: number
): { hpDamage: number; nextArmor: number } {
  const afterCover = inCover ? rawDamage * 0.35 : rawDamage;
  if (armor > 0) {
    const absorbed = Math.min(armor, afterCover * 0.7);
    const remainingDmg = Math.max(1, afterCover - absorbed);
    return {
      hpDamage: Math.round(remainingDmg),
      nextArmor: Math.max(0, Math.round(armor - absorbed)),
    };
  }
  return {
    hpDamage: Math.round(afterCover),
    nextArmor: 0,
  };
}

export function calculateHeistPayout(
  basePayout: number,
  plan: HeistPlan,
  starsAtEscape: number
): number {
  let mult = 1.0;
  if (plan.approach === 'stealth') mult += 0.15;
  if (plan.mask === 'tactical') mult += 0.05;
  if (plan.escape === 'heli') mult += 0.1;
  const heatPenalty = Math.min(0.3, Math.max(0, starsAtEscape) * 0.04);
  return Math.round(basePayout * (mult - heatPenalty));
}

export function getNpcActivityForHour(
  hour: number,
  role: 'worker' | 'clubber' | 'criminal' | 'tourist'
): string {
  const h = ((hour % 24) + 24) % 24;
  if (role === 'worker') {
    if (h >= 6 && h < 9) return 'Ishga ketmoqda';
    if (h >= 9 && h < 17) return 'Ish joyida';
    if (h >= 17 && h < 20) return 'Uyga qaytmoqda';
    return 'Dam olmoqda';
  }
  if (role === 'clubber') {
    if (h >= 20 || h < 4) return 'Vice Beach klubda';
    if (h >= 13 && h < 20) return 'Plyajda hordiq';
    return 'Uyda';
  }
  if (role === 'criminal') {
    if (h >= 21 || h < 5) return 'Tungi reyd';
    return 'Kuzatuvda';
  }
  if (h >= 8 && h < 19) return 'Shahar sayrida';
  return 'Mehmonxonada';
}

export function formatGameClock(hourFloat: number): string {
  const totalMins = Math.round((((hourFloat % 24) + 24) % 24) * 60) % (24 * 60);
  const hh = Math.floor(totalMins / 60);
  const mm = totalMins % 60;
  const period = hh >= 12 ? 'PM' : 'AM';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${h12}:${mm.toString().padStart(2, '0')} ${period}`;
}

export function normalizeBearingDeg(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  playerYawRad: number
): number {
  const worldAngle = Math.atan2(toX - fromX, toZ - fromZ);
  let rel = ((worldAngle - playerYawRad) * 180) / Math.PI;
  while (rel > 180) rel -= 360;
  while (rel < -180) rel += 360;
  return rel;
}

export function stepVehicleMotion(params: {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  kind: VehicleKind;
  maxSpeed: number;
  accel: number;
  handling: number;
  massKg?: number;
  fuel?: number;
  health?: number;
  weather?: WeatherMode;
  throttle: number;
  steer: number;
  altitudeInput: number;
  dt: number;
  isWater: boolean;
  groundY: number;
}): { x: number; y: number; z: number; yaw: number; speed: number; fuel: number } {
  const { dt, kind, throttle, steer, isWater, groundY } = params;
  let { x, y, z, yaw, speed } = params;
  let fuel = params.fuel ?? 100;
  const health = params.health ?? 100;
  const massKg = params.massKg ?? 1500;
  const weather = params.weather ?? 'sunny';

  // Heavier vehicles (GTA IV weight feel) accelerate & turn with real inertia
  const weightFactor = Math.max(0.65, Math.min(1.25, 1500 / massKg));
  const weatherGrip = weather === 'neon_rain' && kind !== 'boat' && kind !== 'heli' ? 0.78 : 1.0;
  const engineFactor = health <= 15 ? 0.4 : 1.0;
  const hasFuel = fuel > 0.2;

  const effectiveMax = (kind === 'boat' && !isWater ? 4 : params.maxSpeed) * engineFactor;
  if (hasFuel && Math.abs(throttle) > 0.01) {
    speed += throttle * params.accel * weightFactor * engineFactor * dt;
    fuel = Math.max(0, fuel - Math.abs(throttle) * dt * 0.45);
  } else {
    const drag = Math.exp(-(weather === 'neon_rain' ? 1.4 : 2.1) * dt);
    speed *= drag;
    if (Math.abs(speed) < 0.05) speed = 0;
  }

  speed = Math.max(-effectiveMax * 0.4, Math.min(effectiveMax, speed));

  const steerFactor =
    kind === 'heli'
      ? 1.0
      : Math.min(1, Math.abs(speed) / 6) * (speed >= -0.1 ? 1 : -1) * weatherGrip * weightFactor;
  yaw += steer * params.handling * steerFactor * dt;

  x += Math.sin(yaw) * speed * dt;
  z += Math.cos(yaw) * speed * dt;

  if (kind === 'heli') {
    const targetMinY = groundY + 0.4;
    if (hasFuel && params.altitudeInput > 0) {
      y += 14 * dt;
      fuel = Math.max(0, fuel - dt * 0.4);
    } else if (params.altitudeInput < 0 || !hasFuel) {
      y -= 14 * dt;
    } else if (Math.abs(speed) > 2 && y < groundY + 8) {
      y += 4 * dt;
    }
    y = Math.max(targetMinY, Math.min(48, y));
  } else if (kind === 'boat') {
    y = isWater ? 0.15 : groundY + 0.1;
  } else {
    if (isWater) {
      speed *= Math.exp(-5 * dt);
      y = 0.05;
    } else {
      y = groundY;
    }
  }

  return { x, y, z, yaw, speed, fuel };
}

export function createSocialPost(
  author: string,
  handle: string,
  location: string,
  time: string,
  text: string,
  tag: string
): SocialPost {
  return {
    id: `post_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    author,
    handle,
    location,
    time,
    text,
    likes: Math.floor(400 + Math.random() * 12000),
    tag,
  };
}
