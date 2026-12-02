import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soundEngine } from './audio';
import {
  type CharacterRig,
  type VehicleRig,
  createCharacterRig,
  createPoliceDroneRig,
  createVehicleRig,
} from './models';
import {
  calculateHeistPayout,
  calculateVisibilityRadius,
  canStealthTakedown,
  clampDt,
  computeDamageWithCover,
  computeWantedTactics,
  createSocialPost,
  evaluatePoliceRecognition,
  formatGameClock,
  hasWitnessSeenCrime,
  normalizeBearingDeg,
  stepVehicleMotion,
} from './rules';
import type {
  BuildingInfo,
  CharacterId,
  CharacterStats,
  GamePhase,
  HeistPlan,
  HudSnapshot,
  MissionDef,
  PhoneCall,
  PoliceMemory,
  PropertyDef,
  SocialPost,
  Stance,
  VehicleSpec,
  WeaponId,
  WeaponSpec,
  WeatherMode,
  WitnessAlert,
  WorldLocation,
} from './types';
import { type BuiltWorld, buildLeonidaWorld } from './worldBuilder';
import {
  FRIDGE_ITEMS,
  GAS_STATIONS,
  INITIAL_PROPERTIES,
  INITIAL_SOCIAL_FEED,
  MISSIONS,
  OUTFITS,
  REGION_META,
  WORLD_HALF_SIZE,
  WORLD_LOCATIONS,
  createInitialBuildings,
  createInitialVehicles,
  getGroundHeightAt,
  getRegionAt,
  isWaterAt,
} from './worldData';

interface ActorState {
  id: string;
  kind: 'npc' | 'enemy' | 'police';
  role: 'worker' | 'clubber' | 'tourist' | 'criminal' | 'guard' | 'police';
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alerted: boolean;
  knockedOut: boolean;
  hidden: boolean;
  patrolOriginX: number;
  patrolOriginZ: number;
  wanderTimer: number;
  attackCooldown: number;
  rig: CharacterRig;
}

interface DroneState {
  x: number;
  y: number;
  z: number;
  angle: number;
  hp: number;
  rig: { group: THREE.Group; rotors: THREE.Object3D[] };
}

interface PoliceHeliState {
  x: number;
  y: number;
  z: number;
  angle: number;
  hp: number;
  rig: VehicleRig;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onOpenFridge: () => void;
  onOpenTuning: (vehicle: VehicleSpec) => void;
  onOpenGym: () => void;
  onOpenFishing: () => void;
  onOpenHeistPlan: () => void;
  onOpenShop: () => void;
  onOpenClub: () => void;
  onOpenBuildingInterior: (bld: BuildingInfo) => void;
  onOpenTrunk: (vehicle: VehicleSpec) => void;
}

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();

