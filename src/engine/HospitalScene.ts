import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  distance2D,
  getFloorHeightAt,
  resolveEntityCollision,
} from '../game/collision';
import {
  createInitialDoors,
  createInitialItems,
  EXIT_GATE_POS,
  GENERATOR_POS,
  getZoneAtPosition,
  MAP_WALLS,
  PLAYER_SPAWN,
  RAMPS,
} from '../game/mapData';
import { createInitialMonster, stepMonsterAI, type MonsterActor } from '../game/monsterAI';
import { applyGeneratorRepair, GENERATOR_PARTS_REQUIRED } from '../game/rules';
import type {
  DoorDef,
  GraphicsQuality,
  JumpscareEvent,
  JumpscareKind,
  MonsterNetState,
  PlayerAnimState,
  RemotePlayerState,
  WorldItem,
} from '../game/types';
import type { HorrorAudioEngine } from './audio';
import {
  animateSurvivorRig,
  animateWatcherRig,
  createCrowRig,
  createGeneratorGroup,
  createHospitalBedGroup,
  createItemPickupGroup,
  createSurvivorRig,
  createWatcherRig,
  createWheelchairGroup,
  type CrowRig,
  type SurvivorRig,
  type WatcherRig,
} from './models';
import { createHospitalTextures, type HospitalTextureSet } from './textures';

export type SceneMode = 'title' | 'lobby' | 'playing';

export interface InputSnapshot {
  moveX: number; // -1 left .. +1 right
  moveY: number; // +1 forward .. -1 backward
  sprint: boolean;
  crouch: boolean;
  jumpPressed: boolean;
  interactPressed: boolean;
  flashlightPressed: boolean;
  radioPressed: boolean;
}

export interface HudSnapshot {
  hp: number;
  stamina: number;
  battery: number;
  flashlightOn: boolean;
  zoneLabel: string;
  partsInBag: number;
  partsInstalled: number;
  partsRequired: number;
  exitUnlocked: boolean;
  medkits: number;
  batteries: number;
  hasRadio: boolean;
  cluesFound: number;
  keysOwned: string[];
  interactPrompt: string | null;
  elapsedSeconds: number;
  monsterDistance: number;
  crouching: boolean;
  alive: boolean;
}

export interface HospitalSceneCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onNotice: (text: string) => void;
  onJumpscare: (event: JumpscareEvent) => void;
  onMatchEnd: (outcome: 'escaped' | 'caught', elapsed: number, partsFound: number, cluesFound: number) => void;
  onSendPlayerUpdate?: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    anim: PlayerAnimState;
    noiseLevel: number;
  }) => void;
  onSendInteract?: (kind: 'item' | 'door' | 'generator' | 'exit', targetId?: string) => void;
}

const _dummy = new THREE.Object3D();

