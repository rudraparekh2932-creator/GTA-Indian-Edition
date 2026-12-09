import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createAirportComplex } from './airportModel';
import { AIRPORTS } from './airports';
import { computeCityBlocks, getCityConfig } from './cities';
import {
  createBazaarToran,
  createChaiTapri,
  createChineseFishingNet,
  createGhatBoat,
  createGhatTempleShrine,
  createGhatUmbrella,
  createGunShop,
  createResprayGarage,
  createStreetThelaCart,
  createStuntRamp,
} from './models';
import { ProceduralTextures } from './textures';
import { CityId } from './types';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface StuntRampZone {
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  halfW: number;
  halfL: number;
  height: number;
}

export interface LandmarkPoint {
  name: string;
  x: number;
  z: number;
}

export interface CollectibleSpot {
  x: number;
  z: number;
  kind: 'chai' | 'bribe' | 'rupees' | 'ammo';
  mesh: THREE.Group;
  cooldown: number;
}

export interface CityWorld {
  city: CityId;
  missionTitle: string;
  airportGate: { x: number; z: number; code: string; name: string };
  garageBay: { x: number; z: number };
  gunShopPad: { x: number; z: number };
  colliders: BoxCollider[];
  ramps: StuntRampZone[];
  landmarks: LandmarkPoint[];
  collectibles: CollectibleSpot[];
  roadCoords: number[];
  roadCoordsX: number[];
  roadCoordsZ: number[];
  waterZ: number;
  westWaterX: number | null;
  seaMesh: THREE.Mesh;
  update: (elapsed: number) => void;
  setWeatherVisuals: (wetness: number, waveAmp: number, nightGlow: number) => void;
  dispose: () => void;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createPalmCrownGeometry(): THREE.BufferGeometry {
  const blades: THREE.BufferGeometry[] = [];
  const frondCount = 7;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2;
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(1.3, 0.36, 2.75, -0.52);
    shape.quadraticCurveTo(1.35, 0.08, 0, -0.14);
    shape.closePath();

    const frond = new THREE.ExtrudeGeometry(shape, {
      depth: 0.42,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 1,
      curveSegments: 6,
    });
    frond.translate(0, 0, -0.21);
    frond.rotateY(angle);
    frond.translate(0, 6.15, 0);
    blades.push(frond);
  }
  const merged = mergeGeometries(blades, false);
  blades.forEach((b) => b.dispose());
  return merged || new THREE.ConeGeometry(2.3, 1.3, 6);
}

function createBroadleafCrownGeometry(): THREE.BufferGeometry {
  const puffs: THREE.BufferGeometry[] = [];
  const offsets: [number, number, number, number][] = [
    [0, 6.2, 0, 1.85],
    [-1.25, 5.4, 0.7, 1.35],
    [1.3, 5.5, -0.65, 1.3],
    [0.5, 5.7, 1.2, 1.25],
    [-0.65, 5.6, -1.15, 1.2],
  ];
  for (const [ox, oy, oz, r] of offsets) {
    const s = new THREE.SphereGeometry(r, 10, 8);
    s.scale(1.15, 0.78, 1.15);
    s.translate(ox, oy, oz);
    puffs.push(s);
  }
  const merged = mergeGeometries(puffs, false);
  puffs.forEach((p) => p.dispose());
  return merged || new THREE.SphereGeometry(2.1, 10, 8);
}

function createCurvedLampPoleGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const shaft = new THREE.CylinderGeometry(0.085, 0.13, 5.1, 8);
  shaft.translate(0, 2.55, 0);
  parts.push(shaft);

  const arm = new THREE.CylinderGeometry(0.05, 0.07, 1.45, 8);
  arm.rotateZ(-Math.PI * 0.36);
  arm.translate(0.55, 5.28, 0);
  parts.push(arm);

  const hood = new THREE.BoxGeometry(0.55, 0.14, 0.28);
  hood.translate(1.12, 5.5, 0);
  parts.push(hood);

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged || shaft;
}

export function buildMumbaiWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
): CityWorld {
  return buildCityWorld(scene, textures, 'mumbai');
}

