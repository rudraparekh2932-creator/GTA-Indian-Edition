import * as THREE from 'three';
import {
  AlloyRimStyleId,
  NeonBodyColorId,
  getAlloyRimOption,
  getNeonBodyOption,
  normalizeLicensePlate,
} from './respray';
import { ProceduralTextures, drawLicensePlateToCanvas } from './textures';
import { VehicleKind } from './types';

export interface WheelRimRig {
  hub: THREE.Mesh;
  spokesGroup: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
}

export interface VehicleRig {
  group: THREE.Group;
  chassisGroup: THREE.Group;
  driverPuppet: THREE.Group;
  exteriorCabinParts: THREE.Object3D[];
  firstPersonParts: THREE.Object3D[];
  steeringWheel?: THREE.Object3D;
  driverEyePos: THREE.Vector3;
  wheels: THREE.Object3D[];
  wheelRims?: WheelRimRig[];
  primaryPaintMat?: THREE.MeshPhysicalMaterial;
  secondaryPaintMat?: THREE.MeshPhysicalMaterial;
  underglowMesh?: THREE.Mesh;
  licensePlateCanvas?: HTMLCanvasElement;
  licensePlateTexture?: THREE.CanvasTexture;
  tailLights: THREE.Mesh[];
  headlightPoolMesh: THREE.Mesh;
  beaconRed?: THREE.Mesh;
  beaconBlue?: THREE.Mesh;
  kind: VehicleKind;
  name: string;
  halfWidth: number;
  halfLength: number;
  maxSpeed: number;
  accel: number;
  turnRate: number;
}

export interface CharacterRig {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  weaponMeshes?: Record<'pistol' | 'rifle' | 'rpg', THREE.Group>;
}

/**
 * Extrudes a 2D side-profile [z, y] across X-width with smooth chamfered bevels.
 * Local -Z is forward, +Y is up.
 */
function createBeveledProfileGeometry(
  pts: [number, number][],
  width: number,
  bevelSize = 0.08,
  bevelThickness = 0.08,
  bevelSegments = 3,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Shape X maps to +Z before rotation, Shape Y maps to +Y
  shape.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) {
    shape.lineTo(pts[i][0], pts[i][1]);
  }
  shape.closePath();

  const innerWidth = Math.max(0.05, width - bevelThickness * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerWidth,
    bevelEnabled: true,
    bevelThickness,
    bevelSize,
    bevelSegments,
    curveSegments: 12,
  });
  // Center along Z before rotating so X=0 is centerline
  geo.translate(0, 0, -innerWidth / 2);
  // Rotate +90deg around Y: ShapeX -> -Z (so negative pts[i][0] maps to +Z? Wait: rotateY(-PI/2): (x, y, z) -> (-z, y, x))
  // With rotateY(-Math.PI / 2): ShapeX becomes +Z, ShapeZ becomes -X.
  // Thus passing negative z coordinates for front (-Z) keeps front at -Z!
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function addShadowDisc(
  parent: THREE.Group,
  textures: ProceduralTextures,
  width: number,
  length: number,
): void {
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.025;
  parent.add(plane);
}

function addHeadlightGroundPool(
  parent: THREE.Group,
  textures: ProceduralTextures,
  zOffset: number,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: textures.headlightPool,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 8.5), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(0, 0.04, zOffset - 4.2);
  plane.visible = false;
  parent.add(plane);
  return plane;
}

function makeWheel(radius: number, width: number, rimColor = 0xd4d4d8): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16161a,
    roughness: 0.88,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.2,
    metalness: 0.9,
  });
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x52525b,
    emissive: 0x000000,
    emissiveIntensity: 0,
    roughness: 0.16,
    metalness: 0.9,
  });

  // Rounded tire profile using Torus + inner drum
  const tubeR = width * 0.44;
  const torusR = Math.max(0.08, radius - tubeR * 0.75);
  const tireRing = new THREE.Mesh(new THREE.TorusGeometry(torusR, tubeR, 12, 24), tireMat);
  tireRing.rotation.y = Math.PI / 2;
  tireRing.castShadow = true;
  wheel.add(tireRing);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width * 0.86, 18),
    rimMat,
  );
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.24, 12, 8),
    rimMat,
  );
  cap.scale.set(0.5, 1, 1);
  wheel.add(cap);

  // Alloy Rim Spokes & Outer Rim Lips (shown when custom alloys are equipped)
  const spokesGroup = new THREE.Group();
  const spokeCount = 5;
  const spokeLen = radius * 0.56;
  const spokeGeo = new THREE.BoxGeometry(width * 0.92, spokeLen, radius * 0.11);
  for (let i = 0; i < spokeCount; i++) {
    const ang = (i / spokeCount) * Math.PI * 2;
    const spoke = new THREE.Mesh(spokeGeo, rimMat);
    spoke.position.set(0, Math.cos(ang) * (spokeLen * 0.5), Math.sin(ang) * (spokeLen * 0.5));
    spoke.rotation.x = ang;
    spokesGroup.add(spoke);
  }
  const ringGeo = new THREE.TorusGeometry(radius * 0.61, 0.022, 8, 22);
  [-width * 0.43, width * 0.43].forEach((rx) => {
    const lip = new THREE.Mesh(ringGeo, ringMat);
    lip.rotation.y = Math.PI / 2;
    lip.position.x = rx;
    spokesGroup.add(lip);
  });
  spokesGroup.visible = false;
  wheel.add(spokesGroup);

  const rimRig: WheelRimRig = { hub, spokesGroup, ringMat, rimMat };
  wheel.userData.rimRig = rimRig;

  return wheel;
}

function addNeonUnderglow(
  parent: THREE.Group,
  textures: ProceduralTextures,
  width: number,
  length: number,
): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: textures.lampGlow,
    color: 0x06e6ff,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, length), mat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.032;
  plane.visible = false;
  parent.add(plane);
  return plane;
}

export function applyVehicleRespray(
  rig: VehicleRig,
  bodyColorId: NeonBodyColorId,
  rimStyleId: AlloyRimStyleId,
): void {
  const bodyOpt = getNeonBodyOption(bodyColorId);
  const rimOpt = getAlloyRimOption(rimStyleId);

  if (rig.primaryPaintMat && rig.secondaryPaintMat) {
    if (bodyColorId === 'stock') {
      if (rig.kind === 'auto') {
        rig.primaryPaintMat.color.setHex(0xf59e0b);
        rig.primaryPaintMat.roughness = 0.24;
        rig.primaryPaintMat.metalness = 0.3;
        rig.secondaryPaintMat.color.setHex(0x15803d);
        rig.secondaryPaintMat.roughness = 0.28;
        rig.secondaryPaintMat.metalness = 0.25;
      } else {
        rig.primaryPaintMat.color.setHex(0x16161a);
        rig.primaryPaintMat.roughness = 0.18;
        rig.primaryPaintMat.metalness = 0.48;
        rig.secondaryPaintMat.color.setHex(0xfacc15);
        rig.secondaryPaintMat.roughness = 0.22;
        rig.secondaryPaintMat.metalness = 0.3;
      }
      rig.primaryPaintMat.emissive.setHex(0x000000);
      rig.primaryPaintMat.emissiveIntensity = 0;
      rig.secondaryPaintMat.emissive.setHex(0x000000);
      rig.secondaryPaintMat.emissiveIntensity = 0;
      if (rig.underglowMesh) {
        rig.underglowMesh.visible = false;
      }
    } else {
      rig.primaryPaintMat.color.setHex(bodyOpt.primaryHex);
      rig.primaryPaintMat.emissive.setHex(bodyOpt.emissiveHex);
      rig.primaryPaintMat.emissiveIntensity = bodyOpt.emissiveIntensity;
      rig.primaryPaintMat.metalness = bodyOpt.metalness;
      rig.primaryPaintMat.roughness = bodyOpt.roughness;

      rig.secondaryPaintMat.color.setHex(bodyOpt.secondaryHex);
      rig.secondaryPaintMat.emissive.setHex(bodyOpt.emissiveHex);
      rig.secondaryPaintMat.emissiveIntensity = bodyOpt.emissiveIntensity * 0.32;
      rig.secondaryPaintMat.metalness = 0.42;
      rig.secondaryPaintMat.roughness = 0.2;

      if (rig.underglowMesh) {
        rig.underglowMesh.visible = true;
        (rig.underglowMesh.material as THREE.MeshBasicMaterial).color.setHex(bodyOpt.underglowHex);
      }
    }
  }

  if (rig.wheelRims) {
    for (const rim of rig.wheelRims) {
      const hubHex =
        rimStyleId === 'stock' && rig.kind === 'auto' ? 0xfbbf24 : rimOpt.hubHex;
      rim.rimMat.color.setHex(hubHex);
      rim.rimMat.metalness = rimOpt.metalness;
      rim.rimMat.roughness = rimOpt.roughness;
      rim.spokesGroup.visible = rimOpt.showSpokes;
      rim.ringMat.color.setHex(rimOpt.ringHex);
      rim.ringMat.emissive.setHex(rimOpt.ringEmissiveHex);
      rim.ringMat.emissiveIntensity = rimOpt.ringEmissiveIntensity;
    }
  }
}

function attachVehicleLicensePlates(
  chassisGroup: THREE.Group,
  frontPos: [number, number, number],
  rearPos: [number, number, number],
  plateW = 0.5,
  plateH = 0.145,
): { licensePlateCanvas: HTMLCanvasElement; licensePlateTexture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 72;
  drawLicensePlateToCanvas(canvas, 'MH-01-AB-1234');

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.55,
    metalness: 0.45,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.32,
    metalness: 0.18,
  });

  const mountPlate = (pos: [number, number, number], faceFront: boolean) => {
    const holder = new THREE.Group();
    holder.position.set(pos[0], pos[1], pos[2]);
    if (faceFront) holder.rotation.y = Math.PI;
    const backing = new THREE.Mesh(
      new THREE.BoxGeometry(plateW + 0.03, plateH + 0.025, 0.02),
      frameMat,
    );
    const face = new THREE.Mesh(new THREE.PlaneGeometry(plateW, plateH), plateMat);
    face.position.z = 0.012;
    holder.add(backing, face);
    chassisGroup.add(holder);
  };

  mountPlate(frontPos, true);
  mountPlate(rearPos, false);

  return { licensePlateCanvas: canvas, licensePlateTexture: tex };
}

