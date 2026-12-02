import * as THREE from 'three';
import {
  createHighwaySignTexture,
  createRoadTexture,
  createTerrainTexture,
} from './models';
import {
  GAS_STATIONS,
  WORLD_HALF_SIZE,
  createInitialBuildings,
  getGroundHeightAt,
  getRegionAt,
  isWaterAt,
} from './worldData';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
  isCover?: boolean;
}

export interface BuiltWorld {
  colliders: ColliderBox[];
  hideSpots: Array<{ x: number; z: number }>;
  iguanas: THREE.Group[];
  waterMesh: THREE.Mesh;
  roadMaterials: THREE.MeshStandardMaterial[];
  neonLights: THREE.PointLight[];
  neonTrimMats: THREE.MeshBasicMaterial[];
  rainPoints: THREE.Points;
}

export function buildLeonidaWorld(scene: THREE.Scene, isSoftwareGl: boolean): BuiltWorld {
  const colliders: ColliderBox[] = [];
  const hideSpots: Array<{ x: number; z: number }> = [];
  const iguanas: THREE.Group[] = [];
  const roadMaterials: THREE.MeshStandardMaterial[] = [];
  const neonLights: THREE.PointLight[] = [];
  const neonTrimMats: THREE.MeshBasicMaterial[] = [];

  // 1. Continuous Terrain with Biome Vertex Colors
  const size = WORLD_HALF_SIZE * 2;
  const segs = 110;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const c = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = isWaterAt(x, z) ? -1.4 : getGroundHeightAt(x, z);
    pos.setY(i, h);

    const region = getRegionAt(x, z);
    if (isWaterAt(x, z)) {
      c.setHex(0x1f5f6b);
    } else if (region === 'vice_city') {
      c.setHex(x > 94 ? 0xd9cfa8 : 0x5d7c49);
    } else if (region === 'leonida_keys') {
      c.setHex(0xdfd3ac);
    } else if (region === 'grassrivers') {
      c.setHex(0x3f5e36);
    } else if (region === 'port_gellhorn') {
      c.setHex(0x6d7278);
    } else if (region === 'ambrosia') {
      c.setHex(0x7c744c);
    } else {
      c.setHex(h > 9 ? 0x6b7280 : 0x3b6340);
    }
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainTex = createTerrainTexture();
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    map: terrainTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. Real-time Simulated Turquoise Ocean & Bay Water Plane
  const waterGeo = new THREE.PlaneGeometry(size + 120, size + 120, 32, 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x16808f,
    roughness: 0.14,
    metalness: 0.45,
    transparent: true,
    opacity: 0.9,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = 0.02;
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // 3. Road Network & Bridges (supports wet-asphalt specular reflections!)
  const roadTex = createRoadTexture();
  const addRoadSegment = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    width = 12,
    elevation = 0.44
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const tex = roadTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, Math.max(1, Math.round(len / 18)));
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.85,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    roadMaterials.push(mat);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, len), mat);
    mesh.position.set((x1 + x2) / 2, elevation, (z1 + z2) / 2);
    mesh.rotation.y = angle;
    mesh.receiveShadow = true;
    scene.add(mesh);
  };

  addRoadSegment(0, -210, 0, 138, 13, 0.44);
  addRoadSegment(0, 135, 0, 224, 12, 1.82);
  addRoadSegment(-190, 10, 145, 10, 12, 0.44);
  addRoadSegment(58, 10, 98, 10, 13, 1.62);
  addRoadSegment(58, 80, 98, 80, 13, 1.62);
  addRoadSegment(106, -45, 106, 110, 11, 0.44);
  addRoadSegment(-45, 80, 110, 80, 11, 0.44);
  addRoadSegment(-140, -90, -140, 120, 12, 0.44);
  addRoadSegment(-160, 115, 0, 115, 12, 0.44);
  addRoadSegment(-110, -175, 55, -175, 11, 0.44);
  addRoadSegment(0, -110, 120, -110, 10, 0.44);

  // Highway Gantry Signs
  const addHighwayGantry = (x: number, z: number, rotY = 0) => {
    const gantry = new THREE.Group();
    gantry.position.set(x, 0.4, z);
    gantry.rotation.y = rotY;
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      metalness: 0.7,
      roughness: 0.35,
    });
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 7.5, 8), steelMat);
    postL.position.set(-7.5, 3.75, 0);
    const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 7.5, 8), steelMat);
    postR.position.set(7.5, 3.75, 0);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(16, 0.45, 0.45), steelMat);
    beam.position.set(0, 7.2, 0);
    const signTex = createHighwaySignTexture(
      '82',
      'Grassrivers',
      'Capri',
      '1',
      'Hamlet',
      'Leonida Keys'
    );
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 3.1, 0.25),
      new THREE.MeshBasicMaterial({ map: signTex })
    );
    signBoard.position.set(0, 6.9, 0.2);
    gantry.add(postL, postR, beam, signBoard);
    scene.add(gantry);
  };
  addHighwayGantry(0, 56, 0);
  addHighwayGantry(-55, 10, Math.PI / 2);

  // 4. Buildings (Enterable = Dark Blue Doorway Accent; Decorative = Light Blue)
  const buildings = createInitialBuildings();
  const doorGlowMat = new THREE.MeshBasicMaterial({ color: 0x1d4ed8 });

  buildings.forEach((b) => {
    const gy = getGroundHeightAt(b.x, b.z);
    const bGroup = new THREE.Group();
    bGroup.position.set(b.x, gy, b.z);

    const wallColor =
      b.buildingType === 'airport'
        ? 0xdbeafe
        : b.buildingType === 'club'
          ? 0x2e1065
          : b.buildingType === 'safehouse'
            ? 0xcbd9e6
            : b.enterable
              ? 0xe2e8f0
              : 0xbfdbfe;

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(b.w, b.h, b.d),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.65, metalness: 0.12 })
    );
    body.position.y = b.h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    bGroup.add(body);

    const trimHex = b.buildingType === 'club' ? 0xff2a85 : b.enterable ? 0x1d4ed8 : 0x93c5fd;
    const trimMat = new THREE.MeshBasicMaterial({ color: trimHex });
    neonTrimMats.push(trimMat);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.5, 0.45, b.d + 0.5), trimMat);
    trim.position.y = b.h + 0.2;
    bGroup.add(trim);

    // Glass reflective window bands
    const winMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.12,
      metalness: 0.9,
    });
    const floors = Math.max(1, Math.min(6, Math.floor(b.h / 4)));
    for (let f = 1; f <= floors; f++) {
      const wy = f * (b.h / (floors + 1));
      const band = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.08, 0.9, b.d - 1.2), winMat);
      band.position.y = wy;
      bGroup.add(band);
      const band2 = new THREE.Mesh(new THREE.BoxGeometry(b.w - 1.2, 0.9, b.d + 0.08), winMat);
      band2.position.y = wy;
      bGroup.add(band2);
    }

    // Open doorway portal on Enterable buildings
    if (b.enterable) {
      const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.35), doorGlowMat);
      door.position.set(0, 1.4, -b.d / 2 - 0.1);
      bGroup.add(door);
    }

    scene.add(bGroup);
    colliders.push({
      minX: b.x - b.w / 2,
      maxX: b.x + b.w / 2,
      minZ: b.z - b.d / 2,
      maxZ: b.z + b.d / 2,
      height: b.h,
      isCover: true,
    });
  });

  // Airport Runway & Parked Jet Silhouette near Vice City International Airport
  const runway = new THREE.Mesh(
    new THREE.BoxGeometry(18, 0.12, 95),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 })
  );
  runway.position.set(-88, 0.46, 92);
  scene.add(runway);

  const airliner = new THREE.Group();
  airliner.position.set(-88, 2.2, 70);
  const jetMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.35 });
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 18, 12), jetMat);
  fuselage.rotation.x = Math.PI / 2;
  const wings = new THREE.Mesh(new THREE.BoxGeometry(17, 0.22, 3.6), jetMat);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 4, 3), new THREE.MeshStandardMaterial({ color: 0x1d4ed8 }));
  tail.position.set(0, 2.2, -7.5);
  airliner.add(fuselage, wings, tail);
  scene.add(airliner);

  // RON Gas Stations (Refuel points!)
  GAS_STATIONS.forEach((gs) => {
    const gy = getGroundHeightAt(gs.x, gs.z);
    const gGroup = new THREE.Group();
    gGroup.position.set(gs.x, gy, gs.z);
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(9, 0.4, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 })
    );
    canopy.position.y = 4.2;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.2, 0.4), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
    p1.position.set(-3.5, 2.1, 0);
    const p2 = p1.clone();
    p2.position.set(3.5, 2.1, 0);
    const pump = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 1.8, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 })
    );
    pump.position.set(0, 0.9, 0);
    gGroup.add(canopy, p1, p2, pump);
    scene.add(gGroup);
  });

  // Dynamic Vice Beach Night Neon PointLights (kept within GPU/software budget <= 4!)
  if (!isSoftwareGl) {
    const neonCoords: Array<[number, number, number]> = [
      [112, 18, 0xff2a85],
      [110, -24, 0x2dd4bf],
      [22, 30, 0xf472b6],
      [-18, -12, 0x38bdf8],
    ];
    neonCoords.forEach(([nx, nz, col]) => {
      const pl = new THREE.PointLight(col, 0, 38, 1.6);
      pl.position.set(nx, 6, nz);
      scene.add(pl);
      neonLights.push(pl);
    });
  }

  // Port Gellhorn Shipping Containers
  const containerColors = [0xdc2626, 0x2563eb, 0xd97706, 0x059669];
  for (let i = 0; i < 6; i++) {
    const cx = -175 + (i % 3) * 11;
    const cz = -15 + Math.floor(i / 3) * 14;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(8, 3.4, 3.6),
      new THREE.MeshStandardMaterial({ color: containerColors[i % containerColors.length], roughness: 0.7 })
    );
    box.position.set(cx, getGroundHeightAt(cx, cz) + 1.7, cz);
    scene.add(box);
    colliders.push({ minX: cx - 4, maxX: cx + 4, minZ: cz - 1.8, maxZ: cz + 1.8, height: 3.4, isCover: true });
  }

  // Leonida Keys Lighthouse & Mount Kalaga Lookout
  const lhX = 48;
  const lhZ = 232;
  const lhBase = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.8, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 })
  );
  lhBase.position.set(lhX, getGroundHeightAt(lhX, lhZ) + 8, lhZ);
  scene.add(lhBase);
  const lhTop = new THREE.Mesh(
    new THREE.CylinderGeometry(1.6, 1.6, 2.2, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lhTop.position.set(lhX, getGroundHeightAt(lhX, lhZ) + 17, lhZ);
  scene.add(lhTop);

  const mkX = 175;
  const mkZ = -165;
  const mkY = getGroundHeightAt(mkX, mkZ);
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(5, 9, 5),
    new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 })
  );
  tower.position.set(mkX, mkY + 4.5, mkZ);
  scene.add(tower);

  // 5. Instanced Palm Trees & Pines
  const palmPositions: Array<[number, number]> = [];
  for (let i = 0; i < 65; i++) {
    const angle = i * 0.72;
    const px =
      i < 24
        ? 98 + (i % 2) * 14
        : i < 46
          ? -12 + Math.cos(angle) * 58
          : 15 + Math.sin(angle) * 42;
    const pz =
      i < 24
        ? -40 + i * 6.5
        : i < 46
          ? -60 + i * 5.2
          : 155 + (i % 12) * 7;
    if (!isWaterAt(px, pz) && Math.abs(px) > 8) palmPositions.push([px, pz]);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 7.5, 7);
  trunkGeo.translate(0, 3.75, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5c40, roughness: 0.9 });
  const palmTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, palmPositions.length);

  const crownGeo = new THREE.ConeGeometry(2.7, 1.8, 7);
  crownGeo.translate(0, 7.8, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, roughness: 0.78 });
  const palmCrowns = new THREE.InstancedMesh(crownGeo, crownMat, palmPositions.length);

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  palmPositions.forEach(([px, pz], idx) => {
    const s = 0.85 + ((idx * 37) % 30) / 100;
    dummy.position.set(px, getGroundHeightAt(px, pz), pz);
    dummy.rotation.set(0, idx * 1.1, ((idx % 5) - 2) * 0.04);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(idx, dummy.matrix);
    palmCrowns.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.32 + (idx % 5) * 0.015, 0.55, 0.36 + (idx % 3) * 0.04);
    palmCrowns.setColorAt(idx, tint);
  });
  palmTrunks.computeBoundingSphere();
  palmCrowns.computeBoundingSphere();
  scene.add(palmTrunks, palmCrowns);

  const pinePositions: Array<[number, number]> = [];
  for (let i = 0; i < 45; i++) {
    const px = 110 + ((i * 29) % 130);
    const pz = -230 + ((i * 41) % 150);
    if (!isWaterAt(px, pz)) pinePositions.push([px, pz]);
  }
  const pineGeo = new THREE.ConeGeometry(2.4, 8.5, 7);
  pineGeo.translate(0, 4.25, 0);
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e4d2b, roughness: 0.85 });
  const pineMesh = new THREE.InstancedMesh(pineGeo, pineMat, pinePositions.length);
  pinePositions.forEach(([px, pz], idx) => {
    const s = 0.85 + (idx % 4) * 0.14;
    dummy.position.set(px, getGroundHeightAt(px, pz), pz);
    dummy.rotation.set(0, idx, 0);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    pineMesh.setMatrixAt(idx, dummy.matrix);
  });
  pineMesh.computeBoundingSphere();
  scene.add(pineMesh);

  // Multi-part Bushes for Stealth Hiding
  const bushGeo = new THREE.SphereGeometry(0.95, 10, 8);
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x2d6a36, roughness: 0.9 });
  [
    [-120, 118],
    [-132, 115],
    [-112, 130],
    [-28, -162],
    [-44, -158],
    [-165, -52],
    [-142, -26],
    [34, 42],
    [-10, -4],
  ].forEach(([bx, bz]) => {
    const gy = getGroundHeightAt(bx, bz);
    const bushGroup = new THREE.Group();
    bushGroup.position.set(bx, gy, bz);
    const main = new THREE.Mesh(bushGeo, bushMat);
    main.position.set(0, 0.72, 0);
    main.scale.set(1.2, 0.85, 1.2);
    const left = new THREE.Mesh(bushGeo, bushMat);
    left.position.set(-0.75, 0.52, 0.3);
    left.scale.set(0.8, 0.65, 0.8);
    const right = new THREE.Mesh(bushGeo, bushMat);
    right.position.set(0.75, 0.5, -0.25);
    right.scale.set(0.75, 0.6, 0.75);
    bushGroup.add(main, left, right);
    scene.add(bushGroup);
    hideSpots.push({ x: bx, z: bz });
  });

  // Iguanas
  const iguanaMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.6 });
  [
    [72, 42],
    [76, 48],
    [40, 212],
  ].forEach(([ix, iz]) => {
    const ig = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.72), iguanaMat);
    body.position.y = 0.12;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.7, 6), iguanaMat);
    tail.rotation.x = -Math.PI / 2;
    tail.position.set(0, 0.1, -0.65);
    ig.add(body, tail);
    ig.position.set(ix, getGroundHeightAt(ix, iz), iz);
    scene.add(ig);
    iguanas.push(ig);
  });

  // Volumetric 3D Rain Particles (hidden unless neon_rain active)
  const rainCount = 450;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 90;
    rainPos[i * 3 + 1] = Math.random() * 32;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: 0xa5f3fc, size: 0.25, transparent: true, opacity: 0.65 })
  );
  rainPoints.visible = false;
  scene.add(rainPoints);

  return {
    colliders,
    hideSpots,
    iguanas,
    waterMesh,
    roadMaterials,
    neonLights,
    neonTrimMats,
    rainPoints,
  };
}
