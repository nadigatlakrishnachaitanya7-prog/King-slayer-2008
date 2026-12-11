import * as THREE from 'three';
import { VehicleSpec } from '../types/game';

export interface VehicleVisualRig {
  chassisGroup: THREE.Group;
  wheelMeshes: THREE.Group[];
  brakeLightMat: THREE.MeshStandardMaterial;
  thrusterMat: THREE.MeshStandardMaterial;
  driverGroup: THREE.Group;
  sirenLeftMat?: THREE.MeshStandardMaterial;
  sirenRightMat?: THREE.MeshStandardMaterial;
}

export interface PlayerVisualRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftShoulder: THREE.Group;
  leftElbow: THREE.Group;
  rightShoulder: THREE.Group;
  rightElbow: THREE.Group;
  jetFlameLeft: THREE.Mesh;
  jetFlameRight: THREE.Mesh;
  muzzlePoint: THREE.Object3D;
}

export interface CitizenVisualRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

export interface DroneVisualRig {
  root: THREE.Group;
  leftRotor: THREE.Group;
  rightRotor: THREE.Group;
  scannerBeam: THREE.Mesh;
}

export function createVehicleVisualRig(
  spec: VehicleSpec,
  contactShadowMap: THREE.Texture,
  isSoftwareGl: boolean
): VehicleVisualRig {
  const chassisGroup = new THREE.Group();
  const [w, h, l] = spec.chassisSize;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: spec.primaryColor,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    metalness: 0.28,
    roughness: 0.74,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.92,
    roughness: 0.18,
  });

  // Slightly clearer canopy glass so the seated 3D animated driver figure is clearly visible!
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0e2238,
    metalness: 0.12,
    roughness: 0.08,
    transparent: true,
    opacity: isSoftwareGl ? 0.56 : 0.62,
    clearcoat: 1.0,
    depthWrite: false,
  });

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef2f2,
    emissive: 0xef4444,
    emissiveIntensity: 1.4,
    roughness: 0.25,
  });

  const thrusterMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    emissive: spec.accentColor,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  });

  // 1. Primary Silhouette: Lower carbon tub + sculpted extruded wedge body
  const lowerTub = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, h * 0.42, l * 0.96), carbonMat);
  lowerTub.position.set(0, -h * 0.22, 0);
  lowerTub.castShadow = true;
  lowerTub.receiveShadow = true;
  chassisGroup.add(lowerTub);

  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(-l * 0.48, -h * 0.12);
  bodyShape.lineTo(l * 0.49, -h * 0.12);
  bodyShape.lineTo(l * 0.46, h * 0.16);
  bodyShape.lineTo(l * 0.24, h * 0.34);
  bodyShape.lineTo(-l * 0.36, h * 0.38);
  bodyShape.lineTo(-l * 0.48, h * 0.18);
  bodyShape.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: w * 0.96,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -w * 0.48);
  bodyGeo.rotateY(-Math.PI / 2);

  const mainBody = new THREE.Mesh(bodyGeo, paintMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  chassisGroup.add(mainBody);

  // 2. Cabin Interior + Seated 3D Animated Driver Figure (visible through canopy)
  const cabinLen = spec.id === 'aegis' ? l * 0.56 : spec.id === 'nomad' ? l * 0.44 : l * 0.42;
  const cabinHeight = spec.id === 'aegis' ? h * 0.62 : h * 0.54;
  const cabinZ = spec.id === 'aegis' ? -l * 0.04 : -l * 0.06;

  const driverGroup = new THREE.Group();
  driverGroup.position.set(w * 0.18, h * 0.32, cabinZ + 0.05);
  const driverSuitMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.2 });
  const driverHelmetMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.78 });
  const driverVisorMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.0,
  });
  const dTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.24, 4, 8), driverSuitMat);
  dTorso.position.y = 0.08;
  const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), driverHelmetMat);
  dHead.position.y = 0.36;
  const dVisor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.12), driverVisorMat);
  dVisor.position.set(0, 0.37, 0.09);
  driverGroup.add(dTorso, dHead, dVisor);
  driverGroup.visible = false; // Shown when player or police drives this vehicle
  chassisGroup.add(driverGroup);

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, cabinHeight, cabinLen), glassMat);
  canopy.position.set(0, h * 0.52, cabinZ);
  canopy.renderOrder = 2;
  chassisGroup.add(canopy);

  const roofCap = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.72, 0.08, cabinLen * 0.84),
    spec.id === 'nomad' ? carbonMat : paintMat
  );
  roofCap.position.set(0, h * 0.52 + cabinHeight * 0.5 + 0.03, cabinZ - 0.04);
  roofCap.castShadow = true;
  chassisGroup.add(roofCap);

  // 3. Accent Details
  const frontSplitter = new THREE.Mesh(new THREE.BoxGeometry(w * 1.02, 0.1, 0.42), carbonMat);
  frontSplitter.position.set(0, -h * 0.34, l * 0.44);
  chassisGroup.add(frontSplitter);

  const headBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.88, 0.09, 0.12), headlightMat);
  headBar.position.set(0, h * 0.06, l * 0.49);
  chassisGroup.add(headBar);

  const tailBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.1, 0.12), brakeLightMat);
  tailBar.position.set(0, h * 0.18, -l * 0.49);
  chassisGroup.add(tailBar);

  for (const side of [-1, 1]) {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, l * 0.58), thrusterMat);
    skirt.position.set(side * (w * 0.51), -h * 0.25, 0);
    chassisGroup.add(skirt);

    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.24, 10), trimMat);
    exhaust.rotation.x = Math.PI / 2;
    exhaust.position.set(side * (w * 0.28), -h * 0.16, -l * 0.5);
    chassisGroup.add(exhaust);

    const flameCore = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.05, 0.14, 10), thrusterMat);
    flameCore.rotation.x = Math.PI / 2;
    flameCore.position.set(side * (w * 0.28), -h * 0.16, -l * 0.53);
    chassisGroup.add(flameCore);
  }

  if (spec.id === 'valkyrie' || spec.id === 'vector') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(w * 0.98, 0.06, 0.34), carbonMat);
    wing.position.set(0, h * 0.56, -l * 0.42);
    wing.rotation.x = 0.14;
    wing.castShadow = true;
    chassisGroup.add(wing);

    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.22), trimMat);
      strut.position.set(side * (w * 0.34), h * 0.42, -l * 0.41);
      chassisGroup.add(strut);
    }
  } else if (spec.id === 'nomad') {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(w * 0.74, 0.1, 0.22), trimMat);
    rack.position.set(0, h * 0.88, cabinZ + cabinLen * 0.32);
    chassisGroup.add(rack);
  }

  let sirenLeftMat: THREE.MeshStandardMaterial | undefined;
  let sirenRightMat: THREE.MeshStandardMaterial | undefined;
  if (spec.isPolice) {
    driverGroup.visible = true;
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.08, 0.24), carbonMat);
    barBase.position.set(0, h * 0.52 + cabinHeight * 0.5 + 0.11, cabinZ + 0.05);
    chassisGroup.add(barBase);

    sirenLeftMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 3.0,
    });
    sirenRightMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 3.0,
    });

    const leftPod = new THREE.Mesh(new THREE.BoxGeometry(w * 0.27, 0.1, 0.22), sirenLeftMat);
    leftPod.position.set(-w * 0.16, h * 0.52 + cabinHeight * 0.5 + 0.14, cabinZ + 0.05);
    chassisGroup.add(leftPod);

    const rightPod = new THREE.Mesh(new THREE.BoxGeometry(w * 0.27, 0.1, 0.22), sirenRightMat);
    rightPod.position.set(w * 0.16, h * 0.52 + cabinHeight * 0.5 + 0.14, cabinZ + 0.05);
    chassisGroup.add(rightPod);
  }

  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 1.45, l * 1.25),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -h * 0.45;
  chassisGroup.add(shadowPlane);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x11151d, roughness: 0.88, metalness: 0.08 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.2, metalness: 0.9 });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: spec.accentColor,
    emissive: spec.accentColor,
    emissiveIntensity: 0.9,
    roughness: 0.35,
  });

  const wheelMeshes: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const wheelGroup = new THREE.Group();
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 20),
      tireMat
    );
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wheelGroup.add(tire);

    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(spec.wheelRadius * 0.62, spec.wheelRadius * 0.62, spec.wheelWidth + 0.02, 12),
      rimMat
    );
    hub.rotation.z = Math.PI / 2;
    wheelGroup.add(hub);

    const accentRing = new THREE.Mesh(
      new THREE.TorusGeometry(spec.wheelRadius * 0.54, 0.025, 8, 16),
      caliperMat
    );
    accentRing.rotation.y = Math.PI / 2;
    accentRing.position.x = i % 2 === 0 ? -spec.wheelWidth * 0.5 : spec.wheelWidth * 0.5;
    wheelGroup.add(accentRing);

    const spoke = new THREE.Mesh(
      new THREE.BoxGeometry(spec.wheelWidth + 0.03, spec.wheelRadius * 1.1, 0.06),
      carbonMat
    );
    wheelGroup.add(spoke);

    wheelMeshes.push(wheelGroup);
  }

  return {
    chassisGroup,
    wheelMeshes,
    brakeLightMat,
    thrusterMat,
    driverGroup,
    sirenLeftMat,
    sirenRightMat,
  };
}