export function applyVehicleLicensePlate(rig: VehicleRig, plateText: string): void {
  if (!rig.licensePlateCanvas || !rig.licensePlateTexture) return;
  drawLicensePlateToCanvas(rig.licensePlateCanvas, normalizeLicensePlate(plateText));
  rig.licensePlateTexture.needsUpdate = true;
}

function makeTailLightMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    emissive: 0xef4444,
    emissiveIntensity: 0.55,
    roughness: 0.2,
  });
}

function makeTintedGlassMaterial(): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: 0x141d2b,
    roughness: 0.04,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85,
  });
}

function createSeatedDriver(jacketColor = 0xea580c, leanForward = 0.08): THREE.Group {
  const driver = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x9a6442, roughness: 0.62 });
  const jacketMat = new THREE.MeshStandardMaterial({ color: jacketColor, roughness: 0.48 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.78 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.28, 6, 12), jacketMat);
  torso.scale.set(1.12, 1.0, 0.75);
  torso.position.set(0, 0.28, 0);
  torso.rotation.x = -leanForward;
  driver.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 14, 12), skinMat);
  head.position.set(0, 0.64, -leanForward * 0.35);
  driver.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.164, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat,
  );
  hair.position.set(0, 0.65, 0.015 - leanForward * 0.35);
  driver.add(hair);

  [-0.22, 0.22].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.28, 5, 8), jacketMat);
    arm.position.set(ax, 0.34, -0.18);
    arm.rotation.x = 1.05;
    driver.add(arm);
  });

  driver.visible = false;
  return driver;
}

function createCarCockpitDash(
  driverX: number,
  dashY: number,
  dashZ: number,
  width: number,
): { group: THREE.Group; steeringWheel: THREE.Group } {
  const dashGroup = new THREE.Group();
  const dashMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.78, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.45, metalness: 0.65 });
  const gaugeMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
  });

  // Contoured dashboard brow
  const cowl = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, width * 0.76, 6, 10), dashMat);
  cowl.rotation.z = Math.PI / 2;
  cowl.position.set(0, dashY, dashZ);
  dashGroup.add(cowl);

  // Instrument cluster hood + lit dial in front of driver
  const binnacle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.16, 12), dashMat);
  binnacle.rotation.x = Math.PI / 2;
  binnacle.position.set(driverX, dashY + 0.08, dashZ + 0.02);
  dashGroup.add(binnacle);

  const dial = new THREE.Mesh(new THREE.CircleGeometry(0.075, 14), gaugeMat);
  dial.position.set(driverX, dashY + 0.08, dashZ + 0.11);
  dashGroup.add(dial);

  // Slim left/right A-pillars framing the road ahead
  [-width * 0.45, width * 0.45].forEach((px) => {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.62, 8), dashMat);
    pillar.position.set(px, dashY + 0.28, dashZ + 0.14);
    pillar.rotation.x = -0.52;
    dashGroup.add(pillar);
  });

  // Rotating steering wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(driverX, dashY + 0.04, dashZ + 0.22);
  steeringWheel.rotation.x = -0.35;

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.02, 8, 20), dashMat);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.03, 12), trimMat);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(rim, hub);

  [0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].forEach((ang) => {
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.14, 6), trimMat);
    spoke.position.set(Math.sin(ang) * 0.075, Math.cos(ang) * 0.075, 0);
    spoke.rotation.z = -ang;
    steeringWheel.add(spoke);
  });

  dashGroup.add(steeringWheel);
  dashGroup.visible = false;
  return { group: dashGroup, steeringWheel };
}

function addWheelFenderArc(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  mat: THREE.Material,
): void {
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 16, 1, false, 0, Math.PI),
    mat,
  );
  arch.rotation.z = Math.PI / 2;
  arch.position.set(x, y, z);
  parent.add(arch);
}

export function createAutoRickshaw(textures: ProceduralTextures): VehicleRig {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const yellowPaint = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    roughness: 0.24,
    metalness: 0.3,
    clearcoat: 0.9,
  });
  const greenPaint = new THREE.MeshPhysicalMaterial({
    color: 0x15803d,
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.85,
  });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0x1c1c21,
    roughness: 0.88,
    metalness: 0.05,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.94,
  });
  const glassMat = makeTintedGlassMaterial();
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 1.9,
    roughness: 0.15,
  });

  // Sculpted lower green chassis tub with curved front apron
  const tubGeo = createBeveledProfileGeometry(
    [
      [-1.36, 0.38],
      [-1.1, 0.72],
      [-0.55, 0.56],
      [0.35, 0.56],
      [1.15, 0.76],
      [1.18, 0.36],
    ],
    1.38,
    0.07,
    0.07,
  );
  const lowerTub = new THREE.Mesh(tubGeo, greenPaint);
  lowerTub.castShadow = true;
  chassisGroup.add(lowerTub);

  // Curved yellow front cowl & rear passenger shell
  const frontCowlGeo = createBeveledProfileGeometry(
    [
      [-1.38, 0.52],
      [-1.28, 1.12],
      [-0.86, 1.24],
      [-0.78, 0.62],
    ],
    1.04,
    0.08,
    0.08,
  );
  const nose = new THREE.Mesh(frontCowlGeo, yellowPaint);
  nose.castShadow = true;
  chassisGroup.add(nose);

  const rearBodyGeo = createBeveledProfileGeometry(
    [
      [0.12, 0.62],
      [0.24, 1.08],
      [1.12, 1.18],
      [1.16, 0.62],
    ],
    1.42,
    0.07,
    0.07,
  );
  const rearBox = new THREE.Mesh(rearBodyGeo, yellowPaint);
  rearBox.castShadow = true;
  chassisGroup.add(rearBox);

  // Curved front wheel fender
  const fender = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, 0.34, 16, 1, false, 0, Math.PI),
    yellowPaint,
  );
  fender.rotation.z = Math.PI / 2;
  fender.position.set(0, 0.34, -1.16);
  chassisGroup.add(fender);

  // Arched vinyl canopy roof
  const canopyGeo = createBeveledProfileGeometry(
    [
      [-0.96, 1.56],
      [-0.72, 1.84],
      [0.2, 1.88],
      [0.98, 1.78],
      [1.12, 1.22],
      [0.88, 1.22],
      [0.78, 1.66],
      [-0.65, 1.66],
      [-0.82, 1.46],
    ],
    1.42,
    0.06,
    0.08,
  );
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.castShadow = true;
  chassisGroup.add(canopy);

  // Curved front windshield frame & glass
  const windshield = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.62, 0.44, 14, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
    glassMat,
  );
  windshield.position.set(0, 1.38, -0.52);
  windshield.rotation.y = Math.PI;
  chassisGroup.add(windshield);

  // Canopy support pillars
  const pillarGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.72, 8);
  [
    [-0.62, 1.28, -0.78],
    [0.62, 1.28, -0.78],
    [-0.62, 1.28, 0.96],
    [0.62, 1.28, 0.96],
  ].forEach(([px, py, pz]) => {
    const p = new THREE.Mesh(pillarGeo, chromeMat);
    p.position.set(px, py, pz);
    chassisGroup.add(p);
  });

  // Curved tubular handlebar
  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.38, 1.12, -0.74),
    new THREE.Vector3(-0.14, 1.06, -0.82),
    new THREE.Vector3(0.14, 1.06, -0.82),
    new THREE.Vector3(0.38, 1.12, -0.74),
  ]);
  const handlebar = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 12, 0.025, 8, false), chromeMat);
  chassisGroup.add(handlebar);

  // Side mirrors (round pods)
  [-0.56, 0.56].forEach((mx) => {
    const mir = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 12), chromeMat);
    mir.rotation.x = Math.PI / 2;
    mir.position.set(mx, 1.3, -0.92);
    chassisGroup.add(mir);
  });

  // Headlamp bezel & bulb
  const lampBezel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 16), chromeMat);
  lampBezel.position.set(0, 0.86, -1.4);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), headlightMat);
  lamp.scale.set(1, 1, 0.45);
  lamp.position.set(0, 0.86, -1.39);
  chassisGroup.add(lampBezel, lamp);

  // Curved rear bumper
  const bumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 1.25, 6, 10), chromeMat);
  bumper.rotation.z = Math.PI / 2;
  bumper.position.set(0, 0.36, 1.22);
  chassisGroup.add(bumper);

  const tlMat = makeTailLightMaterial();
  const tailLights = [-0.56, 0.56].map((tx) => {
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.12, 4, 8), tlMat);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(tx, 0.56, 1.2);
    chassisGroup.add(tl);
    return tl;
  });

  const decalPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 0.44),
    new THREE.MeshStandardMaterial({ map: textures.hornOkPlease, roughness: 0.45 }),
  );
  decalPlate.position.set(0, 0.84, 1.19);
  chassisGroup.add(decalPlate);

  const plates = attachVehicleLicensePlates(
    chassisGroup,
    [0, 0.62, -1.39],
    [0, 0.48, 1.24],
    0.44,
    0.13,
  );

  const wFront = makeWheel(0.28, 0.18, 0xfbbf24);
  wFront.position.set(0, 0.28, -1.16);
  const wRL = makeWheel(0.29, 0.2, 0xfbbf24);
  wRL.position.set(-0.74, 0.29, 0.78);
  const wRR = makeWheel(0.29, 0.2, 0xfbbf24);
  wRR.position.set(0.74, 0.29, 0.78);
  group.add(wFront, wRL, wRR);

  const driverPuppet = createSeatedDriver(0xea580c, 0.14);
  driverPuppet.position.set(0, 0.78, -0.34);
  chassisGroup.add(driverPuppet);

  addShadowDisc(group, textures, 2.1, 3.0);
  const underglowMesh = addNeonUnderglow(group, textures, 3.4, 4.4);
  const headlightPoolMesh = addHeadlightGroundPool(group, textures, -1.4);

  return {
    group,
    chassisGroup,
    driverPuppet,
    exteriorCabinParts: [windshield],
    firstPersonParts: [],
    driverEyePos: new THREE.Vector3(0, 1.44, -0.26),
    wheels: [wFront, wRL, wRR],
    wheelRims: [
      wFront.userData.rimRig as WheelRimRig,
      wRL.userData.rimRig as WheelRimRig,
      wRR.userData.rimRig as WheelRimRig,
    ],
    primaryPaintMat: yellowPaint,
    secondaryPaintMat: greenPaint,
    underglowMesh,
    licensePlateCanvas: plates.licensePlateCanvas,
    licensePlateTexture: plates.licensePlateTexture,
    tailLights,
    headlightPoolMesh,
    kind: 'auto',
    name: 'Bajaj Auto-Rickshaw',
    halfWidth: 0.84,
    halfLength: 1.42,
    maxSpeed: 29,
    accel: 24,
    turnRate: 2.8,
  };
}

