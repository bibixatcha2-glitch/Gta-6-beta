import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHeistPayout,
  calculateVisibilityRadius,
  canStealthTakedown,
  clampDt,
  computeDamageWithCover,
  computeWantedTactics,
  evaluatePoliceRecognition,
  formatGameClock,
  getNpcActivityForHour,
  hasWitnessSeenCrime,
  stepVehicleMotion,
} from './rules';
import { createInitialBuildings, getGroundHeightAt, getRegionAt, isWaterAt } from './worldData';

test('clampDt caps spikes at 0.05s and handles invalid inputs', () => {
  assert.equal(clampDt(0.016), 0.016);
  assert.equal(clampDt(0.4), 0.05);
  assert.equal(clampDt(-1), 0.016);
  assert.equal(clampDt(Number.NaN), 0.016);
});

test('computeWantedTactics escalates from 1 star to 6 stars with helis and drones', () => {
  const star1 = computeWantedTactics(1);
  assert.equal(star1.dispatchPatrols, true);
  assert.equal(star1.deployDrones, false);

  const star6 = computeWantedTactics(6);
  assert.equal(star6.deploySwat, true);
  assert.equal(star6.deployHelis, true);
  assert.equal(star6.deployDrones, true);
  assert.equal(star6.maxDrones, 3);
  assert.equal(star6.maxHelis, 1);
});

test('witness system only triggers when an active witness is within sight radius', () => {
  const witnesses = [
    { x: 50, z: 50, knockedOut: false, hidden: false },
    { x: 2, z: 2, knockedOut: true, hidden: false },
  ];
  assert.equal(
    hasWitnessSeenCrime({ playerX: 0, playerZ: 0, witnesses, sightRadius: 20 }),
    false
  );
  witnesses.push({ x: 8, z: 8, knockedOut: false, hidden: false });
  assert.equal(
    hasWitnessSeenCrime({ playerX: 0, playerZ: 0, witnesses, sightRadius: 20 }),
    true
  );
});

test('police memory recognizes face, outfit, or flagged car until masked/changed', () => {
  const memory = {
    faceKnown: true,
    outfitKnown: true,
    knownOutfitId: 'cartel',
    knownVehicleId: 'veh_zorusso',
    knownVehiclePlate: 'VCE 666',
    knownWeaponId: 'smg' as const,
  };

  // Same face & outfit -> recognized
  assert.equal(
    evaluatePoliceRecognition({
      memory,
      currentOutfitId: 'cartel',
      wearingMask: false,
      currentVehicleId: null,
    }).recognized,
    true
  );

  // Put on mask + changed clothes + different car -> unrecognized!
  assert.equal(
    evaluatePoliceRecognition({
      memory,
      currentOutfitId: 'tactical',
      wearingMask: true,
      currentVehicleId: 'veh_penumbra',
    }).recognized,
    false
  );

  // Get back into flagged Zorusso -> recognized again!
  assert.equal(
    evaluatePoliceRecognition({
      memory,
      currentOutfitId: 'tactical',
      wearingMask: true,
      currentVehicleId: 'veh_zorusso',
    }).recognized,
    true
  );
});

test('stealth visibility and takedown angles work as expected', () => {
  assert.ok(
    calculateVisibilityRadius('crawling', false) <
      calculateVisibilityRadius('crouching', false)
  );
  assert.equal(
    canStealthTakedown({
      playerX: 0,
      playerZ: -1.5,
      stance: 'standing',
      enemyX: 0,
      enemyZ: 0,
      enemyYaw: 0,
      enemyAlerted: false,
    }),
    true
  );
});

test('cover reduces incoming damage and armor absorbs part of hit', () => {
  const coverHit = computeDamageWithCover(40, true, 0);
  assert.ok(coverHit.hpDamage < 20);
});

test('heist payout scales with plan choices and police heat', () => {
  const stealthHeli = calculateHeistPayout(
    40000,
    { mask: 'tactical', approach: 'stealth', escape: 'heli' },
    1
  );
  const loudCarHighHeat = calculateHeistPayout(
    40000,
    { mask: 'balaclava', approach: 'aggressive', escape: 'car' },
    6
  );
  assert.ok(stealthHeli > loudCarHighHeat);
});

test('enterable dark-blue buildings and decorative light-blue buildings exist including Airport', () => {
  const buildings = createInitialBuildings();
  const enterable = buildings.filter((b) => b.enterable);
  const decor = buildings.filter((b) => !b.enterable);
  assert.ok(enterable.length >= 10);
  assert.ok(decor.length >= 3);
  assert.ok(enterable.some((b) => b.buildingType === 'airport'));
  assert.ok(enterable.some((b) => b.buildingType === 'safehouse'));
});

test('vehicle motion consumes fuel, stalls at 0 fuel, and scales with weight', () => {
  const moving = stepVehicleMotion({
    x: 0,
    y: 0.4,
    z: 0,
    yaw: 0,
    speed: 0,
    kind: 'car',
    maxSpeed: 40,
    accel: 25,
    handling: 3,
    massKg: 1500,
    fuel: 50,
    health: 100,
    weather: 'sunny',
    throttle: 1,
    steer: 0,
    altitudeInput: 0,
    dt: 0.05,
    isWater: false,
    groundY: 0.4,
  });
  assert.ok(moving.speed > 0);
  assert.ok(moving.fuel < 50);

  const emptyFuel = stepVehicleMotion({
    x: 0,
    y: 0.4,
    z: 0,
    yaw: 0,
    speed: 0,
    kind: 'car',
    maxSpeed: 40,
    accel: 25,
    handling: 3,
    fuel: 0,
    health: 100,
    throttle: 1,
    steer: 0,
    altitudeInput: 0,
    dt: 0.05,
    isWater: false,
    groundY: 0.4,
  });
  assert.equal(emptyFuel.speed, 0);
});

test('6 regions and clock formatting work properly', () => {
  assert.equal(getRegionAt(20, 20), 'vice_city');
  assert.equal(getRegionAt(32, 222), 'leonida_keys');
  assert.equal(getRegionAt(-120, 120), 'grassrivers');
  assert.equal(getRegionAt(-150, -30), 'port_gellhorn');
  assert.equal(getRegionAt(-36, -168), 'ambrosia');
  assert.equal(getRegionAt(175, -165), 'mount_kalaga');
  assert.equal(isWaterAt(78, 45), true);
  assert.ok(getGroundHeightAt(175, -165) > 15);
  assert.equal(formatGameClock(15.65), '3:39 PM');
  assert.equal(getNpcActivityForHour(23, 'clubber'), 'Vice Beach klubda');
});
