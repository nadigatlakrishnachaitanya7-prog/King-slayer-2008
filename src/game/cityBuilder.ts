import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { ProceduralTextureLibrary } from './textures';
import { createPalmTreeMesh } from './models';

export const ROAD_COORDS = [-120, -60, 0, 60, 120];
export const ROAD_WIDTH = 18;
export const CITY_LIMIT = 162;

export interface DynamicProp {
  id: number;
  kind: 'crate' | 'barrel' | 'barrier';
  mesh: THREE.Mesh;
  body: CANNON.Body;
  explosive: boolean;
  detonated: boolean;
  initialPos: THREE.Vector3;
}

export interface StuntRampInfo {
  x: number;
  z: number;
  yaw: number;
  label: string;
}

export interface BuildingColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  height: number;
}

export interface CityBuildResult {
  cityGroup: THREE.Group;
  oceanMesh: THREE.Mesh;
  dynamicProps: DynamicProp[];
  stuntRamps: StuntRampInfo[];
  buildingBoxes: BuildingColliderBox[];
  facadeMaterials: THREE.MeshStandardMaterial[];
  neonTrimMaterials: THREE.MeshStandardMaterial[];
  dispose: () => void;
}

export function getDistrictName(x: number, z: number): string {
  if (x > 96) return 'Solara Waterfront';
  if (x < -10 && z > 10) return 'Apex Stunt & Industrial';
  if (x < -10 && z <= 10) return 'Neon Spire District';
  return 'Helios Downtown';
}