export function createKaaliPeeliTaxi(textures: ProceduralTextures): VehicleRig {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const blackPaint = new THREE.MeshPhysicalMaterial({
    color: 0x16161a,
    roughness: 0.18,
    metalness: 0.48,
    clearcoat: 0.96,
    clearcoatRoughness: 0.06,
  });
  const yellowRoofMat = new THREE.MeshPhysicalMaterial({
    color: 0xfacc15,
    roughness: 0.22,
    metalness: 0.3,
    clearcoat: 0.92,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.14,
    metalness: 0.94,
  });
  const glassMat = makeTintedGlassMaterial();
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef9c3,
    emissive: 0xfef08a,
    emissiveIntensity: 1.9,
  });

  // Sculpted classic 3-box sedan lower body (hood, beltline, trunk)
  const lowerHullGeo = createBeveledProfileGeometry(
    [
      [-1.92, 0.32],
      [-1.88, 0.72],
      [-1.78, 0.82],
      [-0.86, 0.88],
      [1.18, 0.88],
      [1.82, 0.8],
      [1.9, 0.34],
    ],
    1.76,
    0.09,
    0.09,
  );
  const hull = new THREE.Mesh(lowerHullGeo, blackPaint);
  hull.castShadow = true;
  chassisGroup.add(hull);

  // Sleek sloped yellow cabin greenhouse
  const cabinGeo = createBeveledProfileGeometry(
    [
      [-0.92, 0.86],
      [-0.56, 1.38],
      [0.72, 1.38],
      [1.16, 0.86],
    ],
    1.48,
    0.07,
    0.08,
  );
  const cabin = new THREE.Mesh(cabinGeo, yellowRoofMat);
  cabin.castShadow = true;
  chassisGroup.add(cabin);

  // Inset tinted glass wrap
  const glassGeo = createBeveledProfileGeometry(
    [
      [-0.94, 0.9],
      [-0.58, 1.31],
      [0.7, 1.31],
      [1.14, 0.9],
    ],
    1.51,
    0.03,
    0.04,
  );
  const windshield = new THREE.Mesh(glassGeo, glassMat);
  chassisGroup.add(windshield);

  // Wheel arch fender flares
  [-0.86, 0.86].forEach((fx) => {
    addWheelFenderArc(chassisGroup, fx, 0.35, -1.18, 0.42, 0.14, blackPaint);
    addWheelFenderArc(chassisGroup, fx, 0.35, 1.18, 0.42, 0.14, blackPaint);
  });

  // Side mirrors (teardrop pods)
  [-0.92, 0.92].forEach((mx) => {
    const mir = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), chromeMat);
    mir.scale.set(1.1, 0.75, 1.3);
    mir.position.set(mx, 0.92, -0.76);
    chassisGroup.add(mir);
  });

  // Tubular chrome bumpers & exhaust
  const frontBumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 1.66, 6, 12), chromeMat);
  frontBumper.rotation.z = Math.PI / 2;
  frontBumper.position.set(0, 0.34, -1.94);
  const rearBumper = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 1.66, 6, 12), chromeMat);
  rearBumper.rotation.z = Math.PI / 2;
  rearBumper.position.set(0, 0.34, 1.92);
  chassisGroup.add(frontBumper, rearBumper);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.32, 10), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(-0.55, 0.26, 1.94);
  chassisGroup.add(exhaust);

  // Tubular roof luggage rack + TAXI pod
  const rackCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-0.56, 1.44, -0.25),
      new THREE.Vector3(0.56, 1.44, -0.25),
      new THREE.Vector3(0.56, 1.44, 0.65),
      new THREE.Vector3(-0.56, 1.44, 0.65),
    ],
    true,
  );
  const carrier = new THREE.Mesh(new THREE.TubeGeometry(rackCurve, 24, 0.03, 8, true), chromeMat);
  chassisGroup.add(carrier);

  const taxiPod = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.11, 0.38, 6, 10),
    new THREE.MeshStandardMaterial({
      map: textures.taxiSign,
      emissive: 0xfacc15,
      emissiveIntensity: 0.75,
    }),
  );
  taxiPod.rotation.z = Math.PI / 2;
  taxiPod.position.set(0, 1.49, -0.45);
  chassisGroup.add(taxiPod);

  // Round chrome-ringed headlamps
  [-0.6, 0.6].forEach((lx) => {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 8, 16), chromeMat);
    bezel.position.set(lx, 0.62, -1.9);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), lampMat);
    l.scale.set(1, 1, 0.45);
    l.position.set(lx, 0.62, -1.89);
    chassisGroup.add(bezel, l);
  });

  const tlMat = makeTailLightMaterial();
  const tailLights = [-0.64, 0.64].map((tx) => {
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), tlMat);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(tx, 0.64, 1.88);
    chassisGroup.add(tl);
    return tl;
  });

  const plates = attachVehicleLicensePlates(
    chassisGroup,
    [0, 0.46, -1.96],
    [0, 0.56, 1.94],
    0.54,
    0.15,
  );

  const positions: [number, number, number][] = [
    [-0.86, 0.33, -1.18],
    [0.86, 0.33, -1.18],
    [-0.86, 0.33, 1.18],
    [0.86, 0.33, 1.18],
  ];
  const wheels = positions.map(([x, y, z]) => {
    const w = makeWheel(0.33, 0.22, 0xe5e7eb);
    w.position.set(x, y, z);
    group.add(w);
    return w;
  });

  const driverPuppet = createSeatedDriver(0xea580c, 0.06);
  driverPuppet.position.set(0.32, 0.66, 0.02);
  chassisGroup.add(driverPuppet);

  const cockpit = createCarCockpitDash(0.32, 0.9, -0.62, 1.48);
  chassisGroup.add(cockpit.group);

  addShadowDisc(group, textures, 2.5, 4.4);
  const underglowMesh = addNeonUnderglow(group, textures, 4.2, 6.2);
  const headlightPoolMesh = addHeadlightGroundPool(group, textures, -1.9);

  return {
    group,
    chassisGroup,
    driverPuppet,
    exteriorCabinParts: [cabin, windshield],
    firstPersonParts: [cockpit.group],
    steeringWheel: cockpit.steeringWheel,
    driverEyePos: new THREE.Vector3(0.32, 1.24, -0.02),
    wheels,
    wheelRims: wheels.map((w) => w.userData.rimRig as WheelRimRig),
    primaryPaintMat: blackPaint,
    secondaryPaintMat: yellowRoofMat,
    underglowMesh,
    licensePlateCanvas: plates.licensePlateCanvas,
    licensePlateTexture: plates.licensePlateTexture,
    tailLights,
    headlightPoolMesh,
    kind: 'taxi',
    name: 'Black & Yellow Taxi',
    halfWidth: 0.96,
    halfLength: 1.95,
    maxSpeed: 36,
    accel: 28,
    turnRate: 2.35,
  };
}

export function createDesiSUV(textures: ProceduralTextures): VehicleRig {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const crimsonMat = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    roughness: 0.2,
    metalness: 0.5,
    clearcoat: 0.95,
  });
  const matteBlack = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.85,
    metalness: 0.1,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xd6d3d1,
    roughness: 0.16,
    metalness: 0.92,
  });
  const glassMat = makeTintedGlassMaterial();
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 2.0,
  });

  // Sculpted rugged SUV body with chamfered hood & flared fenders
  const bodyGeo = createBeveledProfileGeometry(
    [
      [-1.95, 0.42],
      [-1.92, 1.04],
      [-0.78, 1.1],
      [1.82, 1.12],
      [1.92, 0.45],
    ],
    1.88,
    0.09,
    0.09,
  );
  const body = new THREE.Mesh(bodyGeo, crimsonMat);
  body.castShadow = true;
  chassisGroup.add(body);

  // Raked cabin top
  const roofGeo = createBeveledProfileGeometry(
    [
      [-0.74, 1.08],
      [-0.46, 1.72],
      [1.54, 1.72],
      [1.76, 1.08],
    ],
    1.68,
    0.08,
    0.08,
  );
  const roof = new THREE.Mesh(roofGeo, matteBlack);
  roof.castShadow = true;
  chassisGroup.add(roof);

  const glassGeo = createBeveledProfileGeometry(
    [
      [-0.76, 1.12],
      [-0.48, 1.62],
      [1.48, 1.62],
      [1.7, 1.12],
    ],
    1.71,
    0.03,
    0.04,
  );
  const glass = new THREE.Mesh(glassGeo, glassMat);
  chassisGroup.add(glass);

  // Flared fender arches
  [-0.96, 0.96].forEach((fx) => {
    addWheelFenderArc(chassisGroup, fx, 0.42, -1.24, 0.49, 0.2, matteBlack);
    addWheelFenderArc(chassisGroup, fx, 0.42, 1.24, 0.49, 0.2, matteBlack);
  });

  // Tubular steel bullbar
  const bullbar = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 1.4, 6, 12), matteBlack);
  bullbar.rotation.z = Math.PI / 2;
  bullbar.position.set(0, 0.56, -2.02);
  chassisGroup.add(bullbar);

  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.28, 4, 8), chromeMat);
    slat.position.set(i * 0.22, 0.84, -1.96);
    chassisGroup.add(slat);
  }

  [-0.7, 0.7].forEach((lx) => {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 16), chromeMat);
    bezel.position.set(lx, 0.84, -1.96);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), lampMat);
    l.scale.set(1, 1, 0.45);
    l.position.set(lx, 0.84, -1.95);
    chassisGroup.add(bezel, l);
  });

  const tlMat = makeTailLightMaterial();
  const tailLights = [-0.74, 0.74].map((tx) => {
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.14, 4, 8), tlMat);
    tl.position.set(tx, 0.84, 1.94);
    chassisGroup.add(tl);
    return tl;
  });

  const spare = makeWheel(0.36, 0.24, 0x78716c);
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 0.95, 2.04);
  chassisGroup.add(spare);

  const plates = attachVehicleLicensePlates(
    chassisGroup,
    [0, 0.45, -2.05],
    [0, 0.47, 1.96],
    0.54,
    0.15,
  );

  const positions: [number, number, number][] = [
    [-0.98, 0.4, -1.24],
    [0.98, 0.4, -1.24],
    [-0.98, 0.4, 1.24],
    [0.98, 0.4, 1.24],
  ];
  const wheels = positions.map(([x, y, z]) => {
    const w = makeWheel(0.4, 0.28, 0x78716c);
    w.position.set(x, y, z);
    group.add(w);
    return w;
  });

  const driverPuppet = createSeatedDriver(0xea580c, 0.05);
  driverPuppet.position.set(0.36, 0.9, 0.08);
  chassisGroup.add(driverPuppet);

  const cockpit = createCarCockpitDash(0.36, 1.12, -0.54, 1.62);
  chassisGroup.add(cockpit.group);

  addShadowDisc(group, textures, 2.7, 4.5);
  const headlightPoolMesh = addHeadlightGroundPool(group, textures, -1.95);

  return {
    group,
    chassisGroup,
    driverPuppet,
    exteriorCabinParts: [roof, glass],
    firstPersonParts: [cockpit.group],
    steeringWheel: cockpit.steeringWheel,
    driverEyePos: new THREE.Vector3(0.36, 1.48, 0.04),
    wheels,
    licensePlateCanvas: plates.licensePlateCanvas,
    licensePlateTexture: plates.licensePlateTexture,
    tailLights,
    headlightPoolMesh,
    kind: 'suv',
    name: 'Desi 4x4 Thar',
    halfWidth: 1.08,
    halfLength: 2.02,
    maxSpeed: 42,
    accel: 32,
    turnRate: 2.25,
  };
}

