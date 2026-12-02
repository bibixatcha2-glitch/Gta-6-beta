import * as THREE from 'three';
import type { CharacterId, VehicleSpec } from './types';

export interface CharacterRig {
  group: THREE.Group;
  torsoPivot: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  backGun: THREE.Group;
  handGun: THREE.Group;
  coverAura?: THREE.Mesh;
}

export interface VehicleRig {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  rotorMain?: THREE.Object3D;
  rotorTail?: THREE.Object3D;
  bodyMesh: THREE.Mesh;
  lightbarRed?: THREE.Mesh;
  lightbarBlue?: THREE.Mesh;
}

const sharedShadowGeo = new THREE.CircleGeometry(1, 20);
const sharedShadowMat = new THREE.MeshBasicMaterial({
  color: 0x05070c,
  transparent: true,
  opacity: 0.38,
  depthWrite: false,
});

export function createContactShadow(radiusX: number, radiusZ: number): THREE.Mesh {
  const m = new THREE.Mesh(sharedShadowGeo, sharedShadowMat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.025;
  m.scale.set(radiusX, radiusZ, 1);
  return m;
}

export function createHighwaySignTexture(
  leftRoute: string,
  leftLine1: string,
  leftLine2: string,
  rightRoute: string,
  rightLine1: string,
  rightLine2: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e5232';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.beginPath();
  ctx.moveTo(256, 14);
  ctx.lineTo(256, 178);
  ctx.stroke();

  const drawSide = (
    cx: number,
    route: string,
    l1: string,
    l2: string
  ) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.strokeRect(cx - 56, 20, 44, 30);
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(route, cx - 34, 42);
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('WEST', cx + 24, 42);
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(l1, cx, 98);
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(l2, cx, 134);
    // Down arrow
    ctx.fillStyle = '#facc15';
    ctx.fillRect(cx - 5, 145, 10, 18);
    ctx.beginPath();
    ctx.moveTo(cx - 14, 162);
    ctx.lineTo(cx + 14, 162);
    ctx.lineTo(cx, 176);
    ctx.closePath();
    ctx.fill();
  };

  drawSide(128, leftRoute, leftLine1, leftLine2);
  drawSide(384, rightRoute, rightLine1, rightLine2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3b3e46';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle asphalt grain
  for (let i = 0; i < 1600; i++) {
    const shade = 48 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 4})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // Sidewalks / shoulders
  ctx.fillStyle = '#b4b8bf';
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);

  // Double yellow center line
  ctx.fillStyle = '#eab308';
  ctx.fillRect(123, 0, 4, 256);
  ctx.fillRect(129, 0, 4, 256);

  // Dashed lane lines
  ctx.fillStyle = '#e2e8f0';
  for (let y = 10; y < 256; y += 44) {
    ctx.fillRect(72, y, 3, 22);
    ctx.fillRect(181, y, 3, 22);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function createTerrainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#536e42';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const g = 88 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.72)}, ${g}, ${Math.floor(g * 0.56)})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 40);
  return tex;
}