// Deterministic pseudo-random generator for reproducible city skyline
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildFuturisticCity(
  scene: THREE.Scene,
  world: CANNON.World,
  textures: ProceduralTextureLibrary,
  groundMaterial: CANNON.Material,
  propMaterial: CANNON.Material
): CityBuildResult {
  const cityGroup = new THREE.Group();
  const rand = seededRandom(2084);
  const dynamicProps: DynamicProp[] = [];
  const stuntRamps: StuntRampInfo[] = [];
  const buildingBoxes: BuildingColliderBox[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // 1. Physics Ground Plane (y = 0)
  const groundBody = new CANNON.Body({
    mass: 0,
    material: groundMaterial,
  });
  groundBody.addShape(new CANNON.Plane());
  groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  world.addBody(groundBody);

  // Visual Land Base (Peninsula concrete terrace + golden sandy beach on East)
  const peninsulaMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.sidewalkMap,
      roughness: 0.84,
      metalness: 0.08,
    })
  );
  textures.sidewalkMap.repeat.set(42, 42);

  const landBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(360, 4, 360)), peninsulaMat);
  landBase.position.set(-16, -2.01, -10);
  landBase.receiveShadow = true;
  cityGroup.add(landBase);

  // Golden Coastal Beach Strip along East Waterfront (x = 160..215)
  const beachMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6b485,
      roughness: 0.92,
      metalness: 0.02,
    })
  );
  const beachMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(65, 2.8, 420)), beachMat);
  beachMesh.position.set(188, -1.65, 0);
  beachMesh.rotation.z = -0.04;
  beachMesh.receiveShadow = true;
  cityGroup.add(beachMesh);

  // Shimmering Ocean Bay extending to the horizon (natural coastal boundary)
  const oceanMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x0b4f6c,
      roughness: 0.16,
      metalness: 0.52,
      normalMap: textures.waterNormalMap,
      normalScale: new THREE.Vector2(0.45, 0.45),
    })
  );
  const oceanMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1600, 1600)), oceanMat);
  oceanMesh.rotation.x = -Math.PI / 2;
  oceanMesh.position.set(220, -0.95, 120);
  oceanMesh.receiveShadow = true;
  cityGroup.add(oceanMesh);

  // Natural Outer Coastal Terraces / Hills (West & North Horizon Perimeters)
  const cliffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x263140,
      roughness: 0.9,
      metalness: 0.05,
    })
  );
  const hillConfigs = [
    { x: -245, z: -80, sx: 85, sy: 34, sz: 220 },
    { x: -255, z: 110, sx: 95, sy: 44, sz: 210 },
    { x: -90, z: -245, sx: 230, sy: 38, sz: 85 },
    { x: 110, z: -250, sx: 180, sy: 26, sz: 80 },
  ];
  hillConfigs.forEach((hc) => {
    const hill = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1, 1, 7)), cliffMat);
    hill.scale.set(hc.sx, hc.sy, hc.sz);
    hill.position.set(hc.x, hc.sy * 0.45 - 2, hc.z);
    hill.rotation.y = rand() * Math.PI;
    cityGroup.add(hill);
  });

  // 2. Road Network (5 North-South & 5 East-West Avenues, offset slightly in Y to prevent Z-fighting)
  const roadLen = 300;
  const nsTex = textures.asphaltMap.clone();
  nsTex.needsUpdate = true;
  nsTex.repeat.set(1, 18);
  const ewTex = textures.asphaltMap.clone();
  ewTex.needsUpdate = true;
  ewTex.repeat.set(1, 18);

  const roadMatNS = trackMat(
    new THREE.MeshStandardMaterial({
      map: nsTex,
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.65,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const roadMatEW = trackMat(
    new THREE.MeshStandardMaterial({
      map: ewTex,
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.65,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const interMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1b212b,
      roughness: 0.62,
      metalness: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    })
  );

  const nsGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen));
  const ewGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH, roadLen));
  const interGeo = trackGeo(new THREE.PlaneGeometry(ROAD_WIDTH + 0.5, ROAD_WIDTH + 0.5));

  for (const coord of ROAD_COORDS) {
    const nsRoad = new THREE.Mesh(nsGeo, roadMatNS);
    nsRoad.rotation.x = -Math.PI / 2;
    nsRoad.position.set(coord, 0.03, 0);
    nsRoad.receiveShadow = true;
    cityGroup.add(nsRoad);

    const ewRoad = new THREE.Mesh(ewGeo, roadMatEW);
    ewRoad.rotation.x = -Math.PI / 2;
    ewRoad.rotation.z = Math.PI / 2;
    ewRoad.position.set(0, 0.04, coord);
    ewRoad.receiveShadow = true;
    cityGroup.add(ewRoad);
  }

  // Clean intersection pads
  for (const ix of ROAD_COORDS) {
    for (const iz of ROAD_COORDS) {
      const pad = new THREE.Mesh(interGeo, interMat);
      pad.rotation.x = -Math.PI / 2;
      pad.position.set(ix, 0.055, iz);
      pad.receiveShadow = true;
      cityGroup.add(pad);
    }
  }

  // 3. Shared Architectural Materials for Multi-Tier Skyscrapers
  const facadeMaterials: THREE.MeshStandardMaterial[] = textures.facadeMaps.map((map, idx) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        map,
        emissiveMap: textures.facadeEmissiveMaps[idx],
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.55,
        roughness: 0.34,
        metalness: 0.58,
      })
    )
  );

  const concretePodiumMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2d3748,
      roughness: 0.82,
      metalness: 0.15,
    })
  );

  const metalRoofMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.32,
      metalness: 0.85,
    })
  );

  const neonColors = [0x06b6d4, 0xf59e0b, 0x38bdf8, 0xf43f5e, 0x34d399];
  const neonTrimMaterials = neonColors.map((hex) =>
    trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 2.0,
        roughness: 0.2,
      })
    )
  );

  const addBuildingCollider = (cx: number, cz: number, w: number, h: number, d: number) => {
    const body = new CANNON.Body({ mass: 0, material: groundMaterial });
    body.addShape(new CANNON.Box(new CANNON.Vec3(w * 0.5, h * 0.5, d * 0.5)));
    body.position.set(cx, h * 0.5, cz);
    world.addBody(body);

    buildingBoxes.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5,
      height: h,
    });
  };

  // Build composite multi-tier futuristic skyscraper (podium + main shaft + setback crown + glowing accent band + spire)
  const buildSkyscraper = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    height: number,
    styleIdx: number
  ) => {
    const group = new THREE.Group();
    group.position.set(cx, 0, cz);

    const podiumH = Math.min(8, height * 0.24);
    const podium = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, podiumH, d)), concretePodiumMat);
    podium.position.y = podiumH * 0.5;
    podium.castShadow = true;
    podium.receiveShadow = true;
    group.add(podium);

    const shaftW = w * 0.86;
    const shaftD = d * 0.86;
    const shaftH = height - podiumH;
    const fMat = facadeMaterials[styleIdx % facadeMaterials.length];
    const shaft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(shaftW, shaftH, shaftD)), fMat);
    shaft.position.y = podiumH + shaftH * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    // Crown trim + illuminated skyline band
    const trimMat = neonTrimMaterials[styleIdx % neonTrimMaterials.length];
    const band = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(shaftW + 0.35, 0.55, shaftD + 0.35)),
      trimMat
    );
    band.position.y = height - 0.8;
    group.add(band);

    // Stepped upper mechanical penthouse / solar canopy
    const crownW = shaftW * 0.62;
    const crownD = shaftD * 0.62;
    const crownH = 3.2 + (styleIdx % 3) * 1.6;
    const crown = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(crownW, crownH, crownD)), metalRoofMat);
    crown.position.y = height + crownH * 0.5;
    crown.castShadow = true;
    group.add(crown);

    // Spire antenna on tall towers
    if (height > 32) {
      const spire = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.32, 11, 6)), metalRoofMat);
      spire.position.y = height + crownH + 5.5;
      group.add(spire);

      const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 8, 8)), trimMat);
      beacon.position.y = height + crownH + 11.2;
      group.add(beacon);
    }

    cityGroup.add(group);
    addBuildingCollider(cx, cz, w, height, d);
  };

  // Populate the 4x4 interior city blocks (centers at -90, -30, +30, +90)
  const blockCenters = [-90, -30, 30, 90];
  let styleCounter = 0;

  for (const bx of blockCenters) {
    for (const bz of blockCenters) {
      // Leave South-West Stunt Park block (-90, 90) and (-30, 90) open for mega-ramps & demolition!
      if ((bx === -90 && bz === 90) || (bx === -30 && bz === 90)) {
        continue;
      }
      // Leave Central Helios Plaza (30, -30) half-open as a sleek futuristic civic square with monument
      if (bx === 30 && bz === -30) {
        const monolith = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(4.5, 0)), neonTrimMaterials[0]);
        monolith.position.set(bx, 9.5, bz);
        cityGroup.add(monolith);

        const pedestal = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.5, 6.8, 3.2, 8)), concretePodiumMat);
        pedestal.position.set(bx, 1.6, bz);
        pedestal.castShadow = true;
        pedestal.receiveShadow = true;
        cityGroup.add(pedestal);
        addBuildingCollider(bx, bz, 11, 5, 11);
        continue;
      }

      // Waterfront blocks (bx === 90) have sleek resort mid-rises & palms
      const isWaterfront = bx === 90;
      const isSpire = bx < 0 && bz < 0;

      // Place 2 distinct buildings per block with breathing alleyways
      const subOffsets =
        rand() > 0.45
          ? [
              { ox: -9.5, oz: -8.5, w: 16, d: 18 },
              { ox: 9.5, oz: 8.5, w: 16, d: 18 },
            ]
          : [
              { ox: 0, oz: -10, w: 30, d: 15 },
              { ox: 0, oz: 10, w: 28, d: 14 },
            ];

      subOffsets.forEach((sub) => {
        const minH = isWaterfront ? 16 : isSpire ? 34 : 26;
        const maxH = isWaterfront ? 34 : isSpire ? 68 : 54;
        const h = minH + rand() * (maxH - minH);
        buildSkyscraper(bx + sub.ox, bz + sub.oz, sub.w, sub.d, h, styleCounter++);
      });
    }
  }

  // Outer perimeter skyline ring (West & North beyond roads for rich open-world skyline depth)
  for (let z = -150; z <= 150; z += 45) {
    const h = 24 + rand() * 44;
    buildSkyscraper(-158, z, 24, 24, h, styleCounter++);
  }
  for (let x = -120; x <= 90; x += 48) {
    const h = 22 + rand() * 38;
    buildSkyscraper(x, -158, 26, 22, h, styleCounter++);
  }

  // 4. Illuminated Futuristic Sky-Bridges & Transit Arches spanning main avenues
  const archPositions = [
    { x: -60, z: -90, rotY: 0, trim: 0 },
    { x: 0, z: -30, rotY: 0, trim: 1 },
    { x: 60, z: -90, rotY: 0, trim: 2 },
    { x: -90, z: 0, rotY: Math.PI / 2, trim: 3 },
    { x: 30, z: 60, rotY: Math.PI / 2, trim: 0 },
  ];
  archPositions.forEach((ap) => {
    const archGroup = new THREE.Group();
    archGroup.position.set(ap.x, 0, ap.z);
    archGroup.rotation.y = ap.rotY;

    const pillarGeo = trackGeo(new THREE.BoxGeometry(1.6, 15, 2.2));
    const leftP = new THREE.Mesh(pillarGeo, concretePodiumMat);
    leftP.position.set(-10.8, 7.5, 0);
    leftP.castShadow = true;
    const rightP = new THREE.Mesh(pillarGeo, concretePodiumMat);
    rightP.position.set(10.8, 7.5, 0);
    rightP.castShadow = true;

    const beam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(23.5, 2.1, 3.2)), metalRoofMat);
    beam.position.set(0, 14.5, 0);
    beam.castShadow = true;

    const neonBar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(21.5, 0.35, 3.4)),
      neonTrimMaterials[ap.trim % neonTrimMaterials.length]
    );
    neonBar.position.set(0, 13.4, 0);

    archGroup.add(leftP, rightP, beam, neonBar);
    cityGroup.add(archGroup);
  });

  // 5. Solara Waterfront Palm Promenade (East Boulevard x = 136 & x = 152)
  for (let z = -140; z <= 140; z += 22) {
    const palm = createPalmTreeMesh(0.95 + rand() * 0.35);
    palm.position.set(136 + (rand() - 0.5) * 3, 0, z);
    palm.rotation.y = rand() * Math.PI * 2;
    cityGroup.add(palm);

    if (Math.abs(z) % 44 < 22) {
      const beachPalm = createPalmTreeMesh(0.85 + rand() * 0.3);
      beachPalm.position.set(154 + rand() * 5, -0.35, z + 10);
      beachPalm.rotation.y = rand() * Math.PI * 2;
      cityGroup.add(beachPalm);
    }
  }

  // 6. Instanced Futuristic Streetlight Poles along Avenues (Performance-safe InstancedMesh)
  const lampCoords: Array<{ x: number; z: number; rot: number }> = [];
  for (const rx of [-60, 0, 60, 120]) {
    for (let z = -105; z <= 105; z += 30) {
      if (Math.abs(z % 60) < 12) continue;
      lampCoords.push({ x: rx + 10.6, z, rot: Math.PI });
      lampCoords.push({ x: rx - 10.6, z, rot: 0 });
    }
  }
  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.12, 0.18, 7.8, 6));
  const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.3 }));
  const bulbGeo = trackGeo(new THREE.BoxGeometry(1.4, 0.22, 0.45));
  const bulbMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde68a, emissiveIntensity: 2.2 })
  );

  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCoords.length);
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampCoords.length);
  const dummy = new THREE.Object3D();
  lampCoords.forEach((lc, i) => {
    dummy.position.set(lc.x, 3.9, lc.z);
    dummy.rotation.set(0, lc.rot, 0);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    const armX = lc.rot === 0 ? lc.x + 0.7 : lc.x - 0.7;
    dummy.position.set(armX, 7.75, lc.z);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  cityGroup.add(poleInst, bulbInst);

  // 7. Physical Stunt Mega-Ramps (Exact tilted Cannon-es box colliders for launching cars!)
  const rampMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.rampHazardMap,
      roughness: 0.48,
      metalness: 0.35,
    })
  );
  const rampConfigs = [
    { x: -86, z: 82, yaw: 0, width: 10, length: 18, pitch: 0.27, label: 'Apex North Launcher' },
    { x: -42, z: 96, yaw: Math.PI / 2, width: 10, length: 18, pitch: 0.28, label: 'Apex East Mega-Ramp' },
    { x: -86, z: 108, yaw: Math.PI, width: 9, length: 16, pitch: 0.26, label: 'Industrial Canyon Jump' },
    { x: 120, z: 32, yaw: 0, width: 8.5, length: 16, pitch: 0.25, label: 'Solara Pier Launch' },
    { x: 120, z: -88, yaw: Math.PI, width: 8.5, length: 16, pitch: 0.25, label: 'Waterfront Express Jump' },
    { x: 0, z: 30, yaw: 0, width: 8, length: 15, pitch: 0.24, label: 'Helios Boulevard Ramp' },
    { x: -60, z: -30, yaw: Math.PI, width: 8, length: 15, pitch: 0.24, label: 'Neon Spire Jump' },
  ];

  rampConfigs.forEach((rc) => {
    const thickness = 0.8;
    const deckGeo = trackGeo(new THREE.BoxGeometry(rc.width, thickness, rc.length));
    const deckMesh = new THREE.Mesh(deckGeo, rampMat);
    // Elevate center so front edge touches y = 0 smoothly and back rises up
    const riseCenterY = Math.sin(rc.pitch) * (rc.length * 0.5) - thickness * 0.48;

    const rampGroup = new THREE.Group();
    rampGroup.position.set(rc.x, 0, rc.z);
    rampGroup.rotation.y = rc.yaw;

    deckMesh.position.set(0, riseCenterY, 0);
    deckMesh.rotation.x = -rc.pitch;
    deckMesh.castShadow = true;
    deckMesh.receiveShadow = true;
    rampGroup.add(deckMesh);

    // Support struts under the high end
    const highEndY = Math.sin(rc.pitch) * rc.length;
    const strut = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(rc.width * 0.92, highEndY, 1.2)),
      concretePodiumMat
    );
    strut.position.set(0, highEndY * 0.5, rc.length * 0.44);
    strut.castShadow = true;
    rampGroup.add(strut);

    cityGroup.add(rampGroup);

    // Exact matching Cannon-es tilted deck body
    const rampBody = new CANNON.Body({ mass: 0, material: groundMaterial });
    rampBody.addShape(new CANNON.Box(new CANNON.Vec3(rc.width * 0.5, thickness * 0.5, rc.length * 0.5)));
    rampBody.position.set(rc.x, riseCenterY, rc.z);
    const qYaw = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rc.yaw);
    const qPitch = new CANNON.Quaternion().setFromAxisAngle(new CANNON.Vec3(1, 0, 0), -rc.pitch);
    rampBody.quaternion.copy(qYaw.mult(qPitch));
    world.addBody(rampBody);

    stuntRamps.push({ x: rc.x, z: rc.z, yaw: rc.yaw, label: rc.label });
  });

  // 8. Dynamic Destructible Physics Props (Cargo Crates, Explosive Barrels, Street Barriers)
  const crateGeo = trackGeo(new THREE.BoxGeometry(1.5, 1.5, 1.5));
  const crateMat = trackMat(new THREE.MeshStandardMaterial({ map: textures.crateMap, roughness: 0.68, metalness: 0.25 }));

  const barrelGeo = trackGeo(new THREE.CylinderGeometry(0.55, 0.55, 1.45, 14));
  const barrelMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: textures.barrelMap,
      roughness: 0.36,
      metalness: 0.55,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.35,
    })
  );

  const barrierGeo = trackGeo(new THREE.BoxGeometry(2.6, 1.0, 0.55));
  const barrierMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5, metalness: 0.2 })
  );

  let propId = 1;
  const spawnProp = (kind: 'crate' | 'barrel' | 'barrier', x: number, y: number, z: number, yaw = 0) => {
    let mesh: THREE.Mesh;
    let shape: CANNON.Shape;
    let mass = 38;

    if (kind === 'crate') {
      mesh = new THREE.Mesh(crateGeo, crateMat);
      shape = new CANNON.Box(new CANNON.Vec3(0.75, 0.75, 0.75));
      mass = 45;
    } else if (kind === 'barrel') {
      mesh = new THREE.Mesh(barrelGeo, barrelMat);
      shape = new CANNON.Cylinder(0.55, 0.55, 1.45, 10);
      mass = 28;
    } else {
      mesh = new THREE.Mesh(barrierGeo, barrierMat);
      shape = new CANNON.Box(new CANNON.Vec3(1.3, 0.5, 0.275));
      mass = 55;
    }

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    cityGroup.add(mesh);

    const body = new CANNON.Body({
      mass,
      material: propMaterial,
      linearDamping: 0.22,
      angularDamping: 0.35,
      sleepSpeedLimit: 0.25,
      sleepTimeLimit: 1.5,
    });
    body.addShape(shape);
    body.position.set(x, y, z);
    body.quaternion.setFromEuler(0, yaw, 0);
    world.addBody(body);

    dynamicProps.push({
      id: propId++,
      kind,
      mesh,
      body,
      explosive: kind === 'barrel',
      detonated: false,
      initialPos: new THREE.Vector3(x, y, z),
    });
  };

  // Stack crate pyramids & explosive barrel clusters in Apex Stunt Park (for demolition mission & sandbox fun!)
  const clusterSites = [
    { x: -68, z: 88 },
    { x: -26, z: 84 },
    { x: -72, z: 106 },
    { x: -24, z: 104 },
    { x: 26, z: -18 }, // Helios Downtown plaza
    { x: 110, z: -26 }, // Waterfront
    { x: -48, z: -72 }, // Neon Spire
  ];

  clusterSites.forEach((site, idx) => {
    // 2x1 base crates + top crate + 2 explosive barrels
    spawnProp('crate', site.x - 0.85, 0.8, site.z);
    spawnProp('crate', site.x + 0.85, 0.8, site.z);
    spawnProp('crate', site.x, 2.35, site.z);
    spawnProp('barrel', site.x + 2.3, 0.78, site.z + 0.7);
    spawnProp('barrel', site.x - 2.3, 0.78, site.z - 0.6);
    if (idx < 4) {
      spawnProp('barrel', site.x, 0.78, site.z + 2.2);
    }
  });

  // Street construction barriers along edges of avenues (smashable!)
  const barrierSpots = [
    { x: 9.5, z: -18, yaw: 0.1 },
    { x: 9.5, z: -14, yaw: -0.05 },
    { x: -50.5, z: 22, yaw: 0 },
    { x: 69.5, z: 42, yaw: 0.15 },
    { x: 110.5, z: 12, yaw: 0 },
    { x: -110.5, z: -42, yaw: 0 },
  ];
  barrierSpots.forEach((bs) => spawnProp('barrier', bs.x, 0.55, bs.z, bs.yaw));

  scene.add(cityGroup);

  return {
    cityGroup,
    oceanMesh,
    dynamicProps,
    stuntRamps,
    buildingBoxes,
    facadeMaterials,
    neonTrimMaterials,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      nsTex.dispose();
      ewTex.dispose();
    },
  };
}