export function createPoliceJeep(textures: ProceduralTextures): VehicleRig {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.2,
    metalness: 0.42,
    clearcoat: 0.92,
  });
  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.36,
    metalness: 0.3,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.92,
  });
  const glassMat = makeTintedGlassMaterial();
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 1.9,
  });

  // Sculpted patrol SUV body
  const hullGeo = createBeveledProfileGeometry(
    [
      [-1.94, 0.34],
      [-1.9, 0.94],
      [-0.8, 1.0],
      [1.78, 1.02],
      [1.92, 0.36],
    ],
    1.86,
    0.09,
    0.09,
  );
  const hull = new THREE.Mesh(hullGeo, whiteMat);
  hull.castShadow = true;
  chassisGroup.add(hull);

  // Navy side accent band
  const stripeGeo = createBeveledProfileGeometry(
    [
      [-1.88, 0.56],
      [-1.84, 0.78],
      [1.86, 0.78],
      [1.88, 0.56],
    ],
    1.89,
    0.03,
    0.03,
  );
  const stripe = new THREE.Mesh(stripeGeo, navyMat);
  chassisGroup.add(stripe);

  const cabinGeo = createBeveledProfileGeometry(
    [
      [-0.78, 0.98],
      [-0.46, 1.56],
      [1.46, 1.56],
      [1.72, 0.98],
    ],
    1.64,
    0.07,
    0.08,
  );
  const cabin = new THREE.Mesh(cabinGeo, whiteMat);
  cabin.castShadow = true;
  chassisGroup.add(cabin);

  const glassGeo = createBeveledProfileGeometry(
    [
      [-0.8, 1.02],
      [-0.48, 1.48],
      [1.42, 1.48],
      [1.68, 1.02],
    ],
    1.67,
    0.03,
    0.04,
  );
  const glass = new THREE.Mesh(glassGeo, glassMat);
  chassisGroup.add(glass);

  [-0.92, 0.92].forEach((fx) => {
    addWheelFenderArc(chassisGroup, fx, 0.36, -1.2, 0.45, 0.16, navyMat);
    addWheelFenderArc(chassisGroup, fx, 0.36, 1.2, 0.45, 0.16, navyMat);
  });

  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.28),
    new THREE.MeshStandardMaterial({ map: textures.policeSign, roughness: 0.4 }),
  );
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(0, 1.03, -1.25);
  chassisGroup.add(plate);

  [-0.64, 0.64].forEach((lx) => {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.024, 8, 16), chromeMat);
    bezel.position.set(lx, 0.72, -1.94);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), lampMat);
    l.scale.set(1, 1, 0.45);
    l.position.set(lx, 0.72, -1.93);
    chassisGroup.add(bezel, l);
  });

  const tlMat = makeTailLightMaterial();
  const tailLights = [-0.68, 0.68].map((tx) => {
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), tlMat);
    tl.rotation.z = Math.PI / 2;
    tl.position.set(tx, 0.72, 1.94);
    chassisGroup.add(tl);
    return tl;
  });

  // Capsule lightbar pods
  const beaconRed = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, 0.32, 6, 10),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.2,
    }),
  );
  beaconRed.rotation.z = Math.PI / 2;
  beaconRed.position.set(-0.28, 1.62, 0.05);

  const beaconBlue = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, 0.32, 6, 10),
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 2.2,
    }),
  );
  beaconBlue.rotation.z = Math.PI / 2;
  beaconBlue.position.set(0.28, 1.62, 0.05);
  chassisGroup.add(beaconRed, beaconBlue);

  const positions: [number, number, number][] = [
    [-0.92, 0.36, -1.2],
    [0.92, 0.36, -1.2],
    [-0.92, 0.36, 1.2],
    [0.92, 0.36, 1.2],
  ];
  const wheels = positions.map(([x, y, z]) => {
    const w = makeWheel(0.36, 0.24, 0xcbd5e1);
    w.position.set(x, y, z);
    group.add(w);
    return w;
  });

  const driverPuppet = createSeatedDriver(0x1e3a8a, 0.05);
  driverPuppet.position.set(0.34, 0.82, 0.06);
  chassisGroup.add(driverPuppet);

  const cockpit = createCarCockpitDash(0.34, 1.04, -0.56, 1.58);
  chassisGroup.add(cockpit.group);

  addShadowDisc(group, textures, 2.5, 4.4);
  const headlightPoolMesh = addHeadlightGroundPool(group, textures, -1.95);

  return {
    group,
    chassisGroup,
    driverPuppet,
    exteriorCabinParts: [cabin, glass],
    firstPersonParts: [cockpit.group],
    steeringWheel: cockpit.steeringWheel,
    driverEyePos: new THREE.Vector3(0.34, 1.38, 0.02),
    wheels,
    tailLights,
    headlightPoolMesh,
    beaconRed,
    beaconBlue,
    kind: 'police',
    name: 'Mumbai Police PCR',
    halfWidth: 1.02,
    halfLength: 1.98,
    maxSpeed: 39,
    accel: 30,
    turnRate: 2.45,
  };
}

export function createPoliceSUV(textures: ProceduralTextures): VehicleRig {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const navyArmorMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.24,
    metalness: 0.56,
    clearcoat: 0.88,
  });
  const whiteStripeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.35,
    clearcoat: 0.9,
  });
  const matteSteelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.35,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    roughness: 0.16,
    metalness: 0.92,
  });
  const glassMat = makeTintedGlassMaterial();
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfef08a,
    emissiveIntensity: 2.2,
  });

  // Heavy tactical SUV armored hull
  const hullGeo = createBeveledProfileGeometry(
    [
      [-2.06, 0.42],
      [-2.02, 1.08],
      [-0.84, 1.16],
      [1.88, 1.18],
      [2.02, 0.46],
    ],
    2.0,
    0.09,
    0.09,
  );
  const hull = new THREE.Mesh(hullGeo, navyArmorMat);
  hull.castShadow = true;
  chassisGroup.add(hull);

  // Crisp white tactical police door stripe
  const stripeGeo = createBeveledProfileGeometry(
    [
      [-1.98, 0.64],
      [-1.94, 0.88],
      [1.94, 0.88],
      [1.96, 0.64],
    ],
    2.03,
    0.03,
    0.03,
  );
  const stripe = new THREE.Mesh(stripeGeo, whiteStripeMat);
  chassisGroup.add(stripe);

  // Tall armored cabin + tinted windows
  const cabinGeo = createBeveledProfileGeometry(
    [
      [-0.8, 1.14],
      [-0.5, 1.82],
      [1.64, 1.82],
      [1.86, 1.14],
    ],
    1.78,
    0.08,
    0.08,
  );
  const cabin = new THREE.Mesh(cabinGeo, navyArmorMat);
  cabin.castShadow = true;
  chassisGroup.add(cabin);

  const glassGeo = createBeveledProfileGeometry(
    [
      [-0.82, 1.18],
      [-0.52, 1.72],
      [1.58, 1.72],
      [1.8, 1.18],
    ],
    1.81,
    0.03,
    0.04,
  );
  const glass = new THREE.Mesh(glassGeo, glassMat);
  chassisGroup.add(glass);

  // Heavy flared fender arches
  [-1.02, 1.02].forEach((fx) => {
    addWheelFenderArc(chassisGroup, fx, 0.42, -1.32, 0.52, 0.22, matteSteelMat);
    addWheelFenderArc(chassisGroup, fx, 0.42, 1.32, 0.52, 0.22, matteSteelMat);
  });

  // Reinforced front ram-bar + grille slats
  const ramBarMain = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 1.66, 6, 12), matteSteelMat);
  ramBarMain.rotation.z = Math.PI / 2;
  ramBarMain.position.set(0, 0.6, -2.14);
  const ramBarTop = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 1.32, 6, 10), chromeMat);
  ramBarTop.rotation.z = Math.PI / 2;
  ramBarTop.position.set(0, 0.92, -2.12);
  chassisGroup.add(ramBarMain, ramBarTop);

  // Hood Police insignia plate
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.25, 0.32),
    new THREE.MeshStandardMaterial({ map: textures.policeSign, roughness: 0.38 }),
  );
  plate.rotation.x = -Math.PI / 2;
  plate.position.set(0, 1.19, -1.36);
  chassisGroup.add(plate);

  // Quad headlights + bezels
  [-0.74, 0.74].forEach((lx) => {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.026, 8, 16), chromeMat);
    bezel.position.set(lx, 0.88, -2.06);
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), lampMat);
    l.scale.set(1, 1, 0.45);
    l.position.set(lx, 0.88, -2.05);
    chassisGroup.add(bezel, l);
  });

  const tlMat = makeTailLightMaterial();
  const tailLights = [-0.78, 0.78].map((tx) => {
    const tl = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.16, 4, 8), tlMat);
    tl.position.set(tx, 0.9, 2.04);
    chassisGroup.add(tl);
    return tl;
  });

  // Heavy tactical roof rack + wide red/blue strobe lightbar
  const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 1.85), matteSteelMat);
  roofRack.position.set(0, 1.86, 0.56);
  chassisGroup.add(roofRack);

  const beaconRed = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.095, 0.42, 6, 10),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.5,
    }),
  );
  beaconRed.rotation.z = Math.PI / 2;
  beaconRed.position.set(-0.34, 1.93, -0.05);

  const beaconBlue = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.095, 0.42, 6, 10),
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 2.5,
    }),
  );
  beaconBlue.rotation.z = Math.PI / 2;
  beaconBlue.position.set(0.34, 1.93, -0.05);
  chassisGroup.add(beaconRed, beaconBlue);

  // Rear-mounted spare tire
  const spare = makeWheel(0.38, 0.25, 0x334155);
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 1.0, 2.14);
  chassisGroup.add(spare);

  const positions: [number, number, number][] = [
    [-1.04, 0.42, -1.32],
    [1.04, 0.42, -1.32],
    [-1.04, 0.42, 1.32],
    [1.04, 0.42, 1.32],
  ];
  const wheels = positions.map(([x, y, z]) => {
    const w = makeWheel(0.42, 0.29, 0x475569);
    w.position.set(x, y, z);
    group.add(w);
    return w;
  });

  const driverPuppet = createSeatedDriver(0x0f172a, 0.05);
  driverPuppet.position.set(0.38, 0.96, 0.06);
  chassisGroup.add(driverPuppet);

  const cockpit = createCarCockpitDash(0.38, 1.18, -0.58, 1.72);
  chassisGroup.add(cockpit.group);

  addShadowDisc(group, textures, 2.85, 4.7);
  const headlightPoolMesh = addHeadlightGroundPool(group, textures, -2.08);

  return {
    group,
    chassisGroup,
    driverPuppet,
    exteriorCabinParts: [cabin, glass],
    firstPersonParts: [cockpit.group],
    steeringWheel: cockpit.steeringWheel,
    driverEyePos: new THREE.Vector3(0.38, 1.54, 0.02),
    wheels,
    tailLights,
    headlightPoolMesh,
    beaconRed,
    beaconBlue,
    kind: 'police_suv',
    name: 'Tactical Police SUV',
    halfWidth: 1.12,
    halfLength: 2.08,
    maxSpeed: 43,
    accel: 33,
    turnRate: 2.35,
  };
}