export function createCharacterRig(
  charId: CharacterId | 'police' | 'npc' | 'enemy',
  shirtColorHex?: number
): CharacterRig {
  const group = new THREE.Group();
  group.add(createContactShadow(0.42, 0.42));

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.88;
  group.add(torsoPivot);

  const isJason = charId === 'jason';
  const isLucia = charId === 'lucia';
  const isPolice = charId === 'police';
  const isEnemy = charId === 'enemy';

  const skinMat = new THREE.MeshStandardMaterial({
    color: isLucia ? 0xc88a68 : 0xd9a17e,
    roughness: 0.75,
  });

  const shirtColor =
    shirtColorHex ??
    (isJason
      ? 0xe9ecef
      : isLucia
        ? 0x4a5d43
        : isPolice
          ? 0x1e3a5f
          : isEnemy
            ? 0x7f1d1d
            : 0x3b82f6);

  const torsoMat = new THREE.MeshStandardMaterial({
    color: shirtColor,
    roughness: 0.78,
    metalness: 0.04,
  });

  const pantsColor = isJason
    ? 0x262930
    : isLucia
      ? 0x6b6748
      : isPolice
        ? 0x0f172a
        : 0x334155;
  const pantsMat = new THREE.MeshStandardMaterial({
    color: pantsColor,
    roughness: 0.85,
  });

  const shoeMat = new THREE.MeshStandardMaterial({
    color: isJason || isLucia ? 0xf8fafc : 0x111827,
    roughness: 0.55,
  });

  // Torso (primary silhouette)
  const torsoMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.56, 0.25),
    torsoMat
  );
  torsoMesh.position.y = 0.28;
  torsoMesh.castShadow = true;
  torsoPivot.add(torsoMesh);

  // Subtle jacket/vest detail
  if (isJason || isPolice) {
    const vestMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.46, 0.27),
      new THREE.MeshStandardMaterial({
        color: isPolice ? 0x0f172a : 0xdcdcdc,
        roughness: 0.7,
      })
    );
    vestMesh.position.y = 0.29;
    torsoPivot.add(vestMesh);
  }

  // Head group
  const head = new THREE.Group();
  head.position.y = 0.68;
  torsoPivot.add(head);

  const skull = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.26, 0.24),
    skinMat
  );
  skull.castShadow = true;
  head.add(skull);

  // Hair / Cap / Sunglasses
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x090b10,
    roughness: 0.15,
    metalness: 0.6,
  });
  const glasses = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.05), glassMat);
  glasses.position.set(0, 0.03, 0.12);
  head.add(glasses);

  if (isJason || isLucia || isPolice) {
    const capColor = isJason ? 0x5c5b4f : isLucia ? 0xf1f5f9 : 0x1e293b;
    const capMat = new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.8 });
    const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.26), capMat);
    capCrown.position.y = 0.11;
    head.add(capCrown);
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.14), capMat);
    capBrim.position.set(0, 0.07, 0.16);
    head.add(capBrim);
  } else {
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.1, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x2d1f16, roughness: 0.9 })
    );
    hair.position.y = 0.11;
    head.add(hair);
  }

  if (isLucia) {
    const ponytail = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.22, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x1f1612, roughness: 0.85 })
    );
    ponytail.position.set(0, -0.02, -0.15);
    head.add(ponytail);
  }

  // Arms
  const makeArm = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.52, 0);
    const sleeve = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.3, 0.14),
      torsoMat
    );
    sleeve.position.y = -0.13;
    pivot.add(sleeve);
    const forearm = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.24, 0.12),
      skinMat
    );
    forearm.position.y = -0.36;
    pivot.add(forearm);
    torsoPivot.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.31);
  const rightArm = makeArm(0.31);

  // Legs
  const makeLeg = (xOffset: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(xOffset, 0.86, 0);
    const thigh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.72, 0.19),
      pantsMat
    );
    thigh.position.y = -0.38;
    thigh.castShadow = true;
    pivot.add(thigh);
    const shoe = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.14, 0.26),
      shoeMat
    );
    shoe.position.set(0, -0.79, 0.03);
    pivot.add(shoe);
    group.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.12);
  const rightLeg = makeLeg(0.12);

  // SMG slung diagonally on back (like Screenshot #4!)
  const gunMat = new THREE.MeshStandardMaterial({
    color: 0x1b1f27,
    roughness: 0.35,
    metalness: 0.75,
  });
  const makeSmg = () => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.5), gunMat);
    g.add(body);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.18, 0.07), gunMat);
    mag.position.set(0, -0.13, 0.06);
    g.add(mag);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), gunMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.01, 0.32);
    g.add(barrel);
    return g;
  };

  const backGun = makeSmg();
  backGun.position.set(0.04, 0.32, -0.16);
  backGun.rotation.set(0.2, 0, -0.65);
  torsoPivot.add(backGun);

  const handGun = makeSmg();
  handGun.position.set(0, -0.44, 0.18);
  handGun.scale.setScalar(0.85);
  handGun.visible = false;
  rightArm.add(handGun);

  return {
    group,
    torsoPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    backGun,
    handGun,
  };
}

