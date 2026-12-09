import * as THREE from 'three';
import { AIRPORTS } from './airports';
import { ProceduralTextures } from './textures';
import { CityId } from './types';

export interface AirportBoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}

export interface AirportComplex {
  group: THREE.Group;
  gateX: number;
  gateZ: number;
  code: string;
  name: string;
  update: (elapsed: number) => void;
}

/**
 * 8-part composite commercial jetliner with bottom-center grounded pivot (y = 0).
 */
export function createJetlinerModel(
  liveryColor: number,
  textures: ProceduralTextures,
  grounded = true,
): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.28,
    metalness: 0.25,
  });
  const bellyMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.42,
    metalness: 0.45,
  });
  const liveryMat = new THREE.MeshStandardMaterial({
    color: liveryColor,
    roughness: 0.34,
    metalness: 0.3,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.9,
  });
  const cockpitMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.1,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.92,
  });
  const engineGlowMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0284c7,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });

  const bodyY = grounded ? 2.15 : 0;

  // 1. Cylindrical Fuselage + Nose Radome + Tailcone
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.22, 13.5, 18), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.position.set(0, bodyY, 0);
  fuselage.castShadow = grounded;
  group.add(fuselage);

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(1.22, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    bodyMat,
  );
  nose.rotation.x = -Math.PI / 2;
  nose.scale.set(1, 2.25, 1);
  nose.position.set(0, bodyY - 0.08, -6.7);
  group.add(nose);

  const cockpitVisor = new THREE.Mesh(
    new THREE.CylinderGeometry(1.16, 1.24, 0.72, 14, 1, false, -Math.PI * 0.35, Math.PI * 0.7),
    cockpitMat,
  );
  cockpitVisor.rotation.y = Math.PI;
  cockpitVisor.position.set(0, bodyY + 0.42, -7.2);
  group.add(cockpitVisor);

  const tailCone = new THREE.Mesh(new THREE.ConeGeometry(1.22, 4.2, 16), liveryMat);
  tailCone.rotation.x = Math.PI / 2;
  tailCone.position.set(0, bodyY + 0.14, 8.85);
  group.add(tailCone);

  // Airline accent stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.24, 13.0), liveryMat);
  stripe.position.set(0, bodyY + 0.05, 0.2);
  group.add(stripe);

  // 2. Swept Main Wings + Upturned Winglets
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, -1.6);
  wingShape.lineTo(8.6, 2.8);
  wingShape.lineTo(8.6, 3.85);
  wingShape.lineTo(0, 1.9);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 1,
  });
  wingGeo.rotateX(Math.PI / 2);

  const rightWing = new THREE.Mesh(wingGeo, bellyMat);
  rightWing.position.set(0.75, bodyY - 0.22, -0.4);
  rightWing.castShadow = grounded;
  group.add(rightWing);

  const leftWing = new THREE.Mesh(wingGeo, bellyMat);
  leftWing.scale.x = -1;
  leftWing.position.set(-0.75, bodyY - 0.22, -0.4);
  leftWing.castShadow = grounded;
  group.add(leftWing);

  // Winglets
  [-9.15, 9.15].forEach((wx) => {
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.95), liveryMat);
    wl.position.set(wx, bodyY + 0.25, 2.9);
    wl.rotation.z = wx > 0 ? -0.22 : 0.22;
    group.add(wl);
  });

  // 3. Twin Underwing Turbofan Nacelles
  [-3.8, 3.8].forEach((ex) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 2.7, 14), chromeMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(ex, bodyY - 0.88, -0.6);
    pod.castShadow = grounded;
    group.add(pod);

    const intake = new THREE.Mesh(new THREE.CircleGeometry(0.46, 12), engineGlowMat);
    intake.rotation.y = Math.PI;
    intake.position.set(ex, bodyY - 0.88, -1.96);
    group.add(intake);
  });

  // 4. Swept Vertical Tail Fin + Horizontal Stabilizers
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0, 0);
  tailShape.lineTo(3.2, 0);
  tailShape.lineTo(4.1, 3.55);
  tailShape.lineTo(2.4, 3.55);
  tailShape.closePath();

  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelSize: 0.04,
    bevelThickness: 0.04,
    bevelSegments: 1,
  });
  tailGeo.rotateY(Math.PI / 2);
  const vFin = new THREE.Mesh(tailGeo, liveryMat);
  vFin.position.set(-0.12, bodyY + 0.8, 9.4);
  vFin.castShadow = grounded;
  group.add(vFin);

  const hStab = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.16, 1.6), bellyMat);
  hStab.position.set(0, bodyY + 0.55, 8.7);
  group.add(hStab);

  // 5. Tricycle Landing Gear + Grounded Contact Shadow
  if (grounded) {
    const gearCoords: [number, number][] = [
      [0, -5.6],
      [-2.1, 0.9],
      [2.1, 0.9],
    ];
    gearCoords.forEach(([gx, gz]) => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.35, 8), chromeMat);
      strut.position.set(gx, 0.85, gz);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(gx, 0.36, gz);
      group.add(strut, wheel);
    });

    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 22),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    group.add(shadow);
  }

  return group;
}