export function createCruiserBike(textures: ProceduralTextures): VehicleRig {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    roughness: 0.14,
    metalness: 0.94,
  });
  const tankMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f766e,
    roughness: 0.18,
    metalness: 0.55,
    clearcoat: 0.96,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: 0x451a03,
    roughness: 0.85,
  });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfde047,
    emissiveIntensity: 2.0,
  });

  // Sculpted cylindrical V-engine & crankcase
  const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.38, 14), chromeMat);
  engine.position.set(0, 0.48, 0);
  engine.castShadow = true;
  chassisGroup.add(engine);

  // Teardrop fuel tank via LatheGeometry
  const tankPts = [
    new THREE.Vector2(0.01, -0.34),
    new THREE.Vector2(0.16, -0.26),
    new THREE.Vector2(0.22, -0.05),
    new THREE.Vector2(0.18, 0.2),
    new THREE.Vector2(0.08, 0.34),
    new THREE.Vector2(0.01, 0.36),
  ];
  const tankGeo = new THREE.LatheGeometry(tankPts, 18);
  tankGeo.rotateX(Math.PI / 2);
  const tank = new THREE.Mesh(tankGeo, tankMat);
  tank.scale.set(1.05, 0.78, 1.0);
  tank.position.set(0, 0.86, -0.22);
  tank.castShadow = true;
  chassisGroup.add(tank);

  // Contoured leather capsule saddle
  const seat = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.42, 6, 12), seatMat);
  seat.rotation.x = Math.PI / 2;
  seat.scale.set(1.1, 0.7, 1.0);
  seat.position.set(0, 0.76, 0.38);
  chassisGroup.add(seat);

  // Swept tubular frame + front fork tubes + curved exhaust
  const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8), chromeMat);
  forkL.position.set(-0.1, 0.66, -0.58);
  forkL.rotation.x = 0.34;
  const forkR = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.78, 8), chromeMat);
  forkR.position.set(0.1, 0.66, -0.58);
  forkR.rotation.x = 0.34;
  chassisGroup.add(forkL, forkR);

  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.16, 0.48, -0.18),
    new THREE.Vector3(0.22, 0.3, 0.15),
    new THREE.Vector3(0.24, 0.32, 0.88),
  ]);
  const exhaust = new THREE.Mesh(new THREE.TubeGeometry(exhaustCurve, 14, 0.048, 8, false), chromeMat);
  chassisGroup.add(exhaust);

  const handleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.36, 1.04, -0.48),
    new THREE.Vector3(-0.16, 1.0, -0.56),
    new THREE.Vector3(0.16, 1.0, -0.56),
    new THREE.Vector3(0.36, 1.04, -0.48),
  ]);
  const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 12, 0.024, 8, false), chromeMat);
  chassisGroup.add(handle);

  // Round headlamp shell + lens
  const lampShell = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), chromeMat);
  lampShell.position.set(0, 0.88, -0.7);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), lampMat);
  lamp.scale.set(1, 1, 0.5);
  lamp.position.set(0, 0.88, -0.78);
  chassisGroup.add(lampShell, lamp);

  // Curved fenders
  addWheelFenderArc(chassisGroup, 0, 0.34, -0.72, 0.38, 0.14, tankMat);
  addWheelFenderArc(chassisGroup, 0, 0.34, 0.72, 0.38, 0.16, tankMat);

  const tlMat = makeTailLightMaterial();
  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), tlMat);
  tailLight.position.set(0, 0.72, 0.82);
  chassisGroup.add(tailLight);

  const wFront = makeWheel(0.32, 0.14, 0xe5e7eb);
  wFront.position.set(0, 0.32, -0.72);
  const wRear = makeWheel(0.32, 0.16, 0xe5e7eb);
  wRear.position.set(0, 0.32, 0.72);
  group.add(wFront, wRear);

  const driverPuppet = createSeatedDriver(0xea580c, 0.34);
  driverPuppet.position.set(0, 0.76, 0.24);
  chassisGroup.add(driverPuppet);

  addShadowDisc(group, textures, 1.0, 2.2);
  const headlightPoolMesh = addHeadlightGroundPool(group, textures, -0.8);

  return {
    group,
    chassisGroup,
    driverPuppet,
    exteriorCabinParts: [],
    firstPersonParts: [],
    driverEyePos: new THREE.Vector3(0, 1.4, 0.22),
    wheels: [wFront, wRear],
    tailLights: [tailLight],
    headlightPoolMesh,
    kind: 'bullet',
    name: 'Royal Cruiser 350',
    halfWidth: 0.45,
    halfLength: 1.08,
    maxSpeed: 45,
    accel: 38,
    turnRate: 3.1,
  };
}

export function createVehicleByKind(
  kind: VehicleKind,
  textures: ProceduralTextures,
): VehicleRig {
  switch (kind) {
    case 'auto':
      return createAutoRickshaw(textures);
    case 'taxi':
      return createKaaliPeeliTaxi(textures);
    case 'suv':
      return createDesiSUV(textures);
    case 'bullet':
      return createCruiserBike(textures);
    case 'police':
      return createPoliceJeep(textures);
    case 'police_suv':
      return createPoliceSUV(textures);
  }
}

export interface CharacterVariantOptions {
  isDeliveryRider?: boolean;
  isShirtless?: boolean;
  skinTone?: number;
}