/**
 * Multi-jointed 3D animated protagonist rig (hip->knee->boot, shoulder->elbow->forearm,
 * articulated torso/head, kinetic backpack with thruster jets, and pulse launcher).
 */
export function createPlayerVisualRig(contactShadowMap: THREE.Texture): PlayerVisualRig {
  const root = new THREE.Group();

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1d283a, roughness: 0.68, metalness: 0.22 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.24, metalness: 0.82 });
  const underSuitMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.12 });
  const goldTrimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.85 });
  const cyanGlowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.2,
    roughness: 0.18,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.88,
  });

  // Contact shadow grounded at y = 0.03
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 1.25),
    new THREE.MeshBasicMaterial({
      map: contactShadowMap,
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Pelvis root for vertical stride bobbing & athletic crouch
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.94, 0);
  root.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.21, 0.14, 12), underSuitMat);
  belt.scale.set(1.15, 1, 0.82);
  belt.castShadow = true;
  pelvis.add(belt);

  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.06), goldTrimMat);
  beltBuckle.position.set(0, 0, 0.18);
  pelvis.add(beltBuckle);

  // Articulated Legs: Hip -> Thigh -> Knee -> Shin + Cyber Boot
  const buildJointedLeg = (sideX: number) => {
    const hip = new THREE.Group();
    hip.position.set(sideX, -0.04, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.28, 5, 10), underSuitMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    const thighPlate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.16), armorMat);
    thighPlate.position.set(sideX > 0 ? 0.03 : -0.03, -0.2, 0.04);
    hip.add(thighPlate);

    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), armorMat);
    kneeCap.position.set(0, 0, 0.05);
    knee.add(kneeCap);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.26, 5, 10), jacketMat);
    shin.position.y = -0.2;
    shin.castShadow = true;
    knee.add(shin);

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.34), armorMat);
    boot.position.set(0, -0.41, 0.06);
    boot.castShadow = true;
    knee.add(boot);

    const bootSoleGlow = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.03, 0.3), cyanGlowMat);
    bootSoleGlow.position.set(0, -0.47, 0.06);
    knee.add(bootSoleGlow);

    return { hip, knee };
  };

  const leftLeg = buildJointedLeg(-0.155);
  const rightLeg = buildJointedLeg(0.155);
  pelvis.add(leftLeg.hip, rightLeg.hip);

  // Articulated Torso + Sculpted Chest Armor + Collar + Kinetic Jetpack
  const torso = new THREE.Group();
  torso.position.set(0, 0.06, 0);
  pelvis.add(torso);

  const coreTorso = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.34, 6, 12), jacketMat);
  coreTorso.scale.set(1.18, 1, 0.76);
  coreTorso.position.y = 0.32;
  coreTorso.castShadow = true;
  torso.add(coreTorso);

  const chestArmor = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.3), armorMat);
  chestArmor.position.set(0, 0.42, 0.03);
  chestArmor.castShadow = true;
  torso.add(chestArmor);

  const chestCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), cyanGlowMat);
  chestCore.position.set(0, 0.44, 0.19);
  torso.add(chestCore);

  // Raised Street-Runner Cyber Collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.045, 8, 16, Math.PI * 1.4), jacketMat);
  collar.rotation.x = Math.PI / 2;
  collar.rotation.z = Math.PI * 0.8;
  collar.position.set(0, 0.62, -0.02);
  torso.add(collar);

  // Sculpted Kinetic Jetpack with Twin Thruster Nozzles & Animated Jet Flames
  const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.18), armorMat);
  packBody.position.set(0, 0.4, -0.22);
  packBody.castShadow = true;
  torso.add(packBody);

  const packCore = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.24, 0.05), cyanGlowMat);
  packCore.position.set(0, 0.4, -0.32);
  torso.add(packCore);

  const buildJetFlame = (sx: number) => {
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 0.14, 8), underSuitMat);
    nozzle.position.set(sx, 0.18, -0.24);
    torso.add(nozzle);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.38, 8), flameMat);
    flame.rotation.x = Math.PI;
    flame.position.set(sx, -0.02, -0.24);
    flame.scale.set(0.01, 0.01, 0.01);
    torso.add(flame);
    return flame;
  };
  const jetFlameLeft = buildJetFlame(-0.11);
  const jetFlameRight = buildJetFlame(0.11);

  // Articulated Head with Sleek Cyber Helmet & Glowing Visor
  const head = new THREE.Group();
  head.position.set(0, 0.66, 0);
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.1, 8), underSuitMat);
  neck.position.y = 0.04;
  head.add(neck);

  const helmetShell = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 12), armorMat);
  helmetShell.scale.set(0.95, 1.05, 1.08);
  helmetShell.position.y = 0.19;
  helmetShell.castShadow = true;
  head.add(helmetShell);

  const helmetCrest = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.28), goldTrimMat);
  helmetCrest.position.set(0, 0.36, -0.02);
  head.add(helmetCrest);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.095, 0.16), cyanGlowMat);
  visor.position.set(0, 0.2, 0.12);
  head.add(visor);

  // Articulated Arms: Shoulder -> Pauldron -> Upper Arm -> Elbow -> Forearm
  const buildJointedArm = (sideX: number, withLauncher: boolean) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideX, 0.56, 0);

    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), armorMat);
    pauldron.scale.set(1.1, 0.85, 1.05);
    pauldron.castShadow = true;
    shoulder.add(pauldron);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.22, 4, 8), jacketMat);
    upperArm.position.y = -0.17;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.33, 0);
    shoulder.add(elbow);

    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.21, 4, 8), armorMat);
    forearm.position.y = -0.14;
    forearm.castShadow = true;
    elbow.add(forearm);

    const gauntlet = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), underSuitMat);
    gauntlet.position.y = -0.28;
    elbow.add(gauntlet);

    let muzzlePoint: THREE.Object3D | null = null;
    if (withLauncher) {
      const rifleBody = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.64), armorMat);
      rifleBody.position.set(0, -0.24, 0.26);
      rifleBody.castShadow = true;
      elbow.add(rifleBody);

      const railCoil = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.42), cyanGlowMat);
      railCoil.position.set(0, -0.21, 0.34);
      elbow.add(railCoil);

      muzzlePoint = new THREE.Object3D();
      muzzlePoint.position.set(0, -0.24, 0.62);
      elbow.add(muzzlePoint);
    }

    return { shoulder, elbow, muzzlePoint };
  };

  const leftArm = buildJointedArm(-0.34, false);
  const rightArm = buildJointedArm(0.34, true);
  torso.add(leftArm.shoulder, rightArm.shoulder);

  return {
    root,
    pelvis,
    torso,
    head,
    leftHip: leftLeg.hip,
    leftKnee: leftLeg.knee,
    rightHip: rightLeg.hip,
    rightKnee: rightLeg.knee,
    leftShoulder: leftArm.shoulder,
    leftElbow: leftArm.elbow,
    rightShoulder: rightArm.shoulder,
    rightElbow: rightArm.elbow,
    jetFlameLeft,
    jetFlameRight,
    muzzlePoint: rightArm.muzzlePoint!,
  };
}