export function createVehicleRig(spec: VehicleSpec | { kind: 'police'; color: number }): VehicleRig {
  const group = new THREE.Group();
  const wheels: THREE.Object3D[] = [];

  const isPolice = spec.kind === 'police';
  const kind = isPolice ? 'car' : spec.kind;
  const paintColor = isPolice ? 0x111827 : spec.color;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: paintColor,
    roughness: 0.2,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    roughness: 0.1,
    metalness: 0.85,
  });

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.88,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.85,
  });

  const addWheel = (x: number, y: number, z: number, radius = 0.38, width = 0.24) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(x, y, z);
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, width, 16),
      tireMat
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wGroup.add(tire);
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 12),
      rimMat
    );
    rim.rotation.z = Math.PI / 2;
    wGroup.add(rim);
    group.add(wGroup);
    wheels.push(wGroup);
  };

  if (kind === 'boat') {
    group.add(createContactShadow(1.6, 3.3));
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.75, 5.4), paintMat);
    hull.position.y = 0.48;
    hull.castShadow = true;
    group.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.8, 4), paintMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 0.48, 3.5);
    group.add(bow);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(2.14, 0.16, 4.9),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.35 })
    );
    stripe.position.y = 0.42;
    group.add(stripe);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 0.9), glassMat);
    windshield.position.set(0, 1.0, 0.7);
    windshield.rotation.x = -0.35;
    group.add(windshield);
    const engine = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.65, 0.6),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 })
    );
    engine.position.set(0, 0.75, -2.75);
    group.add(engine);
    return { group, wheels, bodyMesh: hull };
  }

  if (kind === 'heli') {
    group.add(createContactShadow(1.8, 3.6));
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 3.4), paintMat);
    body.position.y = 1.3;
    body.castShadow = true;
    group.add(body);
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.9, 1.3), glassMat);
    cockpit.position.set(0, 1.35, 1.6);
    cockpit.rotation.x = 0.25;
    group.add(cockpit);
    const tailBoom = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 3.4), paintMat);
    tailBoom.position.set(0, 1.45, -3.1);
    group.add(tailBoom);
    const skidMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.3 });
    [-0.85, 0.85].forEach((sx) => {
      const skid = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 3.6), skidMat);
      skid.position.set(sx, 0.12, 0.2);
      group.add(skid);
      const strut1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), skidMat);
      strut1.position.set(sx, 0.42, 1.0);
      group.add(strut1);
      const strut2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), skidMat);
      strut2.position.set(sx, 0.42, -0.7);
      group.add(strut2);
    });
    const rotorMain = new THREE.Group();
    rotorMain.position.set(0, 2.25, 0.1);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.04, 0.22), bladeMat);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 6.2), bladeMat);
    rotorMain.add(b1, b2);
    group.add(rotorMain);

    const rotorTail = new THREE.Group();
    rotorTail.position.set(0.25, 1.55, -4.65);
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.1, 0.14), bladeMat);
    rotorTail.add(tb);
    group.add(rotorTail);

    return { group, wheels, rotorMain, rotorTail, bodyMesh: body };
  }

  if (kind === 'scooter') {
    group.add(createContactShadow(0.55, 1.15));
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 1.65), paintMat);
    body.position.y = 0.62;
    body.castShadow = true;
    group.add(body);
    const seat = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.16, 0.8),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.85 })
    );
    seat.position.set(0, 0.94, -0.15);
    group.add(seat);
    // Rear delivery/storage box (like Screenshot #13)
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.38, 0.44),
      new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.45 })
    );
    box.position.set(0, 1.1, -0.72);
    group.add(box);
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.6, 0.2), paintMat);
    stem.position.set(0, 1.02, 0.64);
    stem.rotation.x = -0.2;
    group.add(stem);
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(0.74, 0.08, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 })
    );
    bar.position.set(0, 1.28, 0.56);
    group.add(bar);
    addWheel(0, 0.28, 0.68, 0.28, 0.14);
    addWheel(0, 0.28, -0.68, 0.28, 0.14);
    return { group, wheels, bodyMesh: body };
  }

  // Car or Pickup
  const isPickup = kind === 'pickup';
  group.add(createContactShadow(1.3, 2.5));

  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(2.05, 0.72, isPickup ? 4.8 : 4.4),
    paintMat
  );
  chassis.position.y = isPickup ? 0.74 : 0.66;
  chassis.castShadow = true;
  group.add(chassis);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(1.76, 0.58, isPickup ? 1.85 : 2.15),
    glassMat
  );
  cabin.position.set(0, isPickup ? 1.32 : 1.22, isPickup ? 0.45 : -0.1);
  cabin.castShadow = true;
  group.add(cabin);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(1.7, 0.1, isPickup ? 1.7 : 1.8),
    paintMat
  );
  roof.position.set(0, isPickup ? 1.62 : 1.52, isPickup ? 0.45 : -0.15);
  group.add(roof);

  if (isPolice) {
    // White police doors
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(2.09, 0.56, 1.75),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
    );
    door.position.set(0, 0.68, -0.05);
    group.add(door);
  }

  // Headlights & Taillights
  const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff2a4b });
  const frontZ = isPickup ? 2.41 : 2.21;
  const backZ = isPickup ? -2.41 : -2.21;

  [-0.72, 0.72].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.05), headLightMat);
    hl.position.set(lx, 0.7, frontZ);
    group.add(hl);
  });
  // Full-width Penumbra-style tail light bar
  const tl = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.05), tailLightMat);
  tl.position.set(0, 0.78, backZ);
  group.add(tl);

  // Leonida license plate
  const plate = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.2, 0.04),
    new THREE.MeshBasicMaterial({ color: 0xfacc15 })
  );
  plate.position.set(0, 0.52, backZ - 0.01);
  group.add(plate);

  // Wheels
  const wz = isPickup ? 1.55 : 1.38;
  const wy = isPickup ? 0.42 : 0.38;
  addWheel(-0.98, wy, wz, wy, 0.26);
  addWheel(0.98, wy, wz, wy, 0.26);
  addWheel(-0.98, wy, -wz, wy, 0.26);
  addWheel(0.98, wy, -wz, wy, 0.26);

  let lightbarRed: THREE.Mesh | undefined;
  let lightbarBlue: THREE.Mesh | undefined;
  if (isPolice) {
    lightbarRed = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.12, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xff1e38 })
    );
    lightbarRed.position.set(-0.3, 1.63, -0.1);
    lightbarBlue = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.12, 0.22),
      new THREE.MeshBasicMaterial({ color: 0x2563eb })
    );
    lightbarBlue.position.set(0.3, 1.63, -0.1);
    group.add(lightbarRed, lightbarBlue);
  }

  return { group, wheels, bodyMesh: chassis, lightbarRed, lightbarBlue };
}

export function createPoliceDroneRig(): { group: THREE.Group; rotors: THREE.Object3D[] } {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.22, 0.75),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.8 })
  );
  group.add(body);

  const eye = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 10, 10),
    new THREE.MeshBasicMaterial({ color: 0xff2442 })
  );
  eye.position.set(0, -0.06, 0.34);
  group.add(eye);

  const rotors: THREE.Object3D[] = [];
  const armMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 });
  const bladeMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });

  [
    [-0.48, 0.48],
    [0.48, 0.48],
    [-0.48, -0.48],
    [0.48, -0.48],
  ].forEach(([ax, az]) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.4), armMat);
    arm.position.set(ax * 0.65, 0.04, az * 0.65);
    arm.lookAt(ax, 0.04, az);
    group.add(arm);

    const r = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.08), bladeMat);
    r.position.set(ax, 0.12, az);
    group.add(r);
    rotors.push(r);
  });

  return { group, rotors };
}