export function createPlayerCharacter(
  textures: ProceduralTextures,
  jacketColor = 0xea580c,
  options?: CharacterVariantOptions,
): CharacterRig {
  const group = new THREE.Group();
  const isDeliveryRider = Boolean(options?.isDeliveryRider);
  const isShirtless = Boolean(options?.isShirtless) && !isDeliveryRider;
  const resolvedJacket = isDeliveryRider ? 0xfacc15 : jacketColor;

  const skinMat = new THREE.MeshStandardMaterial({
    color: options?.skinTone ?? 0xa16a46,
    roughness: 0.62,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: resolvedJacket,
    roughness: 0.46,
  });
  const torsoMat = isShirtless ? skinMat : jacketMat;
  const jeansMat = new THREE.MeshStandardMaterial({
    color: isShirtless ? 0x3b3530 : 0x1e293b,
    roughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.78 });

  // Sculpted Torso Capsule + Jacket Collar
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.34, 8, 16), torsoMat);
  torso.scale.set(1.18, 1.0, 0.74);
  torso.position.set(0, 1.18, 0);
  torso.castShadow = true;
  group.add(torso);

  if (!isShirtless) {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 14), jacketMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.48, 0);
    group.add(collar);
  }

  // Delivery Rider Backpack Box (bright yellow insulated thermal bag with black trim)
  if (isDeliveryRider) {
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.65 });
    const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.34), bagMat);
    bag.position.set(0, 1.24, 0.29);
    bag.castShadow = true;
    const bagTrim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.36), trimMat);
    bagTrim.position.set(0, 1.42, 0.29);
    const bagStripe = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.03), trimMat);
    bagStripe.position.set(0, 1.22, 0.46);
    group.add(bag, bagTrim, bagStripe);
  }

  // Pelvis / Waistband
  const pelvis = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), jeansMat);
  pelvis.scale.set(1.1, 0.65, 0.76);
  pelvis.position.set(0, 0.88, 0);
  group.add(pelvis);

  // Neck & Smooth Spherical Head + Beard Stubble + Hair / Delivery Helmet
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.12, 10), skinMat);
  neck.position.set(0, 1.52, 0);
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.175, 16, 14), skinMat);
  head.scale.set(0.92, 1.06, 0.96);
  head.position.set(0, 1.72, 0);
  head.castShadow = true;
  group.add(head);

  // Subtle jaw beard stubble band facing forward (-Z)
  const beard = new THREE.Mesh(
    new THREE.SphereGeometry(0.168, 14, 8, Math.PI * 1.15, Math.PI * 0.7, Math.PI * 0.54, Math.PI * 0.38),
    hairMat,
  );
  beard.position.set(0, 1.69, -0.008);
  group.add(beard);

  if (isDeliveryRider) {
    const helmetMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.26,
      metalness: 0.12,
    });
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
      helmetMat,
    );
    helmet.position.set(0, 1.75, 0.01);
    helmet.castShadow = true;
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.188, 0.188, 0.075, 14, 1, false, -Math.PI * 0.36, Math.PI * 0.72),
      hairMat,
    );
    visor.position.set(0, 1.74, -0.015);
    visor.rotation.y = Math.PI;
    group.add(helmet, visor);
  } else {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.184, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.position.set(0, 1.74, 0.015);
    hair.rotation.x = 0.16;
    group.add(hair);

    const shades = new THREE.Mesh(
      new THREE.CylinderGeometry(0.165, 0.165, 0.06, 14, 1, false, -Math.PI * 0.32, Math.PI * 0.64),
      hairMat,
    );
    shades.position.set(0, 1.73, -0.015);
    shades.rotation.y = Math.PI;
    group.add(shades);
  }

  // Smooth Capsule Arms with shoulder & hand spheres
  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.44, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), torsoMat);
    pivot.add(shoulder);

    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.34, 6, 12), torsoMat);
    sleeve.position.y = -0.22;
    sleeve.castShadow = true;
    pivot.add(sleeve);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.062, 10, 8), skinMat);
    hand.position.y = -0.45;
    pivot.add(hand);

    group.add(pivot);
    return pivot;
  };
  const leftArm = makeArm(-0.29);
  const rightArm = makeArm(0.29);

  // Smooth Capsule Legs with rounded sneakers
  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.84, 0);

    const legMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.092, 0.48, 6, 12), jeansMat);
    legMesh.position.y = -0.34;
    legMesh.castShadow = true;
    pivot.add(legMesh);

    const shoe = new THREE.Mesh(new THREE.CapsuleGeometry(0.078, 0.13, 6, 10), shoeMat);
    shoe.rotation.x = Math.PI / 2;
    shoe.position.set(0, -0.75, -0.04);
    pivot.add(shoe);

    group.add(pivot);
    return pivot;
  };
  const leftLeg = makeLeg(-0.12);
  const rightLeg = makeLeg(0.12);

  // Composite 3D Weapons attached to rightArm hand socket (pointing forward along -Z when arm is raised)
  const gunSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.85 });
  const woodStockMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
  const rpgTubeMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55, metalness: 0.3 });
  const warheadMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.4, metalness: 0.45 });

  // 1. 9mm Pistol (3 parts)
  const pistolGroup = new THREE.Group();
  const pGrip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.06), hairMat);
  pGrip.position.set(0, -0.05, 0.03);
  pGrip.rotation.x = 0.2;
  const pSlide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.24), gunSteelMat);
  pSlide.position.set(0, 0.02, -0.06);
  const pBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.07, 8), gunSteelMat);
  pBarrel.rotation.x = Math.PI / 2;
  pBarrel.position.set(0, 0.02, -0.19);
  pistolGroup.add(pGrip, pSlide, pBarrel);
  pistolGroup.position.set(0, -0.46, -0.02);
  pistolGroup.rotation.x = Math.PI / 2;
  pistolGroup.visible = false;
  rightArm.add(pistolGroup);

  // 2. AK-47 Rifle (5 parts)
  const rifleGroup = new THREE.Group();
  const rStock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.26), woodStockMat);
  rStock.position.set(0, -0.02, 0.22);
  const rReceiver = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.085, 0.34), gunSteelMat);
  rReceiver.position.set(0, 0.01, -0.06);
  const rMag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.2, 0.075), gunSteelMat);
  rMag.position.set(0, -0.12, -0.12);
  rMag.rotation.x = -0.26;
  const rHandguard = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.24), woodStockMat);
  rHandguard.position.set(0, 0.01, -0.34);
  const rBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.32, 8), gunSteelMat);
  rBarrel.rotation.x = Math.PI / 2;
  rBarrel.position.set(0, 0.02, -0.58);
  rifleGroup.add(rStock, rReceiver, rMag, rHandguard, rBarrel);
  rifleGroup.position.set(0, -0.45, -0.02);
  rifleGroup.rotation.x = Math.PI / 2;
  rifleGroup.visible = false;
  rightArm.add(rifleGroup);

  // 3. RPG-7 Launcher (4 parts)
  const rpgGroup = new THREE.Group();
  const rpgTube = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 1.05, 12), rpgTubeMat);
  rpgTube.rotation.x = Math.PI / 2;
  rpgTube.position.set(0, 0.04, -0.14);
  const rpgGuard = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.38, 12), woodStockMat);
  rpgGuard.rotation.x = Math.PI / 2;
  rpgGuard.position.set(0, 0.04, -0.06);
  const rpgExhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.082, 0.18, 12), gunSteelMat);
  rpgExhaust.rotation.x = Math.PI / 2;
  rpgExhaust.position.set(0, 0.04, 0.44);
  const rpgWarhead = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.28, 10), warheadMat);
  rpgWarhead.rotation.x = -Math.PI / 2;
  rpgWarhead.position.set(0, 0.04, -0.78);
  rpgGroup.add(rpgTube, rpgGuard, rpgExhaust, rpgWarhead);
  rpgGroup.position.set(0.02, -0.44, -0.02);
  rpgGroup.rotation.x = Math.PI / 2;
  rpgGroup.visible = false;
  rightArm.add(rpgGroup);

  addShadowDisc(group, textures, 0.9, 0.9);

  return {
    group,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    weaponMeshes: {
      pistol: pistolGroup,
      rifle: rifleGroup,
      rpg: rpgGroup,
    },
  };
}

export function createStuntRamp(): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(7.5, 0);
  shape.lineTo(7.5, 2.2);
  shape.quadraticCurveTo(3.8, 0.75, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 4.4,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(-2.2, 0, 3.75);

  const rampMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    roughness: 0.42,
    metalness: 0.3,
  });
  const mesh = new THREE.Mesh(geo, rampMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const strip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.07, 3.8, 4, 8),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.4,
    }),
  );
  strip.rotation.z = Math.PI / 2;
  strip.position.set(0, 2.22, -3.45);
  group.add(strip);

  return group;
}

export function createChaiTapri(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.25, metalness: 0.85 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 });

  const counterGeo = createBeveledProfileGeometry(
    [
      [-0.7, 0],
      [-0.7, 1.05],
      [0.7, 1.05],
      [0.7, 0],
    ],
    3.2,
    0.05,
    0.05,
  );
  const counter = new THREE.Mesh(counterGeo, woodMat);
  counter.castShadow = true;
  group.add(counter);

  const kettle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.36, 12), metalMat);
  kettle.position.set(-0.7, 1.24, 0.1);
  group.add(kettle);

  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(3.1, 0.72, 0.14),
    new THREE.MeshStandardMaterial({
      map: textures.shopSigns[0],
      emissiveMap: textures.shopSigns[0],
      emissive: 0xffffff,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    }),
  );
  sign.position.set(0, 2.55, 0.65);
  group.add(sign);

  const roofGeo = createBeveledProfileGeometry(
    [
      [-1.05, 0],
      [-1.05, 0.16],
      [1.05, 0.16],
      [1.05, 0],
    ],
    3.6,
    0.05,
    0.05,
  );
  const roof = new THREE.Mesh(roofGeo, canopyMat);
  roof.position.set(0, 2.2, 0.1);
  roof.rotation.x = 0.12;
  roof.castShadow = true;
  group.add(roof);

  [-1.45, 1.45].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.25, 8), metalMat);
    post.position.set(px, 1.125, -0.58);
    group.add(post);
  });

  return group;
}

export interface BarricadeRig {
  group: THREE.Group;
  beaconRed: THREE.Mesh;
  beaconBlue: THREE.Mesh;
}

export function createPoliceBarricade(textures: ProceduralTextures): BarricadeRig {
  const group = new THREE.Group();

  const yellowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    roughness: 0.45,
    metalness: 0.15,
  });
  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x1e3a8a,
    roughness: 0.42,
    metalness: 0.25,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.35,
    metalness: 0.8,
  });
  const coneMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.55,
  });

  // Heavy double-rail beveled barrier across lane (~7.2m wide)
  const railProfile = new THREE.Shape();
  railProfile.moveTo(-0.22, 0);
  railProfile.lineTo(0.22, 0);
  railProfile.lineTo(0.16, 0.42);
  railProfile.lineTo(-0.16, 0.42);
  railProfile.closePath();

  const railGeo = new THREE.ExtrudeGeometry(railProfile, {
    depth: 7.0,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  railGeo.translate(0, 0, -3.5);
  railGeo.rotateY(Math.PI / 2);

  const upperBeam = new THREE.Mesh(railGeo, yellowMat);
  upperBeam.position.set(0, 0.58, 0);
  upperBeam.castShadow = true;
  upperBeam.receiveShadow = true;
  group.add(upperBeam);

  // Navy lower skirt & chevron stripes
  const lowerBeam = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.24, 0.34), navyMat);
  lowerBeam.position.set(0, 0.32, 0);
  lowerBeam.castShadow = true;
  group.add(lowerBeam);

  // Police sign plaques on both faces
  const signMat = new THREE.MeshStandardMaterial({ map: textures.policeSign, roughness: 0.4 });
  [-0.24, 0.24].forEach((sz) => {
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.38), signMat);
    sign.position.set(0, 0.8, sz);
    if (sz < 0) sign.rotation.y = Math.PI;
    group.add(sign);
  });

  // Steel A-frame stanchion legs flush on ground y=0
  [-2.8, 0, 2.8].forEach((lx) => {
    [-0.26, 0.26].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 1.08, 8), steelMat);
      leg.position.set(lx, 0.52, lz);
      leg.rotation.x = lz > 0 ? -0.26 : 0.26;
      leg.castShadow = true;
      group.add(leg);
    });
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.92), steelMat);
    foot.position.set(lx, 0.03, 0);
    group.add(foot);
  });

  // Flanking orange traffic cones
  [-3.9, 3.9].forEach((cx) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.06, 0.42), steelMat);
    base.position.set(cx, 0.03, 0);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.62, 10), coneMat);
    cone.position.set(cx, 0.34, 0);
    cone.castShadow = true;
    group.add(base, cone);
  });

  // Flashing red & blue strobe beacons on top ends
  const beaconRed = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.09, 0.14, 6, 10),
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.5,
    }),
  );
  beaconRed.position.set(-2.8, 1.12, 0);

  const beaconBlue = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.09, 0.14, 6, 10),
    new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x3b82f6,
      emissiveIntensity: 2.5,
    }),
  );
  beaconBlue.position.set(2.8, 1.12, 0);
  group.add(beaconRed, beaconBlue);

  return { group, beaconRed, beaconBlue };
}