/**
 * Articulated 3D animated street citizen figure with sculpted limbs, knee joints,
 * futuristic streetwear jackets, backpacks/visors, and animated walk/run posture.
 */
export function createCitizenVisualRig(seed: number): CitizenVisualRig {
  const root = new THREE.Group();
  const jacketPalette = [0x0ea5e9, 0xf59e0b, 0xf43f5e, 0x10b981, 0x8b5cf6, 0xfb923c, 0xec4899, 0x14b8a6];
  const skinPalette = [0xf1c29b, 0xd99b6c, 0x8d5524, 0xe8b48c, 0xc68642];
  const hairPalette = [0x111827, 0x3b2f2f, 0xd97706, 0xe2e8f0, 0x06b6d4];

  const jacketMat = new THREE.MeshStandardMaterial({
    color: jacketPalette[seed % jacketPalette.length],
    roughness: 0.72,
    metalness: 0.14,
  });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.86, metalness: 0.08 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.25 });
  const skinMat = new THREE.MeshStandardMaterial({
    color: skinPalette[seed % skinPalette.length],
    roughness: 0.62,
    metalness: 0.04,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairPalette[seed % hairPalette.length],
    roughness: 0.55,
    metalness: 0.12,
  });

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.88, 0);
  root.add(pelvis);

  const makeLeg = (sx: number) => {
    const hip = new THREE.Group();
    hip.position.set(sx, 0, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.24, 4, 8), pantsMat);
    thigh.position.y = -0.19;
    thigh.castShadow = true;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.4, 0);
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.24, 4, 8), pantsMat);
    shin.position.y = -0.18;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.26), shoeMat);
    shoe.position.set(0, -0.37, 0.04);
    knee.add(shoe);

    return { hip, knee };
  };
  const lLeg = makeLeg(-0.13);
  const rLeg = makeLeg(0.13);
  pelvis.add(lLeg.hip, rLeg.hip);

  const torso = new THREE.Group();
  torso.position.set(0, 0.05, 0);
  pelvis.add(torso);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.3, 5, 10), jacketMat);
  chest.scale.set(1.15, 1, 0.74);
  chest.position.y = 0.29;
  chest.castShadow = true;
  torso.add(chest);

  // Optional cyber backpack on half of citizens
  if (seed % 2 === 0) {
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.14), pantsMat);
    bag.position.set(0, 0.32, -0.16);
    torso.add(bag);
  }

  const head = new THREE.Group();
  head.position.set(0, 0.58, 0);
  torso.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 10), skinMat);
  cranium.position.y = 0.15;
  cranium.castShadow = true;
  head.add(cranium);

  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hairMat);
  hairCap.position.y = 0.17;
  head.add(hairCap);

  // Futuristic sunglasses / visor
  const shades = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.055, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.9 })
  );
  shades.position.set(0, 0.16, 0.12);
  head.add(shades);

  const makeArm = (sx: number) => {
    const arm = new THREE.Group();
    arm.position.set(sx, 0.49, 0);
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.34, 4, 8), jacketMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), skinMat);
    hand.position.y = -0.44;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-0.26);
  const rightArm = makeArm(0.26);
  torso.add(leftArm, rightArm);

  return {
    root,
    pelvis,
    torso,
    head,
    leftHip: lLeg.hip,
    leftKnee: lLeg.knee,
    rightHip: rLeg.hip,
    rightKnee: rLeg.knee,
    leftArm,
    rightArm,
  };
}