export function createAirportComplex(
  textures: ProceduralTextures,
  city: CityId,
  colliders: AirportBoxCollider[],
): AirportComplex {
  const airport = AIRPORTS[city];
  const offsetX = airport.gateX - 168;
  const group = new THREE.Group();
  const pushCollider = (c: AirportBoxCollider) => {
    colliders.push({
      minX: c.minX + offsetX,
      maxX: c.maxX + offsetX,
      minZ: c.minZ,
      maxZ: c.maxZ,
      maxY: c.maxY,
    });
  };

  const tarmacMat = new THREE.MeshStandardMaterial({
    color: 0x22262e,
    normalMap: textures.asphaltNormal,
    roughness: 0.78,
    metalness: 0.18,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    normalMap: textures.paverNormal,
    roughness: 0.82,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.75,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a5f,
    emissive: 0xd97706,
    emissiveIntensity: 0.32,
    roughness: 0.14,
    metalness: 0.78,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.28,
    metalness: 0.82,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: airport.liveryColor,
    roughness: 0.36,
    metalness: 0.4,
  });

  // 1. Airport Forecourt Apron & Main Runway Surface
  const forecourt = new THREE.Mesh(new THREE.PlaneGeometry(40, 108), concreteMat);
  forecourt.rotation.x = -Math.PI / 2;
  forecourt.position.set(162, 0.02, 0);
  forecourt.receiveShadow = true;
  group.position.x = offsetX;
  group.add(forecourt);

  const apron = new THREE.Mesh(new THREE.PlaneGeometry(24, 218), tarmacMat);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(206, 0.025, -8);
  apron.receiveShadow = true;
  group.add(apron);

  const runwayMat = new THREE.MeshStandardMaterial({
    map: textures.runwayMarkings,
    normalMap: textures.asphaltNormal,
    roughness: 0.68,
    metalness: 0.22,
  });
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(24, 224), runwayMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(234, 0.035, -8);
  runway.receiveShadow = true;
  group.add(runway);

  // Yellow Taxiway Centerlines & Apron Connectors
  const taxiMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.6,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  [-86, 70].forEach((tz) => {
    const link = new THREE.Mesh(new THREE.BoxGeometry(28, 0.02, 1.1), taxiMat);
    link.position.set(216, 0.04, tz);
    group.add(link);
  });

  // 2. Modern Multi-Part Terminal Concourse & Cantilever Canopy
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(19, 0.9, 64), concreteMat);
  plinth.position.set(188, 0.45, 0);
  plinth.receiveShadow = true;
  group.add(plinth);

  const concourse = new THREE.Mesh(new THREE.BoxGeometry(16.5, 7.0, 58), glassMat);
  concourse.position.set(188.5, 4.4, 0);
  concourse.castShadow = true;
  concourse.receiveShadow = true;
  group.add(concourse);

  // Structural horizontal steel mullions
  [2.5, 5.0, 7.5].forEach((my) => {
    const band = new THREE.Mesh(new THREE.BoxGeometry(17.1, 0.24, 58.6), steelMat);
    band.position.set(188.5, my, 0);
    group.add(band);
  });

  // Sweeping overhanging departure canopy
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(26, 0.95, 65), roofMat);
  canopy.position.set(184.5, 8.35, 0);
  canopy.castShadow = true;
  group.add(canopy);

  const fasciaTrim = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 65.2), accentMat);
  fasciaTrim.position.set(171.6, 8.35, 0);
  group.add(fasciaTrim);

  // Angled steel canopy support columns along drop-off curb
  for (let pz = -26; pz <= 26; pz += 13) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 7.6, 10), steelMat);
    col.position.set(174.5, 4.2, pz);
    col.castShadow = true;
    group.add(col);
  }

  // Prominent Airport Name Signboard facing West toward approaching city traffic
  const signBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 3.6, 16.4), roofMat);
  signBack.position.set(171.5, 10.6, 0);
  group.add(signBack);

  const signFace = new THREE.Mesh(
    new THREE.PlaneGeometry(16.0, 3.2),
    new THREE.MeshStandardMaterial({
      map: textures.airportSigns[city],
      emissiveMap: textures.airportSigns[city],
      emissive: 0xffffff,
      emissiveIntensity: 0.85,
      roughness: 0.3,
    }),
  );
  signFace.rotation.y = -Math.PI / 2;
  signFace.position.set(171.26, 10.6, 0);
  group.add(signFace);

  pushCollider({
    minX: 174.0,
    maxX: 197.5,
    minZ: -32.5,
    maxZ: 32.5,
    maxY: 11,
  });

  // 3. Air Traffic Control (ATC) Tower + Rotating Radar Dish + Blinking Beacon
  const towerBase = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.8, 2.2, 10), concreteMat);
  towerBase.position.set(188, 1.1, -48);
  const towerShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 16.5, 10), concreteMat);
  towerShaft.position.set(188, 10.4, -48);
  towerShaft.castShadow = true;
  const towerCollar = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 1.65, 1.4, 10), roofMat);
  towerCollar.position.set(188, 19.2, -48);
  const towerCab = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.1, 2.6, 10), glassMat);
  towerCab.position.set(188, 21.1, -48);
  const towerRoof = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.7, 0.9, 10), roofMat);
  towerRoof.position.set(188, 22.8, -48);
  const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 2.2, 8), steelMat);
  radarMast.position.set(188, 24.3, -48);

  const radarBar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 0.35), steelMat);
  radarBar.position.set(188, 25.2, -48);

  const atcBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 3.0,
    roughness: 0.2,
  });
  const atcBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), atcBeaconMat);
  atcBeacon.position.set(188, 25.8, -48);

  group.add(
    towerBase,
    towerShaft,
    towerCollar,
    towerCab,
    towerRoof,
    radarMast,
    radarBar,
    atcBeacon,
  );
  pushCollider({
    minX: 184.5,
    maxX: 191.5,
    minZ: -51.5,
    maxZ: -44.5,
    maxY: 25,
  });

  // 4. Instanced Runway Edge Lights
  const lightPositions: [number, number][] = [];
  for (let lz = -116; lz <= 100; lz += 14) {
    lightPositions.push([222.2, lz]);
    lightPositions.push([245.8, lz]);
  }
  const edgeGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.36, 8);
  edgeGeo.translate(0, 0.18, 0);
  const edgeMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.6,
    roughness: 0.25,
  });
  const edgeLights = new THREE.InstancedMesh(edgeGeo, edgeMat, lightPositions.length);
  const dummy = new THREE.Object3D();
  lightPositions.forEach(([lx, lz], i) => {
    dummy.position.set(lx, 0.04, lz);
    dummy.updateMatrix();
    edgeLights.setMatrixAt(i, dummy.matrix);
  });
  edgeLights.instanceMatrix.needsUpdate = true;
  edgeLights.computeBoundingSphere();
  group.add(edgeLights);

  // 5. Two Parked Commercial Jetliners on Apron
  const jetNorth = createJetlinerModel(airport.liveryColor, textures, true);
  jetNorth.position.set(206, 0, -76);
  jetNorth.rotation.y = -Math.PI * 0.36;
  group.add(jetNorth);
  pushCollider({ minX: 198, maxX: 214, minZ: -84, maxZ: -68, maxY: 6 });

  const jetSouth = createJetlinerModel(airport.liveryColor, textures, true);
  jetSouth.position.set(206, 0, 68);
  jetSouth.rotation.y = -Math.PI * 0.64;
  group.add(jetSouth);
  pushCollider({ minX: 198, maxX: 214, minZ: 60, maxZ: 76, maxY: 6 });

  // 6. Animated Overhead Departing Jetliner
  const flyingJet = createJetlinerModel(airport.liveryColor, textures, false);
  flyingJet.position.set(234, 34, 180);
  group.add(flyingJet);

  // 7. Interactive Departure Gate Boarding Zone in Forecourt (relative x = 168 + offsetX)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(168, 0, airport.gateZ);

  const gateRing = new THREE.Mesh(
    new THREE.RingGeometry(3.4, 4.35, 32),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    }),
  );
  gateRing.rotation.x = -Math.PI / 2;
  gateRing.position.y = 0.06;

  const gateBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 2.5, 16, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  gateBeam.position.y = 8;

  const gateMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.95, 0),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    }),
  );
  gateMarker.position.y = 2.6;

  gateGroup.add(gateRing, gateBeam, gateMarker);
  group.add(gateGroup);

  return {
    group,
    gateX: airport.gateX,
    gateZ: airport.gateZ,
    code: airport.code,
    name: airport.airportName,
    update: (elapsed: number) => {
      radarBar.rotation.y = elapsed * 1.65;
      atcBeaconMat.emissiveIntensity = Math.sin(elapsed * 5.2) > 0 ? 3.2 : 0.35;
      gateMarker.rotation.y = elapsed * 1.9;
      gateMarker.position.y = 2.6 + Math.sin(elapsed * 2.8) * 0.28;
      gateRing.rotation.z = -elapsed * 1.1;

      // Smooth departing flyover cycle above runway
      const cycle = ((elapsed * 26) % 440) - 220; // -220 .. +220
      const progress = (220 - cycle) / 440; // flies toward -Z
      flyingJet.position.set(234, 18 + progress * 38, cycle);
      flyingJet.rotation.set(0.14, 0, Math.sin(elapsed * 0.7) * 0.06);
    },
  };
}
