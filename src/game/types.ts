export type GamePhase =
  | 'title'
  | 'lobby'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'gameover';

export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export type MonsterAIState =
  | 'IDLE'
  | 'PATROL'
  | 'INVESTIGATE'
  | 'CHASE'
  | 'ATTACK'
  | 'SEARCH';

export type ItemType =
  | 'generator_part'
  | 'key'
  | 'medkit'
  | 'battery'
  | 'radio'
  | 'fuse'
  | 'clue';

export type ZoneId =
  | 'lobby'
  | 'operating_room'
  | 'patient_ward'
  | 'basement'
  | 'corridor'
  | 'morgue'
  | 'storage'
  | 'backyard'
  | 'forest';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AABB {
  id: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  zone?: ZoneId;
  blocksSight?: boolean;
}

export interface DoorDef {
  id: string;
  x: number;
  y: number;
  z: number;
  axis: 'x' | 'z';
  width: number;
  height: number;
  locked: boolean;
  requiresKey?: string;
  isOpen: boolean;
  zone: ZoneId;
}

export interface WorldItem {
  id: string;
  type: ItemType;
  name: string;
  description: string;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  zone: ZoneId;
  keyTag?: string;
}

export interface RampDef {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  startZ: number;
  endZ: number;
  startY: number;
  endY: number;
}

export interface ZoneRegion {
  id: ZoneId;
  label: string;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface PlayerAnimState {
  moving: boolean;
  sprinting: boolean;
  crouching: boolean;
  jumping: boolean;
  interacting: boolean;
  hurtTimer: number;
  dead: boolean;
  flashlightOn: boolean;
}

export interface RemotePlayerState {
  id: string;
  username: string;
  characterId: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  alive: boolean;
  ready: boolean;
  isHost: boolean;
  anim: PlayerAnimState;
}

export interface MonsterNetState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: MonsterAIState;
  visibleInFog: boolean;
  targetPlayerId: string | null;
  attackCooldown: number;
}

export interface RoomSummary {
  roomId: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  playerCount: number;
  maxPlayers: number;
  status: 'waiting' | 'playing';
}

export interface RoomState {
  roomId: string;
  name: string;
  isPrivate: boolean;
  hostId: string;
  status: 'waiting' | 'playing';
  players: RemotePlayerState[];
  maxPlayers: number;
  generatorPartsInstalled: number;
  generatorPartsRequired: number;
  exitUnlocked: boolean;
  matchElapsed: number;
}

export interface UserProfile {
  uid: string;
  username: string;
  avatarId: string;
  characterId: string;
  level: number;
  xp: number;
  coins: number;
  matchesPlayed: number;
  escapes: number;
  deaths: number;
  unlockedItems: string[];
  lastDailyClaim: string;
  isGuest: boolean;
}

export interface GameSettings {
  quality: GraphicsQuality;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  mouseSensitivity: number;
  touchSensitivity: number;
  invertY: boolean;
  showTouchControls: 'auto' | 'always' | 'off';
  backendUrl: string;
}

export type JumpscareKind =
  | 'behind_ambush'
  | 'window_face'
  | 'vent_hand'
  | 'door_slam'
  | 'shadow_dash'
  | 'blackout';

export interface JumpscareEvent {
  kind: JumpscareKind;
  intensity: number;
  message: string;
}

export interface MatchSummary {
  outcome: 'escaped' | 'caught';
  elapsedSeconds: number;
  partsFound: number;
  partsRequired: number;
  cluesFound: number;
  xpEarned: number;
  coinsEarned: number;
  mode: 'solo' | 'multiplayer';
}
