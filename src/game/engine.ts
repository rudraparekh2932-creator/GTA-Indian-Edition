import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { GunShopItemId, getGunShopItem } from './armory';
import { DesiAudioEngine } from './audio';
import { getCityConfig } from './cities';
import {
  BarricadeRig,
  CharacterRig,
  VehicleRig,
  applyVehicleLicensePlate,
  applyVehicleRespray,
  createPlayerCharacter,
  createPoliceBarricade,
  createVehicleByKind,
  scorchVehicleWreck,
} from './models';
import {
  AlloyRimStyleId,
  LICENSE_PLATE_FEE,
  NeonBodyColorId,
  getAlloyRimOption,
  getDefaultPlateForCity,
  getNeonBodyOption,
  normalizeLicensePlate,
} from './respray';
import { ProceduralTextures, createProceduralTextures } from './textures';
import {
  CameraViewMode,
  CityId,
  DeathCause,
  GamePhase,
  HudSnapshot,
  InputState,
  MinimapBlip,
  MissionInfo,
  VehicleKind,
  WeaponId,
  WeatherKind,
} from './types';
import { BoxCollider, CityWorld, buildCityWorld } from './world';

const GTA4ColorGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSaturation: { value: 1.07 },
    uShadowTint: { value: new THREE.Vector3(0.97, 0.99, 1.04) },
    uHighlightTint: { value: new THREE.Vector3(1.05, 1.02, 0.96) },
    uExposureBias: { value: 0.03 },
    uContrast: { value: 1.08 },
    uVignette: { value: 0.12 },
    uGrain: { value: 0.006 },
    uChroma: { value: 0.00045 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uSaturation;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uExposureBias;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChroma;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 dir = vUv - 0.5;
      float distSq = dot(dir, dir);

      // Subtle optical chromatic fringe
      float ca = uChroma * distSq;
      float r = texture2D(tDiffuse, vUv - dir * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv + dir * ca).b;
      vec3 col = vec3(r, g, b);

      // Crisp 4-tap unsharp micro-detail enhancement for sandstone masonry, water & vehicles
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 blur = (
        texture2D(tDiffuse, vUv + vec2(px.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv - vec2(px.x, 0.0)).rgb +
        texture2D(tDiffuse, vUv + vec2(0.0, px.y)).rgb +
        texture2D(tDiffuse, vUv - vec2(0.0, px.y)).rgb
      ) * 0.25;
      col += (col - blur) * 0.24;

      // Weather-adaptive saturation
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(luma), col, uSaturation);

      // Split toning: natural sunlit highlights & sky-cooled shadows
      col *= mix(uShadowTint, uHighlightTint, smoothstep(0.14, 0.86, luma));

      // Filmic contrast + exposure bias
      col = clamp((col - 0.5) * uContrast + 0.5 + uExposureBias, 0.0, 1.0);

      // Subtle camera sensor grain
      float grain = (hash12(vUv * 640.0 + fract(uTime * 17.3)) - 0.5) * uGrain;
      col += grain;

      // Gentle optical vignette
      float vig = smoothstep(0.86, 0.24, distSq * 1.32);
      col *= mix(1.0 - uVignette, 1.0, vig);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

const WEATHER_ORDER: WeatherKind[] = ['clear', 'dusk', 'monsoon', 'night'];
const WEATHER_LABELS: Record<WeatherKind, string> = {
  dusk: 'Dusk Overcast',
  clear: 'Clear Sunny',
  monsoon: 'Monsoon Rain',
  night: 'Foggy Night',
};

const CITY_ORDER: CityId[] = ['mumbai', 'delhi', 'ahmedabad', 'kochi'];
const CITY_LABELS: Record<CityId, string> = {
  mumbai: 'Mumbai',
  delhi: 'New Delhi',
  ahmedabad: 'Ahmedabad',
  kochi: 'Kochi',
};

const _camDesired = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dummy = new THREE.Object3D();

const WEAPON_ORDER: WeaponId[] = ['melee', 'pistol', 'rifle', 'rpg'];
const WEAPON_CONFIG: Record<
  WeaponId,
  {
    name: string;
    cooldown: number;
    damage: number;
    speed: number;
    range: number;
    color: number;
  }
> = {
  melee: { name: 'Fists', cooldown: 0.4, damage: 45, speed: 0, range: 2.8, color: 0xfef08a },
  pistol: { name: '9mm Pistol', cooldown: 0.32, damage: 55, speed: 82, range: 74, color: 0xfacc15 },
  rifle: { name: 'AK-47 Rifle', cooldown: 0.12, damage: 42, speed: 98, range: 96, color: 0xfb923c },
  rpg: { name: 'RPG Launcher', cooldown: 1.1, damage: 175, speed: 48, range: 116, color: 0xef4444 },
};

interface VehicleEntity {
  id: number;
  rig: VehicleRig;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  speed: number;
  prevSpeed: number;
  pitchTilt: number;
  rollTilt: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  wreckTimer: number;
  originalTraffic: boolean;
  fireCooldown: number;
  isTraffic: boolean;
  isPolice: boolean;
  aiAxis: 'x' | 'z';
  aiDir: 1 | -1;
  aiTurnCooldown: number;
  occupantDriven: boolean;
  bodyColorId: NeonBodyColorId;
  rimStyleId: AlloyRimStyleId;
  licensePlate: string;
}

interface PedestrianEntity {
  rig: CharacterRig;
  x: number;
  z: number;
  yaw: number;
  walkPhase: number;
  speed: number;
  turnTimer: number;
  alive: boolean;
  deadTimer: number;
  respawnTimer: number;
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
  scale: number;
  colorHex: number;
}

interface Projectile {
  active: boolean;
  fromPlayer: boolean;
  isRocket: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  life: number;
  maxLife: number;
  colorHex: number;
}

interface PoliceBarricade {
  rig: BarricadeRig;
  x: number;
  z: number;
  yaw: number;
  collider: BoxCollider;
  hp: number;
  destroyed: boolean;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function clampAngleDiff(a: number, b: number): number {
  let d = (b - a + Math.PI) % (Math.PI * 2);
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

export class MumbaiGameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private fxaaPass: ShaderPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private headlightSpot: THREE.SpotLight;
  private flashLight: THREE.PointLight;
  private celestialDisc: THREE.Mesh;
  private celestialHalo: THREE.Mesh;
  private skyDomeMat: THREE.MeshBasicMaterial;
  private sceneBgColor: THREE.Color;
  private sceneFog: THREE.FogExp2;
  private baseFogColor = new THREE.Color(0xb9d9f2);
  private lightningTint = new THREE.Color(0xc7dcff);
  private textures: ProceduralTextures;
  private world: CityWorld;
  private audio = new DesiAudioEngine();
  private isSoftwareGl: boolean;
  private isMobileDevice: boolean;
  private rainMesh: THREE.InstancedMesh;
  private rainMat: THREE.MeshBasicMaterial;
  private rainDrops: { x: number; y: number; z: number; speed: number }[] = [];
  private weather: WeatherKind = 'clear';
  private city: CityId = 'mumbai';
  private activeRainCount = 0;
  private rainSlant = 0.0;
  private rainSpeedMult = 1.0;
  private baseHemiIntensity = 1.22;
  private baseSunIntensity = 2.85;
  private lightningTimer = 5.5;
  private lightningFlash = 0;

  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private hudAccumulator = 0;
  private titleAngle = 0;

  private phase: GamePhase = 'title';
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onPhaseChange?: (phase: GamePhase) => void;
  private onContextLostChange?: (lost: boolean) => void;
  private onOpenAirportBoard?: () => void;
  private onToggleMap?: () => void;
  private onOpenGarage?: () => void;
  private onOpenGunShop?: () => void;

  private playerRig: CharacterRig;
  private playerX = -14;
  private playerY = 0;
  private playerZ = 14;
  private playerVy = 0;
  private playerYaw = Math.PI * 0.25;
  private playerWalkPhase = 0;
  private currentVehicle: VehicleEntity | null = null;
  private health = 100;
  private maxHealth = 100;
  private cash = 500;
  private wantedStars = 0;
  private wantedTimer = 0;
  private boostCharge = 100;
  private missionsCompleted = 0;
  private kills = 0;
  private weaponId: WeaponId = 'pistol';
  private weaponAmmo: Record<'pistol' | 'rifle' | 'rpg', number> = {
    pistol: 36,
    rifle: 90,
    rpg: 4,
  };
  private gunUpgrades: Record<'pistol' | 'rifle' | 'rpg', boolean> = {
    pistol: false,
    rifle: false,
    rpg: false,
  };
  private fireCooldown = 0;
  private meleeAnimTimer = 0;
  private recoilAnimTimer = 0;
  private deathCause: DeathCause | null = null;
  private drownDamageAcc = 0;
  private trafficHitCooldown = 0;
  private bannerText: string | null = null;
  private bannerTimer = 0;

  private hitstopTimer = 0;
  private shakeIntensity = 0;

  private mission: MissionInfo | null = null;
  private beaconGroup: THREE.Group;
  private beaconRing: THREE.Mesh;
  private beaconBeam: THREE.Mesh;

  private vehicles: VehicleEntity[] = [];
  private pedestrians: PedestrianEntity[] = [];
  private barricades: PoliceBarricade[] = [];
  private nextVehicleId = 1;

  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleColor = new THREE.Color();

  private projectiles: Projectile[] = [];
  private projectileMesh: THREE.InstancedMesh;
  private projectileColor = new THREE.Color();

  private keys = new Set<string>();
  private touchInput: InputState = {
    moveX: 0,
    moveY: 0,
    sprint: false,
    handbrake: false,
    boost: false,
    fire: false,
  };

  private cameraMode: CameraViewMode = 'third';
  private camOrbitYaw = 0;
  private camOrbitPitch = 0.24;
  private camZoom = 1.0;
  private isDraggingCam = false;
  private activeCamPointerId: number | null = null;
  private camLastX = 0;
  private camLastY = 0;
  private pointerMovedDist = 0;
  private camIdleTimer = 0;

  private handleKeyDown: (e: KeyboardEvent) => void;
  private handleKeyUp: (e: KeyboardEvent) => void;
  private handleBlur: () => void;
  private handleResize: () => void;
  private handlePointerDown: (e: PointerEvent) => void;
  private handlePointerMove: (e: PointerEvent) => void;
  private handlePointerUp: (e: PointerEvent) => void;
  private handleWheel: (e: WheelEvent) => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snap: HudSnapshot) => void,
    onPhaseChange?: (phase: GamePhase) => void,
    onContextLostChange?: (lost: boolean) => void,
    onOpenAirportBoard?: () => void,
    onToggleMap?: () => void,
    onOpenGarage?: () => void,
    onOpenGunShop?: () => void,
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onPhaseChange = onPhaseChange;
    this.onContextLostChange = onContextLostChange;
    this.onOpenAirportBoard = onOpenAirportBoard;
    this.onToggleMap = onToggleMap;
    this.onOpenGarage = onOpenGarage;
    this.onOpenGunShop = onOpenGunShop;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. Renderer setup with mobile-adaptive DPR
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(
      this.isSoftwareGl
        ? 1
        : Math.min(window.devicePixelRatio, this.isMobileDevice ? 1.25 : 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';
    container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.onContextLostChange?.(true);
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.onContextLostChange?.(false);
    });

    // 2. Scene, Sky Dome & Bright Sunlit Indian Afternoon Fog
    this.scene = new THREE.Scene();
    this.sceneBgColor = new THREE.Color(0xb9d9f2);
    this.scene.background = this.sceneBgColor;
    this.sceneFog = new THREE.FogExp2(0xb9d9f2, 0.0014);
    this.scene.fog = this.sceneFog;

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.2, 520);
    this.camera.position.set(-28, 16, 34);

    // 3. Textures & Bright Tropical Sky + Sandstone Bounce IBL Environment (for crisp water, glass & car reflections)
    this.textures = createProceduralTextures(this.renderer);
    const iblScene = new THREE.Scene();
    const iblSky = new THREE.Mesh(
      new THREE.SphereGeometry(40, 24, 14),
      new THREE.MeshBasicMaterial({ map: this.textures.skyClear, side: THREE.BackSide }),
    );
    const iblSunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(5.5, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb }),
    );
    iblSunDisc.position.set(28, 18, 22);
    const iblHorizonGlow = new THREE.Mesh(
      new THREE.TorusGeometry(28, 1.6, 6, 32),
      new THREE.MeshBasicMaterial({ color: 0x93c5fd }),
    );
    iblHorizonGlow.rotation.x = Math.PI / 2;
    iblHorizonGlow.position.y = 3.2;
    const iblGround = new THREE.Mesh(
      new THREE.CircleGeometry(38, 18),
      new THREE.MeshBasicMaterial({ color: 0xcab496 }),
    );
    iblGround.rotation.x = -Math.PI / 2;
    iblGround.position.y = -4;
    const iblWarmBounce = new THREE.Mesh(
      new THREE.TorusGeometry(24, 0.9, 6, 28),
      new THREE.MeshBasicMaterial({ color: 0xe6d2b5 }),
    );
    iblWarmBounce.rotation.x = Math.PI / 2;
    iblWarmBounce.position.y = -1.2;
    iblScene.add(iblSky, iblSunDisc, iblHorizonGlow, iblGround, iblWarmBounce);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(iblScene, 0.035).texture;
    pmrem.dispose();
    iblSky.geometry.dispose();
    (iblSky.material as THREE.Material).dispose();
    iblSunDisc.geometry.dispose();
    (iblSunDisc.material as THREE.Material).dispose();
    iblHorizonGlow.geometry.dispose();
    (iblHorizonGlow.material as THREE.Material).dispose();
    iblGround.geometry.dispose();
    (iblGround.material as THREE.Material).dispose();
    iblWarmBounce.geometry.dispose();
    (iblWarmBounce.material as THREE.Material).dispose();

    // 4. Sunlit Tropical Daylight Rig + Tight Player-Tracking Shadow Camera
    this.hemiLight = new THREE.HemisphereLight(0x8cc9ff, 0xd6bfa2, 1.22);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, 2.85);
    this.sunLight.position.set(95, 96, 75);
    this.sunLight.castShadow = !this.isSoftwareGl;
    const shadowRes = this.isMobileDevice ? 1024 : 2048;
    this.sunLight.shadow.mapSize.width = shadowRes;
    this.sunLight.shadow.mapSize.height = shadowRes;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 70;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.02;
    this.sunLight.shadow.radius = 2.2;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    this.rimLight.position.set(-70, 38, -75);
    this.scene.add(this.rimLight);

    // Dynamic vehicle headlight SpotLight (active when driving on GPU)
    this.headlightSpot = new THREE.SpotLight(0xfef08a, 58, 52, Math.PI / 4.8, 0.55, 1.45);
    this.headlightSpot.visible = false;
    this.scene.add(this.headlightSpot);
    this.scene.add(this.headlightSpot.target);

    // Pooled dynamic muzzle flash & explosion PointLight (zero runtime allocations)
    this.flashLight = new THREE.PointLight(0xffb74d, 0, 36, 1.65);
    this.scene.add(this.flashLight);

    // 5. Sky Dome, Atmospheric Sun/Moon Disc & City World
    this.skyDomeMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyClear,
      side: THREE.BackSide,
      fog: false,
    });
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(380, 28, 18),
      this.skyDomeMat,
    );
    this.scene.add(skyDome);

    this.celestialDisc = new THREE.Mesh(
      new THREE.SphereGeometry(14, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfffbeb, fog: false }),
    );
    this.celestialDisc.position.set(220, 138, 185);
    this.celestialHalo = new THREE.Mesh(
      new THREE.SphereGeometry(28, 18, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.28,
        fog: false,
        depthWrite: false,
      }),
    );
    this.celestialHalo.position.copy(this.celestialDisc.position);
    this.scene.add(this.celestialDisc, this.celestialHalo);

    this.world = buildCityWorld(this.scene, this.textures, this.city);
    const initSpawn = getCityConfig(this.city).spawnPos;
    this.playerX = initSpawn.x;
    this.playerZ = initSpawn.z;
    this.playerYaw = initSpawn.yaw;

    // Pooled rain streaks (resized dynamically via .count per weather preset)
    const maxRainCount = 280;
    const rainGeo = new THREE.BoxGeometry(0.025, 0.72, 0.025);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, this.rainMat, maxRainCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.count = this.activeRainCount;
    for (let i = 0; i < maxRainCount; i++) {
      this.rainDrops.push({
        x: (Math.random() - 0.5) * 44,
        y: Math.random() * 18,
        z: (Math.random() - 0.5) * 44,
        speed: 22 + Math.random() * 8,
      });
    }
    this.scene.add(this.rainMesh);

    // 6. Player Character
    this.playerRig = createPlayerCharacter(this.textures, 0xea580c);
    this.playerRig.group.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.group);

    // 7. Mission Beacon Mesh
    this.beaconGroup = new THREE.Group();
    this.beaconRing = new THREE.Mesh(
      new THREE.RingGeometry(2.1, 2.75, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      }),
    );
    this.beaconRing.rotation.x = -Math.PI / 2;
    this.beaconRing.position.y = 0.08;
    this.beaconBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(1.1, 1.8, 22, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.beaconBeam.position.y = 11;
    this.beaconGroup.add(this.beaconRing, this.beaconBeam);
    this.beaconGroup.visible = false;
    this.scene.add(this.beaconGroup);

    // 8. Pooled Particle System
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, 48);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < 48; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.5,
        scale: 1,
        colorHex: 0xfbbf24,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0.001, 0.001, 0.001);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);

    // 8b. Pooled Projectile Bolts & Rockets
    const projGeo = new THREE.BoxGeometry(0.14, 0.14, 0.78);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projectileMesh = new THREE.InstancedMesh(projGeo, projMat, 36);
    this.projectileMesh.frustumCulled = false;
    for (let i = 0; i < 36; i++) {
      this.projectiles.push({
        active: false,
        fromPlayer: true,
        isRocket: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        damage: 30,
        life: 0,
        maxLife: 1.5,
        colorHex: 0xfacc15,
      });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0.001, 0.001, 0.001);
      _dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.projectileMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.projectileMesh);

    this.syncEquippedWeaponVisual();

    // 9. Actors & Initial Mission
    this.spawnInitialWorldActors();
    this.assignNextMission();

    // 10. GTA IV Bloom + Sharpened Filmic Grading + FXAA Composer on GPU (skipped on Software WebGL)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      if (!this.isMobileDevice) {
        this.bloomPass = new UnrealBloomPass(
          new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
          0.44,
          0.56,
          0.76,
        );
        this.composer.addPass(this.bloomPass);
      }
      const pr = this.renderer.getPixelRatio();
      this.gradePass = new ShaderPass(GTA4ColorGradeShader);
      this.gradePass.uniforms.uResolution.value.set(width * pr, height * pr);
      this.composer.addPass(this.gradePass);
      this.composer.addPass(new OutputPass());
      this.fxaaPass = new ShaderPass(FXAAShader);
      this.fxaaPass.material.uniforms['resolution'].value.set(1 / (width * pr), 1 / (height * pr));
      this.composer.addPass(this.fxaaPass);
      this.applyWeatherPreset(this.weather, false);
      this.renderer.compile(this.scene, this.camera);
    } else {
      this.applyWeatherPreset(this.weather, false);
    }

    // 11. Input & Resize
    this.handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat) {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          if (this.phase === 'playing') this.pauseGame();
          else if (this.phase === 'paused') this.resumeGame();
        } else if ((e.code === 'Enter' || e.code === 'Space') && this.phase === 'title') {
          this.startGame();
        } else if (this.phase === 'playing') {
          if (e.code === 'KeyF' || e.code === 'KeyE') {
            this.toggleVehicleInteract();
          } else if (e.code === 'KeyG') {
            if (this.isAtAirportGate()) {
              this.openAirportBoard();
            }
          } else if (e.code === 'KeyB') {
            if (this.isAtGarageBay()) {
              this.openResprayGarage();
            }
          } else if (e.code === 'KeyK') {
            if (this.isAtGunShop()) {
              this.openGunShop();
            }
          } else if (e.code === 'KeyV' || e.code === 'KeyC') {
            this.toggleCameraMode();
          } else if (e.code === 'KeyT') {
            this.cycleWeather();
          } else if (e.code === 'KeyM') {
            this.openAirportBoard();
          } else if (e.code === 'KeyN') {
            this.handleBlur();
            this.onToggleMap?.();
          } else if (e.code === 'KeyH') {
            this.audio.unlock();
            this.audio.playHorn();
          } else if (e.code === 'Digit1') {
            this.setWeapon('melee');
          } else if (e.code === 'Digit2') {
            this.setWeapon('pistol');
          } else if (e.code === 'Digit3') {
            this.setWeapon('rifle');
          } else if (e.code === 'Digit4') {
            this.setWeapon('rpg');
          } else if (e.code === 'KeyQ') {
            this.cycleWeapon();
          } else if (e.code === 'KeyJ') {
            this.tryFireWeapon();
          }
        }
      }
      this.keys.add(e.code);
    };

    this.handleKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    this.handleBlur = () => {
      this.keys.clear();
      this.isDraggingCam = false;
      this.activeCamPointerId = null;
      this.renderer.domElement.style.cursor = 'grab';
      this.touchInput.moveX = 0;
      this.touchInput.moveY = 0;
      this.touchInput.sprint = false;
      this.touchInput.handbrake = false;
      this.touchInput.boost = false;
      this.touchInput.fire = false;
    };

    this.handlePointerDown = (e: PointerEvent) => {
      if (this.phase !== 'playing') return;
      if (this.activeCamPointerId !== null) return;
      this.activeCamPointerId = e.pointerId;
      this.isDraggingCam = true;
      this.camLastX = e.clientX;
      this.camLastY = e.clientY;
      this.pointerMovedDist = 0;
      this.camIdleTimer = 0;
      this.renderer.domElement.style.cursor = 'grabbing';
    };

    this.handlePointerMove = (e: PointerEvent) => {
      if (!this.isDraggingCam || e.pointerId !== this.activeCamPointerId) return;
      const dx = e.clientX - this.camLastX;
      const dy = e.clientY - this.camLastY;
      this.pointerMovedDist += Math.hypot(dx, dy);
      this.camLastX = e.clientX;
      this.camLastY = e.clientY;
      this.camIdleTimer = 0;

      if (this.cameraMode === 'first') {
        if (this.currentVehicle) {
          this.camOrbitYaw = THREE.MathUtils.clamp(this.camOrbitYaw - dx * 0.0058, -1.85, 1.85);
        } else {
          this.playerYaw -= dx * 0.0058;
          this.camOrbitYaw = 0;
        }
        this.camOrbitPitch = THREE.MathUtils.clamp(
          this.camOrbitPitch - dy * 0.0042,
          -0.38,
          0.42,
        );
      } else {
        this.camOrbitYaw -= dx * 0.0058;
        this.camOrbitPitch = THREE.MathUtils.clamp(
          this.camOrbitPitch + dy * 0.0046,
          0.05,
          0.78,
        );
      }
    };

    this.handlePointerUp = (e: PointerEvent) => {
      if (e.pointerId !== this.activeCamPointerId) return;
      const wasQuickClick =
        e.button === 0 && this.pointerMovedDist < 7 && this.phase === 'playing';
      this.isDraggingCam = false;
      this.activeCamPointerId = null;
      this.renderer.domElement.style.cursor = 'grab';
      if (wasQuickClick) {
        this.tryFireWeapon();
      }
    };

    this.handleWheel = (e: WheelEvent) => {
      if (this.phase !== 'playing' || this.cameraMode !== 'third') return;
      e.preventDefault();
      this.camZoom = THREE.MathUtils.clamp(this.camZoom + e.deltaY * 0.0008, 0.65, 1.48);
    };

    this.handleResize = () => {
      if (this.disposed) return;
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      const pr = this.renderer.getPixelRatio();
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
      this.composer?.setSize(w, h);
      this.bloomPass?.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));
      if (this.gradePass) {
        this.gradePass.uniforms.uResolution.value.set(w * pr, h * pr);
      }
      if (this.fxaaPass) {
        this.fxaaPass.material.uniforms['resolution'].value.set(1 / (w * pr), 1 / (h * pr));
      }
    };

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('wheel', this.handleWheel, { passive: false });

    this.applyWeatherPreset(this.weather, false);
    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private spawnVehicle(
    kind: VehicleKind,
    x: number,
    z: number,
    yaw: number,
    isTraffic: boolean,
    aiAxis: 'x' | 'z' = 'z',
    aiDir: 1 | -1 = 1,
  ): VehicleEntity {
    const rig = createVehicleByKind(kind, this.textures);
    rig.driverPuppet.visible = isTraffic;
    rig.group.position.set(x, 0, z);
    rig.group.rotation.y = yaw;
    this.scene.add(rig.group);
    const maxHp =
      kind === 'police_suv'
        ? 210
        : kind === 'police'
          ? 145
          : kind === 'suv'
            ? 120
            : kind === 'bullet'
              ? 75
              : kind === 'taxi'
                ? 95
                : 85;
    const vid = this.nextVehicleId++;
    const defaultPlate = getDefaultPlateForCity(this.city, vid);
    applyVehicleLicensePlate(rig, defaultPlate);

    const v: VehicleEntity = {
      id: vid,
      rig,
      x,
      y: 0,
      z,
      vy: 0,
      yaw,
      speed: isTraffic
        ? kind === 'police' || kind === 'police_suv'
          ? 14
          : 11 + (this.nextVehicleId % 4)
        : 0,
      prevSpeed: 0,
      pitchTilt: 0,
      rollTilt: 0,
      hp: maxHp,
      maxHp,
      destroyed: false,
      wreckTimer: 0,
      originalTraffic: isTraffic && kind !== 'police' && kind !== 'police_suv',
      fireCooldown: 1.0,
      isTraffic,
      isPolice: kind === 'police' || kind === 'police_suv',
      aiAxis,
      aiDir,
      aiTurnCooldown: 2,
      occupantDriven: false,
      bodyColorId: 'stock',
      rimStyleId: 'stock',
      licensePlate: defaultPlate,
    };
    this.vehicles.push(v);
    return v;
  }

  private spawnInitialWorldActors(): void {
    const cityCfg = getCityConfig(this.city);
    const sx = cityCfg.spawnPos.x;
    const sz = cityCfg.spawnPos.z;
    const parkedSpecs: [VehicleKind, number, number, number][] =
      this.city === 'delhi'
        ? [
            ['suv', sx - 7, sz + 7, Math.PI * 0.5],
            ['taxi', sx + 9, sz - 6, -Math.PI * 0.5],
            ['bullet', sx + 12, sz + 8, Math.PI * 0.15],
            ['auto', sx - 10, sz - 8, 0],
          ]
        : this.city === 'ahmedabad'
          ? [
              ['auto', sx - 6, sz + 5, Math.PI * 0.2],
              ['bullet', sx + 7, sz - 4, -Math.PI * 0.5],
              ['auto', sx + 10, sz + 6, Math.PI * 0.5],
              ['taxi', sx - 12, sz - 6, 0],
            ]
          : this.city === 'kochi'
            ? [
                ['auto', sx - 4, sz + 6, 0.25],
                ['suv', sx + 5, sz + 7, -Math.PI * 0.5],
                ['bullet', sx - 7, sz - 5, Math.PI * 0.4],
                ['taxi', sx + 8, sz - 6, Math.PI],
              ]
            : [
                ['auto', -22, 18, Math.PI * 0.15],
                ['taxi', -10, 26, -Math.PI * 0.5],
                ['suv', 18, 22, Math.PI * 0.5],
                ['bullet', -26, 4, 0],
              ];
    parkedSpecs.forEach(([kind, vx, vz, vyaw]) => {
      this.spawnVehicle(kind, vx, vz, vyaw, false);
    });

    // Airport Arrivals Pickup Lane vehicles waiting outside Terminal Forecourt
    const airPickupX = this.world.airportGate.x - 12;
    this.spawnVehicle('auto', airPickupX, 16, Math.PI * 0.5, false);
    this.spawnVehicle(this.city === 'delhi' ? 'suv' : 'taxi', airPickupX, -16, Math.PI * 0.5, false);

    const rx = this.world.roadCoordsX;
    const rz = this.world.roadCoordsZ;
    const cityTrafficKinds: VehicleKind[] =
      this.city === 'delhi'
        ? ['suv', 'taxi', 'suv', 'bullet', 'taxi', 'auto', 'suv', 'taxi', 'bullet', 'suv']
        : this.city === 'ahmedabad'
          ? ['auto', 'bullet', 'auto', 'taxi', 'auto', 'bullet', 'suv', 'auto', 'taxi', 'auto']
          : this.city === 'kochi'
            ? ['auto', 'suv', 'bullet', 'auto', 'taxi', 'auto', 'suv', 'bullet', 'auto', 'taxi']
            : ['auto', 'taxi', 'auto', 'suv', 'taxi', 'auto', 'taxi', 'auto', 'bullet', 'suv'];
    const trafficSpecs: [VehicleKind, number, number, 'x' | 'z', 1 | -1][] = [
      [cityTrafficKinds[0], rx[1], (rz[0] + rz[1]) * 0.5, 'z', 1],
      [cityTrafficKinds[1], rx[1], (rz[2] + rz[3]) * 0.5, 'z', -1],
      [cityTrafficKinds[2], rx[2], -12, 'z', 1],
      [cityTrafficKinds[3], rx[2], rz[2] + 24, 'z', -1],
      [cityTrafficKinds[4], rx[0], (rz[0] + rz[1]) * 0.5, 'z', 1],
      [cityTrafficKinds[5], rx[3], 12, 'z', -1],
      [cityTrafficKinds[6], (rx[0] + rx[1]) * 0.5, rz[2], 'x', 1],
      [cityTrafficKinds[7], (rx[2] + rx[3]) * 0.5, rz[1], 'x', -1],
      [cityTrafficKinds[8], -18, rz[3], 'x', 1],
      [cityTrafficKinds[9], (rx[2] + rx[3]) * 0.5, rz[0], 'x', -1],
    ];

    trafficSpecs.forEach(([kind, x, z, axis, dir]) => {
      const yaw =
        axis === 'z' ? (dir === 1 ? Math.PI : 0) : dir === 1 ? -Math.PI / 2 : Math.PI / 2;
      this.spawnVehicle(
        kind,
        x + (axis === 'z' ? dir * 2.5 : 0),
        z + (axis === 'x' ? dir * 2.5 : 0),
        yaw,
        true,
        axis,
        dir,
      );
    });

    const jacketColors = [0x3b82f6, 0xfacc15, 0xd6d3d1, 0x0ea5e9, 0x10b981, 0xf97316];
    const minPedX = this.world.westWaterX !== null ? this.world.westWaterX + 12 : this.world.bounds.minX + 12;
    const maxPedZ = this.world.waterZ - 14;
    const totalPeds = 20;
    for (let i = 0; i < totalPeds; i++) {
      const isDeliveryRider = i === 0 || i === 5 || i === 10 || i === 16;
      const isShirtless = i === 3 || i === 9 || i === 15;
      const rig = createPlayerCharacter(
        this.textures,
        jacketColors[i % jacketColors.length],
        { isDeliveryRider, isShirtless },
      );
      const angle = (i / totalPeds) * Math.PI * 2;
      const px = THREE.MathUtils.clamp(
        Math.cos(angle) * (18 + (i % 5) * 16),
        minPedX,
        rx[3] + 12,
      );
      const pz = THREE.MathUtils.clamp(
        Math.sin(angle) * (16 + (i % 4) * 18),
        rz[0] - 12,
        maxPedZ,
      );
      rig.group.position.set(px, 0, pz);
      this.scene.add(rig.group);
      this.pedestrians.push({
        rig,
        x: px,
        z: pz,
        yaw: angle,
        walkPhase: i * 0.7,
        speed: isDeliveryRider ? 2.8 : 2.3 + (i % 3) * 0.4,
        turnTimer: 2 + (i % 4),
        alive: true,
        deadTimer: 0,
        respawnTimer: 0,
      });
    }
  }

  private assignNextMission(): void {
    const marks = this.world.landmarks;
    const idxA = Math.floor(Math.random() * marks.length);
    let idxB = Math.floor(Math.random() * marks.length);
    if (idxB === idxA) idxB = (idxA + 1) % marks.length;
    const pickup = marks[idxA];
    const dropoff = marks[idxB];
    const dist = Math.hypot(dropoff.x - pickup.x, dropoff.z - pickup.z);
    const reward = Math.round(400 + dist * 4.5);

    this.mission = {
      title: this.world.missionTitle,
      pickupLabel: pickup.name,
      dropoffLabel: dropoff.name,
      stage: 'pickup',
      reward,
      distanceMeters: Math.round(Math.hypot(pickup.x - this.playerX, pickup.z - this.playerZ)),
      targetX: pickup.x,
      targetZ: pickup.z,
    };
    this.beaconGroup.position.set(pickup.x, 0, pickup.z);
    this.beaconGroup.visible = true;
  }

  private disposeGroupResources(group: THREE.Object3D): void {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else if (m.material) {
          m.material.dispose();
        }
      }
    });
  }

  private clearWorldActors(): void {
    if (this.currentVehicle) {
      this.currentVehicle.occupantDriven = false;
      this.currentVehicle = null;
    }
    this.headlightSpot.visible = false;
    for (const v of this.vehicles) {
      v.rig.licensePlateTexture?.dispose();
      this.disposeGroupResources(v.rig.group);
      this.scene.remove(v.rig.group);
    }
    this.vehicles = [];
    for (const p of this.pedestrians) {
      this.disposeGroupResources(p.rig.group);
      this.scene.remove(p.rig.group);
    }
    this.pedestrians = [];
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].active = false;
      _dummy.position.set(0, -50, 0);
      _dummy.scale.set(0.001, 0.001, 0.001);
      _dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.projectileMesh.instanceMatrix.needsUpdate = true;
    this.clearBarricades();
  }

  private clearBarricades(): void {
    for (const b of this.barricades) {
      this.disposeGroupResources(b.rig.group);
      this.scene.remove(b.rig.group);
    }
    this.barricades = [];
  }

  private isAtAirportGate(): boolean {
    return (
      Math.hypot(
        this.playerX - this.world.airportGate.x,
        this.playerZ - this.world.airportGate.z,
      ) < 9.5
    );
  }

  private isAtGarageBay(): boolean {
    return (
      Math.hypot(
        this.playerX - this.world.garageBay.x,
        this.playerZ - this.world.garageBay.z,
      ) < 7.5
    );
  }

  private getGarageTargetVehicle(): VehicleEntity | null {
    if (
      this.currentVehicle &&
      (this.currentVehicle.rig.kind === 'auto' || this.currentVehicle.rig.kind === 'taxi')
    ) {
      return this.currentVehicle;
    }
    let best: VehicleEntity | null = null;
    let bestDist = 7.5;
    for (const v of this.vehicles) {
      if (v.destroyed) continue;
      if (v.rig.kind !== 'auto' && v.rig.kind !== 'taxi') continue;
      const d = Math.hypot(v.x - this.world.garageBay.x, v.z - this.world.garageBay.z);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  public openResprayGarage(): void {
    if (this.phase !== 'playing') return;
    if (!this.isAtGarageBay()) {
      this.showBanner('Drive to Desi Customs Garage (North-East Plaza) to customize!', 2.4);
      return;
    }
    const target = this.getGarageTargetVehicle();
    if (!target) {
      this.showBanner('Bring an Auto-Rickshaw or Taxi into the Garage Bay!', 2.4);
      return;
    }
    this.handleBlur();
    this.onOpenGarage?.();
  }

  public previewRespray(
    bodyColorId: NeonBodyColorId,
    rimStyleId: AlloyRimStyleId,
    licensePlate?: string,
  ): void {
    const target = this.getGarageTargetVehicle();
    if (!target) return;
    applyVehicleRespray(target.rig, bodyColorId, rimStyleId);
    if (licensePlate !== undefined) {
      applyVehicleLicensePlate(target.rig, licensePlate);
    }
  }

  public restoreVehicleRespray(): void {
    const target = this.getGarageTargetVehicle();
    if (!target) return;
    applyVehicleRespray(target.rig, target.bodyColorId, target.rimStyleId);
    applyVehicleLicensePlate(target.rig, target.licensePlate);
  }

  public purchaseRespray(
    bodyColorId: NeonBodyColorId,
    rimStyleId: AlloyRimStyleId,
    licensePlate?: string,
  ): { ok: boolean; reason?: string } {
    const target = this.getGarageTargetVehicle();
    if (!target) {
      return { ok: false, reason: 'Park an Auto-Rickshaw or Taxi inside the Garage Bay.' };
    }
    const nextPlate =
      licensePlate !== undefined ? normalizeLicensePlate(licensePlate) : target.licensePlate;
    const bodyCost =
      bodyColorId === target.bodyColorId || bodyColorId === 'stock'
        ? 0
        : getNeonBodyOption(bodyColorId).price;
    const rimCost =
      rimStyleId === target.rimStyleId || rimStyleId === 'stock'
        ? 0
        : getAlloyRimOption(rimStyleId).price;
    const plateCost = nextPlate !== target.licensePlate ? LICENSE_PLATE_FEE : 0;
    const totalCost = bodyCost + rimCost + plateCost;

    if (totalCost > this.cash) {
      return { ok: false, reason: `Need ₹${totalCost} cash. Complete fares or find stashes!` };
    }

    this.cash -= totalCost;
    target.bodyColorId = bodyColorId;
    target.rimStyleId = rimStyleId;
    target.licensePlate = nextPlate;
    target.hp = target.maxHp;
    applyVehicleRespray(target.rig, bodyColorId, rimStyleId);
    applyVehicleLicensePlate(target.rig, nextPlate);
    this.audio.unlock();
    this.audio.playChime(true);
    this.spawnParticles(target.x, 1.0, target.z, 14, getNeonBodyOption(bodyColorId).primaryHex, 6.5);
    this.showBanner(`Desi Customs fitted [${nextPlate}] on ${target.rig.name}! (+Full Repair)`, 2.8);
    this.emitHud();
    return { ok: true };
  }

  private isAtGunShop(): boolean {
    return (
      Math.hypot(
        this.playerX - this.world.gunShopPad.x,
        this.playerZ - this.world.gunShopPad.z,
      ) < 7.5
    );
  }

  public openGunShop(): void {
    if (this.phase !== 'playing') return;
    if (!this.isAtGunShop()) {
      this.showBanner('Visit Desi Armory Gun Shop (North-West Plaza) for weapons & armor!', 2.4);
      return;
    }
    this.handleBlur();
    this.onOpenGunShop?.();
  }

  public purchaseGunShopItem(id: GunShopItemId): { ok: boolean; reason?: string } {
    const item = getGunShopItem(id);

    if (id === 'pistol_upgrade' && this.gunUpgrades.pistol) {
      return { ok: false, reason: 'Heavy 9mm Bore is already installed.' };
    }
    if (id === 'rifle_upgrade' && this.gunUpgrades.rifle) {
      return { ok: false, reason: 'AK-47 Armor-Piercing is already installed.' };
    }
    if (id === 'rpg_upgrade' && this.gunUpgrades.rpg) {
      return { ok: false, reason: 'High-Explosive RPG is already installed.' };
    }
    if (id === 'medkit' && this.health >= this.maxHealth) {
      return { ok: false, reason: 'Health is already at maximum.' };
    }
    if (id === 'kevlar_vest' && this.maxHealth >= 150 && this.health >= 150) {
      return { ok: false, reason: 'Kevlar Armor is already at full 150 HP.' };
    }
    if (item.price > this.cash) {
      return { ok: false, reason: `Need ₹${item.price} cash. Complete fares or score takedowns!` };
    }

    this.cash -= item.price;
    switch (id) {
      case 'pistol_ammo':
        this.weaponAmmo.pistol += 36;
        this.setWeapon('pistol');
        break;
      case 'rifle_ammo':
        this.weaponAmmo.rifle += 90;
        this.setWeapon('rifle');
        break;
      case 'rpg_ammo':
        this.weaponAmmo.rpg += 4;
        this.setWeapon('rpg');
        break;
      case 'full_arsenal':
        this.weaponAmmo.pistol += 48;
        this.weaponAmmo.rifle += 120;
        this.weaponAmmo.rpg += 6;
        break;
      case 'medkit':
        this.health = Math.min(this.maxHealth, this.health + 60);
        break;
      case 'kevlar_vest':
        this.maxHealth = 150;
        this.health = 150;
        break;
      case 'pistol_upgrade':
        this.gunUpgrades.pistol = true;
        this.weaponAmmo.pistol += 18;
        this.setWeapon('pistol');
        break;
      case 'rifle_upgrade':
        this.gunUpgrades.rifle = true;
        this.weaponAmmo.rifle += 30;
        this.setWeapon('rifle');
        break;
      case 'rpg_upgrade':
        this.gunUpgrades.rpg = true;
        this.weaponAmmo.rpg += 2;
        this.setWeapon('rpg');
        break;
    }

    this.audio.unlock();
    this.audio.playChime(true);
    this.spawnParticles(this.playerX, 1.1, this.playerZ, 12, 0xf59e0b, 6.0);
    this.showBanner(`Desi Armory: Purchased ${item.name}!`, 2.6);
    this.emitHud();
    return { ok: true };
  }

  public openAirportBoard(): void {
    if (this.phase !== 'playing') return;
    if (this.onOpenAirportBoard) {
      this.handleBlur();
      this.onOpenAirportBoard();
    } else {
      this.cycleCity();
    }
  }

  public cycleCity(): CityId {
    const idx = CITY_ORDER.indexOf(this.city);
    const next = CITY_ORDER[(idx + 1) % CITY_ORDER.length];
    this.setCity(next);
    return next;
  }

  public flyToCity(city: CityId): void {
    this.audio.unlock();
    this.audio.playFlightTakeoff();
    if (this.city === city) {
      this.showBanner(`Already at ${this.world.airportGate.name}!`, 2.2);
      return;
    }
    this.setCity(city, true);
  }

  public setCity(city: CityId, arriveAtAirport = false): void {
    if (this.city === city) return;
    this.city = city;

    this.clearWorldActors();
    this.world.dispose();
    this.world = buildCityWorld(this.scene, this.textures, city);
    this.applyWeatherPreset(this.weather, false);

    this.cameraMode = 'third';
    this.camOrbitYaw = 0;
    this.camOrbitPitch = 0.24;
    if (arriveAtAirport) {
      this.playerX = this.world.airportGate.x - 8;
      this.playerZ = 0;
      this.playerYaw = Math.PI * 0.5;
    } else {
      const sp = getCityConfig(city).spawnPos;
      this.playerX = sp.x;
      this.playerZ = sp.z;
      this.playerYaw = sp.yaw;
    }
    this.playerY = 0;
    this.playerVy = 0;
    this.wantedStars = 0;
    this.wantedTimer = 0;
    this.deathCause = null;
    this.drownDamageAcc = 0;
    this.trafficHitCooldown = 0;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;

    this.spawnInitialWorldActors();
    this.assignNextMission();

    if (this.phase === 'playing') {
      if (arriveAtAirport) {
        this.showBanner(
          `Landed at ${this.world.airportGate.name} (${this.world.airportGate.code})!`,
          3.6,
        );
      } else {
        this.showBanner(`Welcome to ${CITY_LABELS[city]}!`, 2.8);
      }
    }
    this.emitHud();
  }

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    this.showBanner('Hop in an Auto or Taxi · Pick up your Passenger!');
    this.onPhaseChange?.(this.phase);
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.phase !== 'playing') return;
    this.phase = 'paused';
    this.handleBlur();
    this.onPhaseChange?.(this.phase);
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.phase !== 'paused') return;
    this.audio.unlock();
    this.phase = 'playing';
    this.onPhaseChange?.(this.phase);
    this.emitHud();
  }

  private resetSessionState(): void {
    if (this.currentVehicle) {
      this.currentVehicle.occupantDriven = false;
      this.currentVehicle.rig.driverPuppet.visible = false;
      this.currentVehicle.rig.exteriorCabinParts.forEach((p) => {
        p.visible = true;
      });
      this.currentVehicle.rig.firstPersonParts.forEach((p) => {
        p.visible = false;
      });
      this.currentVehicle.rig.headlightPoolMesh.visible = false;
      this.currentVehicle = null;
    }
    this.cameraMode = 'third';
    this.camOrbitYaw = 0;
    this.camOrbitPitch = 0.24;
    this.camZoom = 1.0;
    this.headlightSpot.visible = false;
    this.flashLight.intensity = 0;
    const sp = getCityConfig(this.city).spawnPos;
    this.playerX = sp.x;
    this.playerY = 0;
    this.playerZ = sp.z;
    this.playerVy = 0;
    this.playerYaw = sp.yaw;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;

    this.health = 100;
    this.maxHealth = 100;
    this.cash = 500;
    this.wantedStars = 0;
    this.wantedTimer = 0;
    this.boostCharge = 100;
    this.missionsCompleted = 0;
    this.kills = 0;
    this.deathCause = null;
    this.drownDamageAcc = 0;
    this.trafficHitCooldown = 0;
    this.fireCooldown = 0;
    this.meleeAnimTimer = 0;
    this.recoilAnimTimer = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.weaponId = 'pistol';
    this.weaponAmmo = { pistol: 36, rifle: 90, rpg: 4 };
    this.gunUpgrades = { pistol: false, rifle: false, rpg: false };
    this.syncEquippedWeaponVisual();

    this.clearWorldActors();
    this.spawnInitialWorldActors();
    this.assignNextMission();
  }

  public restartGame(): void {
    this.audio.unlock();
    this.resetSessionState();
    this.phase = 'playing';
    this.showBanner(`Back on the streets of ${CITY_LABELS[this.city]}!`);
    this.onPhaseChange?.(this.phase);
    this.emitHud();
  }

  public quitToTitle(): void {
    this.handleBlur();
    this.resetSessionState();
    this.phase = 'title';
    this.onPhaseChange?.(this.phase);
    this.emitHud();
  }

  public setWeapon(id: WeaponId): void {
    this.weaponId = id;
    this.syncEquippedWeaponVisual();
    if (this.phase === 'playing') {
      const ammoText = id === 'melee' ? '' : ` (${this.weaponAmmo[id]} ammo)`;
      this.showBanner(`Equipped: ${WEAPON_CONFIG[id].name}${ammoText}`, 1.8);
    }
    this.emitHud();
  }

  public cycleWeapon(): WeaponId {
    const idx = WEAPON_ORDER.indexOf(this.weaponId);
    const next = WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length];
    this.setWeapon(next);
    return next;
  }

  private syncEquippedWeaponVisual(): void {
    const meshes = this.playerRig.weaponMeshes;
    if (!meshes) return;
    meshes.pistol.visible = this.weaponId === 'pistol';
    meshes.rifle.visible = this.weaponId === 'rifle';
    meshes.rpg.visible = this.weaponId === 'rpg';
  }

  public setTouchInput(partial: Partial<InputState>): void {
    Object.assign(this.touchInput, partial);
  }

  public triggerHorn(): void {
    this.audio.unlock();
    this.audio.playHorn();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    const next = !this.audio.isMuted();
    this.audio.setMuted(next);
    this.emitHud();
    return next;
  }

  public cycleWeather(): WeatherKind {
    const idx = WEATHER_ORDER.indexOf(this.weather);
    const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
    this.setWeather(next);
    return next;
  }

  public setWeather(kind: WeatherKind): void {
    this.weather = kind;
    this.applyWeatherPreset(kind, true);
    this.emitHud();
  }

  private applyWeatherPreset(kind: WeatherKind, announce: boolean): void {
    this.lightningFlash = 0;
    this.lightningTimer = 4.0 + Math.random() * 4.5;

    if (kind === 'clear') {
      const cityCfg = getCityConfig(this.city);
      this.skyDomeMat.map = this.textures.skyClear;
      this.baseFogColor.setHex(cityCfg.clearFogHex);
      this.sceneFog.density =
        this.city === 'delhi'
          ? 0.00175
          : this.city === 'ahmedabad'
            ? 0.00155
            : this.city === 'kochi'
              ? 0.00165
              : 0.0014;
      this.hemiLight.color.setHex(cityCfg.clearHemiSkyHex);
      this.hemiLight.groundColor.setHex(cityCfg.clearHemiGroundHex);
      this.baseHemiIntensity = this.city === 'kochi' ? 1.28 : 1.22;
      this.sunLight.color.setHex(cityCfg.clearSunHex);
      this.sunLight.position.set(
        this.city === 'ahmedabad' ? 105 : 95,
        this.city === 'delhi' ? 88 : 96,
        this.city === 'kochi' ? 68 : 75,
      );
      this.baseSunIntensity = this.city === 'ahmedabad' ? 3.05 : 2.85;
      this.rimLight.color.setHex(this.city === 'kochi' ? 0x5eead4 : 0x93c5fd);
      this.rimLight.intensity = 0.48;
      this.renderer.toneMappingExposure = this.city === 'kochi' ? 1.1 : 1.14;
      this.headlightSpot.intensity = 10;
      if (this.bloomPass) this.bloomPass.strength = 0.16;
      this.activeRainCount = 0;
      this.rainMat.opacity = 0.0;
      this.rainSlant = 0.0;
      this.rainSpeedMult = 1.0;
      this.world.setWeatherVisuals(this.city === 'kochi' ? 0.24 : 0.12, 0.72, 0.0);
      if (this.gradePass) {
        this.gradePass.uniforms.uSaturation.value =
          this.city === 'kochi' ? 1.15 : this.city === 'ahmedabad' ? 1.11 : 1.07;
        this.gradePass.uniforms.uShadowTint.value.set(
          this.city === 'kochi' ? 0.94 : 0.97,
          this.city === 'kochi' ? 1.03 : 0.99,
          1.04,
        );
        this.gradePass.uniforms.uHighlightTint.value.set(
          this.city === 'ahmedabad' ? 1.08 : 1.05,
          1.02,
          this.city === 'ahmedabad' ? 0.92 : 0.96,
        );
        this.gradePass.uniforms.uExposureBias.value = 0.03;
        this.gradePass.uniforms.uContrast.value = 1.08;
        this.gradePass.uniforms.uVignette.value = 0.12;
        this.gradePass.uniforms.uGrain.value = 0.006;
        this.gradePass.uniforms.uChroma.value = 0.00045;
      }
    } else if (kind === 'monsoon') {
      this.skyDomeMat.map = this.textures.skyMonsoon;
      this.baseFogColor.setHex(0x222933);
      this.sceneFog.density = 0.0092;
      this.hemiLight.color.setHex(0x475569);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.baseHemiIntensity = 0.56;
      this.sunLight.color.setHex(0x94a3b8);
      this.sunLight.position.set(85, 58, 70);
      this.baseSunIntensity = 0.92;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.78;
      this.renderer.toneMappingExposure = 0.96;
      this.headlightSpot.intensity = 76;
      if (this.bloomPass) this.bloomPass.strength = 0.48;
      this.activeRainCount = 280;
      this.rainMat.opacity = 0.38;
      this.rainSlant = 0.22;
      this.rainSpeedMult = 1.45;
      this.world.setWeatherVisuals(1.75, 2.1, 1.15);
      if (this.gradePass) {
        this.gradePass.uniforms.uSaturation.value = 0.64;
        this.gradePass.uniforms.uShadowTint.value.set(0.76, 0.88, 1.12);
        this.gradePass.uniforms.uHighlightTint.value.set(0.96, 1.02, 1.08);
        this.gradePass.uniforms.uExposureBias.value = -0.02;
        this.gradePass.uniforms.uContrast.value = 1.16;
        this.gradePass.uniforms.uVignette.value = 0.34;
        this.gradePass.uniforms.uGrain.value = 0.019;
        this.gradePass.uniforms.uChroma.value = 0.0011;
      }
    } else if (kind === 'night') {
      this.skyDomeMat.map = this.textures.skyNight;
      this.baseFogColor.setHex(0x0c1322);
      this.sceneFog.density = 0.0068;
      this.hemiLight.color.setHex(0x1e293b);
      this.hemiLight.groundColor.setHex(0x09090b);
      this.baseHemiIntensity = 0.34;
      this.sunLight.color.setHex(0x60a5fa);
      this.sunLight.position.set(85, 58, 70);
      this.baseSunIntensity = 0.62;
      this.rimLight.color.setHex(0xf59e0b);
      this.rimLight.intensity = 0.55;
      this.renderer.toneMappingExposure = 0.94;
      this.headlightSpot.intensity = 98;
      if (this.bloomPass) this.bloomPass.strength = 0.62;
      this.activeRainCount = 45;
      this.rainMat.opacity = 0.18;
      this.rainSlant = 0.06;
      this.rainSpeedMult = 0.95;
      this.world.setWeatherVisuals(1.2, 0.9, 1.35);
      if (this.gradePass) {
        this.gradePass.uniforms.uSaturation.value = 0.84;
        this.gradePass.uniforms.uShadowTint.value.set(0.74, 0.82, 1.14);
        this.gradePass.uniforms.uHighlightTint.value.set(1.16, 0.98, 0.78);
        this.gradePass.uniforms.uExposureBias.value = -0.03;
        this.gradePass.uniforms.uContrast.value = 1.18;
        this.gradePass.uniforms.uVignette.value = 0.34;
        this.gradePass.uniforms.uGrain.value = 0.018;
        this.gradePass.uniforms.uChroma.value = 0.0011;
      }
    } else {
      // 'dusk' (dramatic amber overcast)
      this.skyDomeMat.map = this.textures.skyDome;
      this.baseFogColor.setHex(0x4b4440);
      this.sceneFog.density = 0.0054;
      this.hemiLight.color.setHex(0x64748b);
      this.hemiLight.groundColor.setHex(0x18181b);
      this.baseHemiIntensity = 0.68;
      this.sunLight.color.setHex(0xffb470);
      this.sunLight.position.set(85, 58, 70);
      this.baseSunIntensity = 1.95;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 0.56;
      this.renderer.toneMappingExposure = 1.04;
      this.headlightSpot.intensity = 52;
      if (this.bloomPass) this.bloomPass.strength = 0.42;
      this.activeRainCount = 85;
      this.rainMat.opacity = 0.24;
      this.rainSlant = 0.08;
      this.rainSpeedMult = 1.0;
      this.world.setWeatherVisuals(1.0, 1.0, 0.95);
      if (this.gradePass) {
        this.gradePass.uniforms.uSaturation.value = 0.76;
        this.gradePass.uniforms.uShadowTint.value.set(0.84, 0.91, 1.08);
        this.gradePass.uniforms.uHighlightTint.value.set(1.1, 0.97, 0.83);
        this.gradePass.uniforms.uExposureBias.value = 0.0;
        this.gradePass.uniforms.uContrast.value = 1.18;
        this.gradePass.uniforms.uVignette.value = 0.34;
        this.gradePass.uniforms.uGrain.value = 0.019;
        this.gradePass.uniforms.uChroma.value = 0.0011;
      }
    }

    const discMat = this.celestialDisc.material as THREE.MeshBasicMaterial;
    const haloMat = this.celestialHalo.material as THREE.MeshBasicMaterial;
    if (kind === 'clear') {
      this.celestialDisc.visible = true;
      this.celestialHalo.visible = true;
      discMat.color.setHex(0xfffbeb);
      haloMat.color.setHex(0xfde047);
      haloMat.opacity = 0.34;
    } else if (kind === 'monsoon') {
      this.celestialDisc.visible = false;
      this.celestialHalo.visible = false;
    } else if (kind === 'night') {
      this.celestialDisc.visible = true;
      this.celestialHalo.visible = true;
      discMat.color.setHex(0xe2e8f0);
      haloMat.color.setHex(0x60a5fa);
      haloMat.opacity = 0.22;
    } else {
      this.celestialDisc.visible = true;
      this.celestialHalo.visible = true;
      discMat.color.setHex(0xffd089);
      haloMat.color.setHex(0xf59e0b);
      haloMat.opacity = 0.28;
    }

    this.skyDomeMat.needsUpdate = true;
    this.sceneBgColor.copy(this.baseFogColor);
    this.sceneFog.color.copy(this.baseFogColor);
    this.hemiLight.intensity = this.baseHemiIntensity;
    this.sunLight.intensity = this.baseSunIntensity;
    this.rainMesh.count = this.activeRainCount;
    this.rainMesh.visible = this.activeRainCount > 0;

    if (announce) {
      this.showBanner(`Weather: ${WEATHER_LABELS[kind]}`, 2.2);
    }
  }

  private syncVehicleCameraVisibility(): void {
    const isFirst = this.cameraMode === 'first';
    if (this.currentVehicle) {
      this.playerRig.group.visible = false;
      this.currentVehicle.rig.driverPuppet.visible = !isFirst;
      this.currentVehicle.rig.exteriorCabinParts.forEach((p) => {
        p.visible = !isFirst;
      });
      this.currentVehicle.rig.firstPersonParts.forEach((p) => {
        p.visible = isFirst;
      });
    } else {
      this.playerRig.group.visible = !isFirst;
    }
  }

  public toggleCameraMode(): CameraViewMode {
    this.cameraMode = this.cameraMode === 'third' ? 'first' : 'third';
    this.camOrbitYaw = 0;
    this.camOrbitPitch = this.cameraMode === 'first' ? 0.0 : 0.24;
    this.camIdleTimer = 0;
    this.syncVehicleCameraVisibility();
    this.showBanner(
      this.cameraMode === 'first'
        ? this.currentVehicle
          ? 'First-Person Cockpit View (Drag to Look)'
          : 'First-Person View (Drag to Look)'
        : 'Third-Person Chase View (Drag to Orbit)',
      2.2,
    );
    this.emitHud();
    return this.cameraMode;
  }

  public toggleVehicleInteract(): void {
    if (this.phase !== 'playing') return;
    this.audio.unlock();

    if (this.currentVehicle) {
      const v = this.currentVehicle;
      v.occupantDriven = false;
      v.rig.driverPuppet.visible = false;
      v.rig.exteriorCabinParts.forEach((p) => {
        p.visible = true;
      });
      v.rig.firstPersonParts.forEach((p) => {
        p.visible = false;
      });
      v.rig.headlightPoolMesh.visible = false;
      v.speed *= 0.4;
      this.headlightSpot.visible = false;
      const exitX = v.x - Math.cos(v.yaw) * (v.rig.halfWidth + 1.1);
      const exitZ = v.z + Math.sin(v.yaw) * (v.rig.halfWidth + 1.1);
      this.playerX = THREE.MathUtils.clamp(exitX, this.world.bounds.minX, this.world.bounds.maxX);
      this.playerZ = THREE.MathUtils.clamp(exitZ, this.world.bounds.minZ, this.world.bounds.maxZ);
      this.playerY = 0;
      this.playerVy = 0;
      this.playerYaw = v.yaw;
      this.currentVehicle = null;
      this.camOrbitYaw = 0;
      this.syncVehicleCameraVisibility();
      this.emitHud();
      return;
    }

    const nearest = this.findNearestVehicle(4.6);
    if (nearest) {
      nearest.isTraffic = false;
      nearest.occupantDriven = true;
      nearest.rig.headlightPoolMesh.visible = true;
      this.currentVehicle = nearest;
      this.camOrbitYaw = 0;
      this.syncVehicleCameraVisibility();
      if (!this.isSoftwareGl) {
        this.headlightSpot.visible = true;
      }
      if (nearest.isPolice && this.wantedStars < 1) {
        this.addWantedHeat(1);
      }
      this.audio.playHorn();
      this.showBanner(`Driving ${nearest.rig.name} · Press V for 1st/3rd Person`);
      this.emitHud();
      return;
    }

    if (this.isAtAirportGate()) {
      this.openAirportBoard();
    } else if (this.isAtGunShop()) {
      this.openGunShop();
    }
  }

  private findNearestVehicle(maxDist: number): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestDist = maxDist;
    for (const v of this.vehicles) {
      if (v.destroyed) continue;
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  private showBanner(msg: string, duration = 3.2): void {
    this.bannerText = msg;
    this.bannerTimer = duration;
  }

  private addWantedHeat(starsToAdd: number): void {
    const prev = this.wantedStars;
    this.wantedStars = Math.min(5, this.wantedStars + starsToAdd);
    this.wantedTimer = 14;
    if (this.wantedStars > prev) {
      if (this.wantedStars >= 3) {
        this.showBanner(
          `Wanted Level ${this.wantedStars} ★ — Police SUVs & Roadblocks Deployed!`,
        );
      } else {
        this.showBanner(`Wanted Level ${this.wantedStars} ★ — Police Dispatched!`);
      }
      this.ensurePoliceCount(this.wantedStars);
      this.ensurePoliceBarricades(this.wantedStars);
    }
  }

  private ensurePoliceCount(targetCount: number): void {
    const activeCops = this.vehicles.filter(
      (v) => v.isPolice && !v.occupantDriven && !v.destroyed,
    );
    const desiredTotal =
      targetCount >= 3 ? Math.min(5, targetCount + 1) : Math.min(2, targetCount);
    let activeSuvs = activeCops.filter((v) => v.rig.kind === 'police_suv').length;
    const desiredSuvs = targetCount >= 3 ? Math.min(3, targetCount - 1) : 0;

    let needed = desiredTotal - activeCops.length;
    if (needed <= 0 && activeSuvs < desiredSuvs) {
      needed = desiredSuvs - activeSuvs;
    }

    for (let i = 0; i < needed; i++) {
      const roadX =
        this.world.roadCoordsX[(this.nextVehicleId + i) % this.world.roadCoordsX.length];
      const spawnZ =
        this.playerZ > 0
          ? this.world.roadCoordsZ[0]
          : this.world.roadCoordsZ[this.world.roadCoordsZ.length - 1];
      const spawnKind: VehicleKind = activeSuvs < desiredSuvs ? 'police_suv' : 'police';
      if (spawnKind === 'police_suv') activeSuvs++;
      const cop = this.spawnVehicle(spawnKind, roadX, spawnZ, 0, false);
      cop.isPolice = true;
      cop.speed = spawnKind === 'police_suv' ? 21 : 18;
    }
  }

  private ensurePoliceBarricades(stars: number): void {
    if (stars < 3) {
      this.clearBarricades();
      return;
    }
    const targetCount = stars === 3 ? 2 : stars === 4 ? 3 : 4;
    const active = this.barricades.filter((b) => !b.destroyed);
    if (active.length >= targetCount) return;

    const roadCoordsX = this.world.roadCoordsX;
    const roadCoordsZ = this.world.roadCoordsZ;
    const midOffsetsX = [
      (roadCoordsX[0] + roadCoordsX[1]) * 0.5,
      0,
      (roadCoordsX[2] + roadCoordsX[3]) * 0.5,
    ];
    const midOffsetsZ = [
      (roadCoordsZ[0] + roadCoordsZ[1]) * 0.5,
      0,
      (roadCoordsZ[2] + roadCoordsZ[3]) * 0.5,
    ];
    const candidates: { x: number; z: number; axis: 'x' | 'z'; score: number }[] = [];

    for (const rc of roadCoordsX) {
      for (const m of midOffsetsZ) {
        const d1 = Math.hypot(rc - this.playerX, m - this.playerZ);
        if (d1 >= 26 && d1 <= 105) {
          candidates.push({ x: rc, z: m, axis: 'z', score: d1 });
        }
      }
    }
    for (const rz of roadCoordsZ) {
      for (const m of midOffsetsX) {
        const d2 = Math.hypot(m - this.playerX, rz - this.playerZ);
        if (d2 >= 26 && d2 <= 105) {
          candidates.push({ x: m, z: rz, axis: 'x', score: d2 });
        }
      }
    }

    // Prefer roadblocks directly ahead of or nearest in pursuit perimeter
    const fwdX = -Math.sin(this.playerYaw);
    const fwdZ = -Math.cos(this.playerYaw);
    candidates.sort((a, b) => {
      const aDot = ((a.x - this.playerX) * fwdX + (a.z - this.playerZ) * fwdZ) / a.score;
      const bDot = ((b.x - this.playerX) * fwdX + (b.z - this.playerZ) * fwdZ) / b.score;
      const aRank = a.score - aDot * 18;
      const bRank = b.score - bDot * 18;
      return aRank - bRank;
    });

    let currentCount = active.length;
    for (const cand of candidates) {
      if (currentCount >= targetCount) break;
      const tooCloseToBarricade = this.barricades.some(
        (b) => !b.destroyed && Math.hypot(b.x - cand.x, b.z - cand.z) < 20,
      );
      if (tooCloseToBarricade) continue;

      const rig = createPoliceBarricade(this.textures);
      const yaw = cand.axis === 'z' ? 0 : Math.PI / 2;
      rig.group.position.set(cand.x, 0, cand.z);
      rig.group.rotation.y = yaw;
      this.scene.add(rig.group);

      const collider: BoxCollider =
        cand.axis === 'z'
          ? {
              minX: cand.x - 3.9,
              maxX: cand.x + 3.9,
              minZ: cand.z - 0.55,
              maxZ: cand.z + 0.55,
              maxY: 1.3,
            }
          : {
              minX: cand.x - 0.55,
              maxX: cand.x + 0.55,
              minZ: cand.z - 3.9,
              maxZ: cand.z + 3.9,
              maxY: 1.3,
            };

      this.barricades.push({
        rig,
        x: cand.x,
        z: cand.z,
        yaw,
        collider,
        hp: 90,
        destroyed: false,
      });
      currentCount++;
    }
  }

  private destroyBarricade(b: PoliceBarricade, byPlayer: boolean): void {
    if (b.destroyed) return;
    b.destroyed = true;
    b.rig.group.visible = false;
    this.audio.playImpact(0.85);
    this.spawnParticles(b.x, 0.7, b.z, 12, 0xfacc15, 7);
    this.spawnParticles(b.x, 0.9, b.z, 6, 0x3b82f6, 5);
    if (byPlayer) {
      this.cash += 75;
    }
  }

  private spawnParticles(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    spread = 4,
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.particles.length && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 0.6;
        p.y = y + Math.random() * 0.4;
        p.z = z + (Math.random() - 0.5) * 0.6;
        p.vx = (Math.random() - 0.5) * spread;
        p.vy = 1.8 + Math.random() * 3.5;
        p.vz = (Math.random() - 0.5) * spread;
        p.life = 0;
        p.maxLife = 0.35 + Math.random() * 0.3;
        p.scale = 0.7 + Math.random() * 0.7;
        p.colorHex = colorHex;
        spawned++;
      }
    }
  }

  private getEffectiveInputs(): InputState {
    const moveX =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.touchInput.moveX;
    const moveY =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.touchInput.moveY;
    return {
      moveX: THREE.MathUtils.clamp(moveX, -1, 1),
      moveY: THREE.MathUtils.clamp(moveY, -1, 1),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchInput.sprint,
      handbrake: this.keys.has('Space') || this.touchInput.handbrake,
      boost: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchInput.boost,
      fire: this.keys.has('KeyJ') || this.touchInput.fire,
    };
  }

  private resolveCircleVsColliders(
    x: number,
    z: number,
    radius: number,
    ignoreBarricades = false,
  ): { x: number; z: number; hit: boolean; hitBarricade?: PoliceBarricade } {
    let nx = THREE.MathUtils.clamp(x, this.world.bounds.minX + radius, this.world.bounds.maxX - radius);
    let nz = THREE.MathUtils.clamp(z, this.world.bounds.minZ + radius, this.world.bounds.maxZ - radius);
    let hit = nx !== x || nz !== z;
    let hitBarricade: PoliceBarricade | undefined;

    for (let i = 0; i < this.world.colliders.length; i++) {
      const c: BoxCollider = this.world.colliders[i];
      const closestX = THREE.MathUtils.clamp(nx, c.minX, c.maxX);
      const closestZ = THREE.MathUtils.clamp(nz, c.minZ, c.maxZ);
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq < radius * radius) {
        hit = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const push = radius - dist;
          nx += (dx / dist) * push;
          nz += (dz / dist) * push;
        } else {
          nx += radius;
        }
      }
    }

    if (!ignoreBarricades) {
      for (let i = 0; i < this.barricades.length; i++) {
        const b = this.barricades[i];
        if (b.destroyed) continue;
        const c = b.collider;
        const closestX = THREE.MathUtils.clamp(nx, c.minX, c.maxX);
        const closestZ = THREE.MathUtils.clamp(nz, c.minZ, c.maxZ);
        const dx = nx - closestX;
        const dz = nz - closestZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          hit = true;
          hitBarricade = b;
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const push = radius - dist;
            nx += (dx / dist) * push;
            nz += (dz / dist) * push;
          } else {
            nx += radius;
          }
        }
      }
    }
    return { x: nx, z: nz, hit, hitBarricade };
  }

  private triggerFlashLight(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    intensity: number,
    distance: number,
  ): void {
    if (this.isSoftwareGl) return;
    this.flashLight.position.set(x, y, z);
    this.flashLight.color.setHex(colorHex);
    this.flashLight.distance = distance;
    this.flashLight.intensity = intensity;
  }

  private updateSimulation(dt: number, elapsed: number): void {
    this.world.update(elapsed);
    this.world.seaMesh.position.y = -0.52 + Math.sin(elapsed * 1.4) * 0.06;
    if (this.gradePass) {
      this.gradePass.uniforms.uTime.value = elapsed;
    }
    if (this.flashLight.intensity > 0.02) {
      this.flashLight.intensity = THREE.MathUtils.damp(this.flashLight.intensity, 0, 20, dt);
    } else {
      this.flashLight.intensity = 0;
    }

    // Monsoon lightning flash pulse (zero GC)
    if (this.weather === 'monsoon') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 4.5 + Math.random() * 6.5;
      }
      if (this.lightningFlash > 0.001) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);
        this.hemiLight.intensity = this.baseHemiIntensity + this.lightningFlash * 2.3;
        this.sunLight.intensity = this.baseSunIntensity + this.lightningFlash * 2.6;
        this.sceneBgColor.copy(this.baseFogColor).lerp(this.lightningTint, this.lightningFlash * 0.6);
        this.sceneFog.color.copy(this.sceneBgColor);
      } else {
        this.hemiLight.intensity = this.baseHemiIntensity;
        this.sunLight.intensity = this.baseSunIntensity;
        this.sceneBgColor.copy(this.baseFogColor);
        this.sceneFog.color.copy(this.baseFogColor);
      }
    }

    // Update weather rain streaks centered around camera target
    const rainCenterX = this.phase === 'title' ? 0 : this.playerX;
    const rainCenterZ = this.phase === 'title' ? 12 : this.playerZ;
    if (this.activeRainCount > 0) {
      for (let i = 0; i < this.activeRainCount; i++) {
        const r = this.rainDrops[i];
        r.y -= r.speed * this.rainSpeedMult * dt;
        r.x -= r.speed * this.rainSlant * dt;
        if (r.y < 0) {
          r.y = 18;
          r.x = (Math.random() - 0.5) * 44;
          r.z = (Math.random() - 0.5) * 44;
        }
        _dummy.position.set(rainCenterX + r.x, r.y, rainCenterZ + r.z);
        _dummy.rotation.set(0, 0, this.rainSlant);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, _dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Snap directional shadow frustum to player/vehicle in texel steps for crisp shadows everywhere
    const snap = 1.0;
    const sx = Math.round(rainCenterX / snap) * snap;
    const sz = Math.round(rainCenterZ / snap) * snap;
    this.sunLight.target.position.set(sx, 0, sz);
    if (this.weather === 'clear') {
      this.sunLight.position.set(sx + 95, 96, sz + 75);
    } else {
      this.sunLight.position.set(sx + 85, 58, sz + 70);
    }

    if (this.beaconGroup.visible) {
      this.beaconRing.rotation.z = elapsed * 2.1;
      this.beaconBeam.scale.y = 0.9 + Math.sin(elapsed * 3.5) * 0.1;
    }
    for (const c of this.world.collectibles) {
      if (c.cooldown > 0) {
        c.cooldown = Math.max(0, c.cooldown - dt);
        c.mesh.visible = c.cooldown === 0;
      } else {
        c.mesh.rotation.y += dt * 2.2;
        c.mesh.children[0].position.y = 1.05 + Math.sin(elapsed * 3 + c.x) * 0.15;
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) this.bannerText = null;
    }

    this.updateAITraffic(dt, elapsed);
    this.updatePedestrians(dt);
    this.updateProjectiles(dt);
    this.updateParticles(dt);

    if (this.phase === 'title') {
      this.titleAngle += dt * 0.12;
      const r = 58;
      _camDesired.set(
        Math.cos(this.titleAngle) * r,
        20 + Math.sin(this.titleAngle * 1.4) * 3.5,
        Math.sin(this.titleAngle) * r + 26,
      );
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * dt));
      _camTarget.set(0, 4.5, 22);
      this.camera.lookAt(_camTarget);
      this.audio.updateContinuous(dt, false, 0, false, 0, false);
      return;
    }

    if (this.phase !== 'playing') {
      this.audio.updateContinuous(dt, false, 0, false, 0, false);
      return;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.meleeAnimTimer = Math.max(0, this.meleeAnimTimer - dt);
    this.recoilAnimTimer = Math.max(0, this.recoilAnimTimer - dt);
    this.trafficHitCooldown = Math.max(0, this.trafficHitCooldown - dt);

    const input = this.getEffectiveInputs();
    if (input.fire) {
      this.tryFireWeapon();
    }

    if (this.currentVehicle) {
      this.updateDrivenVehicle(this.currentVehicle, input, dt);
    } else {
      this.updateOnFootPlayer(input, dt);
    }

    this.checkWaterHazard(dt);
    this.handleVehicleCollisions();
    this.checkCollectibles();
    this.checkMissionProgress();

    for (const b of this.barricades) {
      if (b.destroyed) continue;
      const flash = Math.sin(elapsed * 14) > 0;
      (b.rig.beaconRed.material as THREE.MeshStandardMaterial).emissiveIntensity = flash
        ? 2.8
        : 0.25;
      (b.rig.beaconBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = flash
        ? 0.25
        : 2.8;
    }

    if (this.wantedStars > 0) {
      this.wantedTimer -= dt;
      if (this.wantedTimer <= 0) {
        this.wantedStars--;
        this.wantedTimer = this.wantedStars > 0 ? 10 : 0;
        if (this.wantedStars < 3) {
          this.clearBarricades();
        }
        if (this.wantedStars === 0) {
          this.showBanner('Wanted Heat Cleared!');
        }
      }
    }

    const actorX = this.currentVehicle ? this.currentVehicle.x : this.playerX;
    const actorY = this.currentVehicle ? this.currentVehicle.y : this.playerY;
    const actorZ = this.currentVehicle ? this.currentVehicle.z : this.playerZ;
    const actorYaw = this.currentVehicle ? this.currentVehicle.yaw : this.playerYaw;
    const speedRatio = this.currentVehicle
      ? Math.min(1, Math.abs(this.currentVehicle.speed) / this.currentVehicle.rig.maxSpeed)
      : 0;

    if (!this.isDraggingCam) {
      this.camIdleTimer += dt;
      if (
        this.cameraMode === 'third' &&
        this.currentVehicle &&
        Math.abs(this.currentVehicle.speed) > 2.5 &&
        this.camIdleTimer > 1.7
      ) {
        this.camOrbitYaw = THREE.MathUtils.damp(this.camOrbitYaw, 0, 2.4, dt);
      }
    }

    let targetFov = 62 + speedRatio * 14;

    if (this.cameraMode === 'first') {
      if (this.currentVehicle) {
        this.currentVehicle.rig.group.updateMatrixWorld(true);
        _vecA
          .copy(this.currentVehicle.rig.driverEyePos)
          .applyMatrix4(this.currentVehicle.rig.chassisGroup.matrixWorld);
      } else {
        _vecA.set(actorX, actorY + 1.66, actorZ);
      }

      if (this.shakeIntensity > 0.001) {
        _vecA.x += (Math.random() - 0.5) * this.shakeIntensity * 0.35;
        _vecA.y += (Math.random() - 0.5) * this.shakeIntensity * 0.25;
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 11, dt);
      }

      this.camera.position.copy(_vecA);
      const lookYaw = actorYaw + this.camOrbitYaw;
      const bodyPitch = this.currentVehicle ? -this.currentVehicle.pitchTilt * 0.65 : 0;
      const lookPitch = THREE.MathUtils.clamp(this.camOrbitPitch + bodyPitch, -0.5, 0.55);
      const cosP = Math.cos(lookPitch);
      _camTarget.set(
        _vecA.x - Math.sin(lookYaw) * cosP * 14,
        _vecA.y + Math.sin(lookPitch) * 14,
        _vecA.z - Math.cos(lookYaw) * cosP * 14,
      );
      this.camera.lookAt(_camTarget);
      targetFov = 72 + speedRatio * 12;
    } else {
      const baseDist = (this.currentVehicle ? 9.4 + speedRatio * 2.2 : 6.4) * this.camZoom;
      const totalYaw = actorYaw + this.camOrbitYaw;
      const horizDist = Math.cos(this.camOrbitPitch) * baseDist;
      const vertHeight = Math.sin(this.camOrbitPitch) * baseDist + (this.currentVehicle ? 1.8 : 1.7);

      _camDesired.set(
        actorX + Math.sin(totalYaw) * horizDist,
        actorY + vertHeight,
        actorZ + Math.cos(totalYaw) * horizDist,
      );

      if (this.shakeIntensity > 0.001) {
        _camDesired.x += (Math.random() - 0.5) * this.shakeIntensity;
        _camDesired.y += (Math.random() - 0.5) * this.shakeIntensity * 0.6;
        this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 11, dt);
      }

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesired.x, 8.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesired.y, 8.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesired.z, 8.5, dt);

      _camTarget.set(
        actorX - Math.sin(totalYaw) * 2.2,
        actorY + (this.currentVehicle ? 1.35 : 1.45),
        actorZ - Math.cos(totalYaw) * 2.2,
      );
      this.camera.lookAt(_camTarget);
    }

    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    this.audio.updateContinuous(
      dt,
      Boolean(this.currentVehicle),
      speedRatio,
      this.currentVehicle?.rig.kind === 'auto',
      this.wantedStars,
      true,
    );
  }

  private updateOnFootPlayer(input: InputState, dt: number): void {
    const len = Math.hypot(input.moveX, input.moveY);
    const speed = input.sprint ? 12.2 : 6.8;

    if (len > 0.05) {
      _vecA.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      _vecA.y = 0;
      _vecA.normalize();
      _vecB.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      _vecB.y = 0;
      _vecB.normalize();

      const moveDirX = _vecA.x * input.moveY + _vecB.x * input.moveX;
      const moveDirZ = _vecA.z * input.moveY + _vecB.z * input.moveX;
      const norm = Math.hypot(moveDirX, moveDirZ) || 1;
      const vx = (moveDirX / norm) * speed * Math.min(1, len);
      const vz = (moveDirZ / norm) * speed * Math.min(1, len);

      const res = this.resolveCircleVsColliders(this.playerX + vx * dt, this.playerZ + vz * dt, 0.55);
      this.playerX = res.x;
      this.playerZ = res.z;

      if (this.cameraMode === 'third') {
        const targetYaw = Math.atan2(-vx, -vz);
        const dYaw = clampAngleDiff(this.playerYaw, targetYaw) * (1 - Math.exp(-12 * dt));
        this.playerYaw += dYaw;
        this.camOrbitYaw -= dYaw;
      }
      this.playerWalkPhase += dt * (input.sprint ? 15 : 9.5);
    } else {
      this.playerWalkPhase = 0;
    }

    this.boostCharge = Math.min(100, this.boostCharge + dt * 10);

    const swing = len > 0.05 ? Math.sin(this.playerWalkPhase) * (input.sprint ? 0.78 : 0.48) : 0;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;
    this.playerRig.leftArm.rotation.x = -swing * 0.85;
    if (this.meleeAnimTimer > 0) {
      this.playerRig.rightArm.rotation.x = -1.75;
    } else if (this.weaponId !== 'melee') {
      this.playerRig.rightArm.rotation.x = -1.36 + (this.recoilAnimTimer > 0 ? 0.28 : 0);
    } else {
      this.playerRig.rightArm.rotation.x = swing * 0.85;
    }

    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
  }

  private updateDrivenVehicle(v: VehicleEntity, input: InputState, dt: number): void {
    let maxSpd = v.rig.maxSpeed;
    let accel = v.rig.accel;
    v.prevSpeed = v.speed;

    const boosting = input.boost && this.boostCharge > 2 && Math.abs(input.moveY) > 0.1;
    if (boosting) {
      if (this.boostCharge > 96) this.audio.playBoost();
      this.boostCharge = Math.max(0, this.boostCharge - dt * 28);
      maxSpd *= 1.42;
      accel *= 1.7;
      if (Math.random() < 0.45) {
        this.spawnParticles(
          v.x + Math.sin(v.yaw) * v.rig.halfLength,
          v.y + 0.35,
          v.z + Math.cos(v.yaw) * v.rig.halfLength,
          1,
          0xf97316,
          2.2,
        );
      }
    } else {
      this.boostCharge = Math.min(100, this.boostCharge + dt * 7);
    }

    const isBraking = input.handbrake || input.moveY < -0.05;
    if (input.moveY > 0.05) {
      v.speed += accel * input.moveY * dt;
    } else if (input.moveY < -0.05) {
      v.speed += (v.speed > 2 ? accel * 1.45 : accel * 0.65) * input.moveY * dt;
    } else {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 2.2, dt);
    }

    if (input.handbrake) {
      v.speed = THREE.MathUtils.damp(v.speed, 0, 4.5, dt);
      if (Math.abs(v.speed) > 8 && Math.random() < 0.4) {
        this.spawnParticles(v.x, v.y + 0.15, v.z, 1, 0xd6d3d1, 2.8);
      }
    }

    v.speed = THREE.MathUtils.clamp(v.speed, -maxSpd * 0.42, maxSpd);

    // Dynamic brake light flare
    const tailIntensity = isBraking ? 3.2 : 0.6;
    for (const tl of v.rig.tailLights) {
      (tl.material as THREE.MeshStandardMaterial).emissiveIntensity = tailIntensity;
    }

    if (Math.abs(v.speed) > 0.6 && Math.abs(input.moveX) > 0.05) {
      const steerSign = v.speed >= 0 ? 1 : -1;
      const speedFactor = Math.min(1, Math.abs(v.speed) / 10);
      const driftMult = input.handbrake ? 1.45 : 1.0;
      v.yaw -= input.moveX * v.rig.turnRate * steerSign * speedFactor * driftMult * dt;
    }

    const fwdX = -Math.sin(v.yaw);
    const fwdZ = -Math.cos(v.yaw);
    const nextX = v.x + fwdX * v.speed * dt;
    const nextZ = v.z + fwdZ * v.speed * dt;

    const col = this.resolveCircleVsColliders(nextX, nextZ, v.rig.halfWidth + 0.15);
    if (col.hitBarricade && Math.abs(v.speed) > 14) {
      this.destroyBarricade(col.hitBarricade, true);
      this.shakeIntensity = Math.min(1.1, Math.abs(v.speed) * 0.025);
      const afterBreak = this.resolveCircleVsColliders(nextX, nextZ, v.rig.halfWidth + 0.15, true);
      v.x = afterBreak.x;
      v.z = afterBreak.z;
      v.speed *= afterBreak.hit ? -0.32 : 0.72;
    } else if (col.hit && Math.abs(v.speed) > 10) {
      const impact = Math.abs(v.speed);
      this.audio.playImpact(impact / maxSpd);
      this.shakeIntensity = Math.min(1.1, impact * 0.03);
      this.spawnParticles(col.x, v.y + 0.7, col.z, 6, 0xfbbf24, 6);
      if (impact > 21) {
        this.damagePlayer(Math.round((impact - 17) * 1.45), 'crash');
        this.damageVehicle(v, Math.round((impact - 16) * 2.1), false);
      }
      v.speed *= -0.32;
      v.x = col.x;
      v.z = col.z;
    } else {
      if (col.hit) {
        v.speed *= 0.2;
      }
      v.x = col.x;
      v.z = col.z;
    }

    let onRampHeight = 0;
    for (const r of this.world.ramps) {
      if (Math.abs(v.x - r.x) < r.halfW && Math.abs(v.z - r.z) < r.halfL) {
        const along = (v.x - r.x) * r.dirX + (v.z - r.z) * r.dirZ + r.halfL;
        const t = THREE.MathUtils.clamp(along / (r.halfL * 2), 0, 1);
        onRampHeight = t * r.height;
        if (t > 0.88 && v.y <= onRampHeight + 0.25 && Math.abs(v.speed) > 15) {
          v.vy = Math.abs(v.speed) * 0.36;
          this.cash += 150;
          this.showBanner('Stunt Jump Bonus +₹150!');
          this.audio.playChime(true);
        }
      }
    }

    if (v.y > onRampHeight || v.vy > 0) {
      v.vy -= 24 * dt;
      v.y += v.vy * dt;
      if (v.y <= onRampHeight) {
        v.y = onRampHeight;
        v.vy = 0;
      }
    } else {
      v.y = onRampHeight;
    }

    // Heavy GTA IV Suspension Pitch & Body Roll
    const accelDelta = (v.speed - v.prevSpeed) / Math.max(0.008, dt);
    const targetPitch = THREE.MathUtils.clamp(accelDelta * 0.0022, -0.065, 0.065);
    const targetRoll = input.moveX * Math.min(1, Math.abs(v.speed) / 22) * 0.075;
    v.pitchTilt = THREE.MathUtils.damp(v.pitchTilt, targetPitch, 9, dt);
    v.rollTilt = THREE.MathUtils.damp(v.rollTilt, targetRoll, 9, dt);
    v.rig.chassisGroup.rotation.set(v.pitchTilt, 0, v.rollTilt);

    if (v.rig.steeringWheel) {
      v.rig.steeringWheel.rotation.z = THREE.MathUtils.damp(
        v.rig.steeringWheel.rotation.z,
        -input.moveX * 0.78,
        12,
        dt,
      );
    }

    const wheelSpin = v.speed * dt * 2.4;
    for (const w of v.rig.wheels) {
      w.rotation.x -= wheelSpin;
    }
    v.rig.group.position.set(v.x, v.y, v.z);
    v.rig.group.rotation.set(0, v.yaw, 0);

    // Update vehicle headlight SpotLight
    if (this.headlightSpot.visible) {
      this.headlightSpot.position.set(v.x + fwdX * 1.5, v.y + 1.0, v.z + fwdZ * 1.5);
      this.headlightSpot.target.position.set(v.x + fwdX * 16, v.y, v.z + fwdZ * 16);
    }

    this.playerX = v.x;
    this.playerY = v.y;
    this.playerZ = v.z;
    this.playerYaw = v.yaw;
  }

  private updateAITraffic(dt: number, elapsed: number): void {
    const roadCoordsX = this.world.roadCoordsX;
    const roadCoordsZ = this.world.roadCoordsZ;
    const minTrafficX =
      this.world.westWaterX !== null ? roadCoordsX[0] - 8 : roadCoordsX[0] - 28;
    const maxTrafficX = roadCoordsX[roadCoordsX.length - 1] + 28;
    const minTrafficZ = roadCoordsZ[0] - 28;
    const maxTrafficZ = this.world.waterZ - 15;

    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.occupantDriven) continue;

      if (v.destroyed) {
        v.wreckTimer -= dt;
        v.speed = THREE.MathUtils.damp(v.speed, 0, 4.5, dt);

        if (v.y > 0 || v.vy !== 0) {
          v.vy -= 26 * dt;
          v.y += v.vy * dt;
          if (v.y <= 0) {
            v.y = 0;
            v.vy = Math.abs(v.vy) > 4.2 ? -v.vy * 0.24 : 0;
          }
        }

        const flameGroup = v.rig.chassisGroup.userData.wreckFlames as THREE.Group | undefined;
        if (flameGroup) {
          flameGroup.visible = v.wreckTimer > 4;
          const flicker = 0.88 + Math.sin(elapsed * 22 + v.id) * 0.2;
          flameGroup.scale.set(1, flicker, 1);
        }

        if (v.wreckTimer > 4 && Math.random() < 0.34) {
          this.spawnParticles(v.x, v.y + 1.0, v.z, 1, Math.random() < 0.45 ? 0xf97316 : 0x27272a, 2.8);
        }

        v.rig.chassisGroup.rotation.set(v.pitchTilt, 0, v.rollTilt);
        v.rig.group.position.set(v.x, v.y, v.z);
        v.rig.group.rotation.y = v.yaw;

        if (v.wreckTimer <= 0) {
          const wasTraffic = v.originalTraffic;
          const kind = v.rig.kind;
          v.rig.licensePlateTexture?.dispose();
          this.disposeGroupResources(v.rig.group);
          this.scene.remove(v.rig.group);
          this.vehicles.splice(i, 1);
          if (wasTraffic) {
            const edgeCoord = Math.random() < 0.5 ? roadCoordsX[1] : roadCoordsX[2];
            const spawnZ = Math.random() < 0.5 ? minTrafficZ + 10 : maxTrafficZ - 8;
            const dir: 1 | -1 = spawnZ < 0 ? 1 : -1;
            this.spawnVehicle(kind, edgeCoord, spawnZ, dir === 1 ? Math.PI : 0, true, 'z', dir);
          }
        }
        continue;
      }

      if (v.hp < v.maxHp * 0.4 && Math.random() < 0.3) {
        this.spawnParticles(
          v.x,
          v.y + 0.9,
          v.z,
          1,
          v.hp < v.maxHp * 0.22 && Math.random() < 0.5 ? 0xf97316 : 0x3f3f46,
          2.6,
        );
      }

      if (v.isPolice && v.rig.beaconRed && v.rig.beaconBlue) {
        const flash = Math.sin(elapsed * 16) > 0;
        (v.rig.beaconRed.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 2.8 : 0.2;
        (v.rig.beaconBlue.material as THREE.MeshStandardMaterial).emissiveIntensity = flash ? 0.2 : 2.8;
      }

      if (v.isPolice && this.wantedStars > 0 && this.phase === 'playing') {
        const isHeavySuv = v.rig.kind === 'police_suv';
        const dx = this.playerX - v.x;
        const dz = this.playerZ - v.z;
        const distToPlayer = Math.hypot(dx, dz);
        const desiredYaw = Math.atan2(-dx, -dz);
        v.yaw += clampAngleDiff(v.yaw, desiredYaw) * (1 - Math.exp(-(isHeavySuv ? 3.8 : 3.4) * dt));
        const targetSpeed = (isHeavySuv ? 24.5 : 22) + this.wantedStars * 2.2;
        v.speed = THREE.MathUtils.damp(v.speed, targetSpeed, 3, dt);
        const nx = v.x - Math.sin(v.yaw) * v.speed * dt;
        const nz = v.z - Math.cos(v.yaw) * v.speed * dt;
        const col = this.resolveCircleVsColliders(nx, nz, v.rig.halfWidth + 0.15, true);
        if (col.hit) {
          v.yaw += Math.PI * 0.45;
          v.speed *= 0.4;
        }
        v.x = col.x;
        v.z = col.z;

        // Armed Police return fire at 2+ Wanted Stars (Police SUVs fire heavier/faster bursts)
        if (this.wantedStars >= 2 && distToPlayer < (isHeavySuv ? 56 : 48) && distToPlayer > 4) {
          v.fireCooldown -= dt;
          if (v.fireCooldown <= 0) {
            const baseCd = isHeavySuv ? 1.15 : 1.45;
            v.fireCooldown = Math.max(0.45, baseCd - this.wantedStars * 0.18);
            const aimYaw = Math.atan2(-dx, -dz) + (Math.random() - 0.5) * 0.09;
            const muzzleX = v.x - Math.sin(aimYaw) * (v.rig.halfLength + 0.4);
            const muzzleY = v.y + (isHeavySuv ? 1.4 : 1.25);
            const muzzleZ = v.z - Math.cos(aimYaw) * (v.rig.halfLength + 0.4);
            this.audio.playGunshot(isHeavySuv ? 'rifle' : 'pistol');
            this.triggerFlashLight(muzzleX, muzzleY, muzzleZ, 0xffaa44, 14, 24);
            this.spawnProjectile(
              false,
              false,
              muzzleX,
              muzzleY,
              muzzleZ,
              -Math.sin(aimYaw) * (isHeavySuv ? 66 : 58),
              0,
              -Math.cos(aimYaw) * (isHeavySuv ? 66 : 58),
              this.currentVehicle ? (isHeavySuv ? 9 : 7) : isHeavySuv ? 14 : 11,
              isHeavySuv ? 0xf97316 : 0xef4444,
              1.1,
            );
          }
        }
      } else if (v.isTraffic) {
        v.aiTurnCooldown = Math.max(0, v.aiTurnCooldown - dt);
        const vx = v.aiAxis === 'x' ? v.aiDir * v.speed : 0;
        const vz = v.aiAxis === 'z' ? v.aiDir * v.speed : 0;
        v.x += vx * dt;
        v.z += vz * dt;

        if (v.x > maxTrafficX || v.x < minTrafficX) {
          v.aiDir = v.x > 0 ? -1 : 1;
          v.x = THREE.MathUtils.clamp(v.x, minTrafficX + 1, maxTrafficX - 1);
        }
        if (v.z > maxTrafficZ || v.z < minTrafficZ) {
          v.aiDir = v.z > 0 ? -1 : 1;
          v.z = THREE.MathUtils.clamp(v.z, minTrafficZ + 1, maxTrafficZ - 1);
        }

        if (v.aiTurnCooldown <= 0) {
          const checkCoords = v.aiAxis === 'z' ? roadCoordsZ : roadCoordsX;
          for (const rc of checkCoords) {
            const atCross =
              v.aiAxis === 'z' ? Math.abs(v.z - rc) < 1.2 : Math.abs(v.x - rc) < 1.2;
            if (atCross && Math.random() < 0.35) {
              v.aiAxis = v.aiAxis === 'z' ? 'x' : 'z';
              v.aiDir = Math.random() < 0.5 ? 1 : -1;
              v.aiTurnCooldown = 3.2;
              break;
            }
          }
        }

        const targetYaw =
          v.aiAxis === 'z'
            ? v.aiDir === 1
              ? Math.PI
              : 0
            : v.aiDir === 1
              ? -Math.PI / 2
              : Math.PI / 2;
        v.yaw += clampAngleDiff(v.yaw, targetYaw) * (1 - Math.exp(-8 * dt));
      } else {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 5, dt);
      }

      for (const w of v.rig.wheels) {
        w.rotation.x -= v.speed * dt * 2.1;
      }
      v.rig.group.position.set(v.x, v.y, v.z);
      v.rig.group.rotation.y = v.yaw;
    }
  }

  private updatePedestrians(dt: number): void {
    const minPedX = this.world.westWaterX !== null ? this.world.westWaterX + 14 : this.world.bounds.minX + 14;
    const maxPedX = this.world.roadCoordsX[this.world.roadCoordsX.length - 1] + 12;
    const minPedZ = this.world.roadCoordsZ[0] - 12;
    const maxPedZ = this.world.waterZ - 16;

    for (const p of this.pedestrians) {
      if (!p.alive) {
        if (p.deadTimer > 0) {
          p.deadTimer -= dt;
          if (p.deadTimer <= 0) {
            p.rig.group.visible = false;
            p.rig.group.rotation.x = 0;
          }
        }
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0) {
          const ang = Math.random() * Math.PI * 2;
          const rx = Math.cos(ang) * 44;
          const rz = Math.sin(ang) * 44;
          p.x = THREE.MathUtils.clamp(rx, minPedX, maxPedX);
          p.z = THREE.MathUtils.clamp(rz, minPedZ, maxPedZ);
          p.alive = true;
          p.deadTimer = 0;
          p.rig.group.rotation.set(0, p.yaw, 0);
          p.rig.group.position.set(p.x, 0, p.z);
          p.rig.group.visible = true;
        }
        continue;
      }
      p.turnTimer -= dt;
      if (p.turnTimer <= 0) {
        p.yaw += (Math.random() - 0.5) * 2.2;
        p.turnTimer = 2.5 + Math.random() * 3.5;
      }
      const nx = p.x - Math.sin(p.yaw) * p.speed * dt;
      const nz = p.z - Math.cos(p.yaw) * p.speed * dt;
      const col = this.resolveCircleVsColliders(nx, nz, 0.45);
      if (col.hit) {
        p.yaw += Math.PI * 0.75;
      }
      p.x = col.x;
      p.z = col.z;
      p.walkPhase += dt * 7;
      const swing = Math.sin(p.walkPhase) * 0.45;
      p.rig.leftLeg.rotation.x = swing;
      p.rig.rightLeg.rotation.x = -swing;
      p.rig.leftArm.rotation.x = -swing * 0.8;
      p.rig.rightArm.rotation.x = swing * 0.8;
      p.rig.group.position.set(p.x, 0, p.z);
      p.rig.group.rotation.y = p.yaw;
    }
  }

  public tryFireWeapon(): void {
    if (this.phase !== 'playing' || this.fireCooldown > 0) return;
    this.audio.unlock();

    const cfg = WEAPON_CONFIG[this.weaponId];

    // Determine firing aim vector (in 3rd-person on foot, align character smoothly to camera look yaw)
    let aimYaw = this.playerYaw;
    let aimPitch = 0;
    if (this.currentVehicle) {
      aimYaw =
        this.cameraMode === 'first'
          ? this.currentVehicle.yaw + this.camOrbitYaw
          : this.currentVehicle.yaw;
      aimPitch = this.cameraMode === 'first' ? this.camOrbitPitch : 0.02;
    } else if (this.cameraMode === 'first') {
      aimYaw = this.playerYaw;
      aimPitch = this.camOrbitPitch;
    } else {
      const totalYaw = this.playerYaw + this.camOrbitYaw;
      this.playerYaw = totalYaw;
      this.camOrbitYaw = 0;
      aimYaw = totalYaw;
      aimPitch = 0.01;
    }

    const fwdX = -Math.sin(aimYaw) * Math.cos(aimPitch);
    const fwdY = Math.sin(aimPitch);
    const fwdZ = -Math.cos(aimYaw) * Math.cos(aimPitch);

    if (this.weaponId === 'melee') {
      this.fireCooldown = cfg.cooldown;
      this.meleeAnimTimer = 0.25;
      this.audio.playMeleeSwing();
      const reach = this.currentVehicle ? 3.2 : cfg.range;

      for (const ped of this.pedestrians) {
        if (!ped.alive) continue;
        const dx = ped.x - this.playerX;
        const dz = ped.z - this.playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist < reach) {
          const dot = dist > 0.01 ? (dx * fwdX + dz * fwdZ) / dist : 1;
          if (dot > 0.1 || dist < 1.2) {
            this.knockOutPedestrian(ped, 55);
          }
        }
      }

      for (const v of this.vehicles) {
        if (v === this.currentVehicle || v.destroyed) continue;
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (d < v.rig.halfWidth + reach) {
          this.damageVehicle(v, cfg.damage, true);
          this.spawnParticles(v.x, 1.0, v.z, 5, 0xfbbf24, 5);
          break;
        }
      }
      return;
    }

    if (this.weaponAmmo[this.weaponId] <= 0) {
      this.fireCooldown = 0.3;
      this.audio.playChime(false);
      this.showBanner(`Out of ${cfg.name} ammo! Grab an Ammo Crate or press 1-4`, 2.2);
      return;
    }

    this.weaponAmmo[this.weaponId]--;
    this.fireCooldown = cfg.cooldown;
    this.recoilAnimTimer = 0.16;

    if (this.weaponId === 'rpg') {
      this.audio.playRocketLaunch();
    } else {
      this.audio.playGunshot(this.weaponId);
    }

    const muzzleDist = this.currentVehicle ? this.currentVehicle.rig.halfLength + 0.7 : 0.95;
    const muzzleX = this.playerX + fwdX * muzzleDist;
    const muzzleY = (this.currentVehicle ? this.currentVehicle.y + 1.15 : this.playerY + 1.38);
    const muzzleZ = this.playerZ + fwdZ * muzzleDist;

    const baseDamage = cfg.damage;
    const effectiveDamage =
      this.weaponId === 'pistol' && this.gunUpgrades.pistol
        ? 95
        : this.weaponId === 'rifle' && this.gunUpgrades.rifle
          ? 70
          : this.weaponId === 'rpg' && this.gunUpgrades.rpg
            ? 260
            : baseDamage;

    this.triggerFlashLight(
      muzzleX,
      muzzleY + 0.15,
      muzzleZ,
      this.weaponId === 'rpg' ? 0xff9234 : 0xffca58,
      this.weaponId === 'rpg' ? 24 : 18,
      28,
    );
    this.spawnParticles(muzzleX, muzzleY, muzzleZ, 4, cfg.color, 3.6);
    this.spawnProjectile(
      true,
      this.weaponId === 'rpg',
      muzzleX,
      muzzleY,
      muzzleZ,
      fwdX * cfg.speed,
      fwdY * cfg.speed,
      fwdZ * cfg.speed,
      effectiveDamage,
      cfg.color,
      cfg.range / cfg.speed,
    );
  }

  private spawnProjectile(
    fromPlayer: boolean,
    isRocket: boolean,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    damage: number,
    colorHex: number,
    maxLife: number,
  ): void {
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) {
        pr.active = true;
        pr.fromPlayer = fromPlayer;
        pr.isRocket = isRocket;
        pr.x = x;
        pr.y = y;
        pr.z = z;
        pr.vx = vx;
        pr.vy = vy;
        pr.vz = vz;
        pr.damage = damage;
        pr.life = 0;
        pr.maxLife = maxLife;
        pr.colorHex = colorHex;
        return;
      }
    }
  }

  private knockOutPedestrian(ped: PedestrianEntity, cashReward: number, byPlayer = true): void {
    if (!ped.alive) return;
    ped.alive = false;
    ped.deadTimer = 4.5;
    ped.respawnTimer = 14;
    ped.rig.group.visible = true;
    ped.rig.group.rotation.x = Math.PI / 2;
    ped.rig.group.position.set(ped.x, 0.22, ped.z);
    if (byPlayer) {
      this.kills++;
      this.cash += cashReward;
      this.addWantedHeat(1);
    }
    this.spawnParticles(ped.x, 0.85, ped.z, 10, 0xef4444, 6.2);
    this.spawnParticles(ped.x, 0.55, ped.z, 6, 0x991b1b, 4.0);
  }

  private damageVehicle(v: VehicleEntity, amount: number, byPlayer: boolean): void {
    if (v.destroyed) return;
    v.hp = Math.max(0, v.hp - amount);
    if (byPlayer && v.isPolice) {
      this.addWantedHeat(1);
    }
    if (v.hp <= 0) {
      v.destroyed = true;
      v.isTraffic = false;
      v.speed = 0;
      v.wreckTimer = 24;
      v.vy = 8.5 + Math.random() * 4.0;
      v.pitchTilt = (Math.random() < 0.5 ? 1 : -1) * (0.18 + Math.random() * 0.16);
      v.rollTilt = (Math.random() < 0.5 ? 1 : -1) * (0.22 + Math.random() * 0.18);
      scorchVehicleWreck(v.rig);

      this.kills += v.isPolice ? 2 : 1;
      if (byPlayer) {
        this.cash += v.isPolice ? 250 : 120;
        this.addWantedHeat(v.isPolice ? 2 : 1);
      }
      const wasPlayerInVehicle = v === this.currentVehicle;
      if (wasPlayerInVehicle) {
        this.toggleVehicleInteract();
        this.damagePlayer(65, 'explosion');
      }
      this.triggerExplosion(v.x, v.y + 0.7, v.z, 10.5, !wasPlayerInVehicle);
    }
  }

  private triggerExplosion(
    x: number,
    y: number,
    z: number,
    radius: number,
    canDamagePlayer: boolean,
  ): void {
    this.audio.playExplosion();
    this.triggerFlashLight(x, y + 1.2, z, 0xff8c2a, 65, 48);
    this.shakeIntensity = Math.max(this.shakeIntensity, 2.0);
    this.hitstopTimer = 0.045;
    this.spawnParticles(x, y + 0.5, z, 22, 0xf97316, 13.5);
    this.spawnParticles(x, y + 0.9, z, 14, 0xfacc15, 10.5);
    this.spawnParticles(x, y + 1.2, z, 12, 0x27272a, 8);

    for (const ped of this.pedestrians) {
      if (!ped.alive) continue;
      if (Math.hypot(ped.x - x, ped.z - z) < radius) {
        this.knockOutPedestrian(ped, 75);
      }
    }

    for (const v of this.vehicles) {
      if (v.destroyed) continue;
      const dist = Math.hypot(v.x - x, v.z - z);
      if (dist < radius) {
        const falloff = 1 - dist / radius;
        this.damageVehicle(v, Math.round(falloff * 185), true);
      }
    }

    for (const b of this.barricades) {
      if (!b.destroyed && Math.hypot(b.x - x, b.z - z) < radius + 2.0) {
        this.destroyBarricade(b, true);
      }
    }

    if (canDamagePlayer && this.phase === 'playing') {
      const playerDist = Math.hypot(this.playerX - x, this.playerZ - z);
      if (playerDist < radius) {
        const dmg = Math.round((1 - playerDist / radius) * 72);
        if (dmg > 4) {
          this.damagePlayer(dmg, 'explosion');
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.projectiles.length; i++) {
      const pr = this.projectiles[i];
      if (!pr.active) continue;
      anyChanged = true;
      pr.life += dt;
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;

      if (pr.isRocket && Math.random() < 0.7) {
        this.spawnParticles(pr.x, pr.y, pr.z, 1, 0xd6d3d1, 1.8);
      }

      let hit = pr.life >= pr.maxLife || pr.y <= 0.1;

      if (!hit) {
        for (let ci = 0; ci < this.world.colliders.length; ci++) {
          const c = this.world.colliders[ci];
          if (
            pr.x >= c.minX &&
            pr.x <= c.maxX &&
            pr.z >= c.minZ &&
            pr.z <= c.maxZ &&
            pr.y <= c.maxY
          ) {
            hit = true;
            break;
          }
        }
      }

      if (!hit) {
        for (let bi = 0; bi < this.barricades.length; bi++) {
          const b = this.barricades[bi];
          if (b.destroyed) continue;
          const c = b.collider;
          if (
            pr.x >= c.minX &&
            pr.x <= c.maxX &&
            pr.z >= c.minZ &&
            pr.z <= c.maxZ &&
            pr.y <= c.maxY
          ) {
            hit = true;
            if (pr.fromPlayer && !pr.isRocket) {
              b.hp -= pr.damage;
              if (b.hp <= 0) {
                this.destroyBarricade(b, true);
              }
            }
            break;
          }
        }
      }

      if (!hit && pr.fromPlayer) {
        for (const ped of this.pedestrians) {
          if (!ped.alive) continue;
          if (Math.hypot(ped.x - pr.x, ped.z - pr.z) < 0.95 && pr.y < 2.2) {
            hit = true;
            if (!pr.isRocket) {
              this.knockOutPedestrian(ped, 75);
            }
            break;
          }
        }
        if (!hit) {
          for (const v of this.vehicles) {
            if (v === this.currentVehicle || v.destroyed) continue;
            if (Math.hypot(v.x - pr.x, v.z - pr.z) < v.rig.halfWidth + 0.75 && pr.y < 2.4) {
              hit = true;
              if (!pr.isRocket) {
                this.damageVehicle(v, pr.damage, true);
                this.spawnParticles(pr.x, pr.y, pr.z, 5, 0xfbbf24, 5);
              }
              break;
            }
          }
        }
      } else if (!hit && !pr.fromPlayer) {
        const hitRad = this.currentVehicle ? this.currentVehicle.rig.halfWidth + 0.6 : 0.75;
        if (Math.hypot(this.playerX - pr.x, this.playerZ - pr.z) < hitRad && pr.y < 2.3) {
          hit = true;
          this.damagePlayer(pr.damage, 'gunfire');
        }
      }

      if (hit) {
        if (pr.isRocket) {
          const blastRadius = pr.fromPlayer && this.gunUpgrades.rpg ? 13.2 : 9.8;
          this.triggerExplosion(pr.x, Math.max(0.35, pr.y), pr.z, blastRadius, true);
        } else {
          this.spawnParticles(pr.x, Math.max(0.2, pr.y), pr.z, 3, 0xfbbf24, 3.5);
        }
        pr.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.projectileMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      _dummy.position.set(pr.x, pr.y, pr.z);
      _dummy.rotation.set(0, Math.atan2(-pr.vx, -pr.vz), 0);
      if (pr.isRocket) {
        _dummy.scale.set(2.2, 2.2, 1.9);
      } else {
        _dummy.scale.set(0.8, 0.8, 1.25);
      }
      _dummy.updateMatrix();
      this.projectileMesh.setMatrixAt(i, _dummy.matrix);
      this.projectileColor.setHex(pr.colorHex);
      this.projectileMesh.setColorAt(i, this.projectileColor);
    }
    if (anyChanged) {
      this.projectileMesh.instanceMatrix.needsUpdate = true;
      if (this.projectileMesh.instanceColor) this.projectileMesh.instanceColor.needsUpdate = true;
    }
  }

  private checkWaterHazard(dt: number): void {
    const inSouthWater = this.playerZ > this.world.waterZ + 2.0;
    const inWestWater =
      this.world.westWaterX !== null && this.playerX < this.world.westWaterX - 2.0;
    const inDeepWater = (inSouthWater || inWestWater) && this.playerY < 0.45;
    if (!inDeepWater) {
      this.drownDamageAcc = 0;
      if (!this.currentVehicle && this.playerY < 0) {
        this.playerY = THREE.MathUtils.damp(this.playerY, 0, 8, dt);
      }
      return;
    }

    if (this.currentVehicle) {
      this.currentVehicle.speed *= Math.exp(-4.5 * dt);
      this.currentVehicle.y = THREE.MathUtils.damp(this.currentVehicle.y, -0.85, 3, dt);
    } else {
      this.playerY = THREE.MathUtils.damp(this.playerY, -0.58, 3.5, dt);
    }

    this.drownDamageAcc += 28 * dt;
    if (this.drownDamageAcc >= 6) {
      const dmg = Math.floor(this.drownDamageAcc);
      this.drownDamageAcc -= dmg;
      this.showBanner('Deep Water! Swim or climb back onto the pier!', 1.2);
      this.damagePlayer(dmg, 'drowned', true);
    }
  }

  private handleVehicleCollisions(): void {
    // Check moving vehicles hitting pedestrians (player roadkills OR AI street traffic)
    for (const v of this.vehicles) {
      if (v.destroyed || Math.abs(v.speed) <= 5) continue;
      const hitRad = v.rig.halfWidth + 0.65;
      const isPlayerCar = v === this.currentVehicle;
      for (const ped of this.pedestrians) {
        if (!ped.alive) continue;
        if (Math.hypot(v.x - ped.x, v.z - ped.z) < hitRad) {
          this.knockOutPedestrian(ped, isPlayerCar ? 65 : 0, isPlayerCar);
          if (isPlayerCar) {
            this.audio.playImpact(0.55);
            this.shakeIntensity = Math.max(this.shakeIntensity, 0.38);
          }
        }
      }
    }

    if (!this.currentVehicle) {
      for (const v of this.vehicles) {
        if (v.destroyed) continue;
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (v.isPolice && this.wantedStars > 0 && d < 2.2) {
          this.damagePlayer(18, Math.abs(v.speed) > 14 ? 'traffic' : 'busted');
          v.speed *= -0.4;
        } else if (Math.abs(v.speed) > 9 && d < v.rig.halfWidth + 0.65 && this.trafficHitCooldown <= 0) {
          this.trafficHitCooldown = 0.75;
          const dmg = Math.min(44, Math.round(Math.abs(v.speed) * 1.45));
          this.spawnParticles(this.playerX, 0.9, this.playerZ, 8, 0xef4444, 5);
          this.damagePlayer(dmg, 'traffic');
          v.speed *= 0.45;
        }
      }
      return;
    }

    const p = this.currentVehicle;
    for (const other of this.vehicles) {
      if (other.id === p.id) continue;
      const dx = p.x - other.x;
      const dz = p.z - other.z;
      const minSep = p.rig.halfWidth + other.rig.halfWidth + 0.5;
      const dist = Math.hypot(dx, dz);
      if (dist < minSep && dist > 0.001) {
        const overlap = minSep - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        p.x += nx * overlap * 0.5;
        p.z += nz * overlap * 0.5;
        other.x -= nx * overlap * 0.5;
        other.z -= nz * overlap * 0.5;

        const impactSpeed = Math.abs(p.speed - other.speed);
        if (impactSpeed > 12) {
          this.audio.playImpact(impactSpeed / 30);
          this.shakeIntensity = Math.min(1.2, impactSpeed * 0.035);
          this.hitstopTimer = 0.045;
          this.spawnParticles((p.x + other.x) * 0.5, 0.8, (p.z + other.z) * 0.5, 8, 0xfbbf24, 7);
          p.speed *= 0.45;
          other.speed *= 0.25;
          this.damageVehicle(other, Math.round(impactSpeed * 1.8), true);
          if (other.isPolice) {
            this.damagePlayer(12, 'crash');
            this.addWantedHeat(1);
          } else if (impactSpeed > 23) {
            this.damagePlayer(Math.round((impactSpeed - 18) * 1.3), 'crash');
            this.addWantedHeat(1);
          } else if (impactSpeed > 18) {
            this.addWantedHeat(1);
          }
        }
      }
    }
  }

  private damagePlayer(amount: number, cause: DeathCause, silentImpact = false): void {
    this.health = Math.max(0, this.health - amount);
    if (!silentImpact) {
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.85);
      this.audio.playImpact(0.9);
    }
    if (this.health <= 0 && this.phase === 'playing') {
      this.deathCause = cause;
      this.phase = 'busted';
      this.handleBlur();
      this.onPhaseChange?.('busted');
      this.emitHud();
    }
  }

  private checkCollectibles(): void {
    for (const c of this.world.collectibles) {
      if (c.cooldown > 0) continue;
      const d = Math.hypot(c.x - this.playerX, c.z - this.playerZ);
      if (d < 2.6) {
        c.cooldown = 18;
        c.mesh.visible = false;
        this.spawnParticles(c.x, 1, c.z, 10, 0xfacc15, 5);
        this.audio.playChime(true);
        if (c.kind === 'chai') {
          this.boostCharge = 100;
          this.health = Math.min(this.maxHealth, this.health + 15);
          this.showBanner('Hot Tea Boost! +15 HP & Full Nitro');
        } else if (c.kind === 'bribe') {
          this.wantedStars = Math.max(0, this.wantedStars - 2);
          if (this.wantedStars < 3) {
            this.clearBarricades();
          }
          this.showBanner('Police Bribe Cleared 2 ★ Stars!');
        } else if (c.kind === 'ammo') {
          this.weaponAmmo.pistol += 24;
          this.weaponAmmo.rifle += 45;
          this.weaponAmmo.rpg += 2;
          this.showBanner('Ammo Crate! +24 Pistol, +45 AK-47, +2 RPG');
        } else {
          this.cash += 350;
          this.showBanner('Found Cash Stash +₹350!');
        }
      }
    }
  }

  private checkMissionProgress(): void {
    if (!this.mission) return;
    const dist = Math.hypot(this.mission.targetX - this.playerX, this.mission.targetZ - this.playerZ);
    this.mission.distanceMeters = Math.round(dist);

    if (dist < 4.5) {
      if (this.mission.stage === 'pickup') {
        if (!this.currentVehicle) {
          this.showBanner('Enter an Auto-Rickshaw or Taxi to pick up Passenger!', 1.5);
          return;
        }
        const dropLandmark =
          this.world.landmarks.find((l) => l.name === this.mission!.dropoffLabel) ||
          this.world.landmarks[0];
        this.mission.stage = 'dropoff';
        this.mission.targetX = dropLandmark.x;
        this.mission.targetZ = dropLandmark.z;
        this.beaconGroup.position.set(dropLandmark.x, 0, dropLandmark.z);
        this.audio.playChime(true);
        this.showBanner(`Passenger onboard! Drive to ${dropLandmark.name}`);
      } else {
        const reward = this.mission.reward;
        this.cash += reward;
        this.missionsCompleted++;
        this.health = Math.min(this.maxHealth, this.health + 10);
        this.audio.playChime(true);
        this.spawnParticles(this.playerX, 1.2, this.playerZ, 12, 0x22c55e, 6);
        this.showBanner(`Fare Complete! Earned ₹${reward}`);
        this.assignNextMission();
      }
    }
  }

  private updateParticles(dt: number): void {
    let anyChanged = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.set(0.001, 0.001, 0.001);
        _dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.vy -= 9.5 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (1 - p.life / p.maxLife);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.rotation.set(p.life * 4, p.life * 3, 0);
      _dummy.scale.set(s, s, s);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
      this.particleColor.setHex(p.colorHex);
      this.particleMesh.setColorAt(i, this.particleColor);
    }
    if (anyChanged) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private emitHud(): void {
    const nearV = this.currentVehicle ? null : this.findNearestVehicle(4.6);
    const atGarage = this.isAtGarageBay();
    const atGunShop = this.isAtGunShop();
    const garageTarget = atGarage ? this.getGarageTargetVehicle() : null;
    const blips: MinimapBlip[] = [
      {
        x: this.world.airportGate.x,
        z: this.world.airportGate.z,
        kind: 'airport',
      },
      {
        x: this.world.garageBay.x,
        z: this.world.garageBay.z,
        kind: 'garage',
      },
      {
        x: this.world.gunShopPad.x,
        z: this.world.gunShopPad.z,
        kind: 'gunshop',
      },
    ];
    if (this.mission) {
      blips.push({ x: this.mission.targetX, z: this.mission.targetZ, kind: 'mission' });
    }
    for (const v of this.vehicles) {
      if (v === this.currentVehicle || v.destroyed) continue;
      if (v.isPolice && this.wantedStars > 0) {
        blips.push({ x: v.x, z: v.z, kind: 'police' });
      } else if (!v.isTraffic) {
        blips.push({ x: v.x, z: v.z, kind: 'vehicle' });
      }
    }
    for (const b of this.barricades) {
      if (!b.destroyed) {
        blips.push({ x: b.x, z: b.z, kind: 'barricade' });
      }
    }

    this.onHudUpdate({
      phase: this.phase,
      mode: this.currentVehicle ? 'vehicle' : 'foot',
      cameraMode: this.cameraMode,
      weather: this.weather,
      city: this.city,
      airportCode: this.world.airportGate.code,
      airportName: this.world.airportGate.name,
      atAirportGate: this.isAtAirportGate(),
      airportGateX: this.world.airportGate.x,
      airportGateZ: this.world.airportGate.z,
      atGarage,
      garageX: this.world.garageBay.x,
      garageZ: this.world.garageBay.z,
      garageVehicleKind:
        garageTarget && (garageTarget.rig.kind === 'auto' || garageTarget.rig.kind === 'taxi')
          ? garageTarget.rig.kind
          : null,
      garageVehicleName: garageTarget ? garageTarget.rig.name : null,
      garageBodyColor: garageTarget ? garageTarget.bodyColorId : 'stock',
      garageRimStyle: garageTarget ? garageTarget.rimStyleId : 'stock',
      garageLicensePlate: garageTarget
        ? garageTarget.licensePlate
        : getDefaultPlateForCity(this.city, 1),
      atGunShop,
      gunShopX: this.world.gunShopPad.x,
      gunShopZ: this.world.gunShopPad.z,
      vehicleName: this.currentVehicle ? this.currentVehicle.rig.name : 'On Foot',
      vehicleKind: this.currentVehicle ? this.currentVehicle.rig.kind : null,
      nearbyVehicleName: nearV ? nearV.rig.name : null,
      speedKmh: this.currentVehicle ? Math.round(Math.abs(this.currentVehicle.speed) * 3.1) : 0,
      health: Math.round(this.health),
      maxHealth: this.maxHealth,
      cash: this.cash,
      wantedStars: this.wantedStars,
      wantedCooldownRatio: this.wantedStars > 0 ? THREE.MathUtils.clamp(this.wantedTimer / 14, 0, 1) : 0,
      boostCharge: Math.round(this.boostCharge),
      missionsCompleted: this.missionsCompleted,
      kills: this.kills,
      weaponId: this.weaponId,
      weaponName: WEAPON_CONFIG[this.weaponId].name,
      ammo: this.weaponId === 'melee' ? null : this.weaponAmmo[this.weaponId],
      ammoCounts: { ...this.weaponAmmo },
      gunUpgrades: { ...this.gunUpgrades },
      deathCause: this.deathCause,
      mission: this.mission ? { ...this.mission } : null,
      bannerText: this.bannerText,
      muted: this.audio.isMuted(),
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      blips,
      landmarks: this.world.landmarks,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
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

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    const elapsed = now / 1000;

    this.updateSimulation(dt, elapsed);

    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    this.hudAccumulator += dt;
    if (this.hudAccumulator >= 0.08) {
      this.hudAccumulator = 0;
      this.emitHud();
    }

    this.scheduleNextTick();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.handleWheel);

    this.audio.dispose();
    this.textures.dispose();
    this.composer?.dispose();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => mat.dispose());
        } else if (m.material) {
          m.material.dispose();
        }
      }
    });

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