export interface ResprayGarageRig {
  group: THREE.Group;
  padRing: THREE.Mesh;
  neonCyanMat: THREE.MeshStandardMaterial;
  neonPinkMat: THREE.MeshStandardMaterial;
}

export function createResprayGarage(textures: ProceduralTextures): ResprayGarageRig {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x262930,
    roughness: 0.78,
    metalness: 0.14,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.56,
    metalness: 0.42,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.44,
    metalness: 0.65,
  });
  const neonCyanMat = new THREE.MeshStandardMaterial({
    color: 0x06e6ff,
    emissive: 0x06e6ff,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const neonPinkMat = new THREE.MeshStandardMaterial({
    color: 0xff2e93,
    emissive: 0xff2e93,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });

  // Concrete workshop floor slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.14, 10.6), concreteMat);
  slab.position.set(0, 0.07, 1.2);
  slab.receiveShadow = true;
  group.add(slab);

  // Open-front garage bay walls (Back at z = -3.4, Sides at x = ±5.1)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.4, 0.65), wallMat);
  backWall.position.set(0, 2.2, -3.4);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  [-5.1, 5.1].forEach((wx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.4, 6.2), wallMat);
    sideWall.position.set(wx, 2.2, -0.5);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
  });

  // Roof canopy extending over the drive-in bay
  const roof = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.42, 7.6), roofMat);
  roof.position.set(0, 4.6, -0.1);
  roof.castShadow = true;
  group.add(roof);

  // Glowing Desi Customs fascia signboard above the bay entrance
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(9.4, 1.55, 0.28),
    new THREE.MeshStandardMaterial({
      map: textures.garageSign,
      emissiveMap: textures.garageSign,
      emissive: 0xffffff,
      emissiveIntensity: 0.88,
      roughness: 0.25,
    }),
  );
  sign.position.set(0, 5.45, 3.55);
  group.add(sign);

  // Neon cyan & magenta trim bars framing the drive-in entrance
  const topNeon = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.16, 0.18), neonCyanMat);
  topNeon.position.set(0, 4.42, 3.72);
  group.add(topNeon);

  [-5.1, 5.1].forEach((px, idx) => {
    const vertNeon = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 4.1, 0.18),
      idx === 0 ? neonCyanMat : neonPinkMat,
    );
    vertNeon.position.set(px, 2.15, 2.62);
    group.add(vertNeon);
  });

  // Interior workshop props (red tool chest & spare alloy tire rack against back wall)
  const chestMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.55 });
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.25, 0.8), chestMat);
  chest.position.set(-3.2, 0.68, -2.55);
  chest.castShadow = true;
  group.add(chest);

  const spareTireMat = new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.85 });
  const alloyDisplayMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.92,
    roughness: 0.14,
  });
  [0, 1, 2].forEach((i) => {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.13, 8, 16), spareTireMat);
    tire.position.set(2.4 + i * 0.72, 0.48, -2.55);
    const alloy = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.18, 14), alloyDisplayMat);
    alloy.rotation.x = Math.PI / 2;
    alloy.position.copy(tire.position);
    group.add(tire, alloy);
  });

  // Glowing drive-in service bay ring on the floor (z = +3.5 local)
  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(2.35, 2.78, 32),
    new THREE.MeshBasicMaterial({
      color: 0x06e6ff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    }),
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(0, 0.16, 3.5);
  group.add(padRing);

  return { group, padRing, neonCyanMat, neonPinkMat };
}

export function createGhatTempleShrine(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xe7d9c4,
    normalMap: textures.paverNormal,
    roughness: 0.72,
  });
  const sandstoneMat = new THREE.MeshStandardMaterial({
    color: 0xc9966b,
    normalMap: textures.paverNormal,
    roughness: 0.74,
  });
  const terracottaMat = new THREE.MeshStandardMaterial({
    color: 0xb4533c,
    roughness: 0.7,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    metalness: 0.78,
    roughness: 0.25,
  });
  const innerGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.85,
    roughness: 0.4,
  });

  // Stepped Stone Plinth
  const plinthA = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.45, 5.6), stoneMat);
  plinthA.position.y = 0.225;
  plinthA.castShadow = true;
  plinthA.receiveShadow = true;
  const plinthB = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.42, 4.8), sandstoneMat);
  plinthB.position.y = 0.66;
  plinthB.castShadow = true;
  plinthB.receiveShadow = true;
  group.add(plinthA, plinthB);

  // Sanctum Back Core + Corner Carved Pillars
  const sanctum = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 2.6), stoneMat);
  sanctum.position.y = 2.12;
  sanctum.castShadow = true;
  sanctum.receiveShadow = true;
  const doorwayGlow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.75, 0.14), innerGlowMat);
  doorwayGlow.position.set(0, 1.8, 1.32);
  group.add(sanctum, doorwayGlow);

  const corners: [number, number][] = [
    [-1.9, -1.9],
    [1.9, -1.9],
    [-1.9, 1.9],
    [1.9, 1.9],
  ];
  corners.forEach(([px, pz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.55, 8), sandstoneMat);
    col.position.set(px, 2.12, pz);
    col.castShadow = true;
    group.add(col);
  });

  // Chhajja Eave Cornice + Stepped Nagara Shikhara Spire
  const eave = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.36, 4.6), terracottaMat);
  eave.position.y = 3.55;
  eave.castShadow = true;
  group.add(eave);

  const spireTiers: [number, number, number][] = [
    [3.5, 0.9, 4.18],
    [2.75, 0.95, 5.1],
    [2.05, 0.95, 6.02],
    [1.35, 0.95, 6.94],
  ];
  spireTiers.forEach(([w, h, y], idx) => {
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.42, w * 0.56, h, 4),
      idx % 2 === 0 ? stoneMat : sandstoneMat,
    );
    tier.rotation.y = Math.PI / 4;
    tier.position.y = y;
    tier.castShadow = true;
    group.add(tier);
  });

  // Amalaka Disk + Gold Kalasha Finial + Saffron Temple Flag
  const amalaka = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.26, 12), terracottaMat);
  amalaka.position.y = 7.52;
  const kalasha = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.85, 10), goldMat);
  kalasha.position.y = 8.05;
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.25, 6), goldMat);
  flagPole.position.set(0.35, 8.2, 0);
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.34, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 }),
  );
  flag.position.set(0.68, 8.65, 0);
  group.add(amalaka, kalasha, flagPole, flag);

  return group;
}

export function createGhatUmbrella(canopyColor = 0xea580c): THREE.Group {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x78502b, roughness: 0.85 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: canopyColor,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.8 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.25, 10), baseMat);
  base.position.y = 0.125;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 2.75, 8), poleMat);
  pole.position.y = 1.4;
  pole.castShadow = true;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.68, 8, 1, true), canopyMat);
  canopy.position.y = 2.65;
  canopy.castShadow = true;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), poleMat);
  finial.position.y = 3.02;

  group.add(base, pole, canopy, finial);
  return group;
}

export function createGhatBoat(hullColor = 0x7c2d12, trimColor = 0xf59e0b): THREE.Group {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: hullColor, roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.62 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.85 });

  // Tapered curved boat hull
  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.42, 4.4, 8), hullMat);
  hull.rotation.x = Math.PI / 2;
  hull.scale.set(1.25, 1.0, 0.48);
  hull.position.y = 0.14;
  hull.castShadow = true;
  group.add(hull);

  // Painted gunwale rim & bow/stern stems
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 3.6), trimMat);
  rim.position.y = 0.34;
  group.add(rim);

  [-0.9, 0.15, 1.0].forEach((bz) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 0.28), woodMat);
    bench.position.set(0, 0.38, bz);
    group.add(bench);
  });

  // Resting bamboo oar
  const oarShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.8, 6), woodMat);
  oarShaft.rotation.z = Math.PI / 2 - 0.14;
  oarShaft.rotation.y = 0.25;
  oarShaft.position.set(0.25, 0.46, 0.1);
  group.add(oarShaft);

  return group;
}

export function createStreetThelaCart(canopyColor = 0x0284c7): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x78502b, roughness: 0.86 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.65, metalness: 0.6 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: canopyColor,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  // Pushcart wooden deck & side rails
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.25), woodMat);
  deck.position.y = 0.78;
  deck.castShadow = true;
  deck.receiveShadow = true;
  group.add(deck);

  [-0.58, 0.58].forEach((rz) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.06), woodMat);
    rail.position.set(0, 0.92, rz);
    group.add(rail);
  });

  // Four spoke cart wheels
  [
    [-0.78, -0.66],
    [0.78, -0.66],
    [-0.78, 0.66],
    [0.78, 0.66],
  ].forEach(([wx, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.07, 12), ironMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(wx, 0.32, wz);
    wheel.castShadow = true;
    group.add(wheel);
  });

  // Colorful produce / snack crates (Mango gold, Tomato red, Chili green)
  const produceColors = [0xfacc15, 0xef4444, 0x22c55e, 0xf97316];
  produceColors.forEach((col, idx) => {
    const mound = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 }),
    );
    mound.scale.set(1.25, 0.68, 1.45);
    mound.position.set(-0.68 + idx * 0.45, 0.94, 0);
    group.add(mound);
  });

  // Bamboo pole + Colorful Cart Parasol
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 1.9, 6), woodMat);
  pole.position.set(0.25, 1.72, -0.2);
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.35, 0.52, 8, 1, true), canopyMat);
  canopy.position.set(0.25, 2.58, -0.2);
  canopy.castShadow = true;
  group.add(pole, canopy);

  return group;
}