export function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class HospitalSceneEngine {
  private container: HTMLElement;
  private audio: HorrorAudioEngine;
  private callbacks: HospitalSceneCallbacks;
  public readonly isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: HospitalTextureSet;
  private clock = new THREE.Clock();

  private mode: SceneMode = 'title';
  private paused = false;
  private isMultiplayer = false;
  private quality: GraphicsQuality = 'HIGH';

  private frameId = 0;
  private disposed = false;
  private totalElapsed = 0;
  private lastHudPush = 0;
  private lastNetPush = 0;

  // Lighting & Atmosphere
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private lobbyFlickerLight!: THREE.PointLight;
  private corridorFlickerLight!: THREE.PointLight;
  private basementLight!: THREE.PointLight;
  private lightningLight!: THREE.PointLight;
  private exteriorPorchLight!: THREE.PointLight;
  private exteriorSignMat!: THREE.MeshStandardMaterial;
  private flashlight!: THREE.SpotLight;
  private flashlightTarget = new THREE.Object3D();
  private fog!: THREE.FogExp2;

  // Dynamic visual elements
  private rainPoints!: THREE.Points;
  private rainPositions!: Float32Array;
  private rainCount = 600;
  private dustPoints!: THREE.Points;
  private floorFogSheets: THREE.Mesh[] = [];
  private crows: CrowRig[] = [];
  private lobbySurvivor!: SurvivorRig;
  private lobbyWatcher!: WatcherRig;
  private lobbyWheelchair!: THREE.Group;
  private lobbyClockHourHand!: THREE.Mesh;
  private lobbyClockSecondHand!: THREE.Mesh;
  private lobbyClockMinuteHand!: THREE.Mesh;
  private lobbyShadowFigure!: THREE.Group;
  private lobbyDoorMesh!: THREE.Mesh;
  private generatorRig!: { group: THREE.Group; wheel: THREE.Mesh; beacon: THREE.Mesh };

  // Gameplay state
  private doors: DoorDef[] = [];
  private doorMeshes = new Map<string, THREE.Group>();
  private items: WorldItem[] = [];
  private itemMeshes = new Map<string, THREE.Group>();
  private monster: MonsterActor = createInitialMonster();
  private monsterRig!: WatcherRig;
  private remoteRigs = new Map<string, SurvivorRig>();
  private remoteTargets = new Map<string, RemotePlayerState>();

  // Local player physics & inventory
  private playerPos = { x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, z: PLAYER_SPAWN.z };
  private velocityY = 0;
  private grounded = true;
  private yaw = 0;
  private pitch = 0;
  private hp = 100;
  private stamina = 100;
  private battery = 100;
  private flashlightOn = true;
  private alive = true;
  private hurtTimer = 0;
  private shakeTrauma = 0;
  private matchElapsed = 0;
  private partsInBag = 0;
  private partsInstalled = 0;
  private exitUnlocked = false;
  private medkits = 0;
  private batteries = 0;
  private hasRadio = false;
  private cluesFound = 0;
  private keysOwned: string[] = [];
  private lastJumpscareAt = -20;
  private blackoutTimer = 0;
  private lightningTimer = 4;
  private lastLightningFlash = 0;
  private matchEndedFlag = false;

  private input: InputSnapshot = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    crouch: false,
    jumpPressed: false,
    interactPressed: false,
    flashlightPressed: false,
    radioPressed: false,
  };

  constructor(
    container: HTMLElement,
    audio: HorrorAudioEngine,
    callbacks: HospitalSceneCallbacks,
    initialQuality: GraphicsQuality = 'HIGH'
  ) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;
    this.quality = initialQuality;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x06080b);
    this.fog = new THREE.FogExp2(0x06080b, 0.045);
    this.scene.fog = this.fog;

    const aspect = (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight || 1);
    this.camera = new THREE.PerspectiveCamera(72, aspect, 0.1, 140);

    // Studio environment map for realistic PBR reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.textures = createHospitalTextures(this.renderer.capabilities.getMaxAnisotropy());

    this.buildLighting();
    this.buildHospitalEnvironment();
    this.buildLobbyShowcaseActors();
    this.buildRainAndDust();
    this.buildGameplayActors();
    this.applyQuality(this.quality);
    this.setMode('title');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    this.startLoop();
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight || 1;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public setCallbacks(cb: HospitalSceneCallbacks): void {
    this.callbacks = cb;
  }

  public setMode(mode: SceneMode): void {
    this.mode = mode;
    if (mode === 'title') {
      this.scene.background = new THREE.Color(0x0b121b);
      this.fog.color.setHex(0x0b121b);
      this.fog.density = 0.015;
      this.keyLight.intensity = 2.0;
      this.hemiLight.intensity = 0.95;
      if (this.exteriorPorchLight) this.exteriorPorchLight.intensity = 16;
      this.lobbySurvivor.group.visible = false;
      this.monsterRig.group.visible = false;
      this.flashlight.intensity = 0;
    } else if (mode === 'lobby') {
      this.scene.background = new THREE.Color(0x06080b);
      this.fog.color.setHex(0x06080b);
      this.fog.density = 0.036;
      this.keyLight.intensity = 1.05;
      this.hemiLight.intensity = 0.72;
      if (this.exteriorPorchLight) this.exteriorPorchLight.intensity = 4;
      this.lobbySurvivor.group.visible = true;
      this.monsterRig.group.visible = false;
      this.flashlight.intensity = 0;
    } else {
      this.scene.background = new THREE.Color(0x06080b);
      this.fog.color.setHex(0x06080b);
      this.fog.density = this.quality === 'LOW' ? 0.052 : 0.044;
      this.keyLight.intensity = 0.95;
      this.hemiLight.intensity = 0.65;
      if (this.exteriorPorchLight) this.exteriorPorchLight.intensity = 4;
      this.lobbySurvivor.group.visible = false;
      this.lobbyWatcher.group.visible = false;
      this.monsterRig.group.visible = true;
    }
    for (const sheet of this.floorFogSheets) {
      sheet.visible = mode === 'lobby';
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public setLobbyCharacter(characterId: string): void {
    const pos = this.lobbySurvivor.group.position.clone();
    const rot = this.lobbySurvivor.group.rotation.y;
    this.scene.remove(this.lobbySurvivor.group);
    this.lobbySurvivor = createSurvivorRig(characterId, true);
    this.lobbySurvivor.group.position.copy(pos);
    this.lobbySurvivor.group.rotation.y = rot;
    this.lobbySurvivor.group.visible = this.mode === 'lobby';
    this.scene.add(this.lobbySurvivor.group);
  }

  public applyQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.rainCount = 180;
    } else {
      const dpr = window.devicePixelRatio || 1;
      if (quality === 'LOW') {
        this.renderer.setPixelRatio(Math.min(dpr, 0.85));
        this.renderer.shadowMap.enabled = false;
        this.rainCount = 160;
      } else if (quality === 'MEDIUM') {
        this.renderer.setPixelRatio(Math.min(dpr, 1.15));
        this.renderer.shadowMap.enabled = true;
        this.rainCount = 380;
      } else if (quality === 'HIGH') {
        this.renderer.setPixelRatio(Math.min(dpr, 1.6));
        this.renderer.shadowMap.enabled = true;
        this.rainCount = 700;
      } else {
        this.renderer.setPixelRatio(Math.min(dpr, 2.0));
        this.renderer.shadowMap.enabled = true;
        this.rainCount = 1100;
      }
    }
    if (this.rainPoints) {
      this.rainPoints.geometry.setDrawRange(0, this.rainCount);
    }
  }

  public startMatch(params: {
    multiplayer: boolean;
    doors?: DoorDef[];
    items?: WorldItem[];
    monster?: MonsterNetState;
  }): void {
    this.isMultiplayer = params.multiplayer;
    this.doors = params.doors ? params.doors.map((d) => ({ ...d })) : createInitialDoors();
    this.items = params.items ? params.items.map((i) => ({ ...i })) : createInitialItems();
    this.monster = createInitialMonster();
    if (params.monster) {
      this.monster.x = params.monster.x;
      this.monster.y = params.monster.y;
      this.monster.z = params.monster.z;
      this.monster.yaw = params.monster.yaw;
      this.monster.state = params.monster.state;
      this.monster.visibleInFog = params.monster.visibleInFog;
    }

    this.playerPos = { x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, z: PLAYER_SPAWN.z };
    this.velocityY = 0;
    this.grounded = true;
    this.yaw = 0;
    this.pitch = 0;
    this.hp = 100;
    this.stamina = 100;
    this.battery = 100;
    this.flashlightOn = true;
    this.alive = true;
    this.hurtTimer = 0;
    this.shakeTrauma = 0;
    this.matchElapsed = 0;
    this.partsInBag = 0;
    this.partsInstalled = 0;
    this.exitUnlocked = false;
    this.medkits = 0;
    this.batteries = 0;
    this.hasRadio = false;
    this.cluesFound = 0;
    this.keysOwned = [];
    this.lastJumpscareAt = -15;
    this.matchEndedFlag = false;
    this.paused = false;

    this.rebuildDoorsAndItemsMeshes();
    this.clearRemotePlayers();
    this.setMode('playing');
    this.pushHud(true);
  }

  public applyServerSync(payload: {
    matchElapsed: number;
    localPlayerId: string | null;
    players: RemotePlayerState[];
    monster: MonsterNetState;
  }): void {
    if (!this.isMultiplayer) return;
    this.matchElapsed = payload.matchElapsed;

    // Monster interpolation targets
    this.monster.x = payload.monster.x;
    this.monster.y = payload.monster.y;
    this.monster.z = payload.monster.z;
    this.monster.yaw = payload.monster.yaw;
    this.monster.state = payload.monster.state;
    this.monster.visibleInFog = payload.monster.visibleInFog;

    const seenIds = new Set<string>();
    for (const p of payload.players) {
      if (p.id === payload.localPlayerId) {
        // Reconcile HP and alive state from server
        if (p.hp < this.hp) {
          this.hurtTimer = 0.55;
          this.shakeTrauma = 0.85;
          this.audio.playJumpscare();
        }
        this.hp = p.hp;
        this.alive = p.alive;
        continue;
      }
      seenIds.add(p.id);
      this.remoteTargets.set(p.id, p);
      if (!this.remoteRigs.has(p.id)) {
        const rig = createSurvivorRig(p.characterId, false);
        rig.group.position.set(p.x, p.y, p.z);
        this.scene.add(rig.group);
        this.remoteRigs.set(p.id, rig);
      }
    }

    for (const [id, rig] of this.remoteRigs.entries()) {
      if (!seenIds.has(id)) {
        this.scene.remove(rig.group);
        this.remoteRigs.delete(id);
        this.remoteTargets.delete(id);
      }
    }
  }

  public onServerItemCollected(itemId: string): void {
    const item = this.items.find((i) => i.id === itemId);
    if (item) item.collected = true;
    const mesh = this.itemMeshes.get(itemId);
    if (mesh) mesh.visible = false;
  }

  public onServerDoorToggled(doorId: string, isOpen: boolean, locked: boolean): void {
    const door = this.doors.find((d) => d.id === doorId);
    if (door) {
      door.isOpen = isOpen;
      door.locked = locked;
      this.audio.playDoorCreak();
    }
  }

  public onServerGeneratorUpdated(partsInstalled: number, exitUnlocked: boolean): void {
    this.partsInstalled = partsInstalled;
    this.exitUnlocked = exitUnlocked;
    if (exitUnlocked) {
      const gate = this.doors.find((d) => d.id === 'door_exit_gate');
      if (gate) {
        gate.locked = false;
        gate.isOpen = true;
      }
      this.callbacks.onNotice('GENERATOR ONLINE — Escape Gate in the Foggy Forest is OPEN!');
    }
  }

  public addLookDelta(dx: number, dy: number): void {
    if (this.mode !== 'playing' || this.paused) return;
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.25, 1.25);
  }

  public setInputState(next: Partial<InputSnapshot>): void {
    if (next.moveX !== undefined) this.input.moveX = next.moveX;
    if (next.moveY !== undefined) this.input.moveY = next.moveY;
    if (next.sprint !== undefined) this.input.sprint = next.sprint;
    if (next.crouch !== undefined) this.input.crouch = next.crouch;
    if (next.jumpPressed) this.input.jumpPressed = true;
    if (next.interactPressed) this.input.interactPressed = true;
    if (next.flashlightPressed) this.input.flashlightPressed = true;
    if (next.radioPressed) this.input.radioPressed = true;
  }

  public useMedkit(): boolean {
    if (this.medkits <= 0 || this.hp >= 100 || !this.alive) return false;
    this.medkits -= 1;
    this.hp = Math.min(100, this.hp + 45);
    this.audio.playPickup();
    this.callbacks.onNotice('Used Trauma Medkit (+45 HP)');
    this.pushHud(true);
    return true;
  }

  public useBattery(): boolean {
    if (this.batteries <= 0 || this.battery >= 99) return false;
    this.batteries -= 1;
    this.battery = Math.min(100, this.battery + 55);
    this.audio.playClick();
    this.callbacks.onNotice('Replaced Flashlight Cells (+55% Battery)');
    this.pushHud(true);
    return true;
  }

  public useRadio(): void {
    if (!this.hasRadio) return;
    this.audio.playRadioStatic();
    const dist = Math.round(distance2D(this.playerPos.x, this.playerPos.z, this.monster.x, this.monster.z));
    this.callbacks.onNotice(`Radio Scan: The Watcher detected ~${dist}m away (${this.monster.state}).`);
  }

  private buildLighting(): void {
    // Cool moonlight fill + warm key contrast
    this.hemiLight = new THREE.HemisphereLight(0x475e75, 0x111417, 0.65);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xaec8e5, 0.95);
    this.keyLight.position.set(22, 34, 18);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -35;
    this.keyLight.shadow.camera.right = 35;
    this.keyLight.shadow.camera.top = 35;
    this.keyLight.shadow.camera.bottom = -35;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    // Hospital flickering fluorescent & warning lights (kept <= 4 active PointLights)
    this.lobbyFlickerLight = new THREE.PointLight(0x9be2cc, 8.5, 22, 1.6);
    this.lobbyFlickerLight.position.set(0, 3.6, 11);
    this.scene.add(this.lobbyFlickerLight);

    this.corridorFlickerLight = new THREE.PointLight(0xd96045, 5.2, 20, 1.7);
    this.corridorFlickerLight.position.set(0, 3.5, -6);
    this.scene.add(this.corridorFlickerLight);

    this.basementLight = new THREE.PointLight(0xc2410c, 7.5, 18, 1.6);
    this.basementLight.position.set(0, -0.8, -26);
    this.scene.add(this.basementLight);

    this.lightningLight = new THREE.PointLight(0xdbeafe, 0, 85, 1.2);
    this.lightningLight.position.set(-14, 12, 22);
    this.scene.add(this.lightningLight);

    // Exterior hospital entrance porch spotlight (illuminates facade during opening cinematic)
    this.exteriorPorchLight = new THREE.PointLight(0xd8e6e8, 16, 36, 1.4);
    this.exteriorPorchLight.position.set(0, 4.4, 23.2);
    this.scene.add(this.exteriorPorchLight);

    // Player camera flashlight
    this.scene.add(this.flashlightTarget);
    this.flashlight = new THREE.SpotLight(0xfff0d1, 42, 34, Math.PI / 5.4, 0.55, 1.4);
    this.flashlight.target = this.flashlightTarget;
    this.scene.add(this.flashlight);
  }

  private buildHospitalEnvironment(): void {
    // 1. Extended Outdoor Terrain & Wet Courtyard Floor
    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.textures.asphaltColor,
      color: 0xffffff,
      roughness: 0.42, // wet sheen
      metalness: 0.12,
    });
    const terrain = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), terrainMat);
    terrain.rotation.x = -Math.PI / 2;
    terrain.position.y = -0.02;
    terrain.receiveShadow = true;
    this.scene.add(terrain);

    // 2. Interior Hospital Tile Floor (offset +0.02m above terrain so zero Z-fighting)
    const floorMat = new THREE.MeshStandardMaterial({
      map: this.textures.floorColor,
      bumpMap: this.textures.floorBump,
      bumpScale: 0.03,
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.08,
    });
    // South Lobby + Wings (z in [-22, 20], x in [-24, 24]) — leave stair hole open at x[-2.6, 2.6], z[-20, -12]
    const makeFloorSlab = (minX: number, maxX: number, minZ: number, maxZ: number, y = 0) => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), floorMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set((minX + maxX) * 0.5, y, (minZ + maxZ) * 0.5);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    makeFloorSlab(-24, 24, -12, 20, 0);
    makeFloorSlab(-24, -2.5, -22, -12, 0);
    makeFloorSlab(2.5, 24, -22, -12, 0);
    makeFloorSlab(-2.5, 2.5, -22, -20, 0);
    // Basement floor
    makeFloorSlab(-8, 8, -32, -20, -3.2);

    // Basement Staircase Ramp Mesh
    for (const ramp of RAMPS) {
      const steps = 14;
      const stepMat = new THREE.MeshStandardMaterial({ color: 0x2b3133, roughness: 0.85 });
      for (let i = 0; i < steps; i++) {
        const t = i / (steps - 1);
        const sz = THREE.MathUtils.lerp(ramp.startZ, ramp.endZ, t);
        const sy = THREE.MathUtils.lerp(ramp.startY, ramp.endY, t);
        const stepMesh = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.25, 0.72), stepMat);
        stepMesh.position.set(0, sy - 0.12, sz);
        stepMesh.receiveShadow = true;
        this.scene.add(stepMesh);
      }
    }

    // 3. Hospital Ceiling
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x1c2223, roughness: 0.9 });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(48.5, 42.5), ceilMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 4.22, -1);
    this.scene.add(ceiling);

    // Exterior Second Story Facade (visual landmark for opening cinematic)
    const facadeMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallColor,
      bumpMap: this.textures.wallBump,
      bumpScale: 0.05,
      color: 0xffffff,
      roughness: 0.88,
    });
    const upperBlock = new THREE.Mesh(new THREE.BoxGeometry(48.8, 5.2, 42.6), facadeMat);
    upperBlock.position.set(0, 6.8, -1);
    upperBlock.castShadow = true;
    this.scene.add(upperBlock);

    // Glowing Flickering Hospital Sign & Entrance Canopy on South Facade
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(9.6, 1.3, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x14171a, roughness: 0.5, metalness: 0.4 })
    );
    signBoard.position.set(0, 5.5, 20.5);
    this.scene.add(signBoard);
    this.exteriorSignMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xb91c1c,
      emissiveIntensity: 2.6,
    });
    const signBar = new THREE.Mesh(
      new THREE.BoxGeometry(8.8, 0.24, 0.35),
      this.exteriorSignMat
    );
    signBar.position.set(0, 5.5, 20.55);
    this.scene.add(signBar);

    // Hospital Entrance Canopy & Pillars
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1e2429, roughness: 0.75, metalness: 0.25 });
    const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.32, 3.2), canopyMat);
    canopyRoof.position.set(0, 3.9, 21.8);
    this.scene.add(canopyRoof);
    for (const px of [-3.5, 3.5]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.9, 0.45), canopyMat);
      pillar.position.set(px, 1.95, 23.1);
      this.scene.add(pillar);
    }

    // Lit & Barred Exterior Hospital Windows along South Facade
    const extWinGlassMat = new THREE.MeshStandardMaterial({
      color: 0x284147,
      emissive: 0x1e383f,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    });
    const extWinDarkMat = new THREE.MeshStandardMaterial({
      color: 0x0b1014,
      emissive: 0x071014,
      emissiveIntensity: 0.4,
      roughness: 0.3,
    });
    const extWinFrameMat = new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: 0.7, metalness: 0.4 });
    const windowXs = [-16, -9.5, 9.5, 16];
    windowXs.forEach((wx, idx) => {
      // Ground & 2nd floor exterior windows
      for (const [wy, lit] of [[2.2, idx % 2 === 0], [6.6, idx % 2 === 1]] as [number, boolean][]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 0.18), extWinFrameMat);
        frame.position.set(wx, wy, 20.42);
        const glass = new THREE.Mesh(
          new THREE.PlaneGeometry(2.3, 1.6),
          lit ? extWinGlassMat : extWinDarkMat
        );
        glass.position.set(wx, wy, 20.52);
        this.scene.add(frame, glass);
      }
    });

    // 4. All Solid Walls from MAP_WALLS
    const wallMat = new THREE.MeshStandardMaterial({
      map: this.textures.wallColor,
      bumpMap: this.textures.wallBump,
      bumpScale: 0.04,
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.05,
    });
    const fenceMat = new THREE.MeshStandardMaterial({
      color: 0x1b2024,
      metalness: 0.75,
      roughness: 0.45,
    });
    const doorFrameMat = new THREE.MeshStandardMaterial({
      color: 0x20272c,
      roughness: 0.65,
      metalness: 0.35,
    });

    for (const w of MAP_WALLS) {
      const sx = w.maxX - w.minX;
      const sy = w.maxY - w.minY;
      const sz = w.maxZ - w.minZ;
      const mat = w.id.startsWith('forest_fence') || w.id.startsWith('forest_side') ? fenceMat : wallMat;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
      mesh.position.set((w.minX + w.maxX) * 0.5, (w.minY + w.maxY) * 0.5, (w.minZ + w.maxZ) * 0.5);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    }

    // 4b. Architectural Doorway Lintels & Steel Jambs
    for (const d of createInitialDoors()) {
      if (d.id === 'door_exit_gate') {
        for (const gx of [-3.05, 3.05]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), fenceMat);
          post.position.set(gx, 1.8, d.z);
          this.scene.add(post);
        }
        const arch = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.35, 0.45), fenceMat);
        arch.position.set(0, 3.55, d.z);
        this.scene.add(arch);
        continue;
      }

      const lintelH = Math.max(0.4, 4.2 - d.height);
      const lintelY = d.height + lintelH * 0.5;
      const span = d.width + 0.35;
      const wallThick = 0.8;
      const lintelGeo =
        d.axis === 'x'
          ? new THREE.BoxGeometry(span, lintelH, wallThick)
          : new THREE.BoxGeometry(wallThick, lintelH, span);
      const lintel = new THREE.Mesh(lintelGeo, wallMat);
      lintel.position.set(d.x, lintelY, d.z);
      lintel.castShadow = true;
      lintel.receiveShadow = true;
      this.scene.add(lintel);

      // Doorway side jambs + top frame header
      const halfW = d.width * 0.5 + 0.06;
      const jambGeo =
        d.axis === 'x'
          ? new THREE.BoxGeometry(0.14, d.height + 0.05, 0.92)
          : new THREE.BoxGeometry(0.92, d.height + 0.05, 0.14);
      const headerGeo =
        d.axis === 'x'
          ? new THREE.BoxGeometry(d.width + 0.24, 0.14, 0.92)
          : new THREE.BoxGeometry(0.92, 0.14, d.width + 0.24);
      const j1 = new THREE.Mesh(jambGeo, doorFrameMat);
      const j2 = new THREE.Mesh(jambGeo, doorFrameMat);
      const hdr = new THREE.Mesh(headerGeo, doorFrameMat);
      if (d.axis === 'x') {
        j1.position.set(d.x - halfW, d.height * 0.5, d.z);
        j2.position.set(d.x + halfW, d.height * 0.5, d.z);
      } else {
        j1.position.set(d.x, d.height * 0.5, d.z - halfW);
        j2.position.set(d.x, d.height * 0.5, d.z + halfW);
      }
      hdr.position.set(d.x, d.height + 0.04, d.z);
      this.scene.add(j1, j2, hdr);
    }

    // 5. Hospital Props (Beds, Operating Table, Storage Crates, Generator, Forest Trees)
    const bedPositions: [number, number, number][] = [
      [14, 5.5, 0],
      [20, 5.5, 0],
      [14, -2, Math.PI],
      [-15, -18, Math.PI / 2],
      [-15, -12, Math.PI / 2],
    ];
    for (const [bx, bz, rot] of bedPositions) {
      const bed = createHospitalBedGroup();
      bed.position.set(bx, 0, bz);
      bed.rotation.y = rot;
      this.scene.add(bed);
    }

    // Operating Table + Overhead Surgical Lamp in Operating Theater
    const opTable = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.85, 2.3),
      new THREE.MeshStandardMaterial({ color: 0x677278, metalness: 0.82, roughness: 0.25 })
    );
    opTable.position.set(-15, 0.425, 2);
    opTable.castShadow = true;
    this.scene.add(opTable);

    // Storage Crates
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x45392a, roughness: 0.9 });
    for (const [cx, cz] of [[18, -18], [20, -16], [12, -19], [-18, 7]]) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.2, 1.3), crateMat);
      crate.position.set(cx, 0.6, cz);
      crate.castShadow = true;
      this.scene.add(crate);
    }

    // Generator in Basement
    this.generatorRig = createGeneratorGroup();
    this.generatorRig.group.position.set(GENERATOR_POS.x, GENERATOR_POS.y, GENERATOR_POS.z);
    this.scene.add(this.generatorRig.group);

    // Instanced Foggy Forest Pine Trees outside backyard (x/z outside hospital)
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 4.2, 7);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x241d17, roughness: 0.95 });
    const crownGeo = new THREE.ConeGeometry(2.1, 6.2, 7);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x13221c, roughness: 0.9 });

    const treeCoords: [number, number][] = [];
    for (let i = 0; i < 64; i++) {
      const angle = (i / 64) * Math.PI * 2;
      const radius = 32 + (i % 5) * 4.5;
      const tx = Math.cos(angle) * radius * 1.25;
      const tz = -15 + Math.sin(angle) * radius * 1.1;
      if (Math.abs(tx) < 27 && tz > -25 && tz < 25) continue;
      if (Math.abs(tx) < 12 && tz > 18) continue; // keep south entrance approach clear
      if (Math.abs(tx) < 4.5 && tz < -30) continue; // keep exit path clear
      treeCoords.push([tx, tz]);
    }

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCoords.length);
    treeCoords.forEach(([tx, tz], idx) => {
      const sc = 0.85 + (idx % 4) * 0.14;
      _dummy.position.set(tx, 2.1 * sc, tz);
      _dummy.scale.set(sc, sc, sc);
      _dummy.rotation.y = idx * 0.7;
      _dummy.updateMatrix();
      trunks.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(tx, 5.4 * sc, tz);
      _dummy.updateMatrix();
      crowns.setMatrixAt(idx, _dummy.matrix);
    });
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    this.scene.add(trunks, crowns);

    // 6. Crows for Opening Cinematic
    for (let i = 0; i < 12; i++) {
      const crow = createCrowRig();
      crow.group.position.set(-14 + i * 2.5, 8.5 + (i % 3) * 1.4, 21 + (i % 4) * 1.2);
      this.scene.add(crow.group);
      this.crows.push(crow);
    }
  }

  private buildLobbyShowcaseActors(): void {
    // 1. Player 3D Survivor standing in the Hospital Lobby facing the camera
    this.lobbySurvivor = createSurvivorRig('survivor_jacket', true);
    this.lobbySurvivor.group.position.set(-2.1, 0, 10.8);
    this.lobbySurvivor.group.rotation.y = -0.38;
    this.scene.add(this.lobbySurvivor.group);

    // 2. Rolling Wheelchair clearly framed on right of lobby
    this.lobbyWheelchair = createWheelchairGroup();
    this.lobbyWheelchair.position.set(2.4, 0, 10.4);
    this.lobbyWheelchair.rotation.y = -0.55;
    this.scene.add(this.lobbyWheelchair);

    // 3. Detailed Ticking Wall Clock on Reception Wall
    const clockGroup = new THREE.Group();
    clockGroup.position.set(-3.8, 2.65, 4.46);
    const bezel = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.055, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0x3b2f26, metalness: 0.7, roughness: 0.35 })
    );
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(0.43, 0.43, 0.06, 22),
      new THREE.MeshStandardMaterial({ color: 0xb7beb9, roughness: 0.65 })
    );
    face.rotation.x = Math.PI / 2;
    clockGroup.add(face, bezel);

    const tickMat = new THREE.MeshBasicMaterial({ color: 0x1d2326 });
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.07, 0.02), tickMat);
      tick.position.set(Math.sin(angle) * 0.35, Math.cos(angle) * 0.35, 0.04);
      tick.rotation.z = -angle;
      clockGroup.add(tick);
    }
    const handMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    this.lobbyClockHourHand = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.19, 0.02), handMat);
    this.lobbyClockHourHand.geometry.translate(0, 0.08, 0);
    this.lobbyClockHourHand.position.z = 0.048;
    this.lobbyClockMinuteHand = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.29, 0.02), handMat);
    this.lobbyClockMinuteHand.geometry.translate(0, 0.12, 0);
    this.lobbyClockMinuteHand.position.z = 0.054;
    this.lobbyClockSecondHand = new THREE.Mesh(
      new THREE.BoxGeometry(0.015, 0.33, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x9e1b1b })
    );
    this.lobbyClockSecondHand.geometry.translate(0, 0.14, 0);
    this.lobbyClockSecondHand.position.z = 0.06;
    clockGroup.add(this.lobbyClockHourHand, this.lobbyClockMinuteHand, this.lobbyClockSecondHand);
    this.scene.add(clockGroup);

    // 3b. Lobby Courtyard Rain Window on Reception Partition (rain & storm flashes visible through glass)
    const lobbyWindowGroup = new THREE.Group();
    lobbyWindowGroup.position.set(5.1, 2.15, 4.46);
    const wFrame = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 2.0, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x1b2126, roughness: 0.6, metalness: 0.4 })
    );
    const wGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 1.7),
      new THREE.MeshStandardMaterial({
        color: 0x1f3642,
        emissive: 0x10222b,
        emissiveIntensity: 1.2,
        roughness: 0.15,
        metalness: 0.3,
      })
    );
    wGlass.position.z = 0.07;
    lobbyWindowGroup.add(wFrame, wGlass);
    for (const mx of [-0.7, 0, 0.7]) {
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 1.72, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x14181b })
      );
      bar.position.set(mx, 0, 0.085);
      lobbyWindowGroup.add(bar);
    }
    this.scene.add(lobbyWindowGroup);

    // 3c. Gliding Floor Fog Sheets in Lobby
    const fogCanvas = document.createElement('canvas');
    fogCanvas.width = 128;
    fogCanvas.height = 128;
    const fctx = fogCanvas.getContext('2d')!;
    const grad = fctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(180, 200, 206, 0.24)');
    grad.addColorStop(0.55, 'rgba(130, 155, 165, 0.10)');
    grad.addColorStop(1, 'rgba(100, 120, 130, 0)');
    fctx.fillStyle = grad;
    fctx.fillRect(0, 0, 128, 128);
    const fogTex = new THREE.CanvasTexture(fogCanvas);
    const fogSheetMat = new THREE.MeshBasicMaterial({
      map: fogTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    });
    const sheetOffsets: [number, number, number][] = [
      [-2.8, 0.16, 11.5],
      [1.8, 0.22, 9.2],
      [-0.4, 0.18, 7.2],
      [3.5, 0.24, 12.2],
    ];
    for (const [fx, fy, fz] of sheetOffsets) {
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(7.5, 5.5), fogSheetMat);
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.set(fx, fy, fz);
      this.scene.add(sheet);
      this.floorFogSheets.push(sheet);
    }

    // 4. Mysterious passing shadow figure
    this.lobbyShadowFigure = new THREE.Group();
    const shadowBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.35, 1.9, 8),
      new THREE.MeshBasicMaterial({ color: 0x030405, transparent: true, opacity: 0.72 })
    );
    shadowBody.position.y = 0.95;
    this.lobbyShadowFigure.add(shadowBody);
    this.lobbyShadowFigure.position.set(0, 0, 1.5);
    this.scene.add(this.lobbyShadowFigure);

    // 5. Self-swinging decorative lobby side door
    this.lobbyDoorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.4, 2.7, 0.08),
      new THREE.MeshStandardMaterial({ map: this.textures.woodDoorColor, roughness: 0.7 })
    );
    this.lobbyDoorMesh.geometry.translate(0.7, 1.35, 0);
    this.lobbyDoorMesh.position.set(6.8, 0, 5.2);
    this.scene.add(this.lobbyDoorMesh);

    // 6. Monster Silhouette in Hallway during Lobby
    this.lobbyWatcher = createWatcherRig();
    this.lobbyWatcher.group.position.set(0, 0, -4);
    this.scene.add(this.lobbyWatcher.group);
  }

  private buildRainAndDust(): void {
    const maxRain = 1100;
    this.rainPositions = new Float32Array(maxRain * 3);
    for (let i = 0; i < maxRain; i++) {
      this.rainPositions[i * 3] = (Math.random() - 0.5) * 90;
      this.rainPositions[i * 3 + 1] = Math.random() * 18;
      this.rainPositions[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0x8ea9c4,
      size: 0.14,
      transparent: true,
      opacity: 0.55,
    });
    this.rainPoints = new THREE.Points(rainGeo, rainMat);
    this.scene.add(this.rainPoints);

    // Floating dust motes indoors
    const dustCount = 220;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = (Math.random() - 0.5) * 44;
      dustPos[i * 3 + 1] = 0.4 + Math.random() * 3.4;
      dustPos[i * 3 + 2] = -20 + Math.random() * 38;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0x9caea8,
      size: 0.05,
      transparent: true,
      opacity: 0.4,
    });
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);
  }

  private buildGameplayActors(): void {
    this.monsterRig = createWatcherRig();
    this.monsterRig.group.visible = false;
    this.scene.add(this.monsterRig.group);
  }

  private rebuildDoorsAndItemsMeshes(): void {
    for (const m of this.doorMeshes.values()) this.scene.remove(m);
    this.doorMeshes.clear();
    for (const m of this.itemMeshes.values()) this.scene.remove(m);
    this.itemMeshes.clear();

    const doorMat = new THREE.MeshStandardMaterial({
      map: this.textures.woodDoorColor,
      color: 0xffffff,
      roughness: 0.72,
    });
    const gateMat = new THREE.MeshStandardMaterial({
      map: this.textures.metalColor,
      color: 0xffffff,
      metalness: 0.75,
      roughness: 0.4,
    });

    for (const d of this.doors) {
      const pivot = new THREE.Group();
      const isGate = d.id === 'door_exit_gate';
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(d.width, d.height, 0.14),
        isGate ? gateMat : doorMat
      );
      mesh.geometry.translate(d.width * 0.5, d.height * 0.5, 0);
      mesh.castShadow = true;
      pivot.add(mesh);

      if (d.axis === 'x') {
        pivot.position.set(d.x - d.width * 0.5, d.y, d.z);
        pivot.rotation.y = d.isOpen ? -Math.PI * 0.48 : 0;
      } else {
        pivot.position.set(d.x, d.y, d.z - d.width * 0.5);
        pivot.rotation.y = -Math.PI / 2 + (d.isOpen ? Math.PI * 0.48 : 0);
      }
      this.scene.add(pivot);
      this.doorMeshes.set(d.id, pivot);
    }

    for (const item of this.items) {
      const mesh = createItemPickupGroup(item.type);
      mesh.position.set(item.x, item.y, item.z);
      mesh.visible = !item.collected;
      this.scene.add(mesh);
      this.itemMeshes.set(item.id, mesh);
    }
  }

  private clearRemotePlayers(): void {
    for (const rig of this.remoteRigs.values()) {
      this.scene.remove(rig.group);
    }
    this.remoteRigs.clear();
    this.remoteTargets.clear();
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.05);
      this.totalElapsed += dt;

      if (!this.paused) {
        this.updateAtmosphere(dt);
        if (this.mode === 'title') {
          this.updateTitleCinematic(dt);
        } else if (this.mode === 'lobby') {
          this.updateLobbyShowcase(dt);
        } else if (this.mode === 'playing') {
          this.updateGameplay(dt);
        }
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (sync && state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private updateAtmosphere(dt: number): void {
    // Rain fall
    const pos = this.rainPositions;
    const count = this.rainCount;
    for (let i = 0; i < count; i++) {
      let y = pos[i * 3 + 1] - 18 * dt;
      if (y < 0) y = 17 + Math.random() * 2;
      pos[i * 3 + 1] = y;
    }
    this.rainPoints.geometry.attributes.position.needsUpdate = true;

    // Dust float
    this.dustPoints.rotation.y += dt * 0.04;

    // Flickering hospital lights & exterior neon sign
    const flicker = Math.sin(this.totalElapsed * 27) * Math.sin(this.totalElapsed * 9.3);
    if (this.exteriorSignMat) {
      this.exteriorSignMat.emissiveIntensity = flicker > 0.72 ? 0.5 : 2.6;
    }
    if (this.mode === 'title' && this.exteriorPorchLight) {
      this.exteriorPorchLight.intensity = flicker > 0.72 ? 5 : 16;
    }

    if (this.blackoutTimer > 0) {
      this.blackoutTimer = Math.max(0, this.blackoutTimer - dt);
      this.lobbyFlickerLight.intensity = 0;
      this.corridorFlickerLight.intensity = 0;
    } else {
      this.lobbyFlickerLight.intensity = flicker > 0.65 ? 1.2 : 8.5;
      this.corridorFlickerLight.intensity = flicker < -0.7 ? 0.5 : 5.2;
    }

    // Lightning flashes
    this.lightningTimer -= dt;
    if (this.lightningTimer <= 0) {
      this.lightningTimer = 9 + Math.random() * 14;
      this.lastLightningFlash = 0.45;
      if (this.mode !== 'playing' || this.playerPos.z < -20 || this.playerPos.z > 8) {
        this.audio.playThunder();
      }
    }
    if (this.lastLightningFlash > 0) {
      this.lastLightningFlash = Math.max(0, this.lastLightningFlash - dt);
      this.lightningLight.intensity = (this.lastLightningFlash > 0.28 ? 85 : 35) * (this.lastLightningFlash / 0.45);
    } else {
      this.lightningLight.intensity = 0;
    }

    // Generator flywheel & status beacon
    if (this.generatorRig) {
      if (this.exitUnlocked) {
        this.generatorRig.wheel.rotation.z += dt * 10;
        const m = this.generatorRig.beacon.material as THREE.MeshStandardMaterial;
        m.color.setHex(0x22c55e);
        m.emissive.setHex(0x22c55e);
      } else {
        const m = this.generatorRig.beacon.material as THREE.MeshStandardMaterial;
        m.color.setHex(0x9e1b1b);
        m.emissive.setHex(0x9e1b1b);
      }
    }
  }

  private updateTitleCinematic(dt: number): void {
    // Camera slowly approaches abandoned hospital entrance
    const t = Math.min(1, this.totalElapsed / 14);
    const camZ = THREE.MathUtils.lerp(39, 25.5, t);
    const camY = THREE.MathUtils.lerp(5.8, 3.4, t) + Math.sin(this.totalElapsed * 0.7) * 0.12;
    const camX = Math.sin(this.totalElapsed * 0.35) * 1.4;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0, 4.4, 20);

    // Flying crows circling upward
    for (const crow of this.crows) {
      crow.group.position.y += dt * 0.55;
      crow.group.position.x += Math.sin(this.totalElapsed * 0.6 + crow.phase) * dt * crow.speed;
      crow.group.position.z += Math.cos(this.totalElapsed * 0.5 + crow.phase) * dt * 2.1;
      if (crow.group.position.y > 22) crow.group.position.y = 7.5;
      const flap = Math.sin(this.totalElapsed * 14 + crow.phase) * 0.7;
      crow.leftWing.rotation.z = flap;
      crow.rightWing.rotation.z = -flap;
    }
  }

  private updateLobbyShowcase(dt: number): void {
    // Slow cinematic orbit inside Reception Lobby
    const camX = -1.6 + Math.sin(this.totalElapsed * 0.22) * 0.9;
    const camY = 1.85 + Math.sin(this.totalElapsed * 0.4) * 0.06;
    const camZ = 16.2 + Math.cos(this.totalElapsed * 0.18) * 0.7;
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0.4, 1.35, 6.0);

    // Animate 3D survivor idle + breathing + head look
    animateSurvivorRig(
      this.lobbySurvivor,
      {
        moving: false,
        sprinting: false,
        crouching: false,
        jumping: false,
        interacting: false,
        hurtTimer: 0,
        dead: false,
        flashlightOn: true,
      },
      this.totalElapsed,
      dt
    );

    // Drift floor fog sheets
    this.floorFogSheets.forEach((sheet, idx) => {
      sheet.position.x += Math.sin(this.totalElapsed * 0.35 + idx * 1.7) * dt * 0.25;
      sheet.rotation.z += dt * (idx % 2 === 0 ? 0.05 : -0.04);
    });

    // Rolling haunted wheelchair
    this.lobbyWheelchair.position.x = 2.4 + Math.sin(this.totalElapsed * 0.42) * 1.1;
    this.lobbyWheelchair.rotation.y = -0.55 + Math.sin(this.totalElapsed * 0.5) * 0.45;

    // Ticking wall clock
    this.lobbyClockSecondHand.rotation.z = -this.totalElapsed * 1.2;
    this.lobbyClockMinuteHand.rotation.z = -this.totalElapsed * 0.05;
    this.lobbyClockHourHand.rotation.z = -0.8 - this.totalElapsed * 0.008;

    // Self-moving door
    this.lobbyDoorMesh.rotation.y = Math.sin(this.totalElapsed * 0.9) * 0.42;

    // Shadow figure drifting across far hallway
    this.lobbyShadowFigure.position.x = Math.sin(this.totalElapsed * 0.55) * 3.8;

    // Occasional monster silhouette in hallway
    const showWatcher = Math.sin(this.totalElapsed * 0.32) > 0.25;
    this.lobbyWatcher.group.visible = showWatcher;
    if (showWatcher) {
      animateWatcherRig(this.lobbyWatcher, 'IDLE', true, this.totalElapsed, dt);
    }
  }

  private updateGameplay(dt: number): void {
    if (this.matchEndedFlag) return;
    this.matchElapsed += dt;
    this.hurtTimer = Math.max(0, this.hurtTimer - dt);
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 1.8);

    // Process one-shot toggles
    if (this.input.flashlightPressed) {
      this.input.flashlightPressed = false;
      if (this.battery > 0) {
        this.flashlightOn = !this.flashlightOn;
        this.audio.playClick();
      }
    }
    if (this.input.radioPressed) {
      this.input.radioPressed = false;
      this.useRadio();
    }

    // Battery drain
    if (this.flashlightOn && this.alive) {
      this.battery = Math.max(0, this.battery - dt * 0.72);
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.callbacks.onNotice('Flashlight battery depleted!');
      }
    }

    // Movement relative to camera yaw
    // Forward direction in Three.js camera facing -Z at yaw=0: (-sin(yaw), -cos(yaw))
    const fwdX = -Math.sin(this.yaw);
    const fwdZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = -Math.sin(this.yaw);

    const rawMag = Math.hypot(this.input.moveX, this.input.moveY);
    const normX = rawMag > 1 ? this.input.moveX / rawMag : this.input.moveX;
    const normY = rawMag > 1 ? this.input.moveY / rawMag : this.input.moveY;
    const moving = this.alive && rawMag > 0.08;
    const sprinting = moving && this.input.sprint && !this.input.crouch && this.stamina > 2;

    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * 14);
    }

    const speed = this.input.crouch ? 2.4 : sprinting ? 6.6 : 4.2;
    const vx = (fwdX * normY + rightX * normX) * speed;
    const vz = (fwdZ * normY + rightZ * normX) * speed;

    if (this.alive) {
      const nextPos = resolveEntityCollision(
        {
          x: this.playerPos.x + vx * dt,
          y: this.playerPos.y,
          z: this.playerPos.z + vz * dt,
        },
        0.38,
        this.input.crouch ? 1.15 : 1.75,
        this.doors
      );
      this.playerPos.x = nextPos.x;
      this.playerPos.z = nextPos.z;

      const floorY = getFloorHeightAt(this.playerPos.x, this.playerPos.z, this.playerPos.y);
      if (this.input.jumpPressed && this.grounded && !this.input.crouch) {
        this.velocityY = 5.4;
        this.grounded = false;
      }
      this.input.jumpPressed = false;

      if (!this.grounded) {
        this.velocityY -= 15.5 * dt;
        this.playerPos.y += this.velocityY * dt;
        if (this.playerPos.y <= floorY) {
          this.playerPos.y = floorY;
          this.velocityY = 0;
          this.grounded = true;
        }
      } else {
        this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, floorY, 16, dt);
      }
    }

    // Update Camera + Flashlight
    const eyeHeight = this.input.crouch ? 1.08 : 1.62;
    const bob = moving ? Math.sin(this.totalElapsed * (sprinting ? 13 : 8)) * (sprinting ? 0.055 : 0.03) : 0;
    const shake = this.shakeTrauma * this.shakeTrauma * 0.14;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    this.camera.position.set(
      this.playerPos.x + sx,
      this.playerPos.y + eyeHeight + bob + sy,
      this.playerPos.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + sx * 0.5;
    this.camera.rotation.x = this.pitch + sy * 0.5;

    this.flashlight.position.copy(this.camera.position);
    const lookDirX = -Math.sin(this.yaw) * Math.cos(this.pitch);
    const lookDirY = Math.sin(this.pitch);
    const lookDirZ = -Math.cos(this.yaw) * Math.cos(this.pitch);
    this.flashlightTarget.position.set(
      this.camera.position.x + lookDirX * 10,
      this.camera.position.y + lookDirY * 10,
      this.camera.position.z + lookDirZ * 10
    );
    this.flashlight.intensity = this.flashlightOn && this.alive ? 46 : 0;

    // Update audio listener
    this.audio.updateListener(this.playerPos.x, this.playerPos.y, this.playerPos.z, this.yaw);

    // Handle Interaction prompt & E press
    const interactable = this.findNearestInteractable();
    if (this.input.interactPressed) {
      this.input.interactPressed = false;
      if (interactable && this.alive) {
        this.executeInteraction(interactable);
      }
    }

    // Update door animations & item spins
    for (const d of this.doors) {
      const pivot = this.doorMeshes.get(d.id);
      if (!pivot) continue;
      const baseRot = d.axis === 'x' ? 0 : -Math.PI / 2;
      const openDelta = d.axis === 'x' ? -Math.PI * 0.48 : Math.PI * 0.48;
      const targetRot = baseRot + (d.isOpen ? openDelta : 0);
      pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, targetRot, 8, dt);
    }
    for (const item of this.items) {
      const mesh = this.itemMeshes.get(item.id);
      if (!mesh || item.collected) continue;
      mesh.rotation.y += dt * 1.4;
      mesh.position.y = item.y + Math.sin(this.totalElapsed * 2.5 + item.x) * 0.08;
    }

    // Solo / Offline AI simulation OR Multiplayer Sync
    if (!this.isMultiplayer) {
      const noise = sprinting ? 0.85 : moving && !this.input.crouch ? 0.3 : 0;
      const aiRes = stepMonsterAI(
        this.monster,
        [
          {
            id: 'local',
            x: this.playerPos.x,
            y: this.playerPos.y,
            z: this.playerPos.z,
            alive: this.alive,
            sprinting,
            crouching: this.input.crouch,
            flashlightOn: this.flashlightOn,
            noiseLevel: noise,
          },
        ],
        this.doors,
        dt
      );
      if (aiRes.openedDoorId) {
        this.audio.playDoorCreak();
      }
      if (aiRes.attackedPlayerId === 'local' && this.alive) {
        this.hp = Math.max(0, this.hp - aiRes.damageDealt);
        this.hurtTimer = 0.6;
        this.shakeTrauma = 1.0;
        this.triggerJumpscare('behind_ambush', 'THE WATCHER STRUCK YOU!');
        if (this.hp <= 0) {
          this.alive = false;
          this.matchEndedFlag = true;
          setTimeout(() => {
            this.callbacks.onMatchEnd('caught', Math.round(this.matchElapsed), this.partsInstalled, this.cluesFound);
          }, 650);
        }
      }
      // Solo Escape Condition
      if (this.exitUnlocked && this.playerPos.z <= EXIT_GATE_POS.z - 0.8 && this.alive) {
        this.matchEndedFlag = true;
        this.callbacks.onMatchEnd('escaped', Math.round(this.matchElapsed), this.partsInstalled, this.cluesFound);
      }
    } else {
      // Smoothly interpolate remote players
      for (const [id, rig] of this.remoteRigs.entries()) {
        const target = this.remoteTargets.get(id);
        if (!target) continue;
        rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, target.x, 12, dt);
        rig.group.position.y = THREE.MathUtils.damp(rig.group.position.y, target.y, 12, dt);
        rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, target.z, 12, dt);
        rig.group.rotation.y = target.yaw + Math.PI;
        animateSurvivorRig(rig, target.anim, this.totalElapsed, dt);
      }
      // Send local player state at ~15Hz
      if (this.totalElapsed - this.lastNetPush >= 0.066) {
        this.lastNetPush = this.totalElapsed;
        this.callbacks.onSendPlayerUpdate?.({
          x: this.playerPos.x,
          y: this.playerPos.y,
          z: this.playerPos.z,
          yaw: this.yaw,
          pitch: this.pitch,
          noiseLevel: sprinting ? 0.85 : moving ? 0.3 : 0,
          anim: {
            moving,
            sprinting,
            crouching: this.input.crouch,
            jumping: !this.grounded,
            interacting: false,
            hurtTimer: this.hurtTimer,
            dead: !this.alive,
            flashlightOn: this.flashlightOn,
          },
        });
      }
    }

    // Update Monster 3D Rig
    this.monsterRig.group.position.x = THREE.MathUtils.damp(this.monsterRig.group.position.x, this.monster.x, 10, dt);
    this.monsterRig.group.position.y = THREE.MathUtils.damp(this.monsterRig.group.position.y, this.monster.y, 10, dt);
    this.monsterRig.group.position.z = THREE.MathUtils.damp(this.monsterRig.group.position.z, this.monster.z, 10, dt);
    this.monsterRig.group.rotation.y = this.monster.yaw;
    animateWatcherRig(this.monsterRig, this.monster.state, this.monster.visibleInFog, this.totalElapsed, dt);

    const monsterDist = distance2D(this.playerPos.x, this.playerPos.z, this.monster.x, this.monster.z);

    // Dynamic ambient jumpscares (strict cooldown >= 20s so never spammed)
    if (
      this.alive &&
      this.totalElapsed - this.lastJumpscareAt > 20 &&
      monsterDist > 5 &&
      monsterDist < 15 &&
      Math.random() < 0.004
    ) {
      const kinds: JumpscareKind[] = ['window_face', 'vent_hand', 'door_slam', 'shadow_dash', 'blackout'];
      const chosen = kinds[Math.floor(Math.random() * kinds.length)];
      if (chosen === 'blackout') {
        this.blackoutTimer = 3.2;
      }
      this.triggerJumpscare(chosen, chosen === 'blackout' ? 'Power surge! Lights failed!' : 'Something is right outside...');
    }

    // Audio heartbeat & spatial monster footsteps
    this.audio.tickGameplayAudio({
      nowMs: performance.now(),
      playerMoving: moving && this.grounded,
      playerSprinting: sprinting,
      monsterDistance: monsterDist,
      monsterPos: { x: this.monster.x, y: this.monster.y, z: this.monster.z },
      monsterMoving: this.monster.state === 'PATROL' || this.monster.state === 'CHASE' || this.monster.state === 'INVESTIGATE',
    });

    // Throttled HUD updates (~10Hz)
    if (this.totalElapsed - this.lastHudPush >= 0.1) {
      this.pushHud(false, interactable?.label || null, monsterDist);
    }
  }

  private triggerJumpscare(kind: JumpscareKind, message: string): void {
    this.lastJumpscareAt = this.totalElapsed;
    this.shakeTrauma = Math.max(this.shakeTrauma, 0.78);
    this.audio.playJumpscare();
    this.callbacks.onJumpscare({ kind, intensity: 1, message });
  }

  private findNearestInteractable():
    | { kind: 'item'; target: WorldItem; label: string }
    | { kind: 'door'; target: DoorDef; label: string }
    | { kind: 'generator'; label: string }
    | { kind: 'exit'; label: string }
    | null {
    // 1. Items
    let bestDist = 2.8;
    let bestItem: WorldItem | null = null;
    for (const item of this.items) {
      if (item.collected) continue;
      if (Math.abs(item.y - this.playerPos.y) > 2.0) continue;
      const d = distance2D(this.playerPos.x, this.playerPos.z, item.x, item.z);
      if (d < bestDist) {
        bestDist = d;
        bestItem = item;
      }
    }
    if (bestItem) {
      return { kind: 'item', target: bestItem, label: `[E] Pick up ${bestItem.name}` };
    }

    // 2. Generator
    if (
      Math.abs(this.playerPos.y - GENERATOR_POS.y) < 2.0 &&
      distance2D(this.playerPos.x, this.playerPos.z, GENERATOR_POS.x, GENERATOR_POS.z) < 3.6
    ) {
      if (this.exitUnlocked) {
        return { kind: 'generator', label: 'Generator Running (5/5)' };
      }
      return {
        kind: 'generator',
        label: this.partsInBag > 0
          ? `[E] Install Generator Parts (${this.partsInBag} in bag)`
          : `Generator (${this.partsInstalled}/${GENERATOR_PARTS_REQUIRED} Parts Installed)`,
      };
    }

    // 3. Doors
    for (const door of this.doors) {
      if (Math.abs(door.y - this.playerPos.y) > 2.0) continue;
      const d = distance2D(this.playerPos.x, this.playerPos.z, door.x, door.z);
      if (d < 2.9) {
        if (door.locked) {
          return {
            kind: 'door',
            target: door,
            label: door.requiresKey === 'generator_power'
              ? 'Locked — Restore Basement Generator Power'
              : this.keysOwned.includes(door.requiresKey || '')
              ? '[E] Unlock Door'
              : 'Locked — Requires Morgue Brass Key',
          };
        }
        return { kind: 'door', target: door, label: door.isOpen ? '[E] Close Door' : '[E] Open Door' };
      }
    }

    // 4. Exit Gate escape trigger
    if (
      this.exitUnlocked &&
      distance2D(this.playerPos.x, this.playerPos.z, EXIT_GATE_POS.x, EXIT_GATE_POS.z) < 3.5
    ) {
      return { kind: 'exit', label: '[E] Escape Into the Night' };
    }

    return null;
  }

  private executeInteraction(
    action: NonNullable<ReturnType<HospitalSceneEngine['findNearestInteractable']>>
  ): void {
    if (action.kind === 'item') {
      const item = action.target;
      item.collected = true;
      const mesh = this.itemMeshes.get(item.id);
      if (mesh) mesh.visible = false;
      this.audio.playPickup();

      if (item.type === 'generator_part' || item.type === 'fuse') {
        this.partsInBag += 1;
        this.callbacks.onNotice(`Collected ${item.name} (${this.partsInBag + this.partsInstalled}/${GENERATOR_PARTS_REQUIRED})`);
      } else if (item.type === 'key' && item.keyTag) {
        this.keysOwned.push(item.keyTag);
        this.callbacks.onNotice(`Collected ${item.name}`);
      } else if (item.type === 'medkit') {
        this.medkits += 1;
        this.callbacks.onNotice(`Picked up ${item.name} (Press [1] to heal)`);
      } else if (item.type === 'battery') {
        this.batteries += 1;
        this.callbacks.onNotice(`Picked up ${item.name} (Press [2] to recharge)`);
      } else if (item.type === 'radio') {
        this.hasRadio = true;
        this.callbacks.onNotice('Picked up Emergency Scanner Radio (Press [Q] to scan)');
      } else if (item.type === 'clue') {
        this.cluesFound += 1;
        this.callbacks.onNotice(`${item.name}: ${item.description}`);
      }

      if (this.isMultiplayer) {
        this.callbacks.onSendInteract?.('item', item.id);
      }
      this.pushHud(true);
    } else if (action.kind === 'door') {
      const door = action.target;
      if (door.locked) {
        if (door.requiresKey && this.keysOwned.includes(door.requiresKey)) {
          door.locked = false;
          door.isOpen = true;
          this.audio.playDoorCreak();
          this.callbacks.onNotice('Door unlocked!');
          if (this.isMultiplayer) this.callbacks.onSendInteract?.('door', door.id);
        } else {
          this.audio.playClick();
          this.callbacks.onNotice(action.label);
        }
      } else {
        door.isOpen = !door.isOpen;
        this.audio.playDoorCreak();
        if (this.isMultiplayer) this.callbacks.onSendInteract?.('door', door.id);
      }
      this.pushHud(true);
    } else if (action.kind === 'generator') {
      if (this.partsInBag <= 0) {
        this.callbacks.onNotice('Find generator components across the hospital first.');
        return;
      }
      const res = applyGeneratorRepair(this.partsInBag, this.partsInstalled);
      this.partsInBag = res.partsInBag;
      this.partsInstalled = res.partsInstalled;
      this.exitUnlocked = res.powered;
      this.audio.playPickup();
      if (res.powered) {
        const gate = this.doors.find((d) => d.id === 'door_exit_gate');
        if (gate) {
          gate.locked = false;
          gate.isOpen = true;
        }
        this.callbacks.onNotice('GENERATOR POWERED! Escape through the Courtyard Forest Gate!');
      } else {
        this.callbacks.onNotice(`Installed parts (${this.partsInstalled}/${GENERATOR_PARTS_REQUIRED}).`);
      }
      if (this.isMultiplayer) this.callbacks.onSendInteract?.('generator');
      this.pushHud(true);
    } else if (action.kind === 'exit') {
      if (this.isMultiplayer) {
        this.callbacks.onSendInteract?.('exit');
      } else {
        this.matchEndedFlag = true;
        this.callbacks.onMatchEnd('escaped', Math.round(this.matchElapsed), this.partsInstalled, this.cluesFound);
      }
    }
  }

  private pushHud(force: boolean, prompt: string | null = null, monsterDistance = 99): void {
    if (!force && this.totalElapsed - this.lastHudPush < 0.1) return;
    this.lastHudPush = this.totalElapsed;
    const zone = getZoneAtPosition(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    this.callbacks.onHudUpdate({
      hp: Math.round(this.hp),
      stamina: Math.round(this.stamina),
      battery: Math.round(this.battery),
      flashlightOn: this.flashlightOn,
      zoneLabel: zone.label,
      partsInBag: this.partsInBag,
      partsInstalled: this.partsInstalled,
      partsRequired: GENERATOR_PARTS_REQUIRED,
      exitUnlocked: this.exitUnlocked,
      medkits: this.medkits,
      batteries: this.batteries,
      hasRadio: this.hasRadio,
      cluesFound: this.cluesFound,
      keysOwned: [...this.keysOwned],
      interactPrompt: prompt,
      elapsedSeconds: Math.round(this.matchElapsed),
      monsterDistance: Math.round(monsterDistance),
      crouching: this.input.crouch,
      alive: this.alive,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.textures.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