export class LeonidaEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private isSoftwareGl = false;
  private world!: BuiltWorld;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private lastHudPush = 0;

  // Game State
  private phase: GamePhase = 'title';
  private activeChar: CharacterId = 'jason';
  private jason!: CharacterStats;
  private lucia!: CharacterStats;
  private charPos: Record<CharacterId, { x: number; y: number; z: number; yaw: number }> = {
    jason: { x: 16, y: 0.4, z: 24, yaw: Math.PI },
    lucia: { x: 18.5, y: 0.4, z: 25, yaw: Math.PI },
  };
  private charRigs!: Record<CharacterId, CharacterRig>;

  private stance: Stance = 'standing';
  private inCover = false;
  private wantedStars = 0;
  private wantedDecayTimer = 0;
  private policeMemory!: PoliceMemory;
  private witnessAlert: WitnessAlert | null = null;
  private pendingCrimeStars = 0;

  private weather: WeatherMode = 'sunny';
  private gameHour = 15.65;
  private cameraYaw = Math.PI;
  private cameraPitch = 0.28;
  private cameraTrauma = 0;
  private hitstopTimer = 0;
  private specialActive = false;
  private specialTimer = 0;
  private titleTourAngle = 0;

  private weapons!: WeaponSpec[];
  private activeWeaponIdx = 2;
  private fireCooldown = 0;
  private weaponDrawnTimer = 0;

  private vehicles: VehicleSpec[] = [];
  private vehicleRigs = new Map<string, VehicleRig>();
  private currentVehicleId: string | null = null;
  private buildings: BuildingInfo[] = [];
  private insideBuilding: BuildingInfo | null = null;

  private actors: ActorState[] = [];
  private policeCruisers: Array<{ x: number; z: number; yaw: number; speed: number; rig: VehicleRig }> = [];
  private drones: DroneState[] = [];
  private policeHelis: PoliceHeliState[] = [];

  private particlePool: Particle[] = [];
  private particleMesh!: THREE.InstancedMesh;
  private particleCursor = 0;

  private activeMission: MissionDef | null = MISSIONS[0];
  private completedMissionIds: string[] = [];
  private missionStepProgress = 0;
  private waypoint: { x: number; z: number; label: string } | null = null;
  private heistPlan: HeistPlan = {
    mask: 'tactical',
    approach: 'stealth',
    escape: 'car',
  };
  private properties: PropertyDef[] = [];
  private socialFeed: SocialPost[] = [];
  private activeCall: PhoneCall | null = null;
  private callTimer = 0;
  private toastTitle: string | null = null;
  private toastText: string | null = null;
  private toastTimer = 0;
  private fishCaught = 0;
  private gymReps = 0;
  private enemiesEliminated = 0;
  private stealthedCount = 0;
  private bodiesHidden = 0;
  private gameoverReason: 'busted' | 'wasted' | 'heist_complete' | null = null;
  private propertyIncomeTimer = 0;
  private npcCrimeTimer = 14;
  private gpsTrackerTimer = 0;

  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private isDraggingCamera = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mouseFiring = false;
  private walkDistance = 0;
  private beaconMesh!: THREE.Mesh;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.initRendererAndScene();
    this.resetWorldState('title');
    this.bindInputs();
    this.pushHud(true);
    this.startLoop();
  }

  private initRendererAndScene() {
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    this.renderer.setSize(
      this.container.clientWidth || window.innerWidth,
      this.container.clientHeight || window.innerHeight
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.container.innerHTML = '';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x93c5fd);
    this.scene.fog = new THREE.FogExp2(0xa5d8ff, 0.0028);

    const aspect =
      (this.container.clientWidth || window.innerWidth) /
      (this.container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.2, 650);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xa5d8ff, 0x5c4b3b, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1d6, 1.85);
    this.sunLight.position.set(60, 110, 40);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 85;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.world = buildLeonidaWorld(this.scene, this.isSoftwareGl);

    const beaconGeo = new THREE.CylinderGeometry(1.2, 1.2, 26, 16, 1, true);
    const beaconMat = new THREE.MeshBasicMaterial({
      color: 0xff4d8d,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    this.scene.add(this.beaconMesh);

    const maxP = 120;
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, maxP);
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < maxP; i++) {
      this.particlePool.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        color: 0xffffff,
      });
      _mat4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _mat4);
    }

    this.charRigs = {
      jason: createCharacterRig('jason'),
      lucia: createCharacterRig('lucia'),
    };
    this.scene.add(this.charRigs.jason.group, this.charRigs.lucia.group);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  public resetWorldState(targetPhase: GamePhase) {
    this.phase = targetPhase;
    document.body.dataset.state = targetPhase;
    this.activeChar = 'jason';
    this.stance = 'standing';
    this.inCover = false;
    this.wantedStars = 0;
    this.wantedDecayTimer = 0;
    this.witnessAlert = null;
    this.pendingCrimeStars = 0;
    this.policeMemory = {
      faceKnown: false,
      outfitKnown: false,
      knownOutfitId: 'cartel',
      knownVehicleId: null,
      knownVehiclePlate: null,
      knownWeaponId: null,
    };
    this.weather = 'sunny';
    this.gameHour = 15.65;
    this.specialActive = false;
    this.specialTimer = 0;
    this.gameoverReason = null;
    this.currentVehicleId = null;
    this.insideBuilding = null;

    this.jason = {
      id: 'jason',
      name: 'Jason Duval',
      role: 'Sobiq harbiy · Haydovchi va Razvedkachi',
      specialName: 'Razvedka Impulsi',
      specialDesc: 'Atrofdagi nishonlar, kameralar va qalqonni faollashtiradi',
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      special: 100,
      maxSpecial: 100,
      armor: 25,
      cash: 33161,
      bank: 0,
      strengthLevel: 1,
      outfitId: 'cartel',
      hairstyle: 'Qisqa harbiy',
      hasTattoo: false,
      wearingMask: false,
    };

    this.lucia = {
      id: 'lucia',
      name: 'Lucia Caminos',
      role: 'Taktik mutaxassis · O‘g‘irlik ustasi',
      specialName: 'Taktik Sekinlashtirish',
      specialDesc: 'Vaqtni sekinlashtiradi va zarba kuchini 2x oshiradi',
      hp: 100,
      maxHp: 100,
      stamina: 100,
      maxStamina: 100,
      special: 100,
      maxSpecial: 100,
      armor: 25,
      cash: 33161,
      bank: 0,
      strengthLevel: 1,
      outfitId: 'cartel',
      hairstyle: 'Uzun bog‘langan',
      hasTattoo: false,
      wearingMask: false,
    };

    this.charPos = {
      jason: { x: 16, y: 0.4, z: 24, yaw: Math.PI },
      lucia: { x: 18.5, y: 0.4, z: 25.5, yaw: Math.PI },
    };
    this.cameraYaw = Math.PI;
    this.charRigs.jason.group.visible = true;
    this.charRigs.lucia.group.visible = true;

    this.weapons = [
      {
        id: 'fists',
        name: 'Musht / Yashirin zarba',
        role: 'Yaqin jang',
        damage: 25,
        fireRate: 0.45,
        range: 2.5,
        spread: 0,
        magSize: 0,
        ammo: 999,
        unlocked: true,
      },
      {
        id: 'pistol',
        name: 'Leonida 9mm Pistolet',
        role: 'Aniq otishma',
        damage: 34,
        fireRate: 0.3,
        range: 42,
        spread: 0.02,
        magSize: 15,
        ammo: 75,
        unlocked: true,
      },
      {
        id: 'smg',
        name: 'Taktik SMG',
        role: 'Tez o‘t ochish',
        damage: 20,
        fireRate: 0.11,
        range: 36,
        spread: 0.06,
        magSize: 32,
        ammo: 160,
        unlocked: true,
      },
      {
        id: 'shotgun',
        name: 'Pump Shotgun',
        role: 'Yaqin masofa',
        damage: 78,
        fireRate: 0.72,
        range: 18,
        spread: 0.14,
        magSize: 8,
        ammo: 24,
        unlocked: false,
      },
      {
        id: 'rifle',
        name: 'Carbine Miltiq',
        role: 'Uzoq masofa',
        damage: 40,
        fireRate: 0.14,
        range: 58,
        spread: 0.03,
        magSize: 30,
        ammo: 90,
        unlocked: false,
      },
    ];
    this.activeWeaponIdx = 2;

    this.vehicleRigs.forEach((v) => this.scene.remove(v.group));
    this.vehicleRigs.clear();
    this.vehicles = createInitialVehicles();
    for (const v of this.vehicles) {
      const rig = createVehicleRig(v);
      rig.group.position.set(v.x, v.y, v.z);
      rig.group.rotation.y = v.yaw;
      this.scene.add(rig.group);
      this.vehicleRigs.set(v.id, rig);
    }

    this.buildings = createInitialBuildings();
    this.actors.forEach((a) => this.scene.remove(a.rig.group));
    this.actors = [];
    this.spawnWorldActors();

    this.policeCruisers.forEach((p) => this.scene.remove(p.rig.group));
    this.policeCruisers = [];
    this.drones.forEach((d) => this.scene.remove(d.rig.group));
    this.drones = [];
    this.policeHelis.forEach((h) => this.scene.remove(h.rig.group));
    this.policeHelis = [];

    this.properties = INITIAL_PROPERTIES.map((p) => ({ ...p }));
    this.socialFeed = INITIAL_SOCIAL_FEED.map((s) => ({ ...s }));
    this.activeMission = MISSIONS[0];
    this.completedMissionIds = [];
    this.missionStepProgress = 0;
    this.waypoint = {
      x: MISSIONS[0].targetX,
      z: MISSIONS[0].targetZ,
      label: MISSIONS[0].title,
    };

    if (targetPhase === 'playing') {
      this.triggerPhoneCall({
        caller: 'Brian Heder',
        role: 'Port Gellhorn hamkori',
        avatarColor: '#f59e0b',
        initials: 'BH',
        subtitle:
          "Key Lento uying yonida mashina bor. Guvohlarsiz harakat qil — politsiya kiyiming va mashinangni eslab qoladi!",
        durationSec: 6,
      });
      this.showToast(
        'BuckMe Bank',
        "Sizda yetarli amaliyotlar bor: GOLD hisob raqamingiz tasdiqlandi. Yangi limit — $500,000."
      );
    } else {
      this.activeCall = null;
      this.toastText = null;
    }

    this.pushHud(true);
  }

  private spawnWorldActors() {
    const npcConfigs: Array<{
      role: ActorState['role'];
      x: number;
      z: number;
      color: number;
    }> = [
      { role: 'tourist', x: 96, z: 24, color: 0xf472b6 },
      { role: 'clubber', x: 108, z: 12, color: 0xc084fc },
      { role: 'worker', x: -12, z: 22, color: 0x38bdf8 },
      { role: 'worker', x: -24, z: 4, color: 0x94a3b8 },
      { role: 'tourist', x: 102, z: -18, color: 0xfbbf24 },
      { role: 'criminal', x: -18, z: 42, color: 0x475569 },
      { role: 'worker', x: 10, z: 175, color: 0x2dd4bf },
      { role: 'guard', x: -124, z: 120, color: 0x7f1d1d },
      { role: 'guard', x: -131, z: 126, color: 0x7f1d1d },
      { role: 'guard', x: -18, z: -6, color: 0x991b1b },
      { role: 'guard', x: -25, z: -14, color: 0x991b1b },
      { role: 'guard', x: -34, z: -165, color: 0x991b1b },
      { role: 'guard', x: -172, z: -70, color: 0x7f1d1d },
    ];

    npcConfigs.forEach((cfg, idx) => {
      const isGuard = cfg.role === 'guard';
      const rig = createCharacterRig(isGuard ? 'enemy' : 'npc', cfg.color);
      const y = getGroundHeightAt(cfg.x, cfg.z);
      rig.group.position.set(cfg.x, y, cfg.z);
      this.scene.add(rig.group);
      this.actors.push({
        id: `actor_${idx}`,
        kind: isGuard ? 'enemy' : 'npc',
        role: cfg.role,
        x: cfg.x,
        y,
        z: cfg.z,
        yaw: (idx * 1.4) % (Math.PI * 2),
        hp: isGuard ? 70 : 45,
        maxHp: isGuard ? 70 : 45,
        alerted: false,
        knockedOut: false,
        hidden: false,
        patrolOriginX: cfg.x,
        patrolOriginZ: cfg.z,
        wanderTimer: 2 + (idx % 3),
        attackCooldown: 0.8,
        rig,
      });
    });
  }

  public startGame() {
    if (this.phase === 'title') {
      this.resetWorldState('playing');
    } else {
      this.phase = 'playing';
      document.body.dataset.state = 'playing';
    }
    this.keys.clear();
    this.mouseFiring = false;
    this.pushHud(true);
  }

  public setPhase(next: GamePhase) {
    this.phase = next;
    document.body.dataset.state = next;
    this.keys.clear();
    this.mouseFiring = false;
    this.pushHud(true);
  }

  public cycleWeather() {
    const order: WeatherMode[] = ['sunny', 'sunset', 'neon_rain'];
    const next = order[(order.indexOf(this.weather) + 1) % order.length];
    this.weather = next;
    if (next === 'sunny') this.gameHour = 14.5;
    else if (next === 'sunset') this.gameHour = 18.4;
    else this.gameHour = 21.8;

    const labels: Record<WeatherMode, string> = {
      sunny: 'Quyoshli Florida kuni',
      sunset: 'Oltin quyosh botishi',
      neon_rain: 'Yomg‘irli Vice Beach Neon tuni (RT Reflections)',
    };
    this.showToast('Ob-havo & RAGE 9', labels[next]);
    this.pushHud(true);
  }

  public toggleMask() {
    const s = this.getActiveStats();
    s.wearingMask = !s.wearingMask;
    this.showToast(
      s.wearingMask ? 'Niqob taqildi [N]' : 'Niqob yechildi [N]',
      s.wearingMask
        ? 'Yuzingiz guvohlardan va politsiyadan yashirildi.'
        : 'Diqqat: guvohlar yuzingizni ko‘rishi mumkin!'
    );
    this.pushHud(true);
  }

  public changeOutfit(outfitId: string) {
    const opt = OUTFITS.find((o) => o.id === outfitId);
    if (!opt) return;
    const s = this.getActiveStats();
    s.outfitId = opt.id;
    // Changing outfit clears outfit & face recognition if wanted low!
    this.policeMemory.outfitKnown = false;
    this.policeMemory.faceKnown = false;
    this.wantedStars = Math.max(0, this.wantedStars - 1);
    soundEngine.playCharacterSwitch();
    this.showToast('Kiyim almashtirildi', `${opt.name} kiyildi — politsiya xotirasi yangilandi!`);
    this.pushHud(true);
  }

  public sleepAndSave() {
    const s = this.getActiveStats();
    this.gameHour = (this.gameHour + 8) % 24;
    s.hp = s.maxHp;
    s.stamina = s.maxStamina;
    s.special = s.maxSpecial;
    this.wantedStars = 0;
    this.policeMemory.faceKnown = false;
    this.policeMemory.outfitKnown = false;
    soundEngine.playCashChime();
    this.showToast('Uxlab saqlandi (+8 soat)', 'Salomatlik to‘liq tiklandi va o‘yin saqlandi.');
    this.pushHud(true);
  }

  public watchTv() {
    this.socialFeed.unshift(
      createSocialPost(
        'Weazel News Leonida',
        '@weazel_vc',
        'Key Lento TV',
        formatGameClock(this.gameHour),
        'Jonli efir: Vice City aeroportida xavfsizlik kuchaytirildi, Port Gellhornda kontrabanda reydlari davom etmoqda.',
        'TV Yangilik'
      )
    );
    this.showToast('Televizor', 'Leonida yangiliklari tomosha qilindi.');
    this.pushHud(true);
  }

  public talkToPartner() {
    const partnerName = this.activeChar === 'jason' ? 'Lucia Caminos' : 'Jason Duval';
    this.getActiveStats().special = this.getActiveStats().maxSpecial;
    this.triggerPhoneCall({
      caller: partnerName,
      role: 'Sherik va Sevgili',
      avatarColor: this.activeChar === 'jason' ? '#ff4d8d' : '#2dd4bf',
      initials: this.activeChar === 'jason' ? 'LC' : 'JD',
      subtitle:
        'Biz birgamiz. Keyingi heistdan oldin orqa eshikni razvedka qilib, niqoblarni tayyorlaymiz.',
      durationSec: 5,
    });
    this.pushHud(true);
  }

  public lootBuildingSafe(buildingId: string) {
    const b = this.buildings.find((item) => item.id === buildingId);
    if (!b || !b.hasSafe || b.safeLooted) return;
    b.safeLooted = true;
    const loot = b.safeAmount ?? 3500;
    this.getActiveStats().cash += loot;
    soundEngine.playCashChime();
    this.showToast(`${b.name} Seyfi`, `+$${loot.toLocaleString()} olindi!`);
    if (b.hasOwnerNpc) {
      this.reportCrime(2, `${b.name} egasi`);
    }
    if (b.id === 'bld_ambrosia_247' && this.activeMission?.id === 'm_ambrosia_rob') {
      this.completeActiveMission();
    }
    this.pushHud(true);
  }

  public scoutBuildingBackDoor(buildingId: string) {
    const b = this.buildings.find((item) => item.id === buildingId);
    if (!b) return;
    b.backDoorScouted = true;
    this.showToast('Razvedka muvaffaqiyatli', `${b.name} orqa kirish yo‘li va kameralar belgilandi!`);
    this.pushHud(true);
  }

  public customizeAppearance(mode: 'tattoo' | 'barber', label: string, cost: number) {
    const s = this.getActiveStats();
    if (s.cash < cost) {
      this.showToast('Xizmat', "Mablag' yetarli emas!");
      return;
    }
    s.cash -= cost;
    if (mode === 'tattoo') s.hasTattoo = true;
    else {
      s.hairstyle = label;
      this.policeMemory.faceKnown = false;
    }
    soundEngine.playCashChime();
    this.showToast(
      mode === 'tattoo' ? 'Tattoo Salon' : 'Sartaroshxona',
      `${label} bajarildi! Politsiya sizni tanishi qiyinlashdi.`
    );
    this.pushHud(true);
  }

  public stashWeaponToTrunk(vehicleId: string, weaponId: WeaponId) {
    const v = this.vehicles.find((veh) => veh.id === vehicleId);
    const w = this.weapons.find((wp) => wp.id === weaponId);
    if (!v || !w || weaponId === 'fists') return;
    if (!v.trunkWeapons.includes(weaponId)) {
      v.trunkWeapons.push(weaponId);
      w.unlocked = false;
      if (this.activeWeaponIdx === this.weapons.indexOf(w)) this.activeWeaponIdx = 0;
      this.showToast('Mashina Bagaji', `${w.name} bagajga yashirildi.`);
      this.pushHud(true);
    }
  }

  public takeWeaponFromTrunk(vehicleId: string, weaponId: WeaponId) {
    const v = this.vehicles.find((veh) => veh.id === vehicleId);
    const w = this.weapons.find((wp) => wp.id === weaponId);
    if (!v || !w) return;
    v.trunkWeapons = v.trunkWeapons.filter((id) => id !== weaponId);
    w.unlocked = true;
    this.activeWeaponIdx = this.weapons.indexOf(w);
    this.showToast('Mashina Bagaji', `${w.name} bagajdan olindi.`);
    this.pushHud(true);
  }

  public refuelNearestVehicle() {
    const pos = this.getActivePos();
    const v = this.currentVehicleId
      ? this.vehicles.find((veh) => veh.id === this.currentVehicleId)
      : this.findNearestVehicle(pos.x, pos.z, 10);
    if (!v) return;
    const s = this.getActiveStats();
    if (s.cash < 80) return;
    s.cash -= 80;
    v.fuel = 100;
    soundEngine.playCashChime();
    this.showToast('RON Yoqilg‘i Shoxobchasi', `${v.model} baki 100% to‘ldirildi (-$80).`);
    this.pushHud(true);
  }

  public switchCharacter(target?: CharacterId) {
    this.activeChar = target ?? (this.activeChar === 'jason' ? 'lucia' : 'jason');
    soundEngine.playCharacterSwitch();
    this.showToast(
      'Qahramon almashtirildi',
      `${this.getActiveStats().name} boshqaruvga o‘tdi`
    );
    this.pushHud(true);
  }

  public selectWeapon(id: WeaponId) {
    const idx = this.weapons.findIndex((w) => w.id === id && w.unlocked);
    if (idx >= 0) {
      this.activeWeaponIdx = idx;
      this.weaponDrawnTimer = 2.5;
      this.pushHud(true);
    }
  }

  public buyWeapon(id: WeaponId, cost: number) {
    const w = this.weapons.find((item) => item.id === id);
    const stats = this.getActiveStats();
    if (!w) return;
    if (stats.cash < cost) {
      this.showToast('Ammu-Nation', "Mablag' yetarli emas!");
      return;
    }
    stats.cash -= cost;
    w.unlocked = true;
    w.ammo += w.magSize * 3;
    this.activeWeaponIdx = this.weapons.indexOf(w);
    soundEngine.playCashChime();
    this.showToast('Ammu-Nation', `${w.name} xarid qilindi!`);
    this.pushHud(true);
  }

  public consumeFridgeItem(itemId: string) {
    const item = FRIDGE_ITEMS.find((i) => i.id === itemId);
    if (!item) return;
    const s = this.getActiveStats();
    s.hp = Math.min(s.maxHp, s.hp + item.hpGain);
    s.stamina = Math.min(s.maxStamina, s.stamina + item.staminaGain);
    s.special = Math.min(s.maxSpecial, s.special + item.specialGain);
    soundEngine.playCashChime();
    this.showToast('Muzlatkich', `${item.name} ichildi (${item.effectLabel})`);
    this.pushHud(true);
  }

  public tuneVehicle(
    vehicleId: string,
    colorHex: number,
    upgradeTurbo: boolean,
    upgradeArmor: boolean,
    disableTracker = true
  ) {
    const v = this.vehicles.find((veh) => veh.id === vehicleId);
    const s = this.getActiveStats();
    if (!v) return;
    const cost = (upgradeTurbo ? 2500 : 0) + (upgradeArmor ? 2000 : 0) + (disableTracker && v.hasGpsTracker ? 800 : 0) + 600;
    if (s.cash < cost) {
      this.showToast('Vice Customs', "Tuning uchun mablag' yetarli emas!");
      return;
    }
    s.cash -= cost;
    v.color = colorHex;
    v.health = 100;
    v.fuel = 100;
    if (disableTracker) {
      v.hasGpsTracker = false;
      v.trackerLabel = "O'chirilgan";
      if (this.policeMemory.knownVehicleId === v.id) {
        this.policeMemory.knownVehicleId = null;
        this.policeMemory.knownVehiclePlate = null;
      }
    }
    const rig = this.vehicleRigs.get(v.id);
    if (rig) {
      (rig.bodyMesh.material as THREE.MeshPhysicalMaterial).color.setHex(colorHex);
    }
    if (upgradeTurbo) {
      v.turboLevel += 1;
      v.maxSpeed += 6;
      v.accel += 5;
    }
    if (upgradeArmor) {
      v.armorLevel += 1;
      s.armor = Math.min(100, s.armor + 35);
    }
    soundEngine.playCashChime();
    this.showToast('Vice Customs', `${v.brand} ${v.model} ta’mirlandi va yangilandi!`);
    this.pushHud(true);
  }

  public buyProperty(propId: string) {
    const prop = this.properties.find((p) => p.id === propId);
    const s = this.getActiveStats();
    if (!prop || prop.owned) return;
    if (s.cash < prop.price) {
      this.showToast("Ko'chmas mulk", "Mablag' yetarli emas!");
      return;
    }
    s.cash -= prop.price;
    prop.owned = true;
    soundEngine.playCashChime();
    this.socialFeed.unshift(
      createSocialPost(
        s.name,
        `@${s.id}_leonida`,
        prop.name,
        'Hozir',
        `${prop.name} endi bizniki! Leonida bo'ylab imperiya kengaymoqda.`,
        'Mulk'
      )
    );
    this.showToast("Ko'chmas mulk", `${prop.name} sotib olindi!`);
    this.pushHud(true);
  }

  public recordGymSession(successReps: number) {
    const s = this.getActiveStats();
    this.gymReps += successReps;
    s.maxStamina = Math.min(160, s.maxStamina + successReps * 2);
    s.stamina = s.maxStamina;
    s.strengthLevel += successReps >= 3 ? 1 : 0;
    soundEngine.playCashChime();
    this.showToast('Vice Beach Sport Zali', `Chidamlilik oshdi! (+${successReps * 2})`);
    this.pushHud(true);
  }

  public recordFishCatch(rewardCash: number) {
    const s = this.getActiveStats();
    this.fishCaught += 1;
    s.cash += rewardCash;
    soundEngine.playCashChime();
    this.showToast('Leonida Keys Baliq Ovi', `Katta baliq tutildi! +$${rewardCash}`);
    this.pushHud(true);
  }

  public visitClub() {
    const s = this.getActiveStats();
    s.special = s.maxSpecial;
    s.stamina = s.maxStamina;
    this.socialFeed.unshift(
      createSocialPost(
        'Boobie Ike',
        '@boobie_ike',
        "Boobie Ike's Club",
        'Hozir',
        `${s.name} VIP zalda! Real Dimez va Dre'Quan sahnada.`,
        'Klub'
      )
    );
    this.triggerPhoneCall({
      caller: 'Boobie Ike',
      role: 'Vice City klub egasi',
      avatarColor: '#c084fc',
      initials: 'BI',
      subtitle: "Klubga xush kelibsan! Dre'Quan va Real Dimez yangi shartnoma tayyorlab qo‘ydi.",
      durationSec: 5,
    });
    this.pushHud(true);
  }

  public setHeistPlan(plan: HeistPlan) {
    this.heistPlan = { ...plan };
    this.pushHud(true);
  }

  public launchBankHeist() {
    const bankMission = MISSIONS.find((m) => m.id === 'm_bank_heist')!;
    this.activeMission = bankMission;
    this.missionStepProgress = 0;
    this.waypoint = {
      x: bankMission.targetX,
      z: bankMission.targetZ,
      label: bankMission.title,
    };
    this.setPhase('playing');

    if (this.heistPlan.escape === 'heli') {
      const heli = this.vehicles.find((v) => v.kind === 'heli');
      if (heli) {
        heli.x = -2;
        heli.z = -30;
        heli.y = getGroundHeightAt(-2, -30);
      }
    }

    this.triggerPhoneCall({
      caller: 'Lucia Caminos',
      role: 'Sherik',
      avatarColor: '#ff4d8d',
      initials: 'LC',
      subtitle:
        this.heistPlan.approach === 'stealth'
          ? 'Niqoblar tayyor. Bankka guvohlarsiz orqa eshikdan kiramiz!'
          : 'Reja aniq: seyfni ochib 6 yulduzli ta’qibdan mashinani almashtirib qochamiz!',
      durationSec: 5,
    });
    this.pushHud(true);
  }

  public selectMission(missionId: string) {
    const m = MISSIONS.find((item) => item.id === missionId);
    if (!m) return;
    if (m.requiresHeistPlan) {
      this.callbacks.onOpenHeistPlan();
      return;
    }
    this.activeMission = m;
    this.missionStepProgress = 0;
    this.waypoint = { x: m.targetX, z: m.targetZ, label: m.title };
    this.setPhase('playing');
    this.pushHud(true);
  }

  public setWaypoint(x: number, z: number, label: string) {
    this.waypoint = { x, z, label };
    this.pushHud(true);
  }

  public clearWaypoint() {
    this.waypoint = null;
    this.pushHud(true);
  }

  private getActiveStats(): CharacterStats {
    return this.activeChar === 'jason' ? this.jason : this.lucia;
  }

  private getActivePos() {
    return this.charPos[this.activeChar];
  }

  private triggerPhoneCall(call: PhoneCall) {
    this.activeCall = call;
    this.callTimer = call.durationSec;
    soundEngine.playPhoneRing();
  }

  private showToast(title: string, text: string) {
    this.toastTitle = title;
    this.toastText = text;
    this.toastTimer = 5.0;
  }

  private bindInputs() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('resize', this.onResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onWindowBlur = () => {
    this.keys.clear();
    this.mouseFiring = false;
    this.isDraggingCamera = false;
  };

  private onVisibilityChange = () => {
    if (document.hidden) {
      this.keys.clear();
      this.mouseFiring = false;
      this.isDraggingCamera = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (this.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startGame();
      return;
    }
    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
      return;
    }
    if (!this.keys.has(code)) {
      this.justPressed.add(code);
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.phase !== 'playing') return;
    if (e.button === 0) {
      this.isDraggingCamera = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.mouseFiring = true;
    } else if (e.button === 2) {
      this.isDraggingCamera = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCamera || this.phase !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.cameraYaw -= dx * 0.006;
    this.cameraPitch = Math.max(0.08, Math.min(0.85, this.cameraPitch + dy * 0.004));
  };

  private onPointerUp = () => {
    this.isDraggingCamera = false;
    this.mouseFiring = false;
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private startLoop() {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = clampDt(rawDt);

      this.update(dt, now);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number, nowMs: number) {
    this.updateParticles(dt);

    if (this.phase === 'title') {
      this.titleTourAngle += dt * 0.14;
      const r = 72;
      this.camera.position.set(
        26 + Math.cos(this.titleTourAngle) * r,
        24 + Math.sin(this.titleTourAngle * 0.5) * 6,
        20 + Math.sin(this.titleTourAngle) * r
      );
      this.camera.lookAt(18, 6, 16);
      this.justPressed.clear();
      return;
    }

    if (this.phase !== 'playing') {
      this.justPressed.clear();
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateCamera(dt);
      this.justPressed.clear();
      return;
    }

    const timeScale = this.specialActive && this.activeChar === 'lucia' ? 0.48 : 1.0;
    const simDt = dt * timeScale;

    this.gameHour = (this.gameHour + dt / 75) % 24;
    this.updateSkyAndWeather(dt, nowMs);

    if (this.callTimer > 0) {
      this.callTimer -= dt;
      if (this.callTimer <= 0) this.activeCall = null;
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastTitle = null;
        this.toastText = null;
      }
    }

    // Witness 911 Call Timer
    if (this.witnessAlert && this.witnessAlert.active) {
      this.witnessAlert.timeRemaining -= dt;
      if (this.witnessAlert.timeRemaining <= 0) {
        this.witnessAlert = null;
        this.commitPoliceAlert(this.pendingCrimeStars || 1);
      }
    }

    // GPS Tracker check when driving a stolen car with active GPS tracker
    if (this.currentVehicleId) {
      const v = this.vehicles.find((veh) => veh.id === this.currentVehicleId);
      if (v && v.hasGpsTracker) {
        this.gpsTrackerTimer += dt;
        if (this.gpsTrackerTimer > 16) {
          this.gpsTrackerTimer = 0;
          this.policeMemory.knownVehicleId = v.id;
          this.policeMemory.knownVehiclePlate = v.plate;
          this.addWantedStars(1);
          this.showToast('GPS-Treker!', `${v.model} trekeri politsiyaga signal yubordi! Vice Customsda o‘chiring.`);
        }
      }
    } else {
      this.gpsTrackerTimer = 0;
    }

    this.propertyIncomeTimer += dt;
    if (this.propertyIncomeTimer >= 35) {
      this.propertyIncomeTimer = 0;
      const income = this.properties
        .filter((p) => p.owned)
        .reduce((acc, p) => acc + p.incomePerDay, 0);
      if (income > 0) {
        this.jason.cash += income;
        this.lucia.cash += income;
        this.showToast('Kunlik Daromad', `Mulklar foydasi: +$${income}`);
      }
    }

    this.handleOneShotInputs(dt);

    const stats = this.getActiveStats();
    if (this.specialActive) {
      this.specialTimer -= dt;
      stats.special = Math.max(0, stats.special - dt * 18);
      if (stats.special <= 0 || this.specialTimer <= 0) {
        this.specialActive = false;
      }
    } else {
      stats.special = Math.min(stats.maxSpecial, stats.special + dt * 4.5);
    }

    if (this.currentVehicleId) {
      this.updateVehicleDriving(simDt);
    } else {
      this.updateOnFoot(simDt);
    }

    this.updatePartnerFollow(simDt);
    this.updateActors(simDt);
    this.updatePoliceAndDrones(simDt);
    this.updateMissionLogic(simDt);

    this.world.iguanas.forEach((ig, idx) => {
      ig.rotation.y = Math.sin(nowMs * 0.001 + idx) * 0.35;
    });

    if (this.waypoint) {
      this.beaconMesh.visible = true;
      this.beaconMesh.position.set(
        this.waypoint.x,
        getGroundHeightAt(this.waypoint.x, this.waypoint.z) + 12,
        this.waypoint.z
      );
      this.beaconMesh.rotation.y += dt * 1.4;
    } else {
      this.beaconMesh.visible = false;
    }

    this.updateCamera(dt);
    this.justPressed.clear();

    if (nowMs - this.lastHudPush > 95) {
      this.pushHud(false);
    }
  }

  private updateSkyAndWeather(dt: number, nowMs: number) {
    const isRain = this.weather === 'neon_rain';
    const isNight = isRain || this.gameHour < 6 || this.gameHour >= 20;
    const isSunset = this.weather === 'sunset' || (this.gameHour >= 17.5 && this.gameHour < 20);

    const skyColor = isNight ? 0x090d1a : isSunset ? 0xf97316 : 0x7dd3fc;
    const fogColor = isNight ? 0x0c1326 : isSunset ? 0xfdba74 : 0xa5d8ff;
    (this.scene.background as THREE.Color).lerp(_color.setHex(skyColor), 0.06);
    (this.scene.fog as THREE.FogExp2).color.lerp(_color.setHex(fogColor), 0.06);

    this.sunLight.intensity = isNight ? 0.45 : isSunset ? 1.4 : 1.85;
    this.hemiLight.intensity = isNight ? 0.42 : 0.75;

    // RAGE 9 Wet Road Specular Reflections + Vice Beach Neon Lights
    const targetRoughness = isRain ? 0.14 : 0.85;
    const targetMetalness = isRain ? 0.45 : 0.08;
    this.world.roadMaterials.forEach((mat) => {
      mat.roughness = THREE.MathUtils.lerp(mat.roughness, targetRoughness, 0.08);
      mat.metalness = THREE.MathUtils.lerp(mat.metalness, targetMetalness, 0.08);
    });
    this.world.neonLights.forEach((pl) => {
      pl.intensity = isNight ? 2.6 : 0;
    });

    // Rain particle drop
    this.world.rainPoints.visible = isRain;
    if (isRain) {
      const pos = this.getActivePos();
      this.world.rainPoints.position.set(pos.x, 0, pos.z);
      const attr = this.world.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        let y = attr.getY(i) - dt * 28;
        if (y < 0) y = 30;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
    }

    // Subtle Ocean Wave shimmer
    this.world.waterMesh.position.y = 0.02 + Math.sin(nowMs * 0.0022) * 0.04;
  }

  private handleOneShotInputs(dt: number) {
    if (this.justPressed.has('KeyQ')) {
      this.switchCharacter();
    }
    if (this.justPressed.has('KeyN')) {
      this.toggleMask();
    }
    if (this.justPressed.has('KeyB')) {
      const pos = this.getActivePos();
      const nearVeh = this.currentVehicleId
        ? this.vehicles.find((v) => v.id === this.currentVehicleId)
        : this.findNearestVehicle(pos.x, pos.z, 5.5);
      if (nearVeh) {
        this.setPhase('paused');
        this.callbacks.onOpenTrunk(nearVeh);
      }
    }
    if (this.justPressed.has('KeyC') && !this.currentVehicleId) {
      this.stance =
        this.stance === 'standing'
          ? 'crouching'
          : this.stance === 'crouching'
            ? 'crawling'
            : 'standing';
      this.inCover = false;
    }
    if (this.justPressed.has('KeyV') && !this.currentVehicleId) {
      const nearWall = this.isNearCollider(this.getActivePos().x, this.getActivePos().z, 2.2);
      this.inCover = nearWall ? !this.inCover : false;
      this.stance = this.inCover ? 'cover' : 'standing';
    }
    if (this.justPressed.has('KeyE')) {
      const s = this.getActiveStats();
      if (s.special >= 15) {
        this.specialActive = !this.specialActive;
        this.specialTimer = 7.0;
        if (this.activeChar === 'jason' && this.specialActive) {
          s.armor = Math.min(100, s.armor + 15);
          this.showToast('Razvedka Impulsi', 'Atrofdagi barcha nishonlar aniqlandi!');
        }
      }
    }
    if (this.justPressed.has('Tab')) {
      this.cycleWeapon();
    }
    ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].forEach((d, idx) => {
      if (this.justPressed.has(d) && this.weapons[idx]?.unlocked) {
        this.activeWeaponIdx = idx;
        this.weaponDrawnTimer = 2.5;
      }
    });

    if (this.justPressed.has('KeyF')) {
      this.handleInteract();
    }
    if (this.justPressed.has('KeyG') && !this.currentVehicleId) {
      this.tryStealthTakedown();
    }
    if (this.justPressed.has('KeyH') && !this.currentVehicleId) {
      this.tryHideBody();
    }

    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if ((this.mouseFiring || this.keys.has('KeyK')) && !this.currentVehicleId && this.fireCooldown <= 0) {
      this.fireActiveWeapon();
    }
  }

  private cycleWeapon() {
    for (let i = 1; i <= this.weapons.length; i++) {
      const next = (this.activeWeaponIdx + i) % this.weapons.length;
      if (this.weapons[next].unlocked) {
        this.activeWeaponIdx = next;
        this.weaponDrawnTimer = 2.5;
        break;
      }
    }
  }

  private handleInteract() {
    const pos = this.getActivePos();

    // Refuel at Gas Station if nearby
    const nearGas = GAS_STATIONS.find((g) => Math.hypot(g.x - pos.x, g.z - pos.z) < 9);
    if (nearGas) {
      this.refuelNearestVehicle();
      return;
    }

    if (this.currentVehicleId) {
      const veh = this.vehicles.find((v) => v.id === this.currentVehicleId);
      if (veh) {
        pos.x = veh.x - Math.cos(veh.yaw) * 2.2;
        pos.z = veh.z + Math.sin(veh.yaw) * 2.2;
        pos.y = getGroundHeightAt(pos.x, pos.z);
        veh.speed = 0;
      }
      this.currentVehicleId = null;
      this.charRigs[this.activeChar].group.visible = true;
      this.pushHud(true);
      return;
    }

    // Check Enterable Dark-Blue Buildings first!
    const nearBld = this.findNearestEnterableBuilding(pos.x, pos.z);
    if (nearBld) {
      if (nearBld.buildingType === 'gunshop') {
        this.callbacks.onOpenShop();
        return;
      }
      if (nearBld.buildingType === 'gym') {
        this.callbacks.onOpenGym();
        return;
      }
      if (nearBld.buildingType === 'club') {
        this.callbacks.onOpenClub();
        return;
      }
      if (nearBld.buildingType === 'bank') {
        this.callbacks.onOpenHeistPlan();
        return;
      }
      this.setPhase('paused');
      this.callbacks.onOpenBuildingInterior(nearBld);
      return;
    }

    // Check Location activities
    const nearLoc = this.findNearestLocation(pos.x, pos.z, 7.5);
    if (nearLoc) {
      if (nearLoc.id === 'vice_customs') {
        const nearVeh = this.findNearestVehicle(pos.x, pos.z, 15) ?? this.vehicles[0];
        this.callbacks.onOpenTuning(nearVeh);
        return;
      }
      if (nearLoc.id === 'keys_fishing') {
        this.callbacks.onOpenFishing();
        return;
      }
      if (nearLoc.id === 'kalaga_lookout') {
        this.getActiveStats().cash += 2500;
        soundEngine.playCashChime();
        this.showToast("Mount Kalaga Cho'qqisi", "Tog' xazinasi topildi! +$2,500");
        return;
      }
    }

    // Enter nearest vehicle
    const nearVeh = this.findNearestVehicle(pos.x, pos.z, 4.8);
    if (nearVeh) {
      this.currentVehicleId = nearVeh.id;
      this.charRigs[this.activeChar].group.visible = false;
      this.stance = 'standing';
      this.inCover = false;

      // Police Memory Vehicle Check!
      const rec = evaluatePoliceRecognition({
        memory: this.policeMemory,
        currentOutfitId: this.getActiveStats().outfitId,
        wearingMask: this.getActiveStats().wearingMask,
        currentVehicleId: nearVeh.id,
      });
      if (rec.recognized && this.policeMemory.knownVehicleId === nearVeh.id && this.wantedStars === 0) {
        this.commitPoliceAlert(2);
        this.showToast('Politsiya Xotirasi!', rec.reason ?? 'Qidiruvdagi mashina aniqlandi!');
      } else {
        this.showToast(`${nearVeh.brand} ${nearVeh.model}`, `Rulga o‘tirildi · Benzin ${Math.round(nearVeh.fuel)}%`);
      }
      this.pushHud(true);
    }
  }

  private reportCrime(starsToAdd: number, witnessLabel?: string) {
    const pos = this.getActivePos();
    const seen = hasWitnessSeenCrime({
      playerX: pos.x,
      playerZ: pos.z,
      witnesses: this.actors,
      sightRadius: 24,
    });

    if (!seen && !witnessLabel) {
      // No witness saw it -> stealth crime!
      return;
    }

    if (this.wantedStars > 0) {
      this.commitPoliceAlert(starsToAdd);
      return;
    }

    if (!this.witnessAlert || !this.witnessAlert.active) {
      this.pendingCrimeStars = starsToAdd;
      this.witnessAlert = {
        active: true,
        witnessName: witnessLabel ?? 'Guvoh (911)',
        timeRemaining: 3.5,
        reason: '911 ga xabar bermoqda! Guvohni to‘xtating yoki qoching!',
      };
    }
  }

  private commitPoliceAlert(starsToAdd: number) {
    const s = this.getActiveStats();
    const w = this.weapons[this.activeWeaponIdx];

    if (!s.wearingMask) this.policeMemory.faceKnown = true;
    this.policeMemory.outfitKnown = true;
    this.policeMemory.knownOutfitId = s.outfitId;
    if (this.currentVehicleId) {
      const veh = this.vehicles.find((v) => v.id === this.currentVehicleId);
      this.policeMemory.knownVehicleId = this.currentVehicleId;
      this.policeMemory.knownVehiclePlate = veh?.plate ?? null;
    }
    if (w && w.id !== 'fists') {
      this.policeMemory.knownWeaponId = w.id;
    }

    this.addWantedStars(starsToAdd);
  }

  private tryStealthTakedown() {
    const pos = this.getActivePos();
    for (const a of this.actors) {
      if (a.knockedOut || a.hidden) continue;
      if (
        canStealthTakedown({
          playerX: pos.x,
          playerZ: pos.z,
          stance: this.stance,
          enemyX: a.x,
          enemyZ: a.z,
          enemyYaw: a.yaw,
          enemyAlerted: a.alerted,
        })
      ) {
        a.knockedOut = true;
        a.hp = 0;
        a.rig.group.rotation.x = Math.PI / 2;
        a.rig.group.position.y = a.y + 0.18;
        this.stealthedCount += 1;
        this.enemiesEliminated += 1;
        this.hitstopTimer = 0.05;
        // Silencing a witness cancels 911 call!
        if (this.witnessAlert) {
          this.witnessAlert = null;
          this.showToast('911 Beqarorlashtirildi', 'Guvoh jim qilindi — politsiya chaqirilmadi!');
        } else {
          this.showToast('Yashirin Zarba', 'Shovqinsiz zararsizlantirildi! [H] bilan yashiring');
        }
        soundEngine.playStealthTakedown();
        this.spawnBurst(a.x, a.y + 1, a.z, 0xfacc15, 8);
        this.pushHud(true);
        return;
      }
    }
  }

  private tryHideBody() {
    const pos = this.getActivePos();
    const knocked = this.actors.find(
      (a) => a.knockedOut && !a.hidden && Math.hypot(a.x - pos.x, a.z - pos.z) < 3.4
    );
    if (!knocked) return;
    const nearBush = this.world.hideSpots.find(
      (b) => Math.hypot(b.x - pos.x, b.z - pos.z) < 16
    );
    if (nearBush) {
      knocked.hidden = true;
      knocked.x = nearBush.x;
      knocked.z = nearBush.z;
      knocked.rig.group.visible = false;
      this.bodiesHidden += 1;
      soundEngine.playStealthTakedown();
      this.showToast('Jasad Yashirildi', 'Butalar orasiga yashirildi — iz qolmadi.');
      this.pushHud(true);
    } else {
      knocked.hidden = true;
      knocked.rig.group.visible = false;
      this.bodiesHidden += 1;
      this.showToast('Jasad Yashirildi', 'Panaga olindi.');
    }
  }

  private fireActiveWeapon() {
    const weapon = this.weapons[this.activeWeaponIdx];
    if (!weapon) return;
    if (weapon.id !== 'fists' && weapon.ammo <= 0) {
      this.activeWeaponIdx = 0;
      return;
    }

    this.fireCooldown = weapon.fireRate;
    this.weaponDrawnTimer = 3.0;
    if (weapon.id !== 'fists') weapon.ammo -= 1;

    soundEngine.playGunshot(weapon.id);
    this.cameraTrauma = Math.min(1, this.cameraTrauma + (weapon.id === 'shotgun' ? 0.35 : 0.14));

    const pos = this.getActivePos();
    const aimYaw = this.cameraYaw;
    pos.yaw = aimYaw;

    const muzzleX = pos.x + Math.sin(aimYaw) * 0.9;
    const muzzleZ = pos.z + Math.cos(aimYaw) * 0.9;
    this.spawnBurst(muzzleX, pos.y + 1.35, muzzleZ, 0xfef08a, 5);

    const dmgMult = this.specialActive && this.activeChar === 'lucia' ? 2.0 : 1.0;

    let hitAny = false;
    for (const a of this.actors) {
      if (a.knockedOut || a.hidden) continue;
      const dx = a.x - pos.x;
      const dz = a.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > weapon.range) continue;

      const fx = Math.sin(aimYaw);
      const fz = Math.cos(aimYaw);
      const dot = (fx * dx + fz * dz) / Math.max(0.01, dist);
      if (dot > (weapon.id === 'shotgun' ? 0.84 : 0.92)) {
        a.hp -= weapon.damage * dmgMult;
        a.alerted = true;
        hitAny = true;
        this.spawnBurst(a.x, a.y + 1.1, a.z, 0xef4444, 10);
        if (a.hp <= 0) {
          a.knockedOut = true;
          a.rig.group.rotation.x = Math.PI / 2;
          a.rig.group.position.y = a.y + 0.18;
          this.enemiesEliminated += 1;
          this.hitstopTimer = 0.04;
        }
        break;
      }
    }

    for (let i = this.drones.length - 1; i >= 0; i--) {
      const d = this.drones[i];
      const dx = d.x - pos.x;
      const dz = d.z - pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < weapon.range) {
        const fx = Math.sin(aimYaw);
        const fz = Math.cos(aimYaw);
        const dot = (fx * dx + fz * dz) / Math.max(0.01, dist);
        if (dot > 0.88) {
          d.hp -= weapon.damage * dmgMult;
          this.spawnBurst(d.x, d.y, d.z, 0x38bdf8, 12);
          if (d.hp <= 0) {
            this.scene.remove(d.rig.group);
            this.drones.splice(i, 1);
            this.showToast('Dron urib tushirildi', '+$350 bonus');
            this.getActiveStats().cash += 350;
          }
          hitAny = true;
          break;
        }
      }
    }

    if (hitAny || weapon.id !== 'fists') {
      this.actors.forEach((a) => {
        if (!a.knockedOut && Math.hypot(a.x - pos.x, a.z - pos.z) < 28) {
          a.alerted = true;
        }
      });
      if (hitAny) {
        this.reportCrime(1);
      }
    }
  }

  private addWantedStars(delta: number) {
    const prev = this.wantedStars;
    this.wantedStars = Math.min(6, this.wantedStars + delta);
    this.wantedDecayTimer = 22;
    if (this.wantedStars > prev) {
      soundEngine.playSirenChirp();
      const tactics = computeWantedTactics(this.wantedStars);
      if (this.wantedStars >= 4 && prev < 4) {
        this.showToast('SWAT va Dronlar!', tactics.alertLabel);
      }
    }
  }

  private updateOnFoot(dt: number) {
    const pos = this.getActivePos();
    const stats = this.getActiveStats();
    const rig = this.charRigs[this.activeChar];

    if (this.keys.has('KeyJ')) this.cameraYaw += 2.2 * dt;
    if (this.keys.has('KeyL')) this.cameraYaw -= 2.2 * dt;

    let forward = 0;
    let strafe = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) forward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) forward -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) strafe += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) strafe -= 1;

    const moving = forward !== 0 || strafe !== 0;
    const sprinting =
      moving &&
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
      stats.stamina > 3 &&
      this.stance === 'standing';

    if (sprinting) {
      stats.stamina = Math.max(0, stats.stamina - dt * 22);
    } else {
      stats.stamina = Math.min(stats.maxStamina, stats.stamina + dt * 14);
    }

    const baseSpeed =
      this.stance === 'crawling'
        ? 2.8
        : this.stance === 'crouching' || this.stance === 'cover'
          ? 4.6
          : sprinting
            ? 11.2
            : 7.2;

    if (moving) {
      this.inCover = false;
      if (this.stance === 'cover') this.stance = 'standing';

      const camFwdX = Math.sin(this.cameraYaw);
      const camFwdZ = Math.cos(this.cameraYaw);
      const camRightX = Math.cos(this.cameraYaw);
      const camRightZ = -Math.sin(this.cameraYaw);

      let mx = camFwdX * forward + camRightX * strafe;
      let mz = camFwdZ * forward + camRightZ * strafe;
      const len = Math.hypot(mx, mz) || 1;
      mx /= len;
      mz /= len;

      const nx = THREE.MathUtils.clamp(pos.x + mx * baseSpeed * dt, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      const nz = THREE.MathUtils.clamp(pos.z + mz * baseSpeed * dt, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);

      if (!this.isInsideCollider(nx, pos.z, 0.45)) pos.x = nx;
      if (!this.isInsideCollider(pos.x, nz, 0.45)) pos.z = nz;

      const targetYaw = Math.atan2(mx, mz);
      let diff = targetYaw - pos.yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      pos.yaw += diff * Math.min(1, 12 * dt);

      this.walkDistance += baseSpeed * dt;
    }

    const water = isWaterAt(pos.x, pos.z);
    pos.y = water ? -0.35 : getGroundHeightAt(pos.x, pos.z);

    rig.group.position.set(pos.x, pos.y, pos.z);
    rig.group.rotation.y = pos.yaw;

    if (this.stance === 'crawling') {
      rig.torsoPivot.position.y = 0.34;
      rig.torsoPivot.rotation.x = 1.25;
      rig.leftLeg.rotation.x = 1.3;
      rig.rightLeg.rotation.x = 1.3;
    } else if (this.stance === 'crouching' || this.stance === 'cover') {
      rig.torsoPivot.position.y = 0.64;
      rig.torsoPivot.rotation.x = 0.25;
      rig.leftLeg.rotation.x = -0.35;
      rig.rightLeg.rotation.x = 0.35;
    } else {
      rig.torsoPivot.position.y = 0.88;
      rig.torsoPivot.rotation.x = 0;
      const swing = moving ? Math.sin(this.walkDistance * 2.2) * 0.65 : 0;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.65;
      rig.rightArm.rotation.x = swing * 0.65;
    }

    if (this.weaponDrawnTimer > 0) {
      this.weaponDrawnTimer -= dt;
      rig.backGun.visible = false;
      rig.handGun.visible = this.activeWeaponIdx > 0;
      rig.rightArm.rotation.x = -Math.PI * 0.48;
    } else {
      rig.backGun.visible = true;
      rig.handGun.visible = false;
    }
  }

  private updateVehicleDriving(dt: number) {
    const veh = this.vehicles.find((v) => v.id === this.currentVehicleId);
    if (!veh) return;
    const rig = this.vehicleRigs.get(veh.id);

    let throttle = 0;
    let steer = 0;
    let alt = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle -= 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer -= 1;
    if (this.keys.has('Space')) {
      if (veh.kind === 'heli') alt += 1;
      else veh.speed *= Math.exp(-6 * dt);
    }
    if (this.keys.has('ControlLeft') || this.keys.has('KeyC')) {
      if (veh.kind === 'heli') alt -= 1;
    }

    const boost = this.keys.has('ShiftLeft') ? 1.25 : 1.0;
    const next = stepVehicleMotion({
      x: veh.x,
      y: veh.y,
      z: veh.z,
      yaw: veh.yaw,
      speed: veh.speed,
      kind: veh.kind,
      maxSpeed: veh.maxSpeed * boost,
      accel: veh.accel * boost,
      handling: veh.handling,
      massKg: veh.massKg,
      fuel: veh.fuel,
      health: veh.health,
      weather: this.weather,
      throttle,
      steer,
      altitudeInput: alt,
      dt,
      isWater: isWaterAt(veh.x, veh.z),
      groundY: getGroundHeightAt(veh.x, veh.z),
    });

    veh.fuel = next.fuel;
    const clampedX = THREE.MathUtils.clamp(next.x, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
    const clampedZ = THREE.MathUtils.clamp(next.z, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);

    if (veh.kind === 'heli' || !this.isInsideCollider(clampedX, clampedZ, 1.35)) {
      veh.x = clampedX;
      veh.z = clampedZ;
      veh.speed = next.speed;
    } else {
      // Realistic crash damage to vehicle AND driver!
      const impact = Math.abs(next.speed);
      if (impact > 10) {
        const vehDmg = Math.min(28, Math.round(impact * 0.7));
        veh.health = Math.max(0, veh.health - vehDmg);
        this.damagePlayer(Math.round(impact * 0.28));
        this.spawnBurst(veh.x, veh.y + 0.9, veh.z, 0xfb923c, 10);
      }
      veh.speed = -next.speed * 0.25;
      this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.32);
    }
    veh.y = next.y;
    veh.yaw = next.yaw;

    const pos = this.getActivePos();
    pos.x = veh.x;
    pos.y = veh.y;
    pos.z = veh.z;
    pos.yaw = veh.yaw;
    let camDiff = veh.yaw - this.cameraYaw;
    while (camDiff > Math.PI) camDiff -= Math.PI * 2;
    while (camDiff < -Math.PI) camDiff += Math.PI * 2;
    this.cameraYaw += camDiff * Math.min(1, 3.2 * dt);

    if (rig) {
      rig.group.position.set(veh.x, veh.y, veh.z);
      rig.group.rotation.y = veh.yaw;
      rig.wheels.forEach((w) => {
        w.rotation.x += veh.speed * dt * 1.4;
      });
      if (rig.rotorMain) rig.rotorMain.rotation.y += dt * 18;
      if (rig.rotorTail) rig.rotorTail.rotation.x += dt * 22;
    }

    if (Math.abs(veh.speed) > 3) {
      soundEngine.playVehiclePulse(Math.abs(veh.speed) / veh.maxSpeed);
    }
  }

  private updatePartnerFollow(dt: number) {
    const partnerId: CharacterId = this.activeChar === 'jason' ? 'lucia' : 'jason';
    const pPos = this.charPos[partnerId];
    const pRig = this.charRigs[partnerId];

    if (this.currentVehicleId) {
      pRig.group.visible = false;
      pPos.x = this.getActivePos().x;
      pPos.z = this.getActivePos().z;
      return;
    }
    pRig.group.visible = true;

    const active = this.getActivePos();
    const targetX = active.x - Math.sin(active.yaw) * 2.2 + Math.cos(active.yaw) * 1.3;
    const targetZ = active.z - Math.cos(active.yaw) * 2.2 - Math.sin(active.yaw) * 1.3;
    const dx = targetX - pPos.x;
    const dz = targetZ - pPos.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 18) {
      pPos.x = targetX;
      pPos.z = targetZ;
    } else if (dist > 0.6) {
      const spd = Math.min(9.5, dist * 2.6);
      pPos.x += (dx / dist) * spd * dt;
      pPos.z += (dz / dist) * spd * dt;
      pPos.yaw = Math.atan2(dx, dz);
      const sw = Math.sin(performance.now() * 0.009) * 0.55;
      pRig.leftLeg.rotation.x = sw;
      pRig.rightLeg.rotation.x = -sw;
    } else {
      pRig.leftLeg.rotation.x = 0;
      pRig.rightLeg.rotation.x = 0;
    }
    pPos.y = isWaterAt(pPos.x, pPos.z) ? -0.35 : getGroundHeightAt(pPos.x, pPos.z);
    pRig.group.position.set(pPos.x, pPos.y, pPos.z);
    pRig.group.rotation.y = pPos.yaw;
  }

  private updateActors(dt: number) {
    const pos = this.getActivePos();
    const visRadius = calculateVisibilityRadius(this.stance, this.keys.size > 0);

    this.npcCrimeTimer -= dt;
    if (this.npcCrimeTimer <= 0) {
      this.npcCrimeTimer = 28;
      this.socialFeed.unshift(
        createSocialPost(
          'Vice City Scanner',
          '@vc_alert',
          REGION_META[getRegionAt(pos.x, pos.z)].name,
          formatGameClock(this.gameHour),
          'Politsiya ko‘chada guvoh qo‘ng‘irog‘i orqali qoidabuzar haydovchini hibsga oldi.',
          'Jonli Dunyo'
        )
      );
      if (this.socialFeed.length > 10) this.socialFeed.pop();
    }

    for (const a of this.actors) {
      if (a.knockedOut || a.hidden) continue;

      const distToPlayer = Math.hypot(a.x - pos.x, a.z - pos.z);
      if (a.kind === 'enemy') {
        if (!a.alerted && distToPlayer < visRadius * 0.72) {
          const fx = Math.sin(a.yaw);
          const fz = Math.cos(a.yaw);
          const dot = (fx * (pos.x - a.x) + fz * (pos.z - a.z)) / Math.max(0.1, distToPlayer);
          if (dot > 0.2 || distToPlayer < 4.5) {
            a.alerted = true;
          }
        }

        if (a.alerted && distToPlayer < 42) {
          const dx = pos.x - a.x;
          const dz = pos.z - a.z;
          a.yaw = Math.atan2(dx, dz);
          if (distToPlayer > 7) {
            a.x += (dx / distToPlayer) * 4.2 * dt;
            a.z += (dz / distToPlayer) * 4.2 * dt;
          }
          a.attackCooldown -= dt;
          if (a.attackCooldown <= 0 && distToPlayer < 24) {
            a.attackCooldown = 1.45;
            this.damagePlayer(10);
          }
        } else {
          a.wanderTimer -= dt;
          if (a.wanderTimer <= 0) {
            a.wanderTimer = 3.5;
            a.yaw += 1.5;
          }
          a.x += Math.sin(a.yaw) * 1.4 * dt;
          a.z += Math.cos(a.yaw) * 1.4 * dt;
          if (Math.hypot(a.x - a.patrolOriginX, a.z - a.patrolOriginZ) > 9) {
            a.yaw = Math.atan2(a.patrolOriginX - a.x, a.patrolOriginZ - a.z);
          }
        }
      } else {
        a.wanderTimer -= dt;
        if (a.wanderTimer <= 0) {
          a.wanderTimer = 4 + Math.random() * 4;
          a.yaw += (Math.random() - 0.5) * 2.2;
        }
        const nx = a.x + Math.sin(a.yaw) * 1.8 * dt;
        const nz = a.z + Math.cos(a.yaw) * 1.8 * dt;
        if (!isWaterAt(nx, nz) && !this.isInsideCollider(nx, nz, 0.5)) {
          a.x = nx;
          a.z = nz;
        } else {
          a.yaw += Math.PI * 0.75;
        }
        if (Math.hypot(a.x - a.patrolOriginX, a.z - a.patrolOriginZ) > 22) {
          a.yaw = Math.atan2(a.patrolOriginX - a.x, a.patrolOriginZ - a.z);
        }
      }

      a.y = getGroundHeightAt(a.x, a.z);
      a.rig.group.position.set(a.x, a.y, a.z);
      a.rig.group.rotation.y = a.yaw;
      const walkBob = Math.sin(performance.now() * 0.006 + a.patrolOriginX) * 0.4;
      a.rig.leftLeg.rotation.x = walkBob;
      a.rig.rightLeg.rotation.x = -walkBob;
    }
  }

  private updatePoliceAndDrones(dt: number) {
    if (this.wantedStars <= 0) {
      while (this.policeCruisers.length > 0) {
        this.scene.remove(this.policeCruisers.pop()!.rig.group);
      }
      while (this.drones.length > 0) {
        this.scene.remove(this.drones.pop()!.rig.group);
      }
      while (this.policeHelis.length > 0) {
        this.scene.remove(this.policeHelis.pop()!.rig.group);
      }
      return;
    }

    const pos = this.getActivePos();
    const s = this.getActiveStats();
    const rec = evaluatePoliceRecognition({
      memory: this.policeMemory,
      currentOutfitId: s.outfitId,
      wearingMask: s.wearingMask,
      currentVehicleId: this.currentVehicleId,
    });

    // If player changed clothes/mask AND vehicle, police lose sight much faster!
    const decayRate = rec.recognized ? 1.0 : 2.8;
    this.wantedDecayTimer -= dt * decayRate;
    if (this.wantedDecayTimer <= 0) {
      this.wantedStars = Math.max(0, this.wantedStars - 1);
      this.wantedDecayTimer = 18;
    }

    const tactics = computeWantedTactics(this.wantedStars);

    while (this.policeCruisers.length < Math.min(3, tactics.maxPoliceUnits)) {
      const angle = Math.random() * Math.PI * 2;
      const sx = THREE.MathUtils.clamp(pos.x + Math.cos(angle) * 46, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      const sz = THREE.MathUtils.clamp(pos.z + Math.sin(angle) * 46, -WORLD_HALF_SIZE, WORLD_HALF_SIZE);
      const rig = createVehicleRig({ kind: 'police', color: 0x111827 });
      rig.group.position.set(sx, getGroundHeightAt(sx, sz), sz);
      this.scene.add(rig.group);
      this.policeCruisers.push({ x: sx, z: sz, yaw: 0, speed: 12, rig });
    }

    const flash = Math.floor(performance.now() / 160) % 2 === 0;
    for (const c of this.policeCruisers) {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const dist = Math.hypot(dx, dz);
      c.yaw = Math.atan2(dx, dz);
      if (dist > 11) {
        const spd = 14 + this.wantedStars * 2.2;
        const nx = c.x + (dx / dist) * spd * dt;
        const nz = c.z + (dz / dist) * spd * dt;
        if (!isWaterAt(nx, nz)) {
          c.x = nx;
          c.z = nz;
        }
      } else if (Math.random() < dt * 0.8) {
        this.damagePlayer(6 + this.wantedStars);
      }
      c.rig.group.position.set(c.x, getGroundHeightAt(c.x, c.z), c.z);
      c.rig.group.rotation.y = c.yaw;
      if (c.rig.lightbarRed) c.rig.lightbarRed.visible = flash;
      if (c.rig.lightbarBlue) c.rig.lightbarBlue.visible = !flash;
    }

    // Drones (4-6 stars)
    while (this.drones.length < tactics.maxDrones) {
      const rig = createPoliceDroneRig();
      const angle = this.drones.length * 2.1;
      const dx = pos.x + Math.cos(angle) * 14;
      const dz = pos.z + Math.sin(angle) * 14;
      rig.group.position.set(dx, pos.y + 11, dz);
      this.scene.add(rig.group);
      this.drones.push({ x: dx, y: pos.y + 11, z: dz, angle, hp: 55, rig });
    }

    for (const d of this.drones) {
      d.angle += dt * 1.3;
      const targetX = pos.x + Math.cos(d.angle) * 12;
      const targetZ = pos.z + Math.sin(d.angle) * 12;
      d.x += (targetX - d.x) * Math.min(1, 3 * dt);
      d.z += (targetZ - d.z) * Math.min(1, 3 * dt);
      d.y = pos.y + 10.5 + Math.sin(d.angle * 2) * 1.1;
      d.rig.group.position.set(d.x, d.y, d.z);
      d.rig.group.lookAt(pos.x, pos.y + 1, pos.z);
      d.rig.rotors.forEach((r) => (r.rotation.y += dt * 28));
      if (Math.random() < dt * 0.45) {
        this.damagePlayer(7);
      }
    }

    // 6-Star Police Helicopter!
    while (this.policeHelis.length < tactics.maxHelis) {
      const heliSpec = createInitialVehicles().find((v) => v.kind === 'heli')!;
      const rig = createVehicleRig({ ...heliSpec, color: 0x1e3a8a });
      const hx = pos.x - 32;
      const hz = pos.z - 32;
      rig.group.position.set(hx, pos.y + 18, hz);
      this.scene.add(rig.group);
      this.policeHelis.push({ x: hx, y: pos.y + 18, z: hz, angle: 0, hp: 160, rig });
    }

    for (const h of this.policeHelis) {
      h.angle += dt * 0.7;
      const tx = pos.x + Math.cos(h.angle) * 20;
      const tz = pos.z + Math.sin(h.angle) * 20;
      h.x += (tx - h.x) * Math.min(1, 2.2 * dt);
      h.z += (tz - h.z) * Math.min(1, 2.2 * dt);
      h.y = pos.y + 17;
      h.rig.group.position.set(h.x, h.y, h.z);
      h.rig.group.lookAt(pos.x, pos.y, pos.z);
      if (h.rig.rotorMain) h.rig.rotorMain.rotation.y += dt * 22;
      if (h.rig.rotorTail) h.rig.rotorTail.rotation.x += dt * 24;
    }
  }

  private damagePlayer(rawDmg: number) {
    const s = this.getActiveStats();
    const { hpDamage, nextArmor } = computeDamageWithCover(rawDmg, this.inCover, s.armor);
    s.armor = nextArmor;
    s.hp = Math.max(0, s.hp - hpDamage);
    this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.35);

    if (s.hp <= 0) {
      this.gameoverReason = this.wantedStars > 0 ? 'busted' : 'wasted';
      this.setPhase('gameover');
    }
  }

  private updateMissionLogic(_dt: number) {
    if (!this.activeMission) return;
    const m = this.activeMission;
    const pos = this.getActivePos();
    const dist = Math.hypot(pos.x - m.targetX, pos.z - m.targetZ);

    if (m.targetType === 'steal_vehicle') {
      if (this.missionStepProgress === 0 && this.currentVehicleId === 'veh_zorusso') {
        this.missionStepProgress = 1;
        this.waypoint = { x: -28, z: 54, label: 'Vice Customs Garajiga yetkazing' };
        this.reportCrime(2, 'Zorusso GPS Treker');
        this.showToast("Zorusso qo'lga kiritildi!", 'GPS-trekerni o‘chirish uchun Vice Customs garajiga boring!');
      } else if (
        this.missionStepProgress === 1 &&
        this.currentVehicleId === 'veh_zorusso' &&
        Math.hypot(pos.x + 28, pos.z - 54) < 12
      ) {
        this.completeActiveMission();
      }
    } else if (m.targetType === 'stealth_infiltrate') {
      if (dist < 10) {
        this.completeActiveMission();
      }
    } else if (m.targetType === 'heist_bank') {
      if (this.missionStepProgress === 0 && dist < 11) {
        this.missionStepProgress = 1;
        this.commitPoliceAlert(this.heistPlan.approach === 'stealth' ? 4 : 6);
        this.waypoint = { x: 22, z: 32, label: 'Key Lento Uyiga qoching' };
        this.showToast('Seyf ochildi!', '6 yulduzdan qochib Key Lento uyida kiyim almashtiring!');
      } else if (this.missionStepProgress === 1 && Math.hypot(pos.x - 22, pos.z - 32) < 10) {
        const finalCash = calculateHeistPayout(m.rewardCash, this.heistPlan, this.wantedStars);
        this.jason.cash += finalCash;
        this.lucia.cash += finalCash;
        this.wantedStars = 0;
        this.completedMissionIds.push(m.id);
        this.activeMission = null;
        this.waypoint = null;
        soundEngine.playCashChime();
        this.gameoverReason = 'heist_complete';
        this.setPhase('gameover');
      }
    }
  }

  private completeActiveMission() {
    const m = this.activeMission;
    if (!m) return;
    this.jason.cash += m.rewardCash;
    this.lucia.cash += m.rewardCash;
    this.completedMissionIds.push(m.id);
    soundEngine.playCashChime();
    this.showToast(`Missiya bajarildi: ${m.title}`, `+$${m.rewardCash.toLocaleString()} qo'shildi!`);
    this.socialFeed.unshift(
      createSocialPost(
        'Leonida Wire',
        '@leonida_wire',
        REGION_META[m.region].name,
        formatGameClock(this.gameHour),
        `${m.title} voqeasidan keyin shaharda shov-shuv ko'tarildi!`,
        'Yangilik'
      )
    );

    const next = MISSIONS.find((cand) => !this.completedMissionIds.includes(cand.id)) ?? null;
    this.activeMission = next;
    this.missionStepProgress = 0;
    this.waypoint = next ? { x: next.targetX, z: next.targetZ, label: next.title } : null;
  }

  private updateCamera(dt: number) {
    const pos = this.getActivePos();
    const isVeh = Boolean(this.currentVehicleId);
    const camDist = isVeh ? 9.5 : 4.8;
    const camHeight = isVeh ? 3.8 : this.stance === 'crawling' ? 1.4 : 2.35;

    const targetLookX = pos.x;
    const targetLookY = pos.y + (isVeh ? 1.4 : 1.5);
    const targetLookZ = pos.z;

    const desiredX = targetLookX - Math.sin(this.cameraYaw) * camDist;
    const desiredZ = targetLookZ - Math.cos(this.cameraYaw) * camDist;
    const groundAtCam = getGroundHeightAt(desiredX, desiredZ);
    const desiredY = Math.max(groundAtCam + 1.1, targetLookY + camHeight * this.cameraPitch * 2.2);

    const smooth = 1 - Math.exp(-9.5 * dt);
    _vec3A.set(desiredX, desiredY, desiredZ);
    this.camera.position.lerp(_vec3A, smooth);

    if (this.cameraTrauma > 0) {
      const shake = this.cameraTrauma * this.cameraTrauma * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.5);
    }

    _vec3B.set(targetLookX, targetLookY, targetLookZ);
    this.camera.lookAt(_vec3B);

    this.sunLight.position.set(pos.x + 55, 95, pos.z + 45);
    this.sunLight.target.position.set(pos.x, 0, pos.z);
  }

  private spawnBurst(x: number, y: number, z: number, color: number, count: number) {
    for (let i = 0; i < count; i++) {
      const p = this.particlePool[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % this.particlePool.length;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * 6;
      p.vy = 1.5 + Math.random() * 4;
      p.vz = (Math.random() - 0.5) * 6;
      p.life = 0.45;
      p.maxLife = 0.45;
      p.color = color;
    }
  }

  private updateParticles(dt: number) {
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy -= 9.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.life / p.maxLife;
      _mat4.makeTranslation(p.x, p.y, p.z);
      _mat4.scale(_vec3A.set(s, s, s));
      this.particleMesh.setMatrixAt(i, _mat4);
      this.particleMesh.setColorAt(i, _color.setHex(p.color));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  private isInsideCollider(x: number, z: number, radius: number): boolean {
    for (const c of this.world.colliders) {
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private isNearCollider(x: number, z: number, dist: number): boolean {
    return this.isInsideCollider(x, z, dist);
  }

  private findNearestVehicle(x: number, z: number, maxDist: number): VehicleSpec | null {
    let best: VehicleSpec | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = Math.hypot(v.x - x, v.z - z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private findNearestLocation(x: number, z: number, maxDist: number): WorldLocation | null {
    let best: WorldLocation | null = null;
    let bestD = maxDist;
    for (const loc of WORLD_LOCATIONS) {
      const d = Math.hypot(loc.x - x, loc.z - z);
      if (d < bestD) {
        bestD = d;
        best = loc;
      }
    }
    return best;
  }

  private findNearestEnterableBuilding(x: number, z: number): BuildingInfo | null {
    for (const b of this.buildings) {
      if (!b.enterable) continue;
      // Check doorway proximity around building perimeter
      const dx = Math.abs(x - b.x) - b.w / 2;
      const dz = Math.abs(z - b.z) - b.d / 2;
      if (dx < 3.4 && dz < 3.4) {
        return b;
      }
    }
    return null;
  }

  public pushHud(force = false) {
    if (!force) this.lastHudPush = performance.now();
    const pos = this.getActivePos();
    const regionId = getRegionAt(pos.x, pos.z);
    const inVeh = this.currentVehicleId
      ? this.vehicles.find((v) => v.id === this.currentVehicleId) ?? null
      : null;
    const nearbyVehicle = !inVeh ? this.findNearestVehicle(pos.x, pos.z, 5.5) : null;
    const nearbyLocation = !inVeh ? this.findNearestLocation(pos.x, pos.z, 7.5) : null;
    const nearbyBuilding = !inVeh ? this.findNearestEnterableBuilding(pos.x, pos.z) : null;
    const nearbyGasStation = GAS_STATIONS.some((g) => Math.hypot(g.x - pos.x, g.z - pos.z) < 9);

    let nearbyStealthPrompt: string | null = null;
    let nearbyBodyHidePrompt = false;
    if (!inVeh) {
      for (const a of this.actors) {
        if (!a.knockedOut && !a.hidden) {
          if (
            canStealthTakedown({
              playerX: pos.x,
              playerZ: pos.z,
              stance: this.stance,
              enemyX: a.x,
              enemyZ: a.z,
              enemyYaw: a.yaw,
              enemyAlerted: a.alerted,
            })
          ) {
            nearbyStealthPrompt = '[G] Orqadan yashirincha bo‘g‘ish';
            break;
          }
        }
        if (a.knockedOut && !a.hidden && Math.hypot(a.x - pos.x, a.z - pos.z) < 3.4) {
          nearbyBodyHidePrompt = true;
        }
      }
    }

    const compassMarkers: HudSnapshot['compassMarkers'] = [];
    if (this.waypoint) {
      const dMeters = Math.hypot(this.waypoint.x - pos.x, this.waypoint.z - pos.z);
      compassMarkers.push({
        id: 'wp',
        label: this.activeMission?.code ?? 'WP',
        bearingDeg: normalizeBearingDeg(pos.x, pos.z, this.waypoint.x, this.waypoint.z, this.cameraYaw),
        distanceMiles: `${(dMeters / 160).toFixed(2)} mi`,
        color: '#ff4d8d',
      });
    }
    WORLD_LOCATIONS.slice(0, 4).forEach((loc) => {
      const dMeters = Math.hypot(loc.x - pos.x, loc.z - pos.z);
      compassMarkers.push({
        id: loc.id,
        label: loc.icon === 'heist' ? '$' : loc.icon === 'home' ? 'U' : loc.icon[0].toUpperCase(),
        bearingDeg: normalizeBearingDeg(pos.x, pos.z, loc.x, loc.z, this.cameraYaw),
        distanceMiles: `${(dMeters / 160).toFixed(2)} mi`,
        color: loc.color,
      });
    });

    const minimapEntities: HudSnapshot['minimapEntities'] = [];
    this.vehicles.forEach((v) => {
      if (v.id !== this.currentVehicleId) {
        minimapEntities.push({ x: v.x, z: v.z, kind: 'vehicle', color: '#38bdf8' });
      }
    });
    this.policeCruisers.forEach((p) =>
      minimapEntities.push({ x: p.x, z: p.z, kind: 'police', color: '#ef4444' })
    );
    this.drones.forEach((d) =>
      minimapEntities.push({ x: d.x, z: d.z, kind: 'drone', color: '#a855f7' })
    );
    this.policeHelis.forEach((h) =>
      minimapEntities.push({ x: h.x, z: h.z, kind: 'heli', color: '#facc15' })
    );
    const partnerId: CharacterId = this.activeChar === 'jason' ? 'lucia' : 'jason';
    minimapEntities.push({
      x: this.charPos[partnerId].x,
      z: this.charPos[partnerId].z,
      kind: 'partner',
      color: '#ff4d8d',
    });

    const tactics = computeWantedTactics(this.wantedStars);

    this.callbacks.onHudUpdate({
      phase: this.phase,
      activeChar: this.activeChar,
      jason: { ...this.jason },
      lucia: { ...this.lucia },
      stance: this.stance,
      inCover: this.inCover,
      wantedStars: this.wantedStars,
      policeAlertLabel: tactics.alertLabel,
      policeMemory: { ...this.policeMemory },
      witnessAlert: this.witnessAlert ? { ...this.witnessAlert } : null,
      activeDrones: this.drones.length,
      activeHelis: this.policeHelis.length,
      weather: this.weather,
      regionId,
      regionName: REGION_META[regionId].name,
      gameTimeStr: formatGameClock(this.gameHour),
      gameHour: this.gameHour,
      playerX: pos.x,
      playerZ: pos.z,
      playerYaw: this.cameraYaw,
      inVehicle: inVeh ? { ...inVeh, trunkWeapons: [...inVeh.trunkWeapons] } : null,
      nearbyVehicle: nearbyVehicle ? { ...nearbyVehicle, trunkWeapons: [...nearbyVehicle.trunkWeapons] } : null,
      nearbyLocation,
      nearbyBuilding,
      insideBuilding: this.insideBuilding,
      nearbyGasStation,
      nearbyStealthPrompt,
      nearbyBodyHidePrompt,
      nearbyFridgePrompt: nearbyBuilding?.buildingType === 'safehouse',
      activeWeapon: { ...this.weapons[this.activeWeaponIdx] },
      weapons: this.weapons.map((w) => ({ ...w })),
      activeMission: this.activeMission,
      completedMissionIds: [...this.completedMissionIds],
      waypoint: this.waypoint,
      activeCall: this.activeCall,
      toastText: this.toastText,
      toastTitle: this.toastTitle,
      specialActive: this.specialActive,
      specialRemaining: Math.max(0, this.specialTimer),
      compassMarkers,
      heistPlan: { ...this.heistPlan },
      properties: this.properties.map((p) => ({ ...p })),
      buildings: this.buildings.map((b) => ({ ...b })),
      socialFeed: [...this.socialFeed],
      fishCaught: this.fishCaught,
      gymReps: this.gymReps,
      enemiesEliminated: this.enemiesEliminated,
      stealthedCount: this.stealthedCount,
      bodiesHidden: this.bodiesHidden,
      minimapEntities,
      gameoverReason: this.gameoverReason,
    });
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.dispose();
  }
}