export function buildCityWorld(
  scene: THREE.Scene,
  textures: ProceduralTextures,
  city: CityId = 'mumbai',
): CityWorld {
  const cfg = getCityConfig(city);
  const seed =
    city === 'delhi' ? 1911 : city === 'ahmedabad' ? 1411 : city === 'kochi' ? 1503 : 1947;
  const rand = seededRandom(seed);
  const worldGroup = new THREE.Group();
  scene.add(worldGroup);

  const colliders: BoxCollider[] = [];
  const ramps: StuntRampZone[] = [];
  const collectibles: CollectibleSpot[] = [];

  const roadCoordsX = cfg.roadCoordsX;
  const roadCoordsZ = cfg.roadCoordsZ;

  // 1. Wet-Sheen Asphalt Base tinted & sized cleanly to each city's landmass
  const groundMat = new THREE.MeshPhysicalMaterial({
    color: cfg.asphaltTintHex,
    map: textures.asphalt,
    normalMap: textures.asphaltNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.asphaltRoughness,
    roughness: 0.9,
    metalness: 0.24,
    clearcoat: 0.45,
    clearcoatRoughness: 0.24,
    envMapIntensity: 1.65,
  });

  const landMinX = cfg.westWaterX !== null ? cfg.westWaterX : cfg.bounds.minX - 110;
  const landMaxX = cfg.bounds.maxX + 110;
  const landMinZ = cfg.bounds.minZ - 110;
  const landMaxZ = cfg.waterZ + 2;
  const landW = landMaxX - landMinX;
  const landD = landMaxZ - landMinZ;
  const landCx = (landMinX + landMaxX) * 0.5;
  const landCz = (landMinZ + landMaxZ) * 0.5;

  const cityAsphalt = new THREE.Mesh(new THREE.PlaneGeometry(landW, landD), groundMat);
  cityAsphalt.rotation.x = -Math.PI / 2;
  cityAsphalt.position.set(landCx, 0, landCz);
  cityAsphalt.receiveShadow = true;
  worldGroup.add(cityAsphalt);

  // City-specific street corridors & lawns
  if (city === 'delhi') {
    // Kartavya Path red-sandstone ceremonial avenue + manicured emerald lawns
    const kartavyaPath = new THREE.Mesh(
      new THREE.PlaneGeometry(280, 9.5),
      new THREE.MeshStandardMaterial({ color: 0xa84c32, normalMap: textures.paverNormal, roughness: 0.8 }),
    );
    kartavyaPath.rotation.x = -Math.PI / 2;
    kartavyaPath.position.set(0, 0.015, 0);
    kartavyaPath.receiveShadow = true;
    worldGroup.add(kartavyaPath);

    const lawnMat = new THREE.MeshStandardMaterial({ color: 0x2f7a3e, roughness: 0.92 });
    [-6.6, 6.6].forEach((lz) => {
      [-96, 96].forEach((lx) => {
        const lawn = new THREE.Mesh(new THREE.PlaneGeometry(76, 3.6), lawnMat);
        lawn.rotation.x = -Math.PI / 2;
        lawn.position.set(lx, 0.02, lz);
        lawn.receiveShadow = true;
        worldGroup.add(lawn);
      });
    });
  } else if (city === 'ahmedabad') {
    // Signature Ahmedabad red BRTS dedicated central lanes along E-W corridors
    const brtsMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 });
    [roadCoordsZ[1], roadCoordsZ[2]].forEach((bz) => {
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(230, 2.4), brtsMat);
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.015, bz);
      strip.receiveShadow = true;
      worldGroup.add(strip);
    });
  } else if (city === 'kochi') {
    // Lush emerald Malabar coastal grass verge along West & South waterfronts
    const keralaGrassMat = new THREE.MeshStandardMaterial({ color: 0x286a3a, roughness: 0.9 });
    const westVerge = new THREE.Mesh(
      new THREE.PlaneGeometry(6.5, cfg.waterZ - cfg.bounds.minZ),
      keralaGrassMat,
    );
    westVerge.rotation.x = -Math.PI / 2;
    westVerge.position.set(cfg.westWaterX! + 16, 0.015, (cfg.bounds.minZ + cfg.waterZ) * 0.5);
    westVerge.receiveShadow = true;
    worldGroup.add(westVerge);
  }

  // 2. Animated Waterfront (Mumbai Arabian Sea / Delhi Yamuna / Ahmedabad Sabarmati / Kochi Harbour & Backwaters)
  const isCoastal = cfg.isCoastal;
  const seaUniforms = { uTime: { value: 0 }, uWaveAmp: { value: 1.0 } };
  const seaMat = new THREE.MeshPhysicalMaterial({
    map: isCoastal ? textures.seaWater : textures.riverWater,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.78, 0.78),
    roughness: 0.08,
    metalness: 0.62,
    clearcoat: 0.85,
    clearcoatRoughness: 0.07,
    envMapIntensity: 1.9,
  });
  seaMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = seaUniforms.uTime;
    shader.uniforms.uWaveAmp = seaUniforms.uWaveAmp;
    shader.vertexShader =
      'uniform float uTime;\nuniform float uWaveAmp;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float waveA = sin(position.x * 0.09 + uTime * 1.6) * 0.18 * uWaveAmp;
        float waveB = cos(position.y * 0.12 - uTime * 1.2) * 0.14 * uWaveAmp;
        transformed.z += waveA + waveB;
        `,
      );
  };

  // South Waterfront Sea / River plane aligned to cfg.waterZ
  const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(1600, 900, 48, 32), seaMat);
  seaMesh.rotation.x = -Math.PI / 2;
  seaMesh.position.set(landCx, -0.52, cfg.waterZ + 450.5);
  seaMesh.receiveShadow = true;
  worldGroup.add(seaMesh);

  // Kochi West Harbour Channel (Vembanad Harbour opening on -X)
  if (cfg.westWaterX !== null) {
    const westSea = new THREE.Mesh(new THREE.PlaneGeometry(900, 1200, 32, 32), seaMat);
    westSea.rotation.x = -Math.PI / 2;
    westSea.position.set(cfg.westWaterX - 450, -0.52, -40);
    westSea.receiveShadow = true;
    worldGroup.add(westSea);
  }

  // Sunlit shoreline surf foam shimmer along the South waterfront edge
  const foamMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const promSpan = landW;
  const surfFoam = new THREE.Mesh(new THREE.PlaneGeometry(promSpan, 2.8), foamMat);
  surfFoam.rotation.x = -Math.PI / 2;
  surfFoam.position.set(landCx, -0.34, cfg.waterZ + 2.7);
  worldGroup.add(surfFoam);

  // Moored Colorful Indian Ghat Boats & Cruising Kerala Houseboats off the waterfront
  const ghatBoats: {
    mesh: THREE.Group;
    baseX: number;
    baseZ: number;
    phase: number;
    cruiseAxis?: 'x' | 'z';
    cruiseSpan?: number;
  }[] = [];
  const boatZ = cfg.waterZ + 12.5;
  const boatStep = Math.max(36, Math.round((cfg.bounds.maxX - 40 - cfg.bounds.minX) / 6));
  const boatPalettes: [number, number][] = [
    [0x7c2d12, 0xf59e0b],
    [0x1e3a8a, 0xfacc15],
    [0x991b1b, 0x38bdf8],
    [0x065f46, 0xfbbf24],
    [0x78350f, 0xea580c],
  ];
  for (let i = 0; i < 5; i++) {
    const bx = cfg.roadCoordsX[0] + 24 + i * boatStep;
    const [hullCol, trimCol] = boatPalettes[i % boatPalettes.length];
    const boat = createGhatBoat(hullCol, trimCol);
    boat.position.set(bx, -0.46, boatZ + (i % 2) * 2.5);
    boat.rotation.y = city === 'kochi' ? Math.PI * 0.5 : (i % 2 === 0 ? 1 : -1) * (0.2 + i * 0.05);
    worldGroup.add(boat);
    ghatBoats.push({
      mesh: boat,
      baseX: bx,
      baseZ: boat.position.z,
      phase: i * 1.35,
      cruiseAxis: city === 'kochi' && i % 2 === 0 ? 'x' : undefined,
      cruiseSpan: city === 'kochi' ? 28 : 0,
    });
  }
  if (cfg.westWaterX !== null) {
    [-64, -18, 48].forEach((bz, i) => {
      const boat = createGhatBoat(0x065f46, 0xfbbf24);
      boat.position.set(cfg.westWaterX! - 13 - (i % 2) * 4, -0.46, bz);
      boat.rotation.y = i === 1 ? 0 : Math.PI * 0.5 + (i % 2 === 0 ? 0.2 : -0.2);
      worldGroup.add(boat);
      ghatBoats.push({
        mesh: boat,
        baseX: boat.position.x,
        baseZ: bz,
        phase: i * 1.8,
        cruiseAxis: i === 1 ? 'z' : undefined,
        cruiseSpan: i === 1 ? 36 : 0,
      });
    });
  }

  // Waterfront Retaining Wall Segments (with two open slipways so drivers can plunge into deep water)
  const wallMat = new THREE.MeshStandardMaterial({
    color:
      city === 'delhi'
        ? 0xb4624c
        : city === 'ahmedabad'
          ? 0xc29b73
          : city === 'kochi'
            ? 0x8f5b43
            : 0xb5a694,
    normalMap: textures.paverNormal,
    roughness: 0.78,
  });
  const slip2Center = roadCoordsX[3];
  const slip2A = slip2Center - 8;
  const slip2B = slip2Center + 8;
  const wallMinX = cfg.westWaterX !== null ? cfg.westWaterX : cfg.bounds.minX - 75;
  const wallMaxX = cfg.bounds.maxX + 60;
  const seaWallSegments: [number, number][] = [
    [wallMinX, -12],
    [12, slip2A],
    [slip2B, wallMaxX],
  ];
  seaWallSegments.forEach(([x0, x1]) => {
    if (x1 <= x0) return;
    const segW = x1 - x0;
    const cx = (x0 + x1) * 0.5;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(segW, 1.35, 4.5), wallMat);
    seg.position.set(cx, 0.55, cfg.waterZ);
    seg.castShadow = true;
    seg.receiveShadow = true;
    worldGroup.add(seg);
    colliders.push({ minX: x0, maxX: x1, minZ: cfg.waterZ - 2.3, maxZ: cfg.waterZ + 2.5, maxY: 2 });
  });

  // Slipway edge hazard markers (no blocking collider between them)
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  [-12, 12, slip2A, slip2B].forEach((hx) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.6, 10), hazardMat);
    post.position.set(hx, 0.8, cfg.waterZ);
    worldGroup.add(post);
  });

  const promenadeMat = new THREE.MeshStandardMaterial({
    map: textures.paver,
    normalMap: textures.paverNormal,
    color:
      city === 'delhi'
        ? 0xe8cbb8
        : city === 'ahmedabad'
          ? 0xf2e4d3
          : city === 'kochi'
            ? 0xecdecb
            : 0xf4eadc,
    roughness: 0.72,
  });
  const promenade = new THREE.Mesh(new THREE.BoxGeometry(promSpan, 0.18, 15), promenadeMat);
  promenade.position.set(landCx, 0.09, cfg.promenadeZ);
  promenade.receiveShadow = true;
  worldGroup.add(promenade);

  // Kochi West Harbour Embankment, Promenade, Seawall (with slipway at z = -12..12) & Chinese Fishing Nets
  if (cfg.westWaterX !== null) {
    const wx = cfg.westWaterX;
    const westPromLen = cfg.waterZ - cfg.bounds.minZ + 24;
    const westPromCz = (cfg.bounds.minZ - 16 + cfg.waterZ) * 0.5;
    const westProm = new THREE.Mesh(new THREE.BoxGeometry(12, 0.18, westPromLen), promenadeMat);
    westProm.position.set(wx + 7.5, 0.09, westPromCz);
    westProm.receiveShadow = true;
    worldGroup.add(westProm);

    const westWallSegs: [number, number][] = [
      [cfg.bounds.minZ - 20, -10],
      [10, cfg.waterZ + 2.2],
    ];
    westWallSegs.forEach(([z0, z1]) => {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.35, z1 - z0), wallMat);
      seg.position.set(wx, 0.55, (z0 + z1) * 0.5);
      seg.castShadow = true;
      seg.receiveShadow = true;
      worldGroup.add(seg);
      colliders.push({ minX: wx - 2.2, maxX: wx + 2.2, minZ: z0, maxZ: z1, maxY: 2 });
    });

    [-10, 10].forEach((hz) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 1.6, 10), hazardMat);
      post.position.set(wx, 0.8, hz);
      worldGroup.add(post);
    });

    // Iconic Fort Kochi Chinese Fishing Nets (animated dipping) & Harbour Ferry Pier
    const kochiNets: { group: THREE.Group; phase: number }[] = [];
    [-82, -48, 36, 70].forEach((nz, ni) => {
      const net = createChineseFishingNet();
      net.position.set(wx + 1.5, 0.2, nz);
      net.rotation.y = -Math.PI / 2;
      worldGroup.add(net);
      kochiNets.push({ group: net, phase: ni * 1.1 });
    });
    [-58, 42].forEach((nx, ni) => {
      const net = createChineseFishingNet();
      net.position.set(nx, 0.2, cfg.waterZ - 1.5);
      worldGroup.add(net);
      kochiNets.push({ group: net, phase: ni * 1.6 + 0.5 });
    });

    // Timber Fort Kochi Ferry Landing Pier jutting West into Vembanad Harbour at z = 0
    const pierDeck = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.35, 5.2),
      new THREE.MeshStandardMaterial({ color: 0x6b3e1b, roughness: 0.84 }),
    );
    pierDeck.position.set(wx - 7.5, 0.45, 0);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    worldGroup.add(pierDeck);
    for (let px = -14; px <= -2; px += 4) {
      [-2.2, 2.2].forEach((pz) => {
        const piling = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.22, 2.2, 8),
          new THREE.MeshStandardMaterial({ color: 0x3e220d, roughness: 0.9 }),
        );
        piling.position.set(wx + px, -0.2, pz);
        worldGroup.add(piling);
      });
    }
    worldGroup.userData.kochiNets = kochiNets;
  }

  // Sunlit Waterfront Temple Shikhara Shrines & Colorful Ghat Umbrellas
  const shrineSpan = city === 'delhi' ? 32 : 24;
  [-shrineSpan, shrineSpan, roadCoordsX[2] + 38].forEach((sx, idx) => {
    if (sx < wallMinX + 20 || sx > cfg.bounds.maxX - 40) return;
    const shrine = createGhatTempleShrine(textures);
    shrine.position.set(sx, 0.18, cfg.promenadeZ + 1.5);
    shrine.rotation.y = idx % 2 === 0 ? 0 : Math.PI;
    worldGroup.add(shrine);
    colliders.push({
      minX: sx - 2.9,
      maxX: sx + 2.9,
      minZ: cfg.promenadeZ - 1.4,
      maxZ: cfg.promenadeZ + 4.4,
      maxY: 8.5,
    });
  });

  const umbrellaPalette = [0xf97316, 0xdc2626, 0xeab308, 0x0ea5e9, 0xf59e0b];
  for (let i = 0; i < 9; i++) {
    const ux = (cfg.westWaterX !== null ? cfg.westWaterX + 24 : roadCoordsX[0] + 18) + i * 24;
    if (Math.abs(ux) < 15 || Math.abs(ux - slip2Center) < 11) continue;
    const umb = createGhatUmbrella(umbrellaPalette[i % umbrellaPalette.length]);
    umb.position.set(ux, 0.18, cfg.promenadeZ + 4.8 - (i % 2) * 1.4);
    umb.rotation.y = (i * 0.8) % (Math.PI * 2);
    worldGroup.add(umb);
  }

  // Waterfront Embankment Accents per City
  const dummy = new THREE.Object3D();
  const inSlipway = (px: number) =>
    (px > -13 && px < 13) || (px > slip2A - 1 && px < slip2B + 1);

  if (city === 'mumbai') {
    const tetraGeo = new THREE.OctahedronGeometry(0.95, 0);
    const tetraMat = new THREE.MeshStandardMaterial({ color: 0x44403c, roughness: 0.9 });
    const tetraCoords: number[] = [];
    for (let tx = cfg.bounds.minX - 15; tx <= cfg.bounds.maxX + 10; tx += 3.5) {
      if (!inSlipway(tx)) tetraCoords.push(tx);
    }
    const tetraInst = new THREE.InstancedMesh(tetraGeo, tetraMat, tetraCoords.length);
    tetraCoords.forEach((tx, i) => {
      dummy.position.set(tx, -0.05 + (i % 2) * 0.25, cfg.waterZ + 4.0 + (i % 3) * 1.1);
      dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
      const s = 0.85 + rand() * 0.35;
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      tetraInst.setMatrixAt(i, dummy.matrix);
    });
    tetraInst.instanceMatrix.needsUpdate = true;
    tetraInst.computeBoundingSphere();
    worldGroup.add(tetraInst);

    // Bandra-Worli Sea Link Suspension Pylon & Cable-Stayed Span across Arabian Sea
    const seaLinkGroup = new THREE.Group();
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 });
    const cableMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.8 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(116, 1.2, 7.5), concreteMat);
    deck.position.set(-56, 5.2, cfg.waterZ + 22);
    seaLinkGroup.add(deck);
    [-92, -20].forEach((px) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.2, 7.2), concreteMat);
      pier.position.set(px, 2.2, cfg.waterZ + 22);
      seaLinkGroup.add(pier);
    });
    [-56].forEach((tx) => {
      [-3.1, 3.1].forEach((tzOff) => {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.25, 32, 10), concreteMat);
        leg.position.set(tx, 16, cfg.waterZ + 22 + tzOff);
        seaLinkGroup.add(leg);
      });
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 7.6), concreteMat);
      crossBeam.position.set(tx, 29, cfg.waterZ + 22);
      seaLinkGroup.add(crossBeam);

      for (let ci = 1; ci <= 5; ci++) {
        [-1, 1].forEach((side) => {
          const anchorX = tx + side * ci * 8.5;
          const topY = 27.5 - ci * 1.1;
          const dx = anchorX - tx;
          const dy = topY - 5.6;
          const len = Math.hypot(dx, dy);
          const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 4), cableMat);
          cable.position.set((tx + anchorX) * 0.5, (topY + 5.6) * 0.5, cfg.waterZ + 22 + side * 0.1);
          cable.rotation.z = Math.atan2(dx, dy);
          seaLinkGroup.add(cable);
        });
      }
    });
    worldGroup.add(seaLinkGroup);
  } else if (city === 'delhi' || city === 'ahmedabad') {
    const ghatStepMat = new THREE.MeshStandardMaterial({
      color: city === 'delhi' ? 0x92402b : 0xb89f82,
      normalMap: textures.paverNormal,
      roughness: 0.8,
    });
    const lowerTerrace = new THREE.Mesh(new THREE.BoxGeometry(promSpan, 0.45, 5.5), ghatStepMat);
    lowerTerrace.position.set(landCx, -0.18, cfg.waterZ + 4.7);
    lowerTerrace.receiveShadow = true;
    worldGroup.add(lowerTerrace);

    const ghatPillarGeo = new THREE.BoxGeometry(0.9, 1.5, 0.9);
    const ghatXs: number[] = [];
    for (let gx = cfg.bounds.minX - 10; gx <= cfg.bounds.maxX + 10; gx += 9) {
      if (!inSlipway(gx)) ghatXs.push(gx);
    }
    const ghatInst = new THREE.InstancedMesh(ghatPillarGeo, ghatStepMat, ghatXs.length);
    ghatXs.forEach((gx, i) => {
      dummy.position.set(gx, 0.75, cfg.waterZ + 2.0);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      ghatInst.setMatrixAt(i, dummy.matrix);
    });
    ghatInst.instanceMatrix.needsUpdate = true;
    ghatInst.computeBoundingSphere();
    worldGroup.add(ghatInst);

    if (city === 'delhi') {
      // Elevated Delhi Metro Concrete Viaduct + Animated Metro Train along North Corridor
      const viaductZ = roadCoordsZ[0] - 21;
      const metroConcrete = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
      const deckLen = cfg.bounds.maxX - cfg.bounds.minX + 60;
      const deckCx = (cfg.bounds.minX + cfg.bounds.maxX) * 0.5;
      const girder = new THREE.Mesh(new THREE.BoxGeometry(deckLen, 1.3, 4.4), metroConcrete);
      girder.position.set(deckCx, 9.4, viaductZ);
      girder.castShadow = true;
      worldGroup.add(girder);
      for (let px = cfg.bounds.minX - 10; px <= cfg.bounds.maxX + 10; px += 28) {
        const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 9.2, 8), metroConcrete);
        pier.position.set(px, 4.6, viaductZ);
        pier.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.1, 4.6), metroConcrete);
        cap.position.set(px, 8.7, viaductZ);
        worldGroup.add(pier, cap);
      }

      const metroTrain = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.25 });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.4 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15 });
      [-11, 0, 11].forEach((cx) => {
        const car = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2.3, 2.5), bodyMat);
        car.position.set(cx, 1.25, 0);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.85, 0.35, 2.56), stripeMat);
        stripe.position.set(cx, 0.72, 0);
        const win = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.75, 2.54), glassMat);
        win.position.set(cx, 1.55, 0);
        metroTrain.add(car, stripe, win);
      });
      metroTrain.position.set(0, 10.1, viaductZ);
      worldGroup.add(metroTrain);
      worldGroup.userData.metroTrain = metroTrain;
    } else {
      // Ahmedabad: Atal Sabarmati Geometric Footbridge + Adalaj Stepwell + Floating Uttarayan Kites
      const atalBridge = new THREE.Group();
      const redSteel = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.38, metalness: 0.45 });
      const whiteSteel = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.42 });
      const atalDeck = new THREE.Mesh(new THREE.BoxGeometry(62, 0.75, 5.2), whiteSteel);
      atalDeck.position.set(44, 3.2, cfg.waterZ + 11);
      atalBridge.add(atalDeck);
      for (let ai = -3; ai <= 3; ai++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.26, 6, 4), ai % 2 === 0 ? redSteel : whiteSteel);
        rib.rotation.y = Math.PI / 2;
        rib.rotation.x = Math.PI / 4;
        rib.position.set(44 + ai * 8.5, 4.4, cfg.waterZ + 11);
        atalBridge.add(rib);
      }
      worldGroup.add(atalBridge);

      // Stepped Ochre Stepwell Courtyard Monument on West Plaza
      const stepGroup = new THREE.Group();
      const ochreMat = new THREE.MeshStandardMaterial({ color: 0xc28f52, roughness: 0.76 });
      const poolMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.15, metalness: 0.45 });
      for (let tier = 0; tier < 3; tier++) {
        const s = 11 - tier * 2.2;
        const rim = new THREE.Mesh(new THREE.BoxGeometry(s, 0.35, s), ochreMat);
        rim.position.set(-22, 0.35 - tier * 0.14, -14);
        stepGroup.add(rim);
      }
      const stepWater = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), poolMat);
      stepWater.rotation.x = -Math.PI / 2;
      stepWater.position.set(-22, 0.28, -14);
      stepGroup.add(stepWater);
      worldGroup.add(stepGroup);

      // Floating High-Sky Uttarayan Kites
      const kiteColors = [0xef4444, 0xf59e0b, 0x06b6d4, 0x10b981, 0xec4899, 0x8b5cf6];
      const skyKites: { mesh: THREE.Mesh; bx: number; by: number; bz: number; phase: number }[] = [];
      for (let ki = 0; ki < 14; ki++) {
        const kMesh = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 1.4, 0.06),
          new THREE.MeshBasicMaterial({ color: kiteColors[ki % kiteColors.length] }),
        );
        const bx = -95 + (ki * 29) % 195;
        const by = 18 + (ki % 5) * 4.5;
        const bz = -68 + ((ki * 37) % 136);
        kMesh.position.set(bx, by, bz);
        kMesh.rotation.set(0.3, (ki * 0.7) % Math.PI, Math.PI / 4);
        worldGroup.add(kMesh);
        skyKites.push({ mesh: kMesh, bx, by, bz, phase: ki * 0.9 });
      }
      worldGroup.userData.skyKites = skyKites;
    }
  }

  // 3. Distant Metropolis Skyline with Lit Office Windows (pushed beyond each city's perimeter)
  const skylineGeo = new THREE.BoxGeometry(1, 1, 1);
  const skylineMat = new THREE.MeshStandardMaterial({
    map: textures.skylineLit,
    emissiveMap: textures.skylineLit,
    emissive:
      city === 'delhi'
        ? 0xfca5a5
        : city === 'kochi'
          ? 0x6ee7b7
          : 0xffd28a,
    emissiveIntensity: 0.45,
    roughness: 0.72,
    metalness: 0.35,
  });
  const skylineSpecs: [number, number, number, number, number][] = [];
  const northSkyZ = cfg.bounds.minZ - 64;
  for (let x = cfg.bounds.minX - 80; x <= cfg.bounds.maxX + 60; x += 26) {
    const maxH = city === 'delhi' ? 30 : city === 'kochi' ? 24 : city === 'ahmedabad' ? 40 : 54;
    const baseH = city === 'kochi' ? 18 : city === 'delhi' ? 26 : 40;
    skylineSpecs.push([
      x,
      northSkyZ - (Math.abs(x) % 4) * 14,
      17 + (Math.abs(x) % 7),
      baseH + ((Math.abs(x * 7)) % maxH),
      18,
    ]);
  }
  for (let z = cfg.bounds.minZ - 40; z <= cfg.waterZ - 35; z += 30) {
    if (cfg.westWaterX === null) {
      skylineSpecs.push([cfg.bounds.minX - 68, z, 20, 34 + ((Math.abs(z * 5)) % 40), 20]);
    }
    skylineSpecs.push([cfg.bounds.maxX + 62, z, 20, 30 + ((Math.abs(z * 3)) % 36), 20]);
  }
  const skylineInst = new THREE.InstancedMesh(skylineGeo, skylineMat, skylineSpecs.length);
  skylineSpecs.forEach(([sx, sz, sw, sh, sd], idx) => {
    dummy.position.set(sx, sh / 2, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sw, sh, sd);
    dummy.updateMatrix();
    skylineInst.setMatrixAt(idx, dummy.matrix);
  });
  skylineInst.instanceMatrix.needsUpdate = true;
  skylineInst.computeBoundingSphere();
  worldGroup.add(skylineInst);

  // Perimeter Guardrails
  const railMat = new THREE.MeshStandardMaterial({
    color:
      city === 'delhi'
        ? 0x991b1b
        : city === 'ahmedabad'
          ? 0x0f766e
          : city === 'kochi'
            ? 0x059669
            : 0xb45309,
    roughness: 0.48,
    metalness: 0.5,
  });
  const railSpanZ = cfg.waterZ - cfg.bounds.minZ + 4;
  const railCenterZ = (cfg.bounds.minZ + cfg.waterZ) * 0.5;
  if (cfg.westWaterX === null) {
    const westRail = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, railSpanZ), railMat);
    westRail.position.set(cfg.bounds.minX - 3, 0.55, railCenterZ);
    worldGroup.add(westRail);
  }
  const eastRail = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.1, railSpanZ), railMat);
  eastRail.position.set(cfg.bounds.maxX + 6, 0.55, railCenterZ);
  const northLeft = cfg.westWaterX !== null ? cfg.westWaterX : cfg.bounds.minX - 3;
  const northWidth = cfg.bounds.maxX + 6 - northLeft;
  const northRail = new THREE.Mesh(new THREE.BoxGeometry(northWidth, 1.1, 1.2), railMat);
  northRail.position.set((northLeft + cfg.bounds.maxX + 6) * 0.5, 0.55, cfg.bounds.minZ - 4);
  worldGroup.add(eastRail, northRail);

  // 4. Road Markings & Zebra Crosswalks (InstancedMesh synced to city roadCoordsX / roadCoordsZ)
  const dashGeo = new THREE.BoxGeometry(0.32, 0.03, 3.2);
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.7,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const dashPositions: { x: number; z: number; rotY: number }[] = [];
  const roadMinZ = roadCoordsZ[0] - 32;
  const roadMaxZ = cfg.promenadeZ - 9;
  const roadMinX = cfg.westWaterX !== null ? cfg.westWaterX + 12 : roadCoordsX[0] - 32;
  const roadMaxX = roadCoordsX[roadCoordsX.length - 1] + 32;

  roadCoordsX.forEach((rx) => {
    for (let z = roadMinZ; z <= roadMaxZ; z += 8) {
      if (Math.abs(z) < 10 || roadCoordsZ.some((rz) => Math.abs(z - rz) < 9)) continue;
      dashPositions.push({ x: rx, z, rotY: 0 });
    }
  });
  roadCoordsZ.forEach((rz, rzi) => {
    const rowMaxX = rzi === 1 || rzi === 2 ? cfg.airportGateX - 10 : roadMaxX;
    for (let x = roadMinX; x <= rowMaxX; x += 8) {
      if (Math.abs(x) < 10 || roadCoordsX.some((rx) => Math.abs(x - rx) < 9)) continue;
      dashPositions.push({ x, z: rz, rotY: Math.PI / 2 });
    }
  });
  const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, dashPositions.length);
  dashPositions.forEach((d, idx) => {
    dummy.position.set(d.x, 0.02, d.z);
    dummy.rotation.set(0, d.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dashInst.setMatrixAt(idx, dummy.matrix);
  });
  dashInst.instanceMatrix.needsUpdate = true;
  dashInst.computeBoundingSphere();
  worldGroup.add(dashInst);

  // White Zebra Crosswalks at central 4 intersections
  const zebraGeo = new THREE.BoxGeometry(0.55, 0.025, 2.2);
  const zebraMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.76,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const zebraTransforms: { x: number; z: number; rotY: number }[] = [];
  [roadCoordsX[1], roadCoordsX[2]].forEach((rx) => {
    [roadCoordsZ[1], roadCoordsZ[2]].forEach((rz) => {
      for (let s = -4.5; s <= 4.5; s += 1.5) {
        zebraTransforms.push({ x: rx + s, z: rz + 8.5, rotY: 0 });
        zebraTransforms.push({ x: rx + s, z: rz - 8.5, rotY: 0 });
      }
    });
  });
  const zebraInst = new THREE.InstancedMesh(zebraGeo, zebraMat, zebraTransforms.length);
  zebraTransforms.forEach((z, i) => {
    dummy.position.set(z.x, 0.02, z.z);
    dummy.rotation.set(0, z.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    zebraInst.setMatrixAt(i, dummy.matrix);
  });
  zebraInst.instanceMatrix.needsUpdate = true;
  zebraInst.computeBoundingSphere();
  worldGroup.add(zebraInst);

  // 5. Distinct City Blocks & Architecture per City
  const blocks = computeCityBlocks(city);
  const facadeList =
    city === 'delhi'
      ? [textures.facadeDelhiSandstone, textures.facadeDelhiCream, textures.facadeSand, textures.facadeTerracotta]
      : city === 'ahmedabad'
        ? [textures.facadeAmdOchre, textures.facadeTerracotta, textures.facadeWarm, textures.facadeSand]
        : city === 'kochi'
          ? [textures.facadeKochiLime, textures.facadeKochiLaterite, textures.facadeMint, textures.facadeWarm]
          : [textures.facadeWarm, textures.facadeMint, textures.facadeSand, textures.facadeTerracotta];
  const signList =
    city === 'delhi'
      ? textures.delhiShopSigns
      : city === 'ahmedabad'
        ? textures.ahmedabadShopSigns
        : city === 'kochi'
          ? textures.kochiShopSigns
          : textures.shopSigns;
  const roofTankMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.52 });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    color:
      city === 'delhi'
        ? 0x9b543f
        : city === 'ahmedabad'
          ? 0xa37e55
          : city === 'kochi'
            ? 0x7c2d12
            : 0x9e8c77,
    roughness: 0.78,
  });
  const keralaTileMat = new THREE.MeshStandardMaterial({
    color: 0x9a3412,
    roughness: 0.72,
    metalness: 0.05,
  });
  const jharokhaWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3317,
    roughness: 0.78,
  });
  const awningColors =
    city === 'delhi'
      ? [0xb91c1c, 0xc2410c, 0xd97706, 0x1d4ed8]
      : city === 'ahmedabad'
        ? [0xd97706, 0xb91c1c, 0x0f766e, 0xbe123c]
        : city === 'kochi'
          ? [0x059669, 0x0284c7, 0xb45309, 0xd97706]
          : [0xc2410c, 0xd97706, 0x0284c7, 0x15803d];
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: textures.paver,
    normalMap: textures.paverNormal,
    color:
      city === 'delhi'
        ? 0xe9cfc0
        : city === 'ahmedabad'
          ? 0xf0e3d1
          : city === 'kochi'
            ? 0xe7decb
            : 0xf4ecdf,
    roughness: 0.76,
  });

  const treeSpots: { x: number; z: number }[] = [];
  const lampSpots: { x: number; z: number; rotY: number }[] = [];
  const acSpots: { x: number; y: number; z: number }[] = [];
  const balconySpots: { x: number; y: number; z: number; w: number }[] = [];
  const bollardSpots: { x: number; z: number }[] = [];
  const utilityBoxSpots: { x: number; z: number; rotY: number }[] = [];

  blocks.forEach(({ bx, bz, padW, padD, bi, bzi }) => {
    const pad = new THREE.Mesh(new THREE.BoxGeometry(padW, 0.2, padD), sidewalkMat);
    pad.position.set(bx, 0.1, bz);
    pad.receiveShadow = true;
    worldGroup.add(pad);

    bollardSpots.push({ x: bx - padW * 0.47, z: bz + padD * 0.47 });
    bollardSpots.push({ x: bx + padW * 0.47, z: bz + padD * 0.47 });
    utilityBoxSpots.push({ x: bx - padW * 0.41, z: bz + padD * 0.22, rotY: 0 });

    treeSpots.push({ x: bx - padW * 0.42, z: bz - padD * 0.42 });
    treeSpots.push({ x: bx + padW * 0.42, z: bz + padD * 0.42 });
    lampSpots.push({ x: bx + padW * 0.44, z: bz - padD * 0.44, rotY: -Math.PI * 0.25 });

    let subLayouts: [number, number, number, number][];
    if (city === 'delhi' && padD <= 30) {
      subLayouts =
        padW > 54
          ? [
              [-padW * 0.24, 0, 22, 15],
              [padW * 0.24, 0, 22, 15],
            ]
          : [[0, 0, Math.min(26, padW * 0.62), 15]];
    } else if (city === 'delhi' && padW > 56 && padD > 40) {
      // Wide low-slung Lutyens imperial blocks with 3 colonnade buildings
      subLayouts = [
        [-15.5, -9, 20, 25],
        [15.5, -9, 20, 25],
        [0, 16, 42, 18],
      ];
    } else if (padW > 42 && padD > 32) {
      subLayouts = [
        [-padW * 0.22, 0, Math.min(18, padW * 0.34), Math.min(26, padD * 0.64)],
        [padW * 0.22, -1, Math.min(18, padW * 0.35), Math.min(22, padD * 0.56)],
      ];
    } else {
      subLayouts = [[0, 0, Math.min(24, padW * 0.64), Math.min(24, padD * 0.64)]];
    }

    subLayouts.forEach(([ox, oz, bw, bd], si) => {
      const baseH =
        city === 'delhi'
          ? 9
          : city === 'ahmedabad'
            ? 11
            : city === 'kochi'
              ? 7
              : 15;
      const spanH =
        city === 'delhi'
          ? 10
          : city === 'ahmedabad'
            ? 15
            : city === 'kochi'
              ? 9
              : 24;
      const bh = baseH + Math.floor(rand() * spanH);
      const facadeTex = facadeList[(bi + bzi + si) % facadeList.length];
      const bldgMat = new THREE.MeshStandardMaterial({
        map: facadeTex,
        normalMap: textures.facadeNormal,
        normalScale: new THREE.Vector2(1.2, 1.2),
        roughness: 0.78,
        metalness: 0.08,
      });
      const wx = bx + ox;
      const wz = bz + oz;

      // Ground-floor stone plinth
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.45, 3.4, bd + 0.45),
        trimStoneMat,
      );
      plinth.position.set(wx, 0.2 + 1.7, wz);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      worldGroup.add(plinth);

      // Main shaft
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), bldgMat);
      bldg.position.set(wx, 0.2 + bh / 2, wz);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      worldGroup.add(bldg);

      // Parapet / cornice
      const parapet = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.75, 0.72, bd + 0.75),
        trimStoneMat,
      );
      parapet.position.set(wx, 0.2 + bh + 0.34, wz);
      worldGroup.add(parapet);

      let roofBaseY = 0.2 + bh + 0.7;

      // City-specific architectural features
      if (city === 'delhi') {
        // White Connaught Place colonnade pillars
        if ((bi + si) % 2 === 0) {
          const colMat = new THREE.MeshStandardMaterial({ color: 0xe7dfd3, roughness: 0.65 });
          for (let px = -bw * 0.38; px <= bw * 0.38; px += bw * 0.25) {
            const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.6, 8), colMat);
            pillar.position.set(wx + px, 2.0, wz + bd / 2 + 0.85);
            pillar.castShadow = true;
            worldGroup.add(pillar);
          }
        }
        // Rooftop imperial sandstone chhatri cupola pavilion
        if ((bi + bzi + si) % 2 === 0) {
          const chhatri = new THREE.Mesh(
            new THREE.SphereGeometry(Math.min(bw, bd) * 0.2, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
            trimStoneMat,
          );
          chhatri.position.set(wx, roofBaseY + 1.4, wz);
          const chBase = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 3.2), bldgMat);
          chBase.position.set(wx, roofBaseY + 0.7, wz);
          worldGroup.add(chBase, chhatri);
        }
      } else if (city === 'ahmedabad') {
        // Timber Jharokha projecting bay window on upper facade + Patang festival rooftop kite
        const jharokha = new THREE.Mesh(
          new THREE.BoxGeometry(bw * 0.42, 2.2, 1.15),
          jharokhaWoodMat,
        );
        jharokha.position.set(wx, 6.2, wz + bd / 2 + 0.55);
        jharokha.castShadow = true;
        worldGroup.add(jharokha);

        if ((bi + bzi + si) % 2 === 0) {
          const kiteColor = awningColors[(bi + si) % awningColors.length];
          const kite = new THREE.Mesh(
            new THREE.BoxGeometry(1.15, 1.15, 0.08),
            new THREE.MeshStandardMaterial({ color: kiteColor, roughness: 0.45 }),
          );
          kite.position.set(wx + bw * 0.2, roofBaseY + 2.6, wz);
          kite.rotation.set(0.25, 0.4, Math.PI / 4);
          worldGroup.add(kite);
        }
      } else if (city === 'kochi') {
        // Kerala Mangalore-tiled pitched pyramid hip roof
        const roofRad = Math.hypot(bw * 0.54, bd * 0.54);
        const roofH = 2.8 + (si % 2) * 0.9;
        const tiledRoof = new THREE.Mesh(
          new THREE.ConeGeometry(roofRad, roofH, 4),
          keralaTileMat,
        );
        tiledRoof.rotation.y = Math.PI / 4;
        tiledRoof.scale.set(bw / Math.max(bw, bd), 1, bd / Math.max(bw, bd));
        tiledRoof.position.set(wx, roofBaseY + roofH * 0.48, wz);
        tiledRoof.castShadow = true;
        worldGroup.add(tiledRoof);
      } else {
        // Mumbai stepped Art Deco penthouse towers & spires
        if (bh > 19) {
          const upperH = 6 + Math.floor(rand() * 7);
          const upper = new THREE.Mesh(
            new THREE.BoxGeometry(bw * 0.66, upperH, bd * 0.66),
            bldgMat,
          );
          upper.position.set(wx, roofBaseY + upperH / 2, wz);
          upper.castShadow = true;
          upper.receiveShadow = true;
          worldGroup.add(upper);

          const upperCap = new THREE.Mesh(
            new THREE.BoxGeometry(bw * 0.7, 0.55, bd * 0.7),
            trimStoneMat,
          );
          upperCap.position.set(wx, roofBaseY + upperH + 0.25, wz);
          worldGroup.add(upperCap);

          const mast = new THREE.Mesh(
            new THREE.CylinderGeometry(0.06, 0.14, 5.5, 6),
            trimStoneMat,
          );
          mast.position.set(wx, roofBaseY + upperH + 3.0, wz);
          worldGroup.add(mast);
          roofBaseY += upperH + 0.52;
        }
      }

      if (city !== 'kochi') {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 10), roofTankMat);
        tank.position.set(wx - bw * 0.2, roofBaseY + 0.9, wz + bd * 0.18);
        worldGroup.add(tank);
      }

      acSpots.push({ x: wx - bw * 0.22, y: 7.4, z: wz + bd / 2 + 0.35 });
      balconySpots.push({ x: wx, y: 8.6, z: wz + bd / 2 + 0.55, w: bw * 0.54 });
      if (bh > 16) {
        acSpots.push({ x: wx + bw * 0.22, y: 12.6, z: wz + bd / 2 + 0.35 });
        balconySpots.push({ x: wx, y: 14.2, z: wz + bd / 2 + 0.55, w: bw * 0.54 });
      }

      const awningMat = new THREE.MeshStandardMaterial({
        color: awningColors[(bi + bzi + si) % awningColors.length],
        roughness: 0.68,
      });
      const awning = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.78, 0.24, 2.2), awningMat);
      awning.position.set(wx, 3.65, wz + bd / 2 + 1.0);
      awning.rotation.x = 0.2;
      worldGroup.add(awning);

      const signTex = signList[(bi + bzi + si) % signList.length];
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(bw * 0.68, 1.45, 0.22),
        new THREE.MeshStandardMaterial({
          map: signTex,
          emissiveMap: signTex,
          emissive: 0xffffff,
          emissiveIntensity: 0.68,
          roughness: 0.35,
        }),
      );
      sign.position.set(wx, 4.75, wz + bd / 2 + 0.18);
      worldGroup.add(sign);

      colliders.push({
        minX: wx - bw / 2 - 0.35,
        maxX: wx + bw / 2 + 0.35,
        minZ: wz - bd / 2 - 0.35,
        maxZ: wz + bd / 2 + 0.35,
        maxY: bh + 4,
      });
    });
  });

  // Instanced AC Condenser Units, Balcony Railings, Bollards & Utility Boxes
  const acGeo = new THREE.BoxGeometry(1.1, 0.72, 0.58);
  const acMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.55, metalness: 0.35 });
  const acInst = new THREE.InstancedMesh(acGeo, acMat, acSpots.length);
  acSpots.forEach((ac, i) => {
    dummy.position.set(ac.x, ac.y, ac.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    acInst.setMatrixAt(i, dummy.matrix);
  });
  acInst.instanceMatrix.needsUpdate = true;
  acInst.computeBoundingSphere();
  worldGroup.add(acInst);

  const balGeo = new THREE.BoxGeometry(1, 0.85, 1.15);
  const balMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65, metalness: 0.55 });
  const balInst = new THREE.InstancedMesh(balGeo, balMat, balconySpots.length);
  balconySpots.forEach((b, i) => {
    dummy.position.set(b.x, b.y, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(b.w, 1, 1);
    dummy.updateMatrix();
    balInst.setMatrixAt(i, dummy.matrix);
  });
  balInst.instanceMatrix.needsUpdate = true;
  balInst.computeBoundingSphere();
  worldGroup.add(balInst);

  const bolGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.85, 8);
  bolGeo.translate(0, 0.425, 0);
  const bolMat = new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.4, metalness: 0.65 });
  const bolInst = new THREE.InstancedMesh(bolGeo, bolMat, bollardSpots.length);
  bollardSpots.forEach((b, i) => {
    dummy.position.set(b.x, 0.2, b.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bolInst.setMatrixAt(i, dummy.matrix);
  });
  bolInst.instanceMatrix.needsUpdate = true;
  bolInst.computeBoundingSphere();
  worldGroup.add(bolInst);

  const uBoxGeo = new THREE.BoxGeometry(1.1, 1.45, 0.85);
  uBoxGeo.translate(0, 0.725, 0);
  const uBoxMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.68, metalness: 0.45 });
  const uBoxInst = new THREE.InstancedMesh(uBoxGeo, uBoxMat, utilityBoxSpots.length);
  utilityBoxSpots.forEach((u, i) => {
    dummy.position.set(u.x, 0.2, u.z);
    dummy.rotation.set(0, u.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    uBoxInst.setMatrixAt(i, dummy.matrix);
  });
  uBoxInst.instanceMatrix.needsUpdate = true;
  uBoxInst.computeBoundingSphere();
  worldGroup.add(uBoxInst);

  // 6. Central Heritage Monument at (0, 0)
  const chowkGroup = new THREE.Group();
  let kochiBeaconArm: THREE.Object3D | null = null;

  const plazaBase = new THREE.Mesh(
    new THREE.CylinderGeometry(7.6, 8.1, 0.38, 28),
    new THREE.MeshStandardMaterial({
      color:
        city === 'delhi'
          ? 0xb4533c
          : city === 'ahmedabad'
            ? 0x9c7b56
            : city === 'kochi'
              ? 0x9a3412
              : 0x78716c,
      normalMap: textures.paverNormal,
      roughness: 0.76,
    }),
  );
  plazaBase.position.y = 0.19;
  plazaBase.receiveShadow = true;
  chowkGroup.add(plazaBase);

  if (city === 'delhi') {
    const buffSandstone = new THREE.MeshStandardMaterial({
      color: 0xc2925e,
      normalMap: textures.paverNormal,
      roughness: 0.72,
    });
    const redSandstone = new THREE.MeshStandardMaterial({
      color: 0x993d2b,
      normalMap: textures.paverNormal,
      roughness: 0.76,
    });

    const gateShape = new THREE.Shape();
    gateShape.moveTo(-4.4, 0);
    gateShape.lineTo(-4.4, 12.2);
    gateShape.lineTo(4.4, 12.2);
    gateShape.lineTo(4.4, 0);
    gateShape.lineTo(1.9, 0);
    gateShape.lineTo(1.9, 6.8);
    gateShape.absarc(0, 6.8, 1.9, 0, Math.PI, false);
    gateShape.lineTo(-1.9, 0);
    gateShape.closePath();

    const gateGeo = new THREE.ExtrudeGeometry(gateShape, {
      depth: 2.8,
      bevelEnabled: true,
      bevelSize: 0.12,
      bevelThickness: 0.12,
      bevelSegments: 2,
      curveSegments: 16,
    });
    gateGeo.translate(0, 0.38, -1.4);
    const gateMesh = new THREE.Mesh(gateGeo, buffSandstone);
    gateMesh.castShadow = true;
    gateMesh.receiveShadow = true;
    chowkGroup.add(gateMesh);

    const cornice = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.95, 3.6), redSandstone);
    cornice.position.set(0, 12.6, 0);
    cornice.castShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(7.2, 1.15, 2.8), buffSandstone);
    crown.position.set(0, 13.6, 0);
    const domeCupola = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.6, 0.75, 16),
      redSandstone,
    );
    domeCupola.position.set(0, 14.5, 0);
    chowkGroup.add(cornice, crown, domeCupola);

    const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.95, 1.35), redSandstone);
    pedestal.position.set(0, 0.85, 0);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.95, 8),
      new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf97316,
        emissiveIntensity: 3.4,
        roughness: 0.2,
      }),
    );
    flame.position.set(0, 1.75, 0);
    chowkGroup.add(pedestal, flame);
  } else if (city === 'ahmedabad') {
    const ochreStone = new THREE.MeshStandardMaterial({
      color: 0xb98544,
      normalMap: textures.paverNormal,
      roughness: 0.72,
    });
    const goldJaaliMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.65,
    });

    const pierXs = [-4.6, -1.65, 1.65, 4.6];
    pierXs.forEach((px) => {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.15, 7.2, 2.5), ochreStone);
      pier.position.set(px, 3.9, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      chowkGroup.add(pier);
    });

    const archSpans: [number, number][] = [
      [-3.12, 1.0],
      [0, 1.2],
      [3.12, 1.0],
    ];
    archSpans.forEach(([cx, rad]) => {
      const lintelShape = new THREE.Shape();
      lintelShape.moveTo(-rad - 0.55, 0);
      lintelShape.lineTo(-rad - 0.55, 2.8);
      lintelShape.lineTo(rad + 0.55, 2.8);
      lintelShape.lineTo(rad + 0.55, 0);
      lintelShape.lineTo(rad, 0);
      lintelShape.absarc(0, 0, rad, 0, Math.PI, false);
      lintelShape.closePath();

      const lintelGeo = new THREE.ExtrudeGeometry(lintelShape, {
        depth: 2.3,
        bevelEnabled: true,
        bevelSize: 0.08,
        bevelThickness: 0.08,
        bevelSegments: 2,
        curveSegments: 14,
      });
      lintelGeo.translate(cx, 5.2, -1.15);
      const lintel = new THREE.Mesh(lintelGeo, ochreStone);
      lintel.castShadow = true;
      chowkGroup.add(lintel);
    });

    const roofEntablature = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.15, 2.9), ochreStone);
    roofEntablature.position.set(0, 8.6, 0);
    roofEntablature.castShadow = true;
    chowkGroup.add(roofEntablature);

    [-3.1, 0, 3.1].forEach((dx, idx) => {
      const cup = new THREE.Mesh(
        new THREE.SphereGeometry(idx === 1 ? 1.35 : 0.95, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        goldJaaliMat,
      );
      cup.position.set(dx, 9.2, 0);
      chowkGroup.add(cup);
    });

    const jaaliRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.12, 8, 20, Math.PI),
      goldJaaliMat,
    );
    jaaliRing.position.set(0, 6.2, 1.25);
    chowkGroup.add(jaaliRing);
  } else if (city === 'kochi') {
    // Fort Kochi Heritage Coastal Lighthouse + Malabar Boat Pavilion
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.52 });
    const redBandMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.48 });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.28,
      metalness: 0.78,
    });

    const octBase = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.9, 2.4, 8), keralaTileMat);
    octBase.position.y = 1.5;
    octBase.castShadow = true;
    chowkGroup.add(octBase);

    for (let seg = 0; seg < 4; seg++) {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(
          2.2 - seg * 0.25,
          2.45 - seg * 0.25,
          2.6,
          16,
        ),
        seg % 2 === 0 ? whiteMat : redBandMat,
      );
      band.position.y = 3.9 + seg * 2.6;
      band.castShadow = true;
      chowkGroup.add(band);
    }

    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 1.6, 0.55, 16), brassMat);
    gallery.position.y = 13.3;
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 1.8, 12),
      new THREE.MeshStandardMaterial({
        color: 0xfef08a,
        emissive: 0xfbbf24,
        emissiveIntensity: 3.2,
      }),
    );
    lantern.position.y = 14.4;
    const capDome = new THREE.Mesh(
      new THREE.ConeGeometry(1.45, 1.35, 12),
      redBandMat,
    );
    capDome.position.y = 15.9;
    chowkGroup.add(gallery, lantern, capDome);

    const beamPivot = new THREE.Group();
    beamPivot.position.set(0, 14.4, 0);
    const beamCone = new THREE.Mesh(
      new THREE.ConeGeometry(2.6, 12, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    );
    beamCone.rotation.z = Math.PI / 2;
    beamCone.position.x = 6;
    beamPivot.add(beamCone);
    chowkGroup.add(beamPivot);
    kochiBeaconArm = beamPivot;
  } else {
    const sandstoneMat = new THREE.MeshStandardMaterial({
      color: 0xa16207,
      normalMap: textures.paverNormal,
      roughness: 0.72,
    });
    const archShape = new THREE.Shape();
    archShape.moveTo(-3.9, 0);
    archShape.lineTo(-3.9, 9.6);
    archShape.lineTo(3.9, 9.6);
    archShape.lineTo(3.9, 0);
    archShape.lineTo(1.8, 0);
    archShape.lineTo(1.8, 5.4);
    archShape.absarc(0, 5.4, 1.8, 0, Math.PI, false);
    archShape.lineTo(-1.8, 0);
    archShape.closePath();

    const archGeo = new THREE.ExtrudeGeometry(archShape, {
      depth: 2.3,
      bevelEnabled: true,
      bevelSize: 0.1,
      bevelThickness: 0.1,
      bevelSegments: 2,
      curveSegments: 16,
    });
    archGeo.translate(0, 0.35, -1.15);
    const archMesh = new THREE.Mesh(archGeo, sandstoneMat);
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    chowkGroup.add(archMesh);

    [-3.85, 3.85].forEach((tx) => {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 10.6, 12), sandstoneMat);
      turret.position.set(tx, 5.5, 0);
      turret.castShadow = true;
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.68, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.6 }),
      );
      cap.position.set(tx, 10.8, 0);
      chowkGroup.add(turret, cap);
    });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(1.9, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.68 }),
    );
    dome.position.set(0, 10.0, 0);
    chowkGroup.add(dome);
  }

  worldGroup.add(chowkGroup);
  colliders.push({ minX: -6.8, maxX: 6.8, minZ: -6.8, maxZ: 6.8, maxY: 16 });

  // 7. Traffic Signals at Major Intersections
  const sigPoleGeo = new THREE.CylinderGeometry(0.1, 0.14, 4.8, 8);
  sigPoleGeo.translate(0, 2.4, 0);
  const sigPoleMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.72, roughness: 0.38 });
  const sigHeadGeo = new THREE.BoxGeometry(0.42, 1.15, 0.42);
  sigHeadGeo.translate(0, 5.1, 0);
  const sigLampGeo = new THREE.SphereGeometry(0.14, 8, 8);
  sigLampGeo.translate(0, 5.25, 0.22);
  const sigLampMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.5,
  });

  const sigCoords: [number, number][] = [
    [roadCoordsX[1] + 8, roadCoordsZ[1] + 8],
    [roadCoordsX[2] - 8, roadCoordsZ[2] - 8],
    [roadCoordsX[1] + 8, roadCoordsZ[2] + 8],
    [roadCoordsX[2] + 8, roadCoordsZ[1] + 8],
  ];
  const sigPoleInst = new THREE.InstancedMesh(sigPoleGeo, sigPoleMat, sigCoords.length);
  const sigHeadInst = new THREE.InstancedMesh(sigHeadGeo, sigPoleMat, sigCoords.length);
  const sigLampInst = new THREE.InstancedMesh(sigLampGeo, sigLampMat, sigCoords.length);
  sigCoords.forEach(([sx, sz], i) => {
    dummy.position.set(sx, 0.2, sz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    sigPoleInst.setMatrixAt(i, dummy.matrix);
    sigHeadInst.setMatrixAt(i, dummy.matrix);
    sigLampInst.setMatrixAt(i, dummy.matrix);
  });
  sigPoleInst.instanceMatrix.needsUpdate = true;
  sigHeadInst.instanceMatrix.needsUpdate = true;
  sigLampInst.instanceMatrix.needsUpdate = true;
  worldGroup.add(sigPoleInst, sigHeadInst, sigLampInst);

  // 8. City-Specific Trees (Mumbai/Kochi Palms vs Delhi/Ahmedabad Broadleaf) & Streetlamps
  const promTreeStart = cfg.westWaterX !== null ? cfg.westWaterX + 16 : roadCoordsX[0] - 20;
  const promTreeEnd = roadCoordsX[roadCoordsX.length - 1] + 24;
  for (let x = promTreeStart; x <= promTreeEnd; x += city === 'kochi' ? 18 : 25) {
    treeSpots.push({ x, z: cfg.promenadeZ + 4 });
    lampSpots.push({ x: x + 10, z: cfg.promenadeZ + 5, rotY: Math.PI / 2 });
  }
  if (cfg.westWaterX !== null) {
    for (let z = cfg.bounds.minZ + 10; z <= cfg.promenadeZ - 12; z += 22) {
      treeSpots.push({ x: cfg.westWaterX + 9, z });
      lampSpots.push({ x: cfg.westWaterX + 11, z: z + 9, rotY: 0 });
    }
  }

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 6.2, 8);
  trunkGeo.translate(0, 3.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c2c10, roughness: 0.92 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);

  const frondGeo = isCoastal ? createPalmCrownGeometry() : createBroadleafCrownGeometry();
  const frondMat = new THREE.MeshStandardMaterial({ color: 0x589643, roughness: 0.72 });
  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, treeSpots.length);

  const tintColor = new THREE.Color();
  treeSpots.forEach((t, i) => {
    const scale = 0.85 + rand() * 0.3;
    dummy.position.set(t.x, 0.16, t.z);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(scale, scale, scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    frondInst.setMatrixAt(i, dummy.matrix);
    tintColor.setHSL(0.28 + (rand() - 0.5) * 0.05, 0.48, 0.36 + rand() * 0.12);
    frondInst.setColorAt(i, tintColor);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  frondInst.instanceMatrix.needsUpdate = true;
  if (frondInst.instanceColor) frondInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  frondInst.computeBoundingSphere();
  worldGroup.add(trunkInst, frondInst);

  const poleGeo = createCurvedLampPoleGeometry();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, metalness: 0.82, roughness: 0.3 });
  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampSpots.length);

  const bulbGeo = new THREE.SphereGeometry(0.24, 10, 8);
  bulbGeo.scale(1.3, 0.6, 1.0);
  bulbGeo.translate(1.12, 5.4, 0);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 3.1,
  });
  const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampSpots.length);

  const coneGeo = new THREE.ConeGeometry(3.4, 5.2, 12, 1, true);
  coneGeo.translate(1.12, 2.78, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const coneInst = new THREE.InstancedMesh(coneGeo, coneMat, lampSpots.length);

  const poolGeo = new THREE.PlaneGeometry(12.5, 12.5);
  poolGeo.rotateX(-Math.PI / 2);
  poolGeo.translate(1.12, 0, 0);
  const poolMat = new THREE.MeshBasicMaterial({
    map: textures.lampGlow,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const poolInst = new THREE.InstancedMesh(poolGeo, poolMat, lampSpots.length);

  lampSpots.forEach((l, i) => {
    dummy.position.set(l.x, 0.16, l.z);
    dummy.rotation.set(0, l.rotY, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);
    bulbInst.setMatrixAt(i, dummy.matrix);
    coneInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(l.x, 0.22, l.z);
    dummy.updateMatrix();
    poolInst.setMatrixAt(i, dummy.matrix);
  });
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  coneInst.instanceMatrix.needsUpdate = true;
  poolInst.instanceMatrix.needsUpdate = true;
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  coneInst.computeBoundingSphere();
  poolInst.computeBoundingSphere();
  worldGroup.add(poleInst, bulbInst, coneInst, poolInst);

  // 9. Roadside Chai Tapri Stalls, Street Thela Pushcarts & Festive Overhead Garlands
  const tapriSpots: [number, number, number][] = [
    [-21, 14, Math.PI / 2],
    [roadCoordsX[2] + 10, roadCoordsZ[1] - 14, -Math.PI / 2],
    [roadCoordsX[1] - 14, cfg.promenadeZ - 4, 0],
  ];
  tapriSpots.forEach(([tx, tz, rot]) => {
    const tapri = createChaiTapri(textures);
    tapri.position.set(tx, 0.2, tz);
    tapri.rotation.y = rot;
    worldGroup.add(tapri);
  });

  const thelaSpecs: [number, number, number, number][] = [
    [-20, -18, 0.4, 0x0284c7],
    [roadCoordsX[2] + 9, 14, -Math.PI / 2, 0xdc2626],
    [roadCoordsX[1] - 10, roadCoordsZ[2] + 14, Math.PI * 0.35, 0xf97316],
    [18, cfg.promenadeZ - 4, Math.PI, 0x16a34a],
    [roadCoordsX[0] + 18, cfg.promenadeZ - 4, Math.PI, 0xeab308],
  ];
  thelaSpecs.forEach(([tx, tz, rot, col]) => {
    const thela = createStreetThelaCart(col);
    thela.position.set(tx, 0.2, tz);
    thela.rotation.y = rot;
    worldGroup.add(thela);
  });

  const toranSpecs: [number, number, number, number][] = [
    [0, 6.8, -16, 16],
    [roadCoordsX[1], 6.8, -16, 16],
    [roadCoordsX[2], 6.8, 16, 16],
    [0, 6.6, cfg.promenadeZ + 1.5, 18],
  ];
  toranSpecs.forEach(([tx, ty, tz, span]) => {
    const toran = createBazaarToran(span);
    toran.position.set(tx, ty, tz);
    worldGroup.add(toran);
  });

  // Circling Coastal Seabirds / River Pigeons gliding over ghats and skyline
  const birdShape = new THREE.Shape();
  birdShape.moveTo(-0.55, 0.08);
  birdShape.quadraticCurveTo(-0.2, 0.24, 0, 0);
  birdShape.quadraticCurveTo(0.2, 0.24, 0.55, 0.08);
  birdShape.quadraticCurveTo(0.2, 0.14, 0, -0.08);
  birdShape.quadraticCurveTo(-0.2, 0.14, -0.55, 0.08);
  const birdGeo = new THREE.ShapeGeometry(birdShape);
  birdGeo.rotateX(-Math.PI / 2);
  const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
  const birdCount = 12;
  const birdInst = new THREE.InstancedMesh(birdGeo, birdMat, birdCount);
  birdInst.frustumCulled = false;
  worldGroup.add(birdInst);

  // 10. Stunt Jump Ramps on city avenues
  const rampSpecs: [number, number, number][] = [
    [roadCoordsX[1], roadCoordsZ[2] + 24, 0],
    [roadCoordsX[2], roadCoordsZ[1] - 24, Math.PI],
    [(roadCoordsX[2] + roadCoordsX[3]) * 0.5, roadCoordsZ[3], -Math.PI / 2],
  ];
  rampSpecs.forEach(([rx, rz, rot]) => {
    const r = createStuntRamp();
    r.position.set(rx, 0, rz);
    r.rotation.y = rot;
    worldGroup.add(r);
    const dirX = -Math.sin(rot);
    const dirZ = -Math.cos(rot);
    ramps.push({
      x: rx,
      z: rz,
      dirX,
      dirZ,
      halfW: 2.3,
      halfL: 3.8,
      height: 2.2,
    });
  });

  // 11. Collectibles (Tea Boosts, Police Bribes, Cash Stashes & Weapon/Ammo Crates)
  const addCollectible = (
    x: number,
    z: number,
    kind: 'chai' | 'bribe' | 'rupees' | 'ammo',
  ) => {
    const g = new THREE.Group();
    const color =
      kind === 'chai'
        ? 0xf59e0b
        : kind === 'bribe'
          ? 0x38bdf8
          : kind === 'ammo'
            ? 0xf43f5e
            : 0x22c55e;
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.4,
      roughness: 0.25,
      metalness: 0.5,
    });
    const core = new THREE.Mesh(
      kind === 'chai'
        ? new THREE.CylinderGeometry(0.35, 0.26, 0.7, 10)
        : kind === 'bribe'
          ? new THREE.OctahedronGeometry(0.55, 0)
          : kind === 'ammo'
            ? new THREE.BoxGeometry(0.82, 0.54, 0.62)
            : new THREE.BoxGeometry(0.7, 0.45, 0.45),
      mat,
    );
    core.position.y = 1.05;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.75, 0.95, 18),
      new THREE.MeshBasicMaterial({
        color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.75,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(core, ring);
    g.position.set(x, 0, z);
    worldGroup.add(g);
    collectibles.push({ x, z, kind, mesh: g, cooldown: 0 });
  };

  addCollectible(roadCoordsX[1], 16, 'chai');
  addCollectible(roadCoordsX[2], -16, 'chai');
  addCollectible(0, roadCoordsZ[3], 'chai');
  addCollectible(roadCoordsX[0], roadCoordsZ[1], 'chai');
  addCollectible(roadCoordsX[3], roadCoordsZ[2], 'chai');
  addCollectible((roadCoordsX[0] + roadCoordsX[1]) * 0.5, roadCoordsZ[3], 'bribe');
  addCollectible((roadCoordsX[2] + roadCoordsX[3]) * 0.5, roadCoordsZ[0], 'bribe');
  addCollectible(roadCoordsX[3], (roadCoordsZ[0] + roadCoordsZ[1]) * 0.5, 'rupees');
  addCollectible(roadCoordsX[0], (roadCoordsZ[2] + roadCoordsZ[3]) * 0.5, 'rupees');
  addCollectible(roadCoordsX[2], (roadCoordsZ[2] + roadCoordsZ[3]) * 0.5, 'rupees');
  addCollectible(-20, -24, 'ammo');
  addCollectible(roadCoordsX[2], roadCoordsZ[2], 'ammo');
  addCollectible(roadCoordsX[0], 0, 'ammo');
  addCollectible(roadCoordsX[3], roadCoordsZ[1], 'ammo');
  addCollectible(cfg.airportGateX - 14, -24, 'ammo');

  // 12. International Airport District (Positioned at each city's cfg.airportGateX)
  const airportComplex = createAirportComplex(textures, city, colliders);
  worldGroup.add(airportComplex.group);
  const airportMeta = AIRPORTS[city];

  // 13. Desi Customs Respray & Alloy Garage (City-specific position)
  const garageX = cfg.garagePos.x;
  const garageZ = cfg.garagePos.z;
  const garageRig = createResprayGarage(textures);
  garageRig.group.position.set(garageX, 0, garageZ);
  worldGroup.add(garageRig.group);
  colliders.push(
    { minX: garageX - 5.6, maxX: garageX + 5.6, minZ: garageZ - 3.8, maxZ: garageZ - 2.9, maxY: 6 },
    { minX: garageX - 5.6, maxX: garageX - 4.5, minZ: garageZ - 3.4, maxZ: garageZ + 2.8, maxY: 6 },
    { minX: garageX + 4.5, maxX: garageX + 5.6, minZ: garageZ - 3.4, maxZ: garageZ + 2.8, maxY: 6 },
  );
  const garageBay = { x: garageX, z: garageZ + 3.5 };

  // 14. Desi Armory Gun Shop (City-specific position)
  const gunShopX = cfg.gunShopPos.x;
  const gunShopZ = cfg.gunShopPos.z;
  const gunShopRig = createGunShop(textures);
  gunShopRig.group.position.set(gunShopX, 0, gunShopZ);
  worldGroup.add(gunShopRig.group);
  colliders.push(
    { minX: gunShopX - 5.6, maxX: gunShopX + 5.6, minZ: gunShopZ - 3.8, maxZ: gunShopZ - 2.9, maxY: 6 },
    { minX: gunShopX - 5.6, maxX: gunShopX - 4.5, minZ: gunShopZ - 3.4, maxZ: gunShopZ + 2.8, maxY: 6 },
    { minX: gunShopX + 4.5, maxX: gunShopX + 5.6, minZ: gunShopZ - 3.4, maxZ: gunShopZ + 2.8, maxY: 6 },
  );
  const gunShopPad = { x: gunShopX, z: gunShopZ + 3.5 };

  const landmarks: LandmarkPoint[] =
    city === 'delhi'
      ? [
          { name: 'India Gate Memorial', x: -16, z: 0 },
          { name: 'Desi Armory Gun Shop', x: gunShopPad.x, z: gunShopPad.z },
          { name: 'Yamuna Riverfront', x: 0, z: roadCoordsZ[3] },
          { name: 'Connaught Place Circle', x: roadCoordsX[2], z: roadCoordsZ[1] },
          { name: 'Chandni Market Square', x: roadCoordsX[1], z: roadCoordsZ[0] },
          { name: 'Karol Bagh Market', x: roadCoordsX[3], z: roadCoordsZ[2] },
          { name: 'Red Fort Gate', x: roadCoordsX[0], z: roadCoordsZ[2] },
          { name: 'Paratha Lane', x: roadCoordsX[1], z: roadCoordsZ[3] },
          { name: 'New Delhi Airport (DEL)', x: cfg.airportGateX - 6, z: 0 },
        ]
      : city === 'ahmedabad'
        ? [
            { name: 'Three-Gate Arch', x: -16, z: 0 },
            { name: 'Desi Armory Gun Shop', x: gunShopPad.x, z: gunShopPad.z },
            { name: 'Sabarmati Riverfront', x: 0, z: roadCoordsZ[3] },
            { name: 'Manek Square Night Market', x: roadCoordsX[2], z: roadCoordsZ[1] },
            { name: 'Law Garden Craft Market', x: roadCoordsX[1], z: roadCoordsZ[0] },
            { name: 'CG Road Plaza', x: roadCoordsX[3], z: roadCoordsZ[2] },
            { name: 'Ashram Road Crossing', x: roadCoordsX[0], z: roadCoordsZ[2] },
            { name: 'Kankaria Lakefront', x: roadCoordsX[1], z: roadCoordsZ[3] },
            { name: 'Ahmedabad Airport (AMD)', x: cfg.airportGateX - 6, z: 0 },
          ]
        : city === 'kochi'
          ? [
              { name: 'Fort Kochi Lighthouse', x: -16, z: 0 },
              { name: 'Desi Armory Gun Shop', x: gunShopPad.x, z: gunShopPad.z },
              { name: 'Chinese Fishing Nets', x: cfg.westWaterX! + 10, z: 0 },
              { name: 'Spice Bazaar Square', x: roadCoordsX[2], z: roadCoordsZ[1] },
              { name: 'Marine Backwater Pier', x: 0, z: roadCoordsZ[3] },
              { name: 'MG Road Junction', x: roadCoordsX[3], z: roadCoordsZ[2] },
              { name: 'Mattancherry Jetty', x: roadCoordsX[0], z: roadCoordsZ[2] },
              { name: 'Ernakulam Market', x: roadCoordsX[1], z: roadCoordsZ[0] },
              { name: 'Kochi Airport (COK)', x: cfg.airportGateX - 6, z: 0 },
            ]
          : [
              { name: 'Shivaji Square Arch', x: -16, z: 0 },
              { name: 'Desi Armory Gun Shop', x: gunShopPad.x, z: gunShopPad.z },
              { name: 'Marine Drive Promenade', x: 0, z: roadCoordsZ[3] },
              { name: 'Bombay Bakery Corner', x: roadCoordsX[2], z: roadCoordsZ[1] },
              { name: 'Sharma Diner Junction', x: roadCoordsX[1], z: roadCoordsZ[0] },
              { name: 'Film City Cinema', x: roadCoordsX[3], z: roadCoordsZ[2] },
              { name: 'Dadar West Market', x: roadCoordsX[0], z: roadCoordsZ[2] },
              { name: 'Tea Stall Square', x: roadCoordsX[1], z: roadCoordsZ[3] },
              { name: 'Mumbai Airport (BOM)', x: cfg.airportGateX - 6, z: 0 },
            ];

  const missionTitle =
    city === 'delhi'
      ? 'Delhi NCR Passenger Fare'
      : city === 'ahmedabad'
        ? 'Sabarmati Passenger Fare'
        : city === 'kochi'
          ? 'Kochi Backwater Fare'
          : 'Mumbai Passenger Fare';

  return {
    city,
    missionTitle,
    airportGate: {
      x: airportComplex.gateX,
      z: airportComplex.gateZ,
      code: airportMeta.code,
      name: airportMeta.airportName,
    },
    garageBay,
    gunShopPad,
    colliders,
    ramps,
    landmarks,
    collectibles,
    roadCoords: roadCoordsX,
    roadCoordsX,
    roadCoordsZ,
    waterZ: cfg.waterZ,
    westWaterX: cfg.westWaterX,
    seaMesh,
    update: (elapsed: number) => {
      seaUniforms.uTime.value = elapsed;
      textures.waterNormal.offset.x = (elapsed * 0.032) % 1;
      textures.waterNormal.offset.y = (elapsed * 0.018) % 1;
      surfFoam.position.z = cfg.waterZ + 2.6 + Math.sin(elapsed * 1.8) * 0.35;
      foamMat.opacity = 0.18 + Math.sin(elapsed * 1.8) * 0.08;

      if (kochiBeaconArm) {
        kochiBeaconArm.rotation.y = elapsed * 1.4;
      }

      const metroTrain = worldGroup.userData.metroTrain as THREE.Group | undefined;
      if (metroTrain) {
        metroTrain.position.x = Math.sin(elapsed * 0.24) * 175;
      }

      const skyKites = worldGroup.userData.skyKites as
        | { mesh: THREE.Mesh; bx: number; by: number; bz: number; phase: number }[]
        | undefined;
      if (skyKites) {
        for (const k of skyKites) {
          k.mesh.position.set(
            k.bx + Math.sin(elapsed * 0.9 + k.phase) * 2.4,
            k.by + Math.cos(elapsed * 1.3 + k.phase) * 1.2,
            k.bz + Math.cos(elapsed * 0.7 + k.phase) * 1.8,
          );
          k.mesh.rotation.z = Math.PI / 4 + Math.sin(elapsed * 1.6 + k.phase) * 0.22;
        }
      }

      const kochiNets = worldGroup.userData.kochiNets as
        | { group: THREE.Group; phase: number }[]
        | undefined;
      if (kochiNets) {
        for (const n of kochiNets) {
          n.group.rotation.x = Math.sin(elapsed * 0.75 + n.phase) * 0.075;
        }
      }

      for (const b of ghatBoats) {
        b.mesh.position.y = -0.45 + Math.sin(elapsed * 1.9 + b.phase) * 0.08;
        b.mesh.rotation.z = Math.sin(elapsed * 1.6 + b.phase) * 0.055;
        b.mesh.rotation.x = Math.cos(elapsed * 1.3 + b.phase) * 0.04;
        if (b.cruiseAxis === 'x' && b.cruiseSpan) {
          b.mesh.position.x = b.baseX + Math.sin(elapsed * 0.22 + b.phase) * b.cruiseSpan;
        } else if (b.cruiseAxis === 'z' && b.cruiseSpan) {
          b.mesh.position.z = b.baseZ + Math.sin(elapsed * 0.24 + b.phase) * b.cruiseSpan;
        }
      }

      for (let i = 0; i < birdCount; i++) {
        const orbitAngle = elapsed * (0.28 + (i % 3) * 0.06) + i * 0.55;
        const radius = 24 + (i % 4) * 14;
        const cx = (i % 2 === 0 ? 0 : 40) + Math.cos(orbitAngle) * radius;
        const cz = (i < 6 ? cfg.promenadeZ - 5 : 8) + Math.sin(orbitAngle) * radius * 0.72;
        const cy = 17 + (i % 4) * 2.5 + Math.sin(elapsed * 4.5 + i) * 0.4;
        dummy.position.set(cx, cy, cz);
        dummy.rotation.set(Math.sin(elapsed * 8 + i) * 0.15, -orbitAngle, 0);
        const s = 0.8 + (i % 3) * 0.22;
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        birdInst.setMatrixAt(i, dummy.matrix);
      }
      birdInst.instanceMatrix.needsUpdate = true;

      airportComplex.update(elapsed);
      garageRig.padRing.rotation.z = elapsed * 1.4;
      garageRig.neonCyanMat.emissiveIntensity = 1.85 + Math.sin(elapsed * 3.2) * 0.45;
      gunShopRig.padRing.rotation.z = -elapsed * 1.5;
      gunShopRig.neonRedMat.emissiveIntensity = 1.9 + Math.cos(elapsed * 3.6) * 0.5;
    },
    setWeatherVisuals: (wetness: number, waveAmp: number, nightGlow: number) => {
      groundMat.roughness = THREE.MathUtils.clamp(0.96 - wetness * 0.26, 0.42, 0.96);
      groundMat.metalness = THREE.MathUtils.clamp(0.06 + wetness * 0.24, 0.06, 0.48);
      groundMat.clearcoat = THREE.MathUtils.clamp(wetness * 0.52, 0.02, 0.94);
      groundMat.clearcoatRoughness = THREE.MathUtils.clamp(0.45 - wetness * 0.21, 0.06, 0.45);
      groundMat.envMapIntensity = THREE.MathUtils.clamp(0.75 + wetness * 1.15, 0.75, 2.75);
      seaUniforms.uWaveAmp.value = waveAmp * (isCoastal ? 1.0 : 0.45);
      seaMat.roughness = THREE.MathUtils.clamp(0.14 - wetness * 0.04, 0.05, 0.2);

      bulbMat.emissiveIntensity = nightGlow <= 0.05 ? 0.15 : 0.6 + nightGlow * 2.8;
      coneMat.opacity = nightGlow <= 0.05 ? 0.0 : 0.015 + nightGlow * 0.068;
      poolMat.opacity = nightGlow <= 0.05 ? 0.0 : 0.12 + nightGlow * 0.85;
      skylineMat.emissiveIntensity = 0.04 + nightGlow * 0.54;
    },
    dispose: () => {
      worldGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.InstancedMesh).isInstancedMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else if (m.material) {
            m.material.dispose();
          }
        }
      });
      scene.remove(worldGroup);
    },
    bounds: cfg.bounds,
  };
}