export function createBazaarToran(spanWidth = 14): THREE.Group {
  const group = new THREE.Group();
  const cordMat = new THREE.MeshBasicMaterial({ color: 0x451a03 });
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-spanWidth * 0.5, 0.35, 0),
    new THREE.Vector3(-spanWidth * 0.25, -0.35, 0),
    new THREE.Vector3(0, -0.62, 0),
    new THREE.Vector3(spanWidth * 0.25, -0.35, 0),
    new THREE.Vector3(spanWidth * 0.5, 0.35, 0),
  ]);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.025, 4, false), cordMat);
  group.add(cord);

  const flagMats = [
    new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.65, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.65, side: THREE.DoubleSide }),
  ];

  const count = 13;
  const flagGeo = new THREE.ConeGeometry(0.18, 0.38, 3);
  flagGeo.rotateX(Math.PI);
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const pt = curve.getPoint(t);
    const flag = new THREE.Mesh(flagGeo, flagMats[i % flagMats.length]);
    flag.position.set(pt.x, pt.y - 0.19, pt.z);
    group.add(flag);
  }

  return group;
}

export function scorchVehicleWreck(rig: VehicleRig): void {
  rig.driverPuppet.visible = false;
  rig.headlightPoolMesh.visible = false;
  if (rig.underglowMesh) {
    rig.underglowMesh.visible = false;
  }
  if (rig.beaconRed) {
    (rig.beaconRed.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
  }
  if (rig.beaconBlue) {
    (rig.beaconBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
  }
  for (const tl of rig.tailLights) {
    const m = tl.material as THREE.MeshStandardMaterial;
    m.color.setHex(0x18181b);
    m.emissiveIntensity = 0;
  }

  if (rig.primaryPaintMat) {
    rig.primaryPaintMat.color.setHex(0x1c1917);
    rig.primaryPaintMat.roughness = 0.96;
    rig.primaryPaintMat.metalness = 0.14;
    rig.primaryPaintMat.clearcoat = 0;
    rig.primaryPaintMat.emissive.setHex(0x000000);
    rig.primaryPaintMat.emissiveIntensity = 0;
  }
  if (rig.secondaryPaintMat) {
    rig.secondaryPaintMat.color.setHex(0x27272a);
    rig.secondaryPaintMat.roughness = 0.95;
    rig.secondaryPaintMat.metalness = 0.14;
    rig.secondaryPaintMat.clearcoat = 0;
  }

  rig.chassisGroup.traverse((obj) => {
    if (obj.userData.isWreckFlame) return;
    if ((obj as THREE.Mesh).isMesh) {
      const m = (obj as THREE.Mesh).material;
      const mats = Array.isArray(m) ? m : [m];
      for (const mat of mats) {
        if (
          mat instanceof THREE.MeshStandardMaterial ||
          mat instanceof THREE.MeshPhysicalMaterial
        ) {
          mat.color.setHex(0x1f1c1a);
          mat.roughness = 0.96;
          mat.metalness = 0.15;
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }
  });

  if (!rig.chassisGroup.userData.wreckFlames) {
    const flameGroup = new THREE.Group();
    flameGroup.userData.isWreckFlame = true;

    const orangeFlameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.88,
    });
    const yellowFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.92,
    });

    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 7), orangeFlameMat);
    f1.position.set(0, 1.05, -0.55);
    f1.userData.isWreckFlame = true;

    const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.88, 7), yellowFlameMat);
    f2.position.set(-0.22, 0.95, -0.35);
    f2.userData.isWreckFlame = true;

    const f3 = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.95, 7), orangeFlameMat);
    f3.position.set(0.24, 0.98, 0.1);
    f3.userData.isWreckFlame = true;

    flameGroup.add(f1, f2, f3);
    rig.chassisGroup.add(flameGroup);
    rig.chassisGroup.userData.wreckFlames = flameGroup;
  } else {
    (rig.chassisGroup.userData.wreckFlames as THREE.Group).visible = true;
  }
}

export interface GunShopRig {
  group: THREE.Group;
  padRing: THREE.Mesh;
  neonRedMat: THREE.MeshStandardMaterial;
}

export function createGunShop(textures: ProceduralTextures): GunShopRig {
  const group = new THREE.Group();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x222022,
    roughness: 0.82,
    metalness: 0.14,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.58,
    metalness: 0.45,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.42,
    metalness: 0.68,
  });
  const neonRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.3,
    roughness: 0.15,
  });
  const neonAmberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
    roughness: 0.15,
  });
  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x374151,
    roughness: 0.34,
    metalness: 0.85,
  });

  // Tactical armory concrete slab
  const slab = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.14, 10.6), concreteMat);
  slab.position.set(0, 0.07, 1.2);
  slab.receiveShadow = true;
  group.add(slab);

  // Back & side fortified walls (open +Z front)
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(11.2, 4.4, 0.65), wallMat);
  backWall.position.set(0, 2.2, -3.4);
  backWall.castShadow = true;
  backWall.receiveShadow = true;
  group.add(backWall);

  [-5.1, 5.1].forEach((wx) => {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.75, 4.4, 6.2), wallMat);
    sideWall.position.set(wx, 2.2, -0.5);
    sideWall.castShadow = true;
    sideWall.receiveShadow = true;
    group.add(sideWall);
  });

  // Reinforced canopy roof
  const roof = new THREE.Mesh(new THREE.BoxGeometry(11.8, 0.42, 7.6), roofMat);
  roof.position.set(0, 4.6, -0.1);
  roof.castShadow = true;
  group.add(roof);

  // Glowing DESI ARMORY · GUN SHOP fascia signboard
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(9.4, 1.55, 0.28),
    new THREE.MeshStandardMaterial({
      map: textures.gunShopSign,
      emissiveMap: textures.gunShopSign,
      emissive: 0xffffff,
      emissiveIntensity: 0.92,
      roughness: 0.25,
    }),
  );
  sign.position.set(0, 5.45, 3.55);
  group.add(sign);

  // Neon crimson & tactical amber entrance bars
  const topNeon = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.16, 0.18), neonRedMat);
  topNeon.position.set(0, 4.42, 3.72);
  group.add(topNeon);

  [-5.1, 5.1].forEach((px, idx) => {
    const vertNeon = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 4.1, 0.18),
      idx === 0 ? neonRedMat : neonAmberMat,
    );
    vertNeon.position.set(px, 2.15, 2.62);
    group.add(vertNeon);
  });

  // Rooftop 3D Crossed-Rifles & Target Emblem above signboard
  const emblemGroup = new THREE.Group();
  emblemGroup.position.set(0, 7.05, 3.35);
  const ringHalo = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.09, 8, 24), neonAmberMat);
  emblemGroup.add(ringHalo);
  [-0.55, 0.55].forEach((angle) => {
    const barrel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.05, 0.16), gunmetalMat);
    barrel.rotation.z = angle;
    emblemGroup.add(barrel);
  });
  group.add(emblemGroup);

  // Interior Armory Counter & Weapon Rack Props
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.5, metalness: 0.4 });
  const counter = new THREE.Mesh(new THREE.BoxGeometry(6.8, 1.05, 0.9), counterMat);
  counter.position.set(0, 0.58, -1.35);
  counter.castShadow = true;
  group.add(counter);

  const crateMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.72 });
  [-3.2, -2.15, 2.4, 3.35].forEach((cx) => {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.62, 0.65), crateMat);
    crate.position.set(cx, 0.42, -2.55);
    crate.castShadow = true;
    group.add(crate);
  });

  // Mounted Wall Weapons Display
  [-1.8, 0, 1.8].forEach((rx) => {
    const rifleSilhouette = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.22, 0.12), gunmetalMat);
    rifleSilhouette.position.set(rx, 2.35, -3.0);
    group.add(rifleSilhouette);
  });

  // Rotating crimson walk-in service pad ring (z = +3.5 local)
  const padRing = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.65, 32),
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    }),
  );
  padRing.rotation.x = -Math.PI / 2;
  padRing.position.set(0, 0.16, 3.5);
  group.add(padRing);

  return { group, padRing, neonRedMat };
}

/**
 * Iconic Fort Kochi Chinese Fishing Net (Cheena Vala) cantilever teak frame + suspended dip net.
 * Local +Z extends out over the water.
 */
export function createChineseFishingNet(): THREE.Group {
  const group = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a21,
    roughness: 0.88,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0xd6c3a5,
    roughness: 0.92,
  });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.85,
    wireframe: true,
    transparent: true,
    opacity: 0.72,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x57534e,
    roughness: 0.9,
  });

  // Base support A-frame poles
  [-1.8, 1.8].forEach((px) => {
    const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.6, 8), woodMat);
    pier.position.set(px, 1.7, 0);
    pier.rotation.z = px > 0 ? 0.14 : -0.14;
    pier.castShadow = true;
    group.add(pier);
  });

  const crossbeam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.2, 8), woodMat);
  crossbeam.rotation.z = Math.PI / 2;
  crossbeam.position.set(0, 3.25, 0);
  group.add(crossbeam);

  // Long teak cantilever boom tilting toward +Z water
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 10.5, 8), woodMat);
  boom.rotation.x = Math.PI * 0.36;
  boom.position.set(0, 4.8, 2.8);
  boom.castShadow = true;
  group.add(boom);

  // Landward counterweight rope + heavy stones
  const counterRope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.2, 6), ropeMat);
  counterRope.position.set(0, 3.4, -1.9);
  const weight = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), stoneMat);
  weight.position.set(0, 1.35, -1.9);
  group.add(counterRope, weight);

  // Four spreader arms & suspended pyramid fishing net over water
  const hubY = 6.95;
  const hubZ = 7.45;
  const spreadOffsets: [number, number][] = [
    [-2.5, -2.2],
    [2.5, -2.2],
    [-2.5, 2.2],
    [2.5, 2.2],
  ];
  spreadOffsets.forEach(([sx, sz]) => {
    const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.2, 6), woodMat);
    spar.position.set(sx * 0.55, hubY - 1.2, hubZ + sz * 0.55);
    spar.lookAt(sx, hubY - 2.4, hubZ + sz);
    spar.rotateX(Math.PI / 2);
    group.add(spar);
  });

  const netMesh = new THREE.Mesh(new THREE.ConeGeometry(3.35, 2.6, 4, 4), netMat);
  netMesh.rotation.y = Math.PI / 4;
  netMesh.position.set(0, hubY - 2.75, hubZ);
  group.add(netMesh);

  return group;
}



