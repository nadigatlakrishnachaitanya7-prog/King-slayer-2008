import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ActiveMissionState,
  CameraMode,
  ControlMode,
  DEFAULT_SAVE,
  GravityPreset,
  HudNotification,
  HudSnapshot,
  MinimapEntity,
  MissionDefinition,
  PlayerSaveData,
  RpgUpgradeLevels,
  TimeOfDay,
  VEHICLE_SPECS,
  VehicleSpec,
  VehicleTypeId,
} from '../types/game';
import { createProceduralTextures, ProceduralTextureLibrary } from './textures';
import { SynthAudioEngine } from './audio';
import {
  CitizenVisualRig,
  createCitizenVisualRig,
  createPlayerVisualRig,
  createSecurityDroneRig,
  createVehicleVisualRig,
  DroneVisualRig,
  PlayerVisualRig,
  VehicleVisualRig,
} from './models';
import {
  buildFuturisticCity,
  BuildingColliderBox,
  CITY_LIMIT,
  CityBuildResult,
  DynamicProp,
  getDistrictName,
  ROAD_COORDS,
} from './cityBuilder';
import { MISSION_CATALOG } from './missions';

interface DrivableVehicle {
  id: string;
  spec: VehicleSpec;
  chassisBody: CANNON.Body;
  vehicle: CANNON.RaycastVehicle;
  rig: VehicleVisualRig;
  isPolice?: boolean;
  aiPhase?: number;
}

interface TrafficAgent {
  mesh: THREE.Group;
  body: CANNON.Body;
  axis: 'x' | 'z';
  laneCoord: number;
  dir: 1 | -1;
  speed: number;
  stunTimer: number;
}

interface CitizenAgent {
  rig: CitizenVisualRig;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  speed: number;
  phase: number;
  fleeTimer: number;
}

interface DroneAgent {
  rig: DroneVisualRig;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  homePos: THREE.Vector3;
  orbitAngle: number;
  hp: number;
  disabledTimer: number;
}

interface ParticleFx {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  scaleRate: number;
  isRing?: boolean;
}

// Pre-allocated math helpers outside render loop (zero per-frame GC)
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _vec3C = new THREE.Vector3();
const _quatA = new THREE.Quaternion();
const _eulerA = new THREE.Euler();
const _cannonVecA = new CANNON.Vec3();
const _cannonVecB = new CANNON.Vec3();