/**
 * Animated 3D security patrol drone with spinning dual rotor blades & holographic scan cone.
 */
export function createSecurityDroneRig(): DroneVisualRig {
  const root = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.84, roughness: 0.25 });
  const opticMat = new THREE.MeshStandardMaterial({
    color: 0xff3b30,
    emissive: 0xef4444,
    emissiveIntensity: 2.8,
    roughness: 0.15,
  });
  const rotorRingMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 1.5,
  });
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 1), hullMat);
  core.scale.set(1.2, 0.65, 1.4);
  core.castShadow = true;
  root.add(core);

  const optic = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), opticMat);
  optic.position.set(0, -0.04, 0.72);
  root.add(optic);

  const scannerBeam = new THREE.Mesh(
    new THREE.ConeGeometry(1.4, 5.2, 14, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  scannerBeam.position.set(0, -2.7, 1.1);
  scannerBeam.rotation.x = -0.35;
  root.add(scannerBeam);

  const makeRotor = (sx: number) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.1, 0.32), hullMat);
    wing.position.set(sx * 0.9, 0.12, 0);
    root.add(wing);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 8, 16), rotorRingMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx * 1.18, 0.18, 0);
    root.add(ring);

    const rotor = new THREE.Group();
    rotor.position.set(sx * 1.18, 0.2, 0);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.025, 0.07), bladeMat);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.64), bladeMat);
    rotor.add(blade1, blade2);
    root.add(rotor);
    return rotor;
  };

  const leftRotor = makeRotor(-1);
  const rightRotor = makeRotor(1);

  return { root, leftRotor, rightRotor, scannerBeam };
}

export function createPalmTreeMesh(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x7c5a43, roughness: 0.92, metalness: 0.02 });
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.58,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });

  const segCount = 5;
  let curY = 0;
  let curX = 0;
  for (let i = 0; i < segCount; i++) {
    const h = 1.65;
    const rTop = 0.28 - i * 0.035;
    const rBot = 0.34 - i * 0.035;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 7), trunkMat);
    seg.position.set(curX + i * 0.06, curY + h * 0.5, 0);
    seg.rotation.z = -0.04 * (i + 1);
    seg.castShadow = true;
    g.add(seg);
    curY += h - 0.08;
    curX += 0.14;
  }

  const crown = new THREE.Group();
  crown.position.set(curX + 0.15, curY, 0);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.rotation.y = angle;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.8, 4), frondMat);
    frond.scale.set(0.9, 1, 0.14);
    frond.position.set(0, 0.2, 1.85);
    frond.rotation.x = Math.PI * 0.58;
    frond.castShadow = true;
    pivot.add(frond);
    crown.add(pivot);
  }
  g.add(crown);
  g.scale.setScalar(scale);
  return g;
}
