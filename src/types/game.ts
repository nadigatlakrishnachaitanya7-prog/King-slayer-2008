export type TimeOfDay = 'sunset' | 'night' | 'day';
export type CameraMode = 'chase' | 'hood' | 'orbit';
export type GravityPreset = 'earth' | 'lunar' | 'heavy';
export type VehicleTypeId = 'valkyrie' | 'aegis' | 'nomad' | 'vector';
export type ControlMode = 'foot' | 'vehicle';

export interface VehicleSpec {
  id: VehicleTypeId;
  name: string;
  category: string;
  description: string;
  unlockCost: number;
  primaryColor: number;
  accentColor: number;
  mass: number;
  engineForce: number;
  brakeForce: number;
  maxSteer: number;
  suspensionStiffness: number;
  suspensionRestLength: number;
  dampingRelaxation: number;
  dampingCompression: number;
  frictionSlip: number;
  driftFrictionSlip: number;
  rollInfluence: number;
  chassisSize: [number, number, number];
  wheelRadius: number;
  wheelWidth: number;
  topSpeedKmh: number;
  isPolice?: boolean;
}

export interface RpgUpgradeLevels {
  turbo: number; // 0..5
  suspension: number; // 0..5
  kineticCore: number; // 0..5
  armor: number; // 0..5
}

export interface PlayerSaveData {
  credits: number;
  xp: number;
  level: number;
  skillPoints: number;
  upgrades: RpgUpgradeLevels;
  unlockedVehicles: VehicleTypeId[];
  completedMissions: string[];
  bestJumpMeters: number;
  longestDriftMeters: number;
  totalDestruction: number;
}

export type MissionType = 'race' | 'heist' | 'demolition' | 'stunt' | 'courier';

export interface MissionCheckpoint {
  x: number;
  y: number;
  z: number;
  radius: number;
  label?: string;
}

export interface MissionDefinition {
  id: string;
  title: string;
  district: string;
  type: MissionType;
  summary: string;
  rewardCredits: number;
  rewardXp: number;
  timeLimitSec?: number;
  checkpoints: MissionCheckpoint[];
  targetCount?: number;
}

export interface ActiveMissionState {
  definition: MissionDefinition;
  currentStep: number;
  totalSteps: number;
  timeRemainingSec: number | null;
  progressText: string;
}

export interface MinimapEntity {
  x: number;
  z: number;
  yaw?: number;
  kind: 'vehicle' | 'police' | 'mission' | 'ramp' | 'drone';
}

export interface HudNotification {
  id: number;
  title: string;
  detail: string;
  tone: 'accent' | 'warning' | 'success';
}

export interface HudSnapshot {
  controlMode: ControlMode;
  health: number;
  maxHealth: number;
  shield: number;
  maxShield: number;
  boost: number;
  speedKmh: number;
  gear: string;
  rpmRatio: number;
  isDrifting: boolean;
  isAirborne: boolean;
  airtimeSec: number;
  suspensionCompression: number;
  vehicleName: string | null;
  nearbyInteractPrompt: string | null;
  wantedLevel: number;
  wantedCooldownRatio: number;
  district: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  gravityPreset: GravityPreset;
  slowMoActive: boolean;
  audioMuted: boolean;
  activeMission: ActiveMissionState | null;
  minimapEntities: MinimapEntity[];
  save: PlayerSaveData;
  weaponCooldownRatio: number;
  activeWeapon: 'impulse' | 'repulsor';
  notification: HudNotification | null;
}

export const VEHICLE_SPECS: Record<VehicleTypeId, VehicleSpec> = {
  valkyrie: {
    id: 'valkyrie',
    name: 'Valkyrie GT',
    category: 'Hyper-Coupe',
    description: 'Low-slung electro-turbine coupe with crisp cornering and high top speed.',
    unlockCost: 0,
    primaryColor: 0xe63946,
    accentColor: 0x06b6d4,
    mass: 1250,
    engineForce: 4600,
    brakeForce: 85,
    maxSteer: 0.48,
    suspensionStiffness: 42,
    suspensionRestLength: 0.36,
    dampingRelaxation: 3.4,
    dampingCompression: 4.8,
    frictionSlip: 4.2,
    driftFrictionSlip: 1.4,
    rollInfluence: 0.08,
    chassisSize: [2.1, 0.72, 4.7],
    wheelRadius: 0.42,
    wheelWidth: 0.34,
    topSpeedKmh: 255,
  },
  vector: {
    id: 'vector',
    name: 'Vector Apex',
    category: 'Drift Interceptor',
    description: 'Featherweight rear-biased street runner engineered for long canyon and boulevard drifts.',
    unlockCost: 1200,
    primaryColor: 0xf59e0b,
    accentColor: 0xfef08a,
    mass: 1120,
    engineForce: 4900,
    brakeForce: 90,
    maxSteer: 0.56,
    suspensionStiffness: 46,
    suspensionRestLength: 0.34,
    dampingRelaxation: 3.6,
    dampingCompression: 5.0,
    frictionSlip: 3.5,
    driftFrictionSlip: 1.05,
    rollInfluence: 0.06,
    chassisSize: [2.05, 0.68, 4.45],
    wheelRadius: 0.4,
    wheelWidth: 0.35,
    topSpeedKmh: 245,
  },
  nomad: {
    id: 'nomad',
    name: 'Nomad Dune-X',
    category: 'All-Terrain Stunt Buggy',
    description: 'Long-travel active coilover suspension built for mega-ramps and urban off-roading.',
    unlockCost: 2200,
    primaryColor: 0x10b981,
    accentColor: 0xf59e0b,
    mass: 1420,
    engineForce: 5100,
    brakeForce: 82,
    maxSteer: 0.54,
    suspensionStiffness: 30,
    suspensionRestLength: 0.54,
    dampingRelaxation: 2.8,
    dampingCompression: 3.8,
    frictionSlip: 4.5,
    driftFrictionSlip: 1.6,
    rollInfluence: 0.12,
    chassisSize: [2.25, 0.85, 4.35],
    wheelRadius: 0.52,
    wheelWidth: 0.42,
    topSpeedKmh: 220,
  },
  aegis: {
    id: 'aegis',
    name: 'Aegis Enforcer',
    category: 'Armored Interceptor',
    description: 'Heavy ballistic utility cruiser capable of plowing through barricades and traffic.',
    unlockCost: 3400,
    primaryColor: 0x1e293b,
    accentColor: 0x38bdf8,
    mass: 2150,
    engineForce: 6800,
    brakeForce: 115,
    maxSteer: 0.44,
    suspensionStiffness: 44,
    suspensionRestLength: 0.46,
    dampingRelaxation: 3.5,
    dampingCompression: 4.9,
    frictionSlip: 4.6,
    driftFrictionSlip: 1.8,
    rollInfluence: 0.1,
    chassisSize: [2.35, 1.02, 5.1],
    wheelRadius: 0.48,
    wheelWidth: 0.38,
    topSpeedKmh: 215,
  },
};

export const DEFAULT_SAVE: PlayerSaveData = {
  credits: 850,
  xp: 0,
  level: 1,
  skillPoints: 1,
  upgrades: {
    turbo: 0,
    suspension: 0,
    kineticCore: 0,
    armor: 0,
  },
  unlockedVehicles: ['valkyrie'],
  completedMissions: [],
  bestJumpMeters: 0,
  longestDriftMeters: 0,
  totalDestruction: 0,
};