export class SolaraGameEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onSaveUpdate: (save: PlayerSaveData) => void;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureLibrary;
  private audio: SynthAudioEngine;
  private world: CANNON.World;
  private city: CityBuildResult;

  private groundMaterial: CANNON.Material;
  private wheelMaterial: CANNON.Material;
  private chassisMaterial: CANNON.Material;
  private propMaterial: CANNON.Material;

  // Lighting Rig
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  // Entities
  private vehicles: DrivableVehicle[] = [];
  private policeVehicles: DrivableVehicle[] = [];
  private activeVehicle: DrivableVehicle | null = null;
  private playerRig: PlayerVisualRig;
  private playerPos = new THREE.Vector3(0, 0, 18);
  private playerVel = new THREE.Vector3();
  private playerYaw = Math.PI;
  private playerGrounded = true;
  private walkAnimPhase = 0;

  private traffic: TrafficAgent[] = [];
  private citizens: CitizenAgent[] = [];
  private drones: DroneAgent[] = [];
  private particles: ParticleFx[] = [];
  private particleGeoSphere: THREE.SphereGeometry;
  private particleGeoRing: THREE.TorusGeometry;

  // Mission & Custom 3D Map GPS Beacons
  private beaconGroup: THREE.Group;
  private beaconRing: THREE.Mesh;
  private customWaypointGroup: THREE.Group;
  private customWaypointPos: THREE.Vector3 | null = null;
  private weaponRecoil = 0;
  private repulsorAnim = 0;

  // Input State
  private keys = new Set<string>();
  private virtualJoyX = 0;
  private virtualJoyY = 0;
  private virtualButtons = new Set<string>();
  private gamepadInteractPrev = false;
  private mouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private cameraTouchId: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private camOrbitYaw = 0;
  private camOrbitPitch = 0.24;
  private camPosCurrent = new THREE.Vector3(0, 6, 36);
  private camTargetCurrent = new THREE.Vector3(0, 2, 20);
  private currentSteer = 0;
  private paused = false;

  // Gameplay & RPG State
  private controlMode: ControlMode = 'vehicle';
  private cameraMode: CameraMode = 'chase';
  private timeOfDay: TimeOfDay = 'sunset';
  private gravityPreset: GravityPreset = 'earth';
  private slowMoActive = false;
  private timeScale = 1.0;

  private save: PlayerSaveData;
  private health = 100;
  private maxHealth = 100;
  private shield = 60;
  private maxShield = 60;
  private boost = 100;
  private wantedLevel = 0;
  private wantedCooldown = 0;
  private weaponCooldown = 0;
  private activeWeapon: 'impulse' | 'repulsor' = 'impulse';

  // Stunt & Drift tracking
  private airborneTime = 0;
  private jumpStartPos = new THREE.Vector3();
  private driftDist = 0;
  private driftCooldown = 0;
  private lastDistrict = 'Helios Downtown';

  // Mission state
  private activeMission: MissionDefinition | null = null;
  private missionStep = 0;
  private missionTimeLeft: number | null = null;
  private missionCounter = 0;

  // Notifications
  private notification: HudNotification | null = null;
  private notifTimer = 0;
  private notifCounter = 1;

  // Loop & lifecycle
  private frameId = 0;
  private disposed = false;
  private lastFrameTime = performance.now();
  private hudEmitAccum = 0;
  private elapsedTime = 0;

  // Bound handlers
  private handleKeyDown: (e: KeyboardEvent) => void;
  private handleKeyUp: (e: KeyboardEvent) => void;
  private handleMouseDown: (e: MouseEvent) => void;
  private handleMouseMove: (e: MouseEvent) => void;
  private handleMouseUp: () => void;
  private handleTouchStart: (e: TouchEvent) => void;
  private handleTouchMove: (e: TouchEvent) => void;
  private handleTouchEnd: (e: TouchEvent) => void;
  private handleContextMenu: (e: MouseEvent) => void;
  private handleResize: () => void;
  private handleContextLost: (e: Event) => void;
  private handleContextRestored: () => void;

  constructor(
    container: HTMLElement,
    initialSave: PlayerSaveData,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onSaveUpdate: (save: PlayerSaveData) => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onSaveUpdate = onSaveUpdate;
    this.save = {
      ...DEFAULT_SAVE,
      ...initialSave,
      upgrades: { ...DEFAULT_SAVE.upgrades, ...(initialSave.upgrades || {}) },
      unlockedVehicles: initialSave.unlockedVehicles?.length ? [...initialSave.unlockedVehicles] : ['valkyrie'],
      completedMissions: initialSave.completedMissions ? [...initialSave.completedMissions] : [],
    };
    this.syncVitalCaps();

    // 1. Detect Software WebGL strictly from renderer string
    this.isSoftwareGl = (() => {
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
    })();

    // 2. Renderer setup (Three.js r160+ PBR pipeline)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Procedural Studio Environment Map (RoomEnvironment on every device)
    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 4. Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 650);
    this.camera.position.copy(this.camPosCurrent);

    // 5. Three-Point Warm/Cool Lighting Rig + Horizon Fog
    this.sunLight = new THREE.DirectionalLight(0xffb56b, 2.35);
    this.sunLight.position.set(110, 95, 70);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 280;
    const d = 95;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x7cb8ff, 0x1e2436, 0.85);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    this.rimLight.position.set(-90, 60, -80);
    this.scene.add(this.rimLight);

    // 6. Textures & Audio
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTextures(maxAniso);
    this.audio = new SynthAudioEngine();

    // 7. Cannon-es Advanced Physics World
    this.world = new CANNON.World();
    this.world.gravity.set(0, -18, 0);
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.defaultContactMaterial.friction = 0.25;
    this.world.defaultContactMaterial.restitution = 0.15;

    this.groundMaterial = new CANNON.Material('ground');
    this.wheelMaterial = new CANNON.Material('wheel');
    this.chassisMaterial = new CANNON.Material('chassis');
    this.propMaterial = new CANNON.Material('prop');

    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.wheelMaterial, this.groundMaterial, {
        friction: 0.35,
        restitution: 0.0,
        contactEquationStiffness: 1000,
      })
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.chassisMaterial, this.groundMaterial, {
        friction: 0.12,
        restitution: 0.08,
      })
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.chassisMaterial, this.propMaterial, {
        friction: 0.2,
        restitution: 0.32,
      })
    );
    this.world.addContactMaterial(
      new CANNON.ContactMaterial(this.propMaterial, this.groundMaterial, {
        friction: 0.45,
        restitution: 0.25,
      })
    );

    // 8. Build Futuristic Coastal City + Physics Props + Stunt Ramps
    this.city = buildFuturisticCity(
      this.scene,
      this.world,
      this.textures,
      this.groundMaterial,
      this.propMaterial
    );

    // 9. Particle Geometries
    this.particleGeoSphere = new THREE.SphereGeometry(0.45, 8, 8);
    this.particleGeoRing = new THREE.TorusGeometry(1.0, 0.09, 8, 28);

    // 10. Mission Holographic Beacon
    this.beaconGroup = new THREE.Group();
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 2.2, 65, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    pillar.position.y = 32.5;
    this.beaconRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.2, 0.22, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.beaconRing.rotation.x = Math.PI / 2;
    this.beaconRing.position.y = 0.6;
    this.beaconGroup.add(pillar, this.beaconRing);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // Custom Gold 3D Map GPS Waypoint Pillar
    this.customWaypointGroup = new THREE.Group();
    const wpPillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.4, 58, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    wpPillar.position.y = 29;
    const wpRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.18, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.9 })
    );
    wpRing.rotation.x = Math.PI / 2;
    wpRing.position.y = 0.5;
    this.customWaypointGroup.add(wpPillar, wpRing);
    this.customWaypointGroup.visible = false;
    this.scene.add(this.customWaypointGroup);

    // 11. Spawn Articulated 3D Animated Player Character right beside starter Valkyrie GT
    this.playerRig = createPlayerVisualRig(this.textures.contactShadowMap);
    this.playerPos.set(2.8, 0, 22);
    this.playerYaw = Math.PI;
    this.playerRig.root.position.copy(this.playerPos);
    this.playerRig.root.rotation.y = this.playerYaw;
    this.playerRig.root.visible = true;
    this.scene.add(this.playerRig.root);

    // 12. Spawn 4 Drivable Futuristic Raycast Vehicles
    const starterCar = this.spawnDrivableVehicle(VEHICLE_SPECS.valkyrie, 0, 1.05, 22, Math.PI);
    this.spawnDrivableVehicle(VEHICLE_SPECS.vector, -60, 1.05, -18, 0);
    this.spawnDrivableVehicle(VEHICLE_SPECS.nomad, -52, 1.2, 72, Math.PI * 0.5);
    this.spawnDrivableVehicle(VEHICLE_SPECS.aegis, 120, 1.15, -16, Math.PI);
    this.activeVehicle = starterCar;
    this.controlMode = 'foot'; // Start on foot beside Valkyrie GT to showcase 3D animated protagonist & citizens immediately!

    // 13. Spawn City Traffic, Citizens & Hovering Security Drones
    this.spawnTrafficFleet();
    this.spawnCitizens();
    this.spawnSecurityDrones();

    // 14. Apply Initial Golden Sunset Atmosphere
    this.setTimeOfDay('sunset');

    // Start first mission automatically so the beacon guides exploration right away
    this.startMission(MISSION_CATALOG[0]);

    // Pre-compile shaders on hardware GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 15. Bind Event Listeners
    this.handleKeyDown = (e: KeyboardEvent) => {
      this.audio.unlock();
      if (this.paused) return;
      const code = e.code;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
        e.preventDefault();
      }
      if (!this.keys.has(code)) {
        this.onKeyPressed(code);
      }
      this.keys.add(code);
    };
    this.handleKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    this.handleMouseDown = (e: MouseEvent) => {
      this.audio.unlock();
      if (this.paused) return;
      if (e.target !== this.renderer.domElement) return;
      if (this.controlMode === 'foot' && e.button === 0) {
        this.fireKineticWeapon('impulse');
      } else if (this.controlMode === 'foot' && e.button === 2) {
        this.fireKineticWeapon('repulsor');
      }
      this.mouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    };
    this.handleMouseMove = (e: MouseEvent) => {
      if (!this.mouseDragging || this.paused) return;
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.camOrbitYaw -= dx * 0.0065;
      this.camOrbitPitch = THREE.MathUtils.clamp(this.camOrbitPitch + dy * 0.0045, 0.06, 0.95);
    };
    this.handleMouseUp = () => {
      this.mouseDragging = false;
    };
    this.handleTouchStart = (e: TouchEvent) => {
      this.audio.unlock();
      if (this.paused) return;
      if (e.target !== this.renderer.domElement) return;
      if (this.cameraTouchId === null && e.changedTouches.length > 0) {
        const t = e.changedTouches[0];
        this.cameraTouchId = t.identifier;
        this.lastTouchX = t.clientX;
        this.lastTouchY = t.clientY;
        this.mouseDragging = true;
      }
    };
    this.handleTouchMove = (e: TouchEvent) => {
      if (this.cameraTouchId === null || this.paused) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === this.cameraTouchId) {
          const dx = t.clientX - this.lastTouchX;
          const dy = t.clientY - this.lastTouchY;
          this.lastTouchX = t.clientX;
          this.lastTouchY = t.clientY;
          this.camOrbitYaw -= dx * 0.0075;
          this.camOrbitPitch = THREE.MathUtils.clamp(this.camOrbitPitch + dy * 0.005, 0.06, 0.95);
          break;
        }
      }
    };
    this.handleTouchEnd = (e: TouchEvent) => {
      if (this.cameraTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === this.cameraTouchId) {
          this.cameraTouchId = null;
          this.mouseDragging = false;
          break;
        }
      }
    };
    this.handleContextMenu = (e: MouseEvent) => {
      if (e.target === this.renderer.domElement) {
        e.preventDefault();
      }
    };
    this.handleResize = () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = Math.max(1, this.container.clientHeight || window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    this.handleContextLost = (e: Event) => {
      e.preventDefault();
      this.paused = true;
    };
    this.handleContextRestored = () => {
      this.paused = false;
    };

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    window.addEventListener('touchmove', this.handleTouchMove, { passive: true });
    window.addEventListener('touchend', this.handleTouchEnd);
    window.addEventListener('touchcancel', this.handleTouchEnd);
    window.addEventListener('contextmenu', this.handleContextMenu);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    // Start loop
    this.lastFrameTime = performance.now();
    this.emitHud();
    this.tick();
  }

  // --- Public Control Methods for React HUD & Modals ---

  public setPaused(p: boolean): void {
    this.paused = p;
    if (p) {
      this.keys.clear();
      this.virtualButtons.clear();
      this.virtualJoyX = 0;
      this.virtualJoyY = 0;
      this.audio.updateVehicleAudio(false, 0, false, false, 1);
    }
  }

  public setVirtualJoystick(x: number, y: number): void {
    this.audio.unlock();
    this.virtualJoyX = THREE.MathUtils.clamp(x, -1, 1);
    this.virtualJoyY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setVirtualButton(action: string, pressed: boolean): void {
    this.audio.unlock();
    if (pressed) {
      this.virtualButtons.add(action);
    } else {
      this.virtualButtons.delete(action);
    }
  }

  public triggerVirtualAction(action: string): void {
    this.audio.unlock();
    if (this.paused) return;
    if (action === 'interact') {
      this.toggleVehicleEntry();
    } else if (action === 'fireImpulse' && this.controlMode === 'foot') {
      this.fireKineticWeapon('impulse');
    } else if (action === 'fireRepulsor' && this.controlMode === 'foot') {
      this.fireKineticWeapon('repulsor');
    }
  }

  public getMapBuildings(): BuildingColliderBox[] {
    return this.city.buildingBoxes;
  }

  public setCustomWaypoint(x: number, z: number, label: string): void {
    this.customWaypointPos = new THREE.Vector3(x, 0, z);
    this.customWaypointGroup.position.set(x, 0, z);
    this.customWaypointGroup.visible = true;
    this.notify('GPS Beacon Set', label, 'accent');
    this.audio.playChime('checkpoint');
    this.emitHud();
  }

  public fastTravelTo(x: number, z: number, label: string): void {
    // Snap safely to nearest clear road intersection or avenue coordinate so player never clips a building
    const safeX = ROAD_COORDS.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
    const safeZ = THREE.MathUtils.clamp(z, -140, 140);
    if (this.controlMode === 'vehicle' && this.activeVehicle) {
      const cb = this.activeVehicle.chassisBody;
      cb.position.set(safeX, 1.35, safeZ);
      cb.velocity.set(0, 0, 0);
      cb.angularVelocity.set(0, 0, 0);
      cb.quaternion.setFromEuler(0, Math.PI, 0);
    } else {
      this.playerPos.set(safeX + 2.5, 0, safeZ);
      this.playerVel.set(0, 0, 0);
      this.playerRig.root.position.copy(this.playerPos);
      // Also bring active vehicle nearby on the road
      if (this.activeVehicle) {
        const cb = this.activeVehicle.chassisBody;
        cb.position.set(safeX, 1.3, safeZ);
        cb.velocity.set(0, 0, 0);
        cb.angularVelocity.set(0, 0, 0);
        cb.quaternion.setFromEuler(0, Math.PI, 0);
      }
    }
    this.audio.playChime('checkpoint');
    this.notify('Fast Travel Complete', label, 'success');
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.camOrbitYaw = 0;
    this.emitHud();
  }

  public cycleCameraMode(): void {
    const order: CameraMode[] = ['chase', 'hood', 'orbit'];
    const idx = order.indexOf(this.cameraMode);
    this.setCameraMode(order[(idx + 1) % order.length]);
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.timeOfDay = tod;
    if (tod === 'sunset') {
      const bg = new THREE.Color(0x1f2544);
      this.scene.background = bg;
      this.scene.fog = new THREE.FogExp2(0x2d2c4d, 0.0038);
      this.sunLight.color.setHex(0xffa95e);
      this.sunLight.intensity = 2.4;
      this.sunLight.position.set(120, 72, 65);
      this.hemiLight.color.setHex(0x88b4ff);
      this.hemiLight.groundColor.setHex(0x282135);
      this.hemiLight.intensity = 0.85;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.55;
      this.city.facadeMaterials.forEach((m) => (m.emissiveIntensity = 0.65));
      this.city.neonTrimMaterials.forEach((m) => (m.emissiveIntensity = 2.1));
    } else if (tod === 'night') {
      const bg = new THREE.Color(0x090e1c);
      this.scene.background = bg;
      this.scene.fog = new THREE.FogExp2(0x0b1224, 0.0046);
      this.sunLight.color.setHex(0x7aa2f7);
      this.sunLight.intensity = 1.1;
      this.sunLight.position.set(-80, 110, 60);
      this.hemiLight.color.setHex(0x334e8c);
      this.hemiLight.groundColor.setHex(0x0d1322);
      this.hemiLight.intensity = 0.65;
      this.rimLight.color.setHex(0x06b6d4);
      this.rimLight.intensity = 0.75;
      this.city.facadeMaterials.forEach((m) => (m.emissiveIntensity = 1.25));
      this.city.neonTrimMaterials.forEach((m) => (m.emissiveIntensity = 2.8));
    } else {
      const bg = new THREE.Color(0x7cb8e8);
      this.scene.background = bg;
      this.scene.fog = new THREE.FogExp2(0x8bc2eb, 0.0028);
      this.sunLight.color.setHex(0xfff4d8);
      this.sunLight.intensity = 2.5;
      this.sunLight.position.set(95, 135, 85);
      this.hemiLight.color.setHex(0xd6eeff);
      this.hemiLight.groundColor.setHex(0x3b4758);
      this.hemiLight.intensity = 0.95;
      this.rimLight.color.setHex(0x93c5fd);
      this.rimLight.intensity = 0.35;
      this.city.facadeMaterials.forEach((m) => (m.emissiveIntensity = 0.12));
      this.city.neonTrimMaterials.forEach((m) => (m.emissiveIntensity = 1.1));
    }
    this.emitHud();
  }

  public setGravityPreset(preset: GravityPreset): void {
    this.gravityPreset = preset;
    const g = preset === 'lunar' ? -6.5 : preset === 'heavy' ? -30 : -18;
    this.world.gravity.set(0, g, 0);
    this.notify(
      'Gravity Field Adjusted',
      preset === 'lunar' ? 'Low-G Lunar Physics (-6.5 m/s²)' : preset === 'heavy' ? 'High-G Downforce (-30 m/s²)' : 'Standard Solara Gravity (-18 m/s²)',
      'accent'
    );
    this.emitHud();
  }

  public toggleSlowMo(): void {
    this.slowMoActive = !this.slowMoActive;
    this.emitHud();
  }

  public toggleAudioMute(): void {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  public resetActiveVehicle(): void {
    if (this.controlMode === 'vehicle' && this.activeVehicle) {
      const b = this.activeVehicle.chassisBody;
      b.position.y = Math.max(1.5, b.position.y + 1.2);
      b.velocity.set(0, 0, 0);
      b.angularVelocity.set(0, 0, 0);
      _eulerA.setFromQuaternion(
        _quatA.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w),
        'YXZ'
      );
      b.quaternion.setFromEuler(0, _eulerA.y, 0);
      this.notify('Chassis Stabilized', 'Active vehicle uprighted on road surface.', 'accent');
    } else {
      this.playerPos.y = 0;
      this.playerVel.set(0, 0, 0);
    }
  }

  public clearWantedLevel(): void {
    if (this.wantedLevel === 0) return;
    const cost = this.wantedLevel * 200;
    if (this.save.credits < cost) {
      this.notify('Insufficient Credits', `Need ₵${cost} to scrub NCPD signal.`, 'warning');
      return;
    }
    this.save.credits -= cost;
    this.wantedLevel = 0;
    this.wantedCooldown = 0;
    this.despawnPoliceUnits();
    this.persistSave();
    this.notify('Signal Scrubbed', `NCPD pursuit cleared for ₵${cost}.`, 'success');
  }

  public startMission(mission: MissionDefinition): void {
    this.activeMission = mission;
    this.missionStep = 0;
    this.missionCounter = 0;
    this.missionTimeLeft = mission.timeLimitSec ?? null;
    this.updateBeaconPosition();
    this.notify('Contract Active', mission.title, 'accent');
    this.audio.playChime('checkpoint');
    this.emitHud();
  }

  public abandonMission(): void {
    this.activeMission = null;
    this.beaconGroup.visible = false;
    this.emitHud();
  }

  public purchaseUpgrade(key: keyof RpgUpgradeLevels): void {
    const current = this.save.upgrades[key];
    if (current >= 5) return;
    const creditCost = (current + 1) * 450;
    if (this.save.credits < creditCost) {
      this.notify('Insufficient Credits', `Requires ₵${creditCost} to upgrade.`, 'warning');
      return;
    }
    this.save.credits -= creditCost;
    this.save.upgrades[key] = current + 1;
    this.syncVitalCaps();
    this.applyUpgradesToVehicles();
    this.persistSave();
    this.audio.playChime('level');
    this.notify('Cyber-Rig Upgraded', `${key.toUpperCase()} upgraded to Tier ${current + 1}.`, 'success');
    this.emitHud();
  }

  public unlockOrDeliverVehicle(vehicleId: VehicleTypeId): void {
    const spec = VEHICLE_SPECS[vehicleId];
    if (!this.save.unlockedVehicles.includes(vehicleId)) {
      if (this.save.credits < spec.unlockCost) {
        this.notify('Insufficient Credits', `${spec.name} costs ₵${spec.unlockCost}.`, 'warning');
        return;
      }
      this.save.credits -= spec.unlockCost;
      this.save.unlockedVehicles.push(vehicleId);
      this.persistSave();
      this.audio.playChime('mission');
    }

    // Deliver vehicle to nearest clear point beside player
    const existing = this.vehicles.find((v) => v.spec.id === vehicleId && !v.isPolice);
    const targetPos = this.getPlayerWorldPos();
    const spawnX = THREE.MathUtils.clamp(targetPos.x + 5, -CITY_LIMIT + 10, CITY_LIMIT - 10);
    const spawnZ = THREE.MathUtils.clamp(targetPos.z, -CITY_LIMIT + 10, CITY_LIMIT - 10);

    if (existing) {
      existing.chassisBody.position.set(spawnX, 1.35, spawnZ);
      existing.chassisBody.velocity.set(0, 0, 0);
      existing.chassisBody.angularVelocity.set(0, 0, 0);
      existing.chassisBody.quaternion.setFromEuler(0, this.playerYaw, 0);
      if (this.controlMode === 'vehicle') {
        this.activeVehicle = existing;
      }
    } else {
      const created = this.spawnDrivableVehicle(spec, spawnX, 1.35, spawnZ, this.playerYaw);
      if (this.controlMode === 'vehicle') {
        this.activeVehicle = created;
      }
    }
    this.notify('Vehicle Delivered', `${spec.name} dropped to your coordinates.`, 'success');
    this.emitHud();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);
    this.renderer.domElement.removeEventListener('touchstart', this.handleTouchStart);
    window.removeEventListener('touchmove', this.handleTouchMove);
    window.removeEventListener('touchend', this.handleTouchEnd);
    window.removeEventListener('touchcancel', this.handleTouchEnd);
    window.removeEventListener('contextmenu', this.handleContextMenu);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.audio.dispose();
    this.city.dispose();
    this.textures.dispose();
    this.particleGeoSphere.dispose();
    this.particleGeoRing.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // --- Internal Builders & Helpers ---

  private syncVitalCaps(): void {
    this.maxHealth = 100 + this.save.upgrades.armor * 25;
    this.maxShield = 60 + this.save.upgrades.armor * 20;
    this.health = Math.min(this.maxHealth, Math.max(this.health, this.maxHealth));
    this.shield = Math.min(this.maxShield, Math.max(this.shield, this.maxShield));
  }

  private applyUpgradesToVehicles(): void {
    const suspBonus = 1 + this.save.upgrades.suspension * 0.12;
    this.vehicles.forEach((v) => {
      v.vehicle.wheelInfos.forEach((wi) => {
        wi.suspensionStiffness = v.spec.suspensionStiffness * suspBonus;
        wi.frictionSlip = v.spec.frictionSlip * (1 + this.save.upgrades.suspension * 0.08);
      });
    });
  }

  private spawnDrivableVehicle(
    spec: VehicleSpec,
    x: number,
    y: number,
    z: number,
    yaw: number,
    isPolice = false
  ): DrivableVehicle {
    const [w, h, l] = spec.chassisSize;
    const chassisBody = new CANNON.Body({
      mass: spec.mass,
      material: this.chassisMaterial,
      angularDamping: 0.35,
      linearDamping: 0.05,
    });
    chassisBody.addShape(
      new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.48, l * 0.5)),
      new CANNON.Vec3(0, 0.1, 0)
    );
    chassisBody.position.set(x, y, z);
    chassisBody.quaternion.setFromEuler(0, yaw, 0);

    const vehicle = new CANNON.RaycastVehicle({
      chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2,
    });

    const suspMult = 1 + this.save.upgrades.suspension * 0.12;
    const wheelOptions = {
      radius: spec.wheelRadius,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      suspensionStiffness: spec.suspensionStiffness * suspMult,
      suspensionRestLength: spec.suspensionRestLength,
      frictionSlip: spec.frictionSlip * (1 + this.save.upgrades.suspension * 0.08),
      dampingRelaxation: spec.dampingRelaxation,
      dampingCompression: spec.dampingCompression,
      maxSuspensionForce: 100000,
      rollInfluence: spec.rollInfluence,
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      chassisConnectionPointLocal: new CANNON.Vec3(),
      maxSuspensionTravel: 0.38,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
    };

    const halfW = w * 0.48;
    const frontZ = l * 0.32;
    const rearZ = -l * 0.32;
    const connY = -h * 0.14;

    const offsets = [
      new CANNON.Vec3(halfW, connY, frontZ), // Front Left (0)
      new CANNON.Vec3(-halfW, connY, frontZ), // Front Right (1)
      new CANNON.Vec3(halfW, connY, rearZ), // Rear Left (2)
      new CANNON.Vec3(-halfW, connY, rearZ), // Rear Right (3)
    ];

    offsets.forEach((pt) => {
      vehicle.addWheel({
        ...wheelOptions,
        chassisConnectionPointLocal: pt.clone(),
      });
    });

    vehicle.addToWorld(this.world);

    const rig = createVehicleVisualRig(
      isPolice ? { ...spec, isPolice: true } : spec,
      this.textures.contactShadowMap,
      this.isSoftwareGl
    );
    this.scene.add(rig.chassisGroup);
    rig.wheelMeshes.forEach((wm) => this.scene.add(wm));

    const entry: DrivableVehicle = {
      id: `${spec.id}-${Math.random().toString(36).slice(2, 6)}`,
      spec,
      chassisBody,
      vehicle,
      rig,
      isPolice,
      aiPhase: Math.random() * Math.PI * 2,
    };

    // Impact audio + barrel detonation on hard collision
    chassisBody.addEventListener('collide', (ev: { body: CANNON.Body; contact: CANNON.ContactEquation }) => {
      const impactSpeed = Math.abs(ev.contact.getImpactVelocityAlongNormal());
      if (impactSpeed > 5.5 && entry === this.activeVehicle) {
        this.audio.playImpact(impactSpeed / 26);
        this.spawnSparkBurst(
          _vec3A.set(chassisBody.position.x, chassisBody.position.y + 0.4, chassisBody.position.z),
          0xf59e0b,
          6
        );
        // Check if struck an explosive barrel
        const hitProp = this.city.dynamicProps.find((p) => p.body === ev.body);
        if (hitProp && hitProp.explosive && !hitProp.detonated && impactSpeed > 7) {
          this.detonateBarrel(hitProp);
        }
        // Check if struck traffic vehicle
        const hitTraffic = this.traffic.find((t) => t.body === ev.body);
        if (hitTraffic && impactSpeed > 8) {
          hitTraffic.stunTimer = 3.5;
          this.addWanted(1, 'Traffic Collision Reported');
        }
      }
    });

    if (isPolice) {
      this.policeVehicles.push(entry);
    } else {
      this.vehicles.push(entry);
    }
    return entry;
  }

  private spawnTrafficFleet(): void {
    const colors = [0x64748b, 0x3b82f6, 0xe2e8f0, 0x14b8a6, 0xf97316, 0x6366f1];
    for (let i = 0; i < 10; i++) {
      const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const roadIdx = i % ROAD_COORDS.length;
      const dir: 1 | -1 = i % 4 < 2 ? 1 : -1;
      const laneOffset = dir === 1 ? -4.2 : 4.2;
      const laneCoord = ROAD_COORDS[roadIdx] + laneOffset;
      const startAlong = -110 + ((i * 47) % 220);

      const spec: VehicleSpec = {
        ...VEHICLE_SPECS.valkyrie,
        primaryColor: colors[i % colors.length],
        accentColor: 0x38bdf8,
        chassisSize: [2.0, 0.82, 4.4],
      };
      const rig = createVehicleVisualRig(spec, this.textures.contactShadowMap, this.isSoftwareGl);
      // Attach static wheel positions directly inside chassisGroup for lightweight traffic
      const wheelOffsets: [number, number, number][] = [
        [0.95, -0.35, 1.4],
        [-0.95, -0.35, 1.4],
        [0.95, -0.35, -1.4],
        [-0.95, -0.35, -1.4],
      ];
      rig.wheelMeshes.forEach((wm, wi) => {
        wm.position.set(...wheelOffsets[wi]);
        rig.chassisGroup.add(wm);
      });
      this.scene.add(rig.chassisGroup);

      const body = new CANNON.Body({
        mass: 900,
        material: this.propMaterial,
        linearDamping: 0.45,
        angularDamping: 0.65,
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(1.0, 0.55, 2.2)));
      if (axis === 'z') {
        body.position.set(laneCoord, 0.85, startAlong);
        body.quaternion.setFromEuler(0, dir === 1 ? 0 : Math.PI, 0);
      } else {
        body.position.set(startAlong, 0.85, laneCoord);
        body.quaternion.setFromEuler(0, dir === 1 ? Math.PI / 2 : -Math.PI / 2, 0);
      }
      this.world.addBody(body);

      this.traffic.push({
        mesh: rig.chassisGroup,
        body,
        axis,
        laneCoord,
        dir,
        speed: 11 + (i % 4) * 2.5,
        stunTimer: 0,
      });
    }
  }

  private spawnCitizens(): void {
    // Spawn 20 sculpted 3D animated citizens along sidewalks (including a few near start boulevard)
    for (let i = 0; i < 20; i++) {
      const rig = createCitizenVisualRig(i);
      const road = i < 4 ? 0 : ROAD_COORDS[i % ROAD_COORDS.length];
      const side = i % 2 === 0 ? 10.6 : -10.6;
      const along = i < 4 ? 4 + i * 9 : -115 + i * 12;
      const x = i >= 4 && i % 3 === 0 ? along : road + side;
      const z = i >= 4 && i % 3 === 0 ? road + side : along;
      rig.root.position.set(x, 0, z);
      this.scene.add(rig.root);

      this.citizens.push({
        rig,
        x,
        z,
        dirX: i >= 4 && i % 3 === 0 ? (i % 2 === 0 ? 1 : -1) : 0,
        dirZ: i >= 4 && i % 3 === 0 ? 0 : i % 2 === 0 ? 1 : -1,
        speed: 1.65 + (i % 3) * 0.45,
        phase: Math.random() * Math.PI * 2,
        fleeTimer: 0,
      });
    }
  }

  private spawnSecurityDrones(): void {
    const spots = [
      new THREE.Vector3(6, 7.6, 2),
      new THREE.Vector3(-60, 7.5, -60),
      new THREE.Vector3(-90, 8.2, -100),
      new THREE.Vector3(30, 8.0, -30),
      new THREE.Vector3(-55, 7.8, 86),
    ];
    spots.forEach((home, idx) => {
      const rig = createSecurityDroneRig();
      rig.root.position.copy(home);
      this.scene.add(rig.root);
      this.drones.push({
        rig,
        pos: home.clone(),
        vel: new THREE.Vector3(),
        homePos: home.clone(),
        orbitAngle: idx * 1.5,
        hp: 100,
        disabledTimer: 0,
      });
    });
  }

  // --- Gameplay Actions ---

  private onKeyPressed(code: string): void {
    if (code === 'KeyE' || code === 'KeyF') {
      this.toggleVehicleEntry();
    } else if (code === 'KeyC') {
      this.cycleCameraMode();
    } else if (code === 'KeyT') {
      const order: TimeOfDay[] = ['sunset', 'night', 'day'];
      this.setTimeOfDay(order[(order.indexOf(this.timeOfDay) + 1) % order.length]);
    } else if (code === 'KeyQ') {
      this.toggleSlowMo();
    } else if (code === 'KeyR') {
      this.resetActiveVehicle();
    } else if (code === 'Digit1') {
      this.activeWeapon = 'impulse';
      this.emitHud();
    } else if (code === 'Digit2') {
      this.activeWeapon = 'repulsor';
      this.emitHud();
    } else if (code === 'KeyJ' && this.controlMode === 'foot') {
      this.fireKineticWeapon('impulse');
    } else if (code === 'KeyG' && this.controlMode === 'foot') {
      this.fireKineticWeapon('repulsor');
    }
  }

  private toggleVehicleEntry(): void {
    if (this.controlMode === 'vehicle' && this.activeVehicle) {
      // Exit vehicle beside driver door
      const cb = this.activeVehicle.chassisBody;
      // Cut engine throttle & apply light parking brake
      for (let i = 0; i < 4; i++) {
        this.activeVehicle.vehicle.applyEngineForce(0, i);
        this.activeVehicle.vehicle.setBrake(25, i);
      }
      _quatA.set(cb.quaternion.x, cb.quaternion.y, cb.quaternion.z, cb.quaternion.w);
      _vec3A.set(2.4, 0, 0).applyQuaternion(_quatA);
      this.playerPos.set(cb.position.x + _vec3A.x, 0, cb.position.z + _vec3A.z);
      this.playerVel.set(0, 0, 0);
      _eulerA.setFromQuaternion(_quatA, 'YXZ');
      this.playerYaw = _eulerA.y;
      this.activeVehicle.rig.driverGroup.visible = false;
      this.playerRig.root.position.copy(this.playerPos);
      this.playerRig.root.rotation.y = this.playerYaw;
      this.playerRig.root.visible = true;
      this.controlMode = 'foot';
      this.audio.updateVehicleAudio(false, 0, false, false, 1);
      this.notify('On Foot', 'Use Joystick to move · Pulse & Wave buttons to blast', 'accent');
      this.emitHud();
    } else {
      // Find closest drivable vehicle within 7.5m
      const nearest = this.findNearestVehicle(7.5);
      if (nearest) {
        if (this.activeVehicle) this.activeVehicle.rig.driverGroup.visible = false;
        this.activeVehicle = nearest;
        this.activeVehicle.rig.driverGroup.visible = true;
        this.controlMode = 'vehicle';
        this.playerRig.root.visible = false;
        this.notify('Entered Vehicle', nearest.spec.name, 'accent');
        this.emitHud();
      }
    }
  }

  private findNearestVehicle(maxDist: number): DrivableVehicle | null {
    let best: DrivableVehicle | null = null;
    let bestSq = maxDist * maxDist;
    const all = [...this.vehicles, ...this.policeVehicles];
    for (const v of all) {
      const dx = v.chassisBody.position.x - this.playerPos.x;
      const dz = v.chassisBody.position.z - this.playerPos.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = v;
      }
    }
    return best;
  }

  private fireKineticWeapon(mode: 'impulse' | 'repulsor'): void {
    if (this.weaponCooldown > 0) return;
    const coreBonus = 1 + this.save.upgrades.kineticCore * 0.22;
    this.activeWeapon = mode;
    this.weaponCooldown = mode === 'repulsor' ? 1.4 / Math.sqrt(coreBonus) : 0.35 / Math.sqrt(coreBonus);
    if (mode === 'repulsor') {
      this.repulsorAnim = 0.55;
    } else {
      this.weaponRecoil = 0.28;
    }
    this.audio.playKineticPulse(mode === 'repulsor');

    if (mode === 'repulsor') {
      // Radial gravity shockwave around player!
      const origin = this.playerPos.clone().add(new THREE.Vector3(0, 1.1, 0));
      this.spawnShockwaveRing(origin, 0x38bdf8, 12);
      const radius = 15 + this.save.upgrades.kineticCore * 1.6;
      const forceMag = 520 * coreBonus;

      this.city.dynamicProps.forEach((prop) => {
        if (prop.detonated) return;
        const dx = prop.body.position.x - origin.x;
        const dy = prop.body.position.y - origin.y;
        const dz = prop.body.position.z - origin.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < radius && dist > 0.1) {
          prop.body.wakeUp();
          const falloff = 1 - dist / radius;
          _cannonVecA.set((dx / dist) * forceMag * falloff, (0.65 + falloff) * forceMag * 0.75, (dz / dist) * forceMag * falloff);
          prop.body.applyImpulse(_cannonVecA);
          if (prop.explosive && dist < 8) {
            this.detonateBarrel(prop);
          }
        }
      });

      // Push nearby vehicles & traffic too!
      const pushBody = (body: CANNON.Body, mult: number) => {
        const dx = body.position.x - origin.x;
        const dz = body.position.z - origin.z;
        const dist = Math.hypot(dx, dz);
        if (dist < radius && dist > 0.2) {
          body.wakeUp();
          const falloff = 1 - dist / radius;
          _cannonVecA.set((dx / dist) * forceMag * mult * falloff, forceMag * mult * 0.45 * falloff, (dz / dist) * forceMag * mult * falloff);
          body.applyImpulse(_cannonVecA);
        }
      };
      this.vehicles.forEach((v) => pushBody(v.chassisBody, 6.5));
      this.policeVehicles.forEach((v) => pushBody(v.chassisBody, 7.0));
      this.traffic.forEach((t) => {
        const dist = Math.hypot(t.body.position.x - origin.x, t.body.position.z - origin.z);
        if (dist < radius) {
          t.stunTimer = 3.0;
          pushBody(t.body, 5.5);
        }
      });

      // Damage & knock back nearby drones
      this.drones.forEach((d) => {
        if (d.disabledTimer > 0) return;
        const dist = d.pos.distanceTo(origin);
        if (dist < radius) {
          this.damageDrone(d, 75 * coreBonus, d.pos.clone().sub(origin).normalize().multiplyScalar(22));
        }
      });
    } else {
      // Precision Kinetic Impulse Bolt along camera forward direction
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      const start = this.playerPos.clone().add(new THREE.Vector3(0, 1.35, 0));
      this.spawnSparkBurst(start.clone().addScaledVector(forward, 1.1), 0x22d3ee, 4);

      // Check hit against barrels, crates, drones, vehicles along forward cone (up to 48m)
      let hitPoint = start.clone().addScaledVector(forward, 42);
      let bestDist = 48;
      let hitProp: DynamicProp | null = null;
      let hitDrone: DroneAgent | null = null;
      let hitBody: CANNON.Body | null = null;

      const testSphere = (pos: THREE.Vector3, radius: number): number | null => {
        _vec3B.copy(pos).sub(start);
        const proj = _vec3B.dot(forward);
        if (proj < 0.8 || proj > bestDist) return null;
        _vec3C.copy(start).addScaledVector(forward, proj);
        if (_vec3C.distanceTo(pos) <= radius) return proj;
        return null;
      };

      for (const prop of this.city.dynamicProps) {
        if (prop.detonated) continue;
        const d = testSphere(_vec3A.set(prop.body.position.x, prop.body.position.y, prop.body.position.z), 1.5);
        if (d !== null) {
          bestDist = d;
          hitProp = prop;
          hitDrone = null;
          hitBody = prop.body;
          hitPoint.copy(start).addScaledVector(forward, d);
        }
      }
      for (const drone of this.drones) {
        if (drone.disabledTimer > 0) continue;
        const d = testSphere(drone.pos, 1.8);
        if (d !== null) {
          bestDist = d;
          hitDrone = drone;
          hitProp = null;
          hitBody = null;
          hitPoint.copy(start).addScaledVector(forward, d);
        }
      }
      for (const t of this.traffic) {
        const d = testSphere(_vec3A.set(t.body.position.x, t.body.position.y, t.body.position.z), 2.5);
        if (d !== null) {
          bestDist = d;
          hitBody = t.body;
          hitProp = null;
          hitDrone = null;
          t.stunTimer = 2.5;
          hitPoint.copy(start).addScaledVector(forward, d);
        }
      }

      // Draw glowing kinetic tracer spheres along shot path
      for (let s = 0.15; s <= 1.0; s += 0.17) {
        const pt = start.clone().lerp(hitPoint, s);
        this.spawnParticle(pt, new THREE.Vector3(0, 0.3, 0), 0x22d3ee, 0.18, 0.4);
      }

      if (hitDrone) {
        this.damageDrone(hitDrone, 65 * coreBonus, forward.clone().multiplyScalar(18));
      } else if (hitProp) {
        hitProp.body.wakeUp();
        _cannonVecA.set(forward.x * 460 * coreBonus, 240 * coreBonus, forward.z * 460 * coreBonus);
        hitProp.body.applyImpulse(_cannonVecA);
        this.spawnSparkBurst(hitPoint, 0x38bdf8, 8);
        if (hitProp.explosive) {
          this.detonateBarrel(hitProp);
        }
      } else if (hitBody) {
        hitBody.wakeUp();
        _cannonVecA.set(forward.x * 3800 * coreBonus, 1400 * coreBonus, forward.z * 3800 * coreBonus);
        hitBody.applyImpulse(_cannonVecA);
        this.spawnSparkBurst(hitPoint, 0xf59e0b, 10);
        this.addWanted(1, 'Kinetic Discharge on Traffic');
      }
    }
  }

  private damageDrone(drone: DroneAgent, dmg: number, knockVel: THREE.Vector3): void {
    drone.hp -= dmg;
    drone.vel.add(knockVel);
    this.spawnSparkBurst(drone.pos, 0xef4444, 10);
    if (drone.hp <= 0) {
      drone.disabledTimer = 18;
      drone.rig.root.visible = false;
      this.audio.playExplosion();
      this.spawnShockwaveRing(drone.pos, 0xf97316, 8);
      this.awardProgress(220, 95, 'Security Drone Neutralized');
      this.save.totalDestruction += 1;
      this.addWanted(1, 'Security Drone Destroyed');
    }
  }

  private detonateBarrel(barrel: DynamicProp): void {
    if (barrel.detonated) return;
    barrel.detonated = true;
    barrel.mesh.visible = false;
    const origin = new THREE.Vector3(barrel.body.position.x, barrel.body.position.y, barrel.body.position.z);
    // Park exploded body below ground temporarily, respawn after 24s
    barrel.body.position.set(barrel.initialPos.x, -40, barrel.initialPos.z);
    barrel.body.velocity.set(0, 0, 0);
    barrel.body.sleep();

    this.audio.playExplosion();
    this.spawnShockwaveRing(origin, 0xf97316, 14);
    this.spawnSparkBurst(origin, 0xf59e0b, 16);

    // Radial physics blast on every nearby rigid body
    const blastRadius = 16;
    const applyBlast = (body: CANNON.Body, impulseScale: number) => {
      const dx = body.position.x - origin.x;
      const dy = body.position.y - origin.y + 0.5;
      const dz = body.position.z - origin.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < blastRadius && dist > 0.1) {
        body.wakeUp();
        const factor = (1 - dist / blastRadius) * impulseScale;
        _cannonVecA.set((dx / dist) * factor, Math.max(0.4, dy / dist) * factor * 1.15, (dz / dist) * factor);
        body.applyImpulse(_cannonVecA);
      }
    };

    this.city.dynamicProps.forEach((other) => {
      if (other.detonated || other === barrel) return;
      const dist = Math.hypot(other.body.position.x - origin.x, other.body.position.z - origin.z);
      if (dist < blastRadius) {
        applyBlast(other.body, 580);
        if (other.explosive && dist < 7.5) {
          setTimeout(() => {
            if (!this.disposed) this.detonateBarrel(other);
          }, 140);
        }
      }
    });
    this.vehicles.forEach((v) => applyBlast(v.chassisBody, 5500));
    this.policeVehicles.forEach((v) => applyBlast(v.chassisBody, 6200));

    this.save.totalDestruction += 1;
    this.awardProgress(120, 45);
    this.addWanted(1, 'Explosive Detonation');

    // Demolition mission counter
    if (this.activeMission && this.activeMission.type === 'demolition') {
      this.missionCounter += 1;
      const target = this.activeMission.targetCount ?? 5;
      if (this.missionCounter >= target) {
        this.completeActiveMission();
      } else {
        this.notify('Demolition Progress', `${this.missionCounter} / ${target} energy barrels detonated`, 'accent');
      }
    }

    // Respawn barrel smoothly later so sandbox never runs empty
    setTimeout(() => {
      if (this.disposed) return;
      barrel.detonated = false;
      barrel.mesh.visible = true;
      barrel.body.position.set(barrel.initialPos.x, barrel.initialPos.y + 0.5, barrel.initialPos.z);
      barrel.body.velocity.set(0, 0, 0);
      barrel.body.angularVelocity.set(0, 0, 0);
      barrel.body.quaternion.setFromEuler(0, 0, 0);
      barrel.body.wakeUp();
    }, 24000);
  }

  private addWanted(amount: number, reason: string): void {
    const prev = this.wantedLevel;
    this.wantedLevel = Math.min(5, this.wantedLevel + amount);
    this.wantedCooldown = 22;
    if (this.wantedLevel > prev) {
      this.notify(`Wanted Level ${this.wantedLevel}`, reason, 'warning');
      this.ensurePolicePursuitCount();
    }
  }

  private ensurePolicePursuitCount(): void {
    const desired = Math.min(3, this.wantedLevel);
    while (this.policeVehicles.length < desired) {
      const pPos = this.getPlayerWorldPos();
      // Spawn police unit 65m away on nearest avenue
      const roadX = ROAD_COORDS.reduce((a, b) => (Math.abs(b - pPos.x) < Math.abs(a - pPos.x) ? b : a));
      const spawnZ = THREE.MathUtils.clamp(pPos.z + (Math.random() > 0.5 ? 65 : -65), -145, 145);
      this.spawnDrivableVehicle(
        { ...VEHICLE_SPECS.aegis, name: 'NCPD Interceptor', isPolice: true },
        roadX,
        1.2,
        spawnZ,
        0,
        true
      );
    }
  }

  private despawnPoliceUnits(): void {
    this.policeVehicles.forEach((pv) => {
      pv.vehicle.removeFromWorld(this.world);
      this.scene.remove(pv.rig.chassisGroup);
      pv.rig.wheelMeshes.forEach((wm) => this.scene.remove(wm));
    });
    this.policeVehicles = [];
  }

  private awardProgress(credits: number, xp: number, title?: string): void {
    this.save.credits += Math.round(credits);
    this.save.xp += Math.round(xp);
    const nextLevelXp = this.save.level * 500;
    if (this.save.xp >= nextLevelXp) {
      this.save.xp -= nextLevelXp;
      this.save.level += 1;
      this.save.skillPoints += 1;
      this.audio.playChime('level');
      this.notify(`Level ${this.save.level} Reached`, '+1 Skill Point · Higher Street Rep unlocked', 'success');
    } else if (title) {
      this.notify(title, `+₵${Math.round(credits)} · +${Math.round(xp)} XP`, 'success');
    }
    this.persistSave();
  }

  private persistSave(): void {
    this.onSaveUpdate({
      ...this.save,
      upgrades: { ...this.save.upgrades },
      unlockedVehicles: [...this.save.unlockedVehicles],
      completedMissions: [...this.save.completedMissions],
    });
  }

  private notify(title: string, detail: string, tone: HudNotification['tone']): void {
    this.notification = { id: this.notifCounter++, title, detail, tone };
    this.notifTimer = 3.4;
  }

  private updateBeaconPosition(): void {
    if (!this.activeMission) {
      this.beaconGroup.visible = false;
      return;
    }
    const cp = this.activeMission.checkpoints[Math.min(this.missionStep, this.activeMission.checkpoints.length - 1)];
    if (!cp) {
      this.beaconGroup.visible = false;
      return;
    }
    this.beaconGroup.position.set(cp.x, 0, cp.z);
    this.beaconGroup.visible = true;
  }

  private completeActiveMission(): void {
    if (!this.activeMission) return;
    const m = this.activeMission;
    if (!this.save.completedMissions.includes(m.id)) {
      this.save.completedMissions.push(m.id);
    }
    this.activeMission = null;
    this.beaconGroup.visible = false;
    this.audio.playChime('mission');
    this.awardProgress(m.rewardCredits, m.rewardXp, `Contract Complete: ${m.title}`);
    this.emitHud();
  }

  private spawnParticle(pos: THREE.Vector3, vel: THREE.Vector3, colorHex: number, maxAge: number, scale = 1): void {
    if (this.particles.length > 75) return;
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92 });
    const mesh = new THREE.Mesh(this.particleGeoSphere, mat);
    mesh.position.copy(pos);
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);
    this.particles.push({ mesh, vel, age: 0, maxAge, scaleRate: -scale / maxAge });
  }

  private spawnSparkBurst(origin: THREE.Vector3, colorHex: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 16,
        3 + Math.random() * 11,
        (Math.random() - 0.5) * 16
      );
      this.spawnParticle(origin, vel, colorHex, 0.45 + Math.random() * 0.35, 0.32 + Math.random() * 0.25);
    }
  }

  private spawnShockwaveRing(origin: THREE.Vector3, colorHex: number, expandRate: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(this.particleGeoRing, mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.copy(origin);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3(0, 0.2, 0),
      age: 0,
      maxAge: 0.55,
      scaleRate: expandRate,
      isRing: true,
    });
  }

  private getPlayerWorldPos(): THREE.Vector3 {
    if (this.controlMode === 'vehicle' && this.activeVehicle) {
      const p = this.activeVehicle.chassisBody.position;
      return _vec3A.set(p.x, p.y, p.z);
    }
    return this.playerPos;
  }

  // --- Per-Frame Simulation Updates ---

  private readCombinedAxes(dt: number): {
    moveX: number;
    moveY: number;
    boost: boolean;
    drift: boolean;
    jump: boolean;
    sprint: boolean;
  } {
    const keyX =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const keyY =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);

    let gpX = 0;
    let gpY = 0;
    let gpBoost = false;
    let gpDrift = false;
    let gpJump = false;

    const pads = navigator.getGamepads?.();
    const gp = pads ? Array.from(pads).find((p) => p && p.connected) : null;
    if (gp) {
      const deadzone = (val: number) => (Math.abs(val) > 0.14 ? val : 0);
      gpX = deadzone(gp.axes[0] ?? 0);
      gpY = -deadzone(gp.axes[1] ?? 0);
      // Right trigger (7) / Left trigger (6) also drive/reverse in vehicle mode
      const rt = gp.buttons[7]?.value ?? 0;
      const lt = gp.buttons[6]?.value ?? 0;
      if (this.controlMode === 'vehicle' && (rt > 0.1 || lt > 0.1)) {
        gpY = rt - lt;
      }
      // Right stick camera look
      const rx = deadzone(gp.axes[2] ?? 0);
      const ry = deadzone(gp.axes[3] ?? 0);
      if (rx !== 0 || ry !== 0) {
        this.camOrbitYaw -= rx * 2.2 * dt;
        this.camOrbitPitch = THREE.MathUtils.clamp(this.camOrbitPitch + ry * 1.4 * dt, 0.06, 0.95);
      }
      gpBoost = Boolean(gp.buttons[0]?.pressed || gp.buttons[5]?.pressed);
      gpDrift = Boolean(gp.buttons[1]?.pressed || gp.buttons[4]?.pressed);
      gpJump = Boolean(gp.buttons[0]?.pressed);

      const interactNow = Boolean(gp.buttons[3]?.pressed);
      if (interactNow && !this.gamepadInteractPrev) {
        this.toggleVehicleEntry();
      }
      this.gamepadInteractPrev = interactNow;
    }

    const moveX = THREE.MathUtils.clamp(keyX + this.virtualJoyX + gpX, -1, 1);
    const moveY = THREE.MathUtils.clamp(keyY + this.virtualJoyY + gpY, -1, 1);

    return {
      moveX,
      moveY,
      boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualButtons.has('boost') || gpBoost,
      drift: this.keys.has('Space') || this.virtualButtons.has('drift') || gpDrift,
      jump: this.keys.has('Space') || this.virtualButtons.has('jump') || gpJump,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualButtons.has('sprint') || gpBoost,
    };
  }

  private updateVehicleControls(dt: number): void {
    if (!this.activeVehicle) return;
    const v = this.activeVehicle;
    const spec = v.spec;

    const input = this.readCombinedAxes(dt);
    const throttle = input.moveY; // +1 forward, -1 reverse
    const steerInput = -input.moveX; // +1 left, -1 right
    const handbrake = input.drift;
    const wantBoost = input.boost && this.boost > 2 && throttle > 0.1;

    const turboMult = 1 + this.save.upgrades.turbo * 0.14;
    const speedKmh = Math.abs(v.vehicle.currentVehicleSpeedKmHour);
    const maxSpeed = spec.topSpeedKmh * turboMult;

    // Analog speed-sensitive steering smoothing
    const speedSteerFactor = THREE.MathUtils.clamp(1 - speedKmh / 340, 0.36, 1.0);
    const targetSteer = steerInput * spec.maxSteer * speedSteerFactor;
    this.currentSteer = THREE.MathUtils.damp(this.currentSteer, targetSteer, 10, dt);
    v.vehicle.setSteeringValue(this.currentSteer, 0);
    v.vehicle.setSteeringValue(this.currentSteer, 1);

    // Proportional engine & braking forces (+force drives along +Z)
    let engineForce = 0;
    let brakeForce = 0;
    if (throttle > 0.08) {
      if (v.vehicle.currentVehicleSpeedKmHour < -5) {
        brakeForce = spec.brakeForce * throttle;
      } else if (speedKmh < maxSpeed) {
        engineForce = spec.engineForce * turboMult * throttle;
      }
    } else if (throttle < -0.08) {
      const revMag = -throttle;
      if (v.vehicle.currentVehicleSpeedKmHour > 6) {
        brakeForce = spec.brakeForce * revMag;
      } else if (speedKmh < 75) {
        engineForce = -spec.engineForce * 0.65 * revMag;
      }
    } else {
      // Gentle regenerative drag when coasting
      brakeForce = 6;
    }

    // Apply force to all 4 wheels (front 35%, rear 65% for lively sports feel)
    v.vehicle.applyEngineForce(engineForce * 0.38, 0);
    v.vehicle.applyEngineForce(engineForce * 0.38, 1);
    v.vehicle.applyEngineForce(engineForce * 0.68, 2);
    v.vehicle.applyEngineForce(engineForce * 0.68, 3);

    // Handbrake drift drops rear wheel frictionSlip & locks rear gently
    const suspGripBonus = 1 + this.save.upgrades.suspension * 0.08;
    const rearSlip = handbrake ? spec.driftFrictionSlip : spec.frictionSlip * suspGripBonus;
    v.vehicle.wheelInfos[2].frictionSlip = rearSlip;
    v.vehicle.wheelInfos[3].frictionSlip = rearSlip;

    v.vehicle.setBrake(brakeForce, 0);
    v.vehicle.setBrake(brakeForce, 1);
    v.vehicle.setBrake(handbrake ? spec.brakeForce * 0.45 : brakeForce, 2);
    v.vehicle.setBrake(handbrake ? spec.brakeForce * 0.45 : brakeForce, 3);

    // Nitro Overdrive Boost
    if (wantBoost) {
      this.boost = Math.max(0, this.boost - dt * 28);
      _quatA.set(
        v.chassisBody.quaternion.x,
        v.chassisBody.quaternion.y,
        v.chassisBody.quaternion.z,
        v.chassisBody.quaternion.w
      );
      _vec3A.set(0, 0, 1).applyQuaternion(_quatA);
      const boostImpulse = spec.mass * 19 * turboMult * dt;
      _cannonVecA.set(_vec3A.x * boostImpulse, 0, _vec3A.z * boostImpulse);
      v.chassisBody.applyImpulse(_cannonVecA);
      v.rig.thrusterMat.emissiveIntensity = 4.2;
    } else {
      this.boost = Math.min(100, this.boost + dt * 13);
      v.rig.thrusterMat.emissiveIntensity = 1.4 + (speedKmh / 200) * 1.1;
    }

    // Brake light glow & animated seated driver steering lean
    v.rig.brakeLightMat.emissiveIntensity = throttle < -0.08 || handbrake ? 3.8 : 1.1;
    v.rig.driverGroup.visible = true;
    v.rig.driverGroup.rotation.z = THREE.MathUtils.damp(v.rig.driverGroup.rotation.z, -this.currentSteer * 0.45, 10, dt);
    v.rig.driverGroup.rotation.y = THREE.MathUtils.damp(v.rig.driverGroup.rotation.y, this.currentSteer * 0.35, 10, dt);

    // Gentle aerodynamic downforce & soft world perimeter containment
    if (v.vehicle.numWheelsOnGround >= 2 && speedKmh > 60) {
      _cannonVecA.set(0, -spec.mass * 0.35 * (speedKmh / 150) * dt, 0);
      v.chassisBody.applyImpulse(_cannonVecA);
    }

    // Keep car inside coastal peninsula (turn gently back if approaching ocean/cliffs)
    const cx = v.chassisBody.position.x;
    const cz = v.chassisBody.position.z;
    if (Math.abs(cx) > CITY_LIMIT || Math.abs(cz) > CITY_LIMIT) {
      v.chassisBody.position.x = THREE.MathUtils.clamp(cx, -CITY_LIMIT, CITY_LIMIT);
      v.chassisBody.position.z = THREE.MathUtils.clamp(cz, -CITY_LIMIT, CITY_LIMIT);
      v.chassisBody.velocity.x *= -0.35;
      v.chassisBody.velocity.z *= -0.35;
    }

    // Track Stunt Airtime & Clean Landings
    const groundedWheels = v.vehicle.numWheelsOnGround;
    if (groundedWheels === 0 && v.chassisBody.position.y > 1.8) {
      if (this.airborneTime === 0) {
        this.jumpStartPos.set(cx, 0, cz);
      }
      this.airborneTime += dt;
    } else if (groundedWheels >= 2 && this.airborneTime > 0) {
      if (this.airborneTime >= 0.72) {
        const distMeters = Math.round(Math.hypot(cx - this.jumpStartPos.x, cz - this.jumpStartPos.z));
        const bonusCredits = Math.round(distMeters * 8 + this.airborneTime * 110);
        const bonusXp = Math.round(distMeters * 3 + this.airborneTime * 45);
        if (distMeters > this.save.bestJumpMeters) {
          this.save.bestJumpMeters = distMeters;
        }
        this.audio.playChime('checkpoint');
        this.awardProgress(bonusCredits, bonusXp, `Stunt Jump · ${distMeters}m (${this.airborneTime.toFixed(1)}s)`);

        if (this.activeMission && this.activeMission.type === 'stunt' && this.airborneTime >= 0.95) {
          this.missionCounter += 1;
          const target = this.activeMission.targetCount ?? 3;
          if (this.missionCounter >= target) {
            this.completeActiveMission();
          } else {
            this.missionStep = Math.min(this.missionCounter, this.activeMission.checkpoints.length - 1);
            this.updateBeaconPosition();
            this.notify('Stunt Ramp Cleared', `${this.missionCounter} / ${target} mega-jumps landed`, 'accent');
          }
        }
      }
      this.airborneTime = 0;
    }

    // Track Drift Chains
    const isSliding = this.isVehicleDrifting(v);
    if (isSliding && speedKmh > 32 && groundedWheels >= 2) {
      this.driftDist += (speedKmh / 3.6) * dt;
      this.driftCooldown = 0.65;
    } else if (this.driftCooldown > 0) {
      this.driftCooldown -= dt;
      if (this.driftCooldown <= 0 && this.driftDist > 18) {
        const dm = Math.round(this.driftDist);
        if (dm > this.save.longestDriftMeters) {
          this.save.longestDriftMeters = dm;
        }
        this.awardProgress(dm * 4, dm * 2, `Drift Chain · ${dm}m`);
        this.driftDist = 0;
      }
    }

    // Update turbine engine & drift audio
    this.audio.updateVehicleAudio(true, speedKmh, wantBoost, isSliding, this.timeScale);
  }

  private isVehicleDrifting(v: DrivableVehicle): boolean {
    const vel = v.chassisBody.velocity;
    const horizSpeed = Math.hypot(vel.x, vel.z);
    if (horizSpeed < 8) return false;
    _quatA.set(v.chassisBody.quaternion.x, v.chassisBody.quaternion.y, v.chassisBody.quaternion.z, v.chassisBody.quaternion.w);
    _vec3A.set(1, 0, 0).applyQuaternion(_quatA); // Local right vector
    const lateralSpeed = Math.abs(vel.x * _vec3A.x + vel.z * _vec3A.z);
    return lateralSpeed > 3.6;
  }

  private updateFootControls(dt: number): void {
    const input = this.readCombinedAxes(dt);
    const forward = input.moveY;
    const strafe = input.moveX;
    const sprinting = input.sprint;
    const jumpPressed = input.jump;

    // Camera-relative horizontal axes
    this.camera.getWorldDirection(_vec3A);
    _vec3A.y = 0;
    if (_vec3A.lengthSq() < 0.001) _vec3A.set(0, 0, -1);
    _vec3A.normalize();
    _vec3B.set(-_vec3A.z, 0, _vec3A.x); // Right vector

    _vec3C.set(0, 0, 0).addScaledVector(_vec3A, forward).addScaledVector(_vec3B, strafe);
    const inputMag = Math.min(1, _vec3C.length());
    const moveSpeed = (sprinting ? 13.5 : 8.4) * inputMag;

    if (inputMag > 0.05) {
      _vec3C.normalize();
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, _vec3C.x * moveSpeed, 12, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, _vec3C.z * moveSpeed, 12, dt);

      const targetYaw = Math.atan2(_vec3C.x, _vec3C.z);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);

      this.walkAnimPhase += dt * (sprinting ? 14 : 9.5) * inputMag;
    } else {
      this.playerVel.x = THREE.MathUtils.damp(this.playerVel.x, 0, 12, dt);
      this.playerVel.z = THREE.MathUtils.damp(this.playerVel.z, 0, 12, dt);
    }

    // Exo-Jump with current world gravity
    if (jumpPressed && this.playerGrounded) {
      this.playerVel.y = 10.5;
      this.playerGrounded = false;
    }
    this.playerVel.y += this.world.gravity.y * dt;

    const nextX = THREE.MathUtils.clamp(this.playerPos.x + this.playerVel.x * dt, -CITY_LIMIT, CITY_LIMIT);
    const nextZ = THREE.MathUtils.clamp(this.playerPos.z + this.playerVel.z * dt, -CITY_LIMIT, CITY_LIMIT);
    let nextY = this.playerPos.y + this.playerVel.y * dt;

    if (nextY <= 0) {
      nextY = 0;
      this.playerVel.y = 0;
      this.playerGrounded = true;
    }

    // Simple AABB collision against buildings so player cannot walk inside skyscrapers
    let blockedX = false;
    let blockedZ = false;
    const r = 0.65;
    for (const b of this.city.buildingBoxes) {
      if (nextX + r > b.minX && nextX - r < b.maxX && this.playerPos.z + r > b.minZ && this.playerPos.z - r < b.maxZ) {
        blockedX = true;
      }
      if (this.playerPos.x + r > b.minX && this.playerPos.x - r < b.maxX && nextZ + r > b.minZ && nextZ - r < b.maxZ) {
        blockedZ = true;
      }
    }
    if (!blockedX) this.playerPos.x = nextX;
    if (!blockedZ) this.playerPos.z = nextZ;
    this.playerPos.y = nextY;

    // Full Multi-Joint Skeletal Animation (Idle breathing, Stride knee-bend, Jump tuck, Recoil, Jet Flames)
    const horizSpeed = Math.hypot(this.playerVel.x, this.playerVel.z);
    const speedRatio = Math.min(1, horizSpeed / 10);
    if (this.weaponRecoil > 0) this.weaponRecoil = Math.max(0, this.weaponRecoil - dt);
    if (this.repulsorAnim > 0) this.repulsorAnim = Math.max(0, this.repulsorAnim - dt);

    const idleBreath = Math.sin(this.elapsedTime * 2.6);
    const rig = this.playerRig;

    if (!this.playerGrounded) {
      // Athletic Mid-Air Exo-Jump pose + bright blue kinetic jet flames
      rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, 1.0, 12, dt);
      rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, 0.22, 10, dt);
      rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, -0.58, 12, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.95, 12, dt);
      rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, 0.25, 12, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.45, 12, dt);
      rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, -0.75, 10, dt);
      rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, -0.55, 10, dt);
      const flamePulse = 0.85 + Math.sin(this.elapsedTime * 38) * 0.25;
      rig.jetFlameLeft.scale.set(1, flamePulse, 1);
      rig.jetFlameRight.scale.set(1, flamePulse, 1);
    } else if (speedRatio > 0.08) {
      // Articulated Walk & Sprint gait cycle with realistic knee flexion & pelvis vertical bounce
      const phase = this.walkAnimPhase;
      const stride = (sprinting ? 0.88 : 0.62) * speedRatio;
      const sinL = Math.sin(phase);
      const sinR = Math.sin(phase + Math.PI);

      rig.pelvis.position.y = 0.94 + Math.abs(Math.cos(phase)) * 0.075 * speedRatio;
      rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, sprinting ? 0.24 : 0.1, 10, dt);
      rig.torso.rotation.y = Math.sin(phase) * 0.14 * speedRatio;
      rig.head.rotation.y = -rig.torso.rotation.y * 0.7;

      rig.leftHip.rotation.x = sinL * stride;
      rig.leftKnee.rotation.x = Math.max(0.08, -Math.cos(phase) * 0.85 * speedRatio + 0.2);
      rig.rightHip.rotation.x = sinR * stride;
      rig.rightKnee.rotation.x = Math.max(0.08, -Math.cos(phase + Math.PI) * 0.85 * speedRatio + 0.2);

      rig.leftShoulder.rotation.x = -sinL * stride * 0.8;
      rig.leftElbow.rotation.x = -0.35 - Math.max(0, -sinL) * 0.55;

      const sprintJet = sprinting ? 0.55 + Math.sin(this.elapsedTime * 34) * 0.15 : 0.01;
      rig.jetFlameLeft.scale.set(sprintJet, sprintJet, sprintJet);
      rig.jetFlameRight.scale.set(sprintJet, sprintJet, sprintJet);
    } else {
      // Lifelike Idle breathing, weight sway & subtle head scanning
      rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, 0.94 + idleBreath * 0.018, 8, dt);
      rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, 0.02 + idleBreath * 0.02, 8, dt);
      rig.torso.rotation.y = THREE.MathUtils.damp(rig.torso.rotation.y, Math.sin(this.elapsedTime * 1.1) * 0.06, 6, dt);
      rig.head.rotation.y = Math.sin(this.elapsedTime * 0.85) * 0.22;
      rig.leftHip.rotation.x = THREE.MathUtils.damp(rig.leftHip.rotation.x, 0, 10, dt);
      rig.leftKnee.rotation.x = THREE.MathUtils.damp(rig.leftKnee.rotation.x, 0.05, 10, dt);
      rig.rightHip.rotation.x = THREE.MathUtils.damp(rig.rightHip.rotation.x, 0, 10, dt);
      rig.rightKnee.rotation.x = THREE.MathUtils.damp(rig.rightKnee.rotation.x, 0.05, 10, dt);
      rig.leftShoulder.rotation.x = THREE.MathUtils.damp(rig.leftShoulder.rotation.x, 0.05 + idleBreath * 0.03, 8, dt);
      rig.leftElbow.rotation.x = THREE.MathUtils.damp(rig.leftElbow.rotation.x, -0.22, 8, dt);
      rig.jetFlameLeft.scale.set(0.01, 0.01, 0.01);
      rig.jetFlameRight.scale.set(0.01, 0.01, 0.01);
    }

    // Right Arm Aim / Recoil & Repulsor Shockwave Cast pose
    if (this.repulsorAnim > 0) {
      const t = this.repulsorAnim / 0.55;
      rig.leftShoulder.rotation.x = -1.35 * t;
      rig.rightShoulder.rotation.x = -1.35 * t;
      rig.rightElbow.rotation.x = -0.2;
    } else {
      const recoilKick = (this.weaponRecoil / 0.28) * 0.45;
      rig.rightShoulder.rotation.x = -0.52 - recoilKick + Math.sin(this.walkAnimPhase) * 0.14 * speedRatio;
      rig.rightElbow.rotation.x = -0.45 - recoilKick * 0.6;
    }

    rig.root.position.copy(this.playerPos);
    rig.root.rotation.y = this.playerYaw;
  }

  private updateTrafficAndCitizens(dt: number): void {
    const pPos = this.getPlayerWorldPos();

    // Update Traffic AI
    for (const t of this.traffic) {
      if (t.stunTimer > 0) {
        t.stunTimer -= dt;
      } else {
        // Cruise smoothly along lane
        const targetVelX = t.axis === 'x' ? t.dir * t.speed : (t.laneCoord - t.body.position.x) * 2.5;
        const targetVelZ = t.axis === 'z' ? t.dir * t.speed : (t.laneCoord - t.body.position.z) * 2.5;
        t.body.velocity.x = THREE.MathUtils.lerp(t.body.velocity.x, targetVelX, Math.min(1, dt * 4));
        t.body.velocity.z = THREE.MathUtils.lerp(t.body.velocity.z, targetVelZ, Math.min(1, dt * 4));
        const targetYaw =
          t.axis === 'z' ? (t.dir === 1 ? 0 : Math.PI) : t.dir === 1 ? Math.PI / 2 : -Math.PI / 2;
        t.body.quaternion.setFromEuler(0, targetYaw, 0);
        t.body.angularVelocity.scale(0.85, t.body.angularVelocity);

        // Wrap neatly at city avenue ends
        if (t.axis === 'z' && Math.abs(t.body.position.z) > 142) {
          t.body.position.z = -Math.sign(t.body.position.z) * 140;
        }
        if (t.axis === 'x' && Math.abs(t.body.position.x) > 142) {
          t.body.position.x = -Math.sign(t.body.position.x) * 140;
        }
      }
      t.mesh.position.set(t.body.position.x, t.body.position.y, t.body.position.z);
      t.mesh.quaternion.set(t.body.quaternion.x, t.body.quaternion.y, t.body.quaternion.z, t.body.quaternion.w);
    }

    // Update Sculpted 3D Animated Pedestrian Citizens
    for (const c of this.citizens) {
      const dx = c.x - pPos.x;
      const dz = c.z - pPos.z;
      const distSq = dx * dx + dz * dz;
      const playerMovingFast = this.controlMode === 'vehicle' && this.activeVehicle && Math.abs(this.activeVehicle.vehicle.currentVehicleSpeedKmHour) > 25;
      if (distSq < (playerMovingFast ? 150 : 28)) {
        c.fleeTimer = 2.5;
        const dist = Math.max(0.5, Math.sqrt(distSq));
        c.dirX = dx / dist;
        c.dirZ = dz / dist;
      }
      const fleeing = c.fleeTimer > 0;
      const mult = fleeing ? 2.4 : 1.0;
      if (fleeing) c.fleeTimer -= dt;

      c.x += c.dirX * c.speed * mult * dt;
      c.z += c.dirZ * c.speed * mult * dt;
      if (Math.abs(c.x) > 142) c.dirX *= -1;
      if (Math.abs(c.z) > 142) c.dirZ *= -1;

      c.phase += dt * 7.2 * mult;
      const s = Math.sin(c.phase);
      const stride = fleeing ? 0.78 : 0.48;
      c.rig.pelvis.position.y = 0.88 + Math.abs(Math.cos(c.phase)) * (fleeing ? 0.08 : 0.035);
      c.rig.torso.rotation.x = fleeing ? 0.22 : 0.05;
      c.rig.head.rotation.y = Math.sin(c.phase * 0.35) * 0.2;
      c.rig.leftHip.rotation.x = s * stride;
      c.rig.leftKnee.rotation.x = Math.max(0.05, -Math.cos(c.phase) * 0.65 + 0.15);
      c.rig.rightHip.rotation.x = -s * stride;
      c.rig.rightKnee.rotation.x = Math.max(0.05, Math.cos(c.phase) * 0.65 + 0.15);
      c.rig.leftArm.rotation.x = fleeing ? -1.4 + s * 0.35 : -s * 0.45;
      c.rig.rightArm.rotation.x = fleeing ? -1.4 - s * 0.35 : s * 0.45;
      c.rig.root.position.set(c.x, 0, c.z);
      c.rig.root.rotation.y = Math.atan2(c.dirX, c.dirZ);
    }

    // Update Hovering 3D Security Drones with spinning rotors
    for (const d of this.drones) {
      if (d.disabledTimer > 0) {
        d.disabledTimer -= dt;
        if (d.disabledTimer <= 0) {
          d.hp = 100;
          d.pos.copy(d.homePos);
          d.vel.set(0, 0, 0);
          d.rig.root.visible = true;
        }
        continue;
      }
      d.orbitAngle += dt * 0.7;
      const targetX = d.homePos.x + Math.cos(d.orbitAngle) * 14;
      const targetZ = d.homePos.z + Math.sin(d.orbitAngle) * 14;
      const targetY = d.homePos.y + Math.sin(d.orbitAngle * 2.3) * 1.1;

      d.vel.x = THREE.MathUtils.damp(d.vel.x, (targetX - d.pos.x) * 1.8, 3, dt);
      d.vel.y = THREE.MathUtils.damp(d.vel.y, (targetY - d.pos.y) * 2.0, 3, dt);
      d.vel.z = THREE.MathUtils.damp(d.vel.z, (targetZ - d.pos.z) * 1.8, 3, dt);
      d.pos.addScaledVector(d.vel, dt);
      d.rig.root.position.copy(d.pos);
      d.rig.root.lookAt(pPos.x, pPos.y + 1.5, pPos.z);
      d.rig.leftRotor.rotation.y += dt * 26;
      d.rig.rightRotor.rotation.y -= dt * 26;
    }

    // Clear custom GPS beacon once player arrives within 10m
    if (this.customWaypointPos) {
      this.customWaypointGroup.rotation.y += dt * 1.4;
      const dist = Math.hypot(pPos.x - this.customWaypointPos.x, pPos.z - this.customWaypointPos.z);
      if (dist < 10) {
        this.customWaypointPos = null;
        this.customWaypointGroup.visible = false;
        this.audio.playChime('checkpoint');
        this.notify('Destination Reached', 'Custom GPS beacon cleared.', 'success');
      }
    }
  }

  private updatePolicePursuit(dt: number): void {
    if (this.wantedLevel <= 0) return;

    const pPos = this.getPlayerWorldPos();
    let closestPoliceDist = Infinity;

    for (const pv of this.policeVehicles) {
      const cb = pv.chassisBody;
      const dx = pPos.x - cb.position.x;
      const dz = pPos.z - cb.position.z;
      const dist = Math.hypot(dx, dz);
      closestPoliceDist = Math.min(closestPoliceDist, dist);

      // Compute steering toward player
      _quatA.set(cb.quaternion.x, cb.quaternion.y, cb.quaternion.z, cb.quaternion.w);
      _vec3A.set(0, 0, 1).applyQuaternion(_quatA); // Forward
      _vec3B.set(1, 0, 0).applyQuaternion(_quatA); // Left
      const desiredX = dx / Math.max(1, dist);
      const desiredZ = dz / Math.max(1, dist);
      const forwardDot = desiredX * _vec3A.x + desiredZ * _vec3A.z;
      const leftDot = desiredX * _vec3B.x + desiredZ * _vec3B.z;

      const steer = THREE.MathUtils.clamp(leftDot * 1.2, -0.46, 0.46);
      pv.vehicle.setSteeringValue(steer, 0);
      pv.vehicle.setSteeringValue(steer, 1);

      const force = forwardDot > -0.15 ? pv.spec.engineForce * 0.72 : -pv.spec.engineForce * 0.45;
      pv.vehicle.applyEngineForce(force * 0.5, 2);
      pv.vehicle.applyEngineForce(force * 0.5, 3);
      pv.vehicle.setBrake(dist < 6 ? 35 : 0, 0);
      pv.vehicle.setBrake(dist < 6 ? 35 : 0, 1);

      // Flash NCPD red/blue siren lights
      const flash = Math.sin(this.elapsedTime * 14 + (pv.aiPhase ?? 0)) > 0;
      if (pv.rig.sirenLeftMat && pv.rig.sirenRightMat) {
        pv.rig.sirenLeftMat.emissiveIntensity = flash ? 4.5 : 0.3;
        pv.rig.sirenRightMat.emissiveIntensity = flash ? 0.3 : 4.5;
      }

      // Close-range EMP shield drain if police ram you
      if (dist < 4.5) {
        this.applyPlayerDamage(12 * dt);
      }
    }

    // Cool down Wanted level when evading beyond 65m
    if (closestPoliceDist > 65) {
      this.wantedCooldown -= dt;
      if (this.wantedCooldown <= 0) {
        this.wantedLevel = Math.max(0, this.wantedLevel - 1);
        this.wantedCooldown = this.wantedLevel > 0 ? 18 : 0;
        if (this.wantedLevel === 0) {
          this.despawnPoliceUnits();
          this.awardProgress(150, 80, 'Pursuit Evaded');
        }
      }
    } else {
      this.wantedCooldown = Math.min(22, this.wantedCooldown + dt * 0.6);
    }
  }

  private applyPlayerDamage(amount: number): void {
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, amount);
      this.shield -= absorbed;
      amount -= absorbed;
    }
    if (amount > 0) {
      this.health = Math.max(0, this.health - amount);
    }
    if (this.health <= 0) {
      // Respawn cleanly at Helios Plaza (GTA hospital recovery style)
      this.health = this.maxHealth;
      this.shield = this.maxShield;
      this.wantedLevel = 0;
      this.despawnPoliceUnits();
      if (this.controlMode === 'vehicle' && this.activeVehicle) {
        this.activeVehicle.chassisBody.position.set(0, 1.3, 22);
        this.activeVehicle.chassisBody.velocity.set(0, 0, 0);
        this.activeVehicle.chassisBody.angularVelocity.set(0, 0, 0);
        this.activeVehicle.chassisBody.quaternion.setFromEuler(0, Math.PI, 0);
      } else {
        this.playerPos.set(0, 0, 18);
      }
      this.notify('Medical Recovery', 'Stabilized at Helios Med-Hub · Wanted cleared', 'warning');
    }
  }

  private updateMissions(dt: number): void {
    if (!this.activeMission) return;

    // Rotate mission beacon ring
    this.beaconRing.rotation.z += dt * 1.8;

    if (this.missionTimeLeft !== null) {
      this.missionTimeLeft -= dt;
      if (this.missionTimeLeft <= 0) {
        this.notify('Contract Expired', `${this.activeMission.title} timed out. Retry from Missions.`, 'warning');
        this.activeMission = null;
        this.beaconGroup.visible = false;
        return;
      }
    }

    // Race, Heist, and Courier progress via checkpoint proximity
    if (
      this.activeMission.type === 'race' ||
      this.activeMission.type === 'heist' ||
      this.activeMission.type === 'courier'
    ) {
      const cp = this.activeMission.checkpoints[this.missionStep];
      if (!cp) return;
      const pPos = this.getPlayerWorldPos();
      const dist = Math.hypot(pPos.x - cp.x, pPos.z - cp.z);
      if (dist <= cp.radius) {
        this.missionStep += 1;
        this.audio.playChime('checkpoint');
        if (this.activeMission.type === 'heist' && this.missionStep === 2) {
          this.addWanted(2, 'Spire Relay Breach Detected');
        }
        if (this.missionStep >= this.activeMission.checkpoints.length) {
          this.completeActiveMission();
        } else {
          this.updateBeaconPosition();
          const nextCp = this.activeMission.checkpoints[this.missionStep];
          this.notify('Checkpoint Cleared', nextCp.label ?? `Next Gate (${this.missionStep + 1})`, 'accent');
        }
      }
    }
  }

  private syncPhysicsToVisuals(): void {
    const syncVehicle = (v: DrivableVehicle) => {
      const cb = v.chassisBody;
      v.rig.chassisGroup.position.set(cb.position.x, cb.position.y, cb.position.z);
      v.rig.chassisGroup.quaternion.set(cb.quaternion.x, cb.quaternion.y, cb.quaternion.z, cb.quaternion.w);
      for (let i = 0; i < v.vehicle.wheelInfos.length; i++) {
        v.vehicle.updateWheelTransform(i);
        const t = v.vehicle.wheelInfos[i].worldTransform;
        v.rig.wheelMeshes[i].position.set(t.position.x, t.position.y, t.position.z);
        v.rig.wheelMeshes[i].quaternion.set(t.quaternion.x, t.quaternion.y, t.quaternion.z, t.quaternion.w);
      }
    };
    this.vehicles.forEach(syncVehicle);
    this.policeVehicles.forEach(syncVehicle);

    for (const p of this.city.dynamicProps) {
      if (p.detonated) continue;
      p.mesh.position.set(p.body.position.x, p.body.position.y, p.body.position.z);
      p.mesh.quaternion.set(p.body.quaternion.x, p.body.quaternion.y, p.body.quaternion.z, p.body.quaternion.w);
    }
  }

  private updateCamera(dt: number): void {
    // Ease manual mouse orbit back toward 0 when driving in Chase mode
    if (!this.mouseDragging && this.cameraMode !== 'orbit') {
      this.camOrbitYaw = THREE.MathUtils.damp(this.camOrbitYaw, 0, 3.2, dt);
      this.camOrbitPitch = THREE.MathUtils.damp(this.camOrbitPitch, 0.24, 3.2, dt);
    }

    if (this.controlMode === 'vehicle' && this.activeVehicle) {
      const cb = this.activeVehicle.chassisBody;
      _quatA.set(cb.quaternion.x, cb.quaternion.y, cb.quaternion.z, cb.quaternion.w);
      _eulerA.setFromQuaternion(_quatA, 'YXZ');
      const carYaw = _eulerA.y;
      const speedKmh = Math.abs(this.activeVehicle.vehicle.currentVehicleSpeedKmHour);

      // Dynamic FOV widening with speed + boost
      const targetFov = THREE.MathUtils.clamp(62 + (speedKmh / 240) * 18, 62, 82);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();

      if (this.cameraMode === 'hood') {
        _vec3A.set(0, 1.35, 0.45).applyQuaternion(_quatA);
        _vec3B.set(0, 1.0, 18).applyQuaternion(_quatA);
        this.camera.position.set(cb.position.x + _vec3A.x, cb.position.y + _vec3A.y, cb.position.z + _vec3A.z);
        this.camera.lookAt(cb.position.x + _vec3B.x, cb.position.y + _vec3B.y, cb.position.z + _vec3B.z);
        return;
      }

      const yaw = carYaw + this.camOrbitYaw;
      const dist = this.cameraMode === 'orbit' ? 11.5 : 9.2 + (speedKmh / 240) * 2.1;
      const height = 2.6 + Math.sin(this.camOrbitPitch) * 6.5;

      const desiredX = cb.position.x - Math.sin(yaw) * dist;
      const desiredY = Math.max(1.2, cb.position.y + height);
      const desiredZ = cb.position.z - Math.cos(yaw) * dist;

      this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, desiredX, 7.5, dt);
      this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, desiredY, 7.5, dt);
      this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, desiredZ, 7.5, dt);

      this.camTargetCurrent.x = THREE.MathUtils.damp(this.camTargetCurrent.x, cb.position.x + Math.sin(carYaw) * 2.5, 11, dt);
      this.camTargetCurrent.y = THREE.MathUtils.damp(this.camTargetCurrent.y, cb.position.y + 1.35, 11, dt);
      this.camTargetCurrent.z = THREE.MathUtils.damp(this.camTargetCurrent.z, cb.position.z + Math.cos(carYaw) * 2.5, 11, dt);

      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camTargetCurrent);
    } else {
      // Smooth third-person on-foot chase camera
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 6, dt);
      this.camera.updateProjectionMatrix();

      const yaw = this.playerYaw + this.camOrbitYaw;
      const dist = 6.2;
      const height = 2.4 + Math.sin(this.camOrbitPitch) * 3.8;
      const desiredX = this.playerPos.x - Math.sin(yaw) * dist;
      const desiredY = this.playerPos.y + height;
      const desiredZ = this.playerPos.z - Math.cos(yaw) * dist;

      this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, desiredX, 9, dt);
      this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, desiredY, 9, dt);
      this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, desiredZ, 9, dt);

      this.camTargetCurrent.x = THREE.MathUtils.damp(this.camTargetCurrent.x, this.playerPos.x, 14, dt);
      this.camTargetCurrent.y = THREE.MathUtils.damp(this.camTargetCurrent.y, this.playerPos.y + 1.55, 14, dt);
      this.camTargetCurrent.z = THREE.MathUtils.damp(this.camTargetCurrent.z, this.playerPos.z, 14, dt);

      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camTargetCurrent);
    }

    // Keep shadow frustum centered around player for razor-sharp shadows across the 480m city
    const pPos = this.getPlayerWorldPos();
    this.sunLight.target.position.set(pPos.x, 0, pPos.z);
    if (this.timeOfDay === 'sunset') {
      this.sunLight.position.set(pPos.x + 95, 72, pPos.z + 65);
    } else if (this.timeOfDay === 'night') {
      this.sunLight.position.set(pPos.x - 70, 95, pPos.z + 55);
    } else {
      this.sunLight.position.set(pPos.x + 75, 115, pPos.z + 70);
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const fx = this.particles[i];
      fx.age += dt;
      if (fx.age >= fx.maxAge) {
        this.scene.remove(fx.mesh);
        (fx.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      fx.mesh.position.addScaledVector(fx.vel, dt);
      if (!fx.isRing) {
        fx.vel.y -= 18 * dt;
      }
      const nextScale = Math.max(0.02, fx.mesh.scale.x + fx.scaleRate * dt);
      fx.mesh.scale.setScalar(nextScale);
      const mat = fx.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, 1 - fx.age / fx.maxAge);
    }
  }

  private emitHud(): void {
    const pPos = this.getPlayerWorldPos();
    const district = getDistrictName(pPos.x, pPos.z);
    if (district !== this.lastDistrict) {
      this.lastDistrict = district;
      if (!this.notification) {
        this.notify(district, 'Solara Bay Metropolitan Sector', 'accent');
      }
    }

    let speedKmh = 0;
    let gear = 'N';
    let rpmRatio = 0.15;
    let isDrifting = false;
    let isAirborne = false;
    let suspensionCompression = 0;
    let vehicleName: string | null = null;
    let playerYaw = this.playerYaw;

    if (this.controlMode === 'vehicle' && this.activeVehicle) {
      const v = this.activeVehicle;
      const rawSpeed = v.vehicle.currentVehicleSpeedKmHour;
      speedKmh = Math.round(Math.abs(rawSpeed));
      vehicleName = v.spec.name;
      if (rawSpeed < -3) {
        gear = 'R';
      } else if (speedKmh < 3) {
        gear = 'N';
      } else {
        const gNum = Math.min(6, Math.max(1, Math.ceil(speedKmh / 42)));
        gear = String(gNum);
      }
      rpmRatio = Math.min(1, 0.15 + ((speedKmh % 45) / 45) * 0.78 + (speedKmh > 180 ? 0.15 : 0));
      isDrifting = this.isVehicleDrifting(v);
      isAirborne = v.vehicle.numWheelsOnGround === 0 && v.chassisBody.position.y > 1.5;

      // Average suspension compression ratio across 4 wheels
      let compSum = 0;
      v.vehicle.wheelInfos.forEach((wi) => {
        const comp = Math.max(0, wi.suspensionRestLength - wi.suspensionLength) / Math.max(0.05, wi.suspensionRestLength);
        compSum += Math.min(1, comp);
      });
      suspensionCompression = compSum / 4;

      _quatA.set(v.chassisBody.quaternion.x, v.chassisBody.quaternion.y, v.chassisBody.quaternion.z, v.chassisBody.quaternion.w);
      _eulerA.setFromQuaternion(_quatA, 'YXZ');
      playerYaw = _eulerA.y;
    }

    let nearbyInteractPrompt: string | null = null;
    if (this.controlMode === 'foot') {
      const near = this.findNearestVehicle(7.2);
      if (near) {
        nearbyInteractPrompt = `Press E to enter ${near.spec.name}`;
      }
    }

    // Build minimap entities
    const minimapEntities: MinimapEntity[] = [];
    this.vehicles.forEach((v) => {
      if (v === this.activeVehicle && this.controlMode === 'vehicle') return;
      minimapEntities.push({ x: v.chassisBody.position.x, z: v.chassisBody.position.z, kind: 'vehicle' });
    });
    this.policeVehicles.forEach((pv) => {
      minimapEntities.push({ x: pv.chassisBody.position.x, z: pv.chassisBody.position.z, kind: 'police' });
    });
    this.city.stuntRamps.forEach((r) => {
      minimapEntities.push({ x: r.x, z: r.z, kind: 'ramp' });
    });
    this.drones.forEach((d) => {
      if (d.disabledTimer <= 0) {
        minimapEntities.push({ x: d.pos.x, z: d.pos.z, kind: 'drone' });
      }
    });

    let activeMissionState: ActiveMissionState | null = null;
    if (this.activeMission) {
      const cp = this.activeMission.checkpoints[Math.min(this.missionStep, this.activeMission.checkpoints.length - 1)];
      if (cp) {
        minimapEntities.push({ x: cp.x, z: cp.z, kind: 'mission' });
      }
      const totalSteps =
        this.activeMission.type === 'demolition' || this.activeMission.type === 'stunt'
          ? this.activeMission.targetCount ?? 3
          : this.activeMission.checkpoints.length;
      const currentVal =
        this.activeMission.type === 'demolition' || this.activeMission.type === 'stunt'
          ? this.missionCounter
          : this.missionStep;

      activeMissionState = {
        definition: this.activeMission,
        currentStep: currentVal,
        totalSteps,
        timeRemainingSec: this.missionTimeLeft !== null ? Math.max(0, Math.ceil(this.missionTimeLeft)) : null,
        progressText:
          this.activeMission.type === 'demolition'
            ? `Detonate barrels: ${this.missionCounter}/${totalSteps}`
            : this.activeMission.type === 'stunt'
              ? `Mega-jumps landed: ${this.missionCounter}/${totalSteps}`
              : cp?.label ?? `Gate ${this.missionStep + 1}/${totalSteps}`,
      };
    }

    this.onHudUpdate({
      controlMode: this.controlMode,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      shield: Math.round(this.shield),
      maxShield: this.maxShield,
      boost: Math.round(this.boost),
      speedKmh,
      gear,
      rpmRatio,
      isDrifting,
      isAirborne,
      airtimeSec: Number(this.airborneTime.toFixed(1)),
      suspensionCompression,
      vehicleName,
      nearbyInteractPrompt,
      wantedLevel: this.wantedLevel,
      wantedCooldownRatio: this.wantedLevel > 0 ? Math.min(1, this.wantedCooldown / 22) : 0,
      district,
      playerX: pPos.x,
      playerZ: pPos.z,
      playerYaw,
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      gravityPreset: this.gravityPreset,
      slowMoActive: this.slowMoActive,
      audioMuted: this.audio.isMuted(),
      activeMission: activeMissionState,
      minimapEntities,
      save: {
        ...this.save,
        upgrades: { ...this.save.upgrades },
      },
      weaponCooldownRatio: Math.max(0, Math.min(1, this.weaponCooldown / 0.8)),
      activeWeapon: this.activeWeapon,
      notification: this.notification,
    });
  }

  // Software-WebGL-safe afterDraw fenceSync pacing (Three.js Skill §2.3)
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (!this.paused) {
      // Smooth Bullet-Time slow-mo transition
      const targetScale = this.slowMoActive ? 0.35 : 1.0;
      this.timeScale = THREE.MathUtils.damp(this.timeScale, targetScale, 8, rawDt);
      const dt = rawDt * this.timeScale;
      this.elapsedTime += dt;

      // Shield passive regeneration
      if (this.shield < this.maxShield) {
        this.shield = Math.min(this.maxShield, this.shield + dt * 4.5);
      }
      if (this.weaponCooldown > 0) {
        this.weaponCooldown = Math.max(0, this.weaponCooldown - rawDt);
      }
      if (this.notifTimer > 0) {
        this.notifTimer -= rawDt;
        if (this.notifTimer <= 0) {
          this.notification = null;
        }
      }

      // Animate Ocean Bay wave shimmer
      this.textures.waterNormalMap.offset.x = (this.elapsedTime * 0.03) % 1;
      this.textures.waterNormalMap.offset.y = (this.elapsedTime * 0.02) % 1;

      if (this.controlMode === 'vehicle') {
        this.updateVehicleControls(dt);
      } else {
        this.updateFootControls(dt);
      }

      this.updateTrafficAndCitizens(dt);
      this.updatePolicePursuit(dt);
      this.updateMissions(dt);

      // Advance Cannon-es Physics Simulation
      this.world.step(1 / 60, dt, 3);
      this.syncPhysicsToVisuals();
      this.updateCamera(rawDt);
      this.updateParticles(dt);

      this.hudEmitAccum += rawDt;
      if (this.hudEmitAccum >= 0.075) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };
}
