import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  applyMorphsAndStyle,
  applyPoseToRig,
  applySoftBodyToRig,
  createCharacterRig,
  type CharacterRig,
  type GrabOffsets,
  type MeshDetailLevel,
} from './geometry';
import {
  applyImpulseToNode,
  createSoftBodyState,
  stepSoftBodyPhysics,
  triggerPhysicsImpulse,
  type SoftBodyState,
} from './physics';
import { LIGHTING_MAP } from './presets';
import { resolveQuality, type ResolvedQuality } from './quality';
import {
  createContactShadowTexture,
  createEyeTexture,
  createFaceTextures,
  createFloorHaloTexture,
  createHairTextures,
  createOutfitTextures,
  createSkinTextures,
  createSoftParticleTexture,
  createStudioFloorTexture,
  createVolumetricBeamTexture,
  type ProceduralPbrTextureSet,
} from './textures';
import type {
  ActionId,
  CameraPresetId,
  CharacterState,
  LightingPresetId,
} from './types';

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  full: { pos: [0.92, 1.12, 3.45], target: [0, 0.80, 0] },
  portrait: { pos: [0.12, 1.61, 0.72], target: [0, 1.55, 0.02] },
  torso: { pos: [0.76, 1.24, 1.12], target: [0, 1.16, 0.02] },
  side: { pos: [2.95, 1.06, 0.16], target: [0, 0.90, 0] },
  back: { pos: [-0.68, 1.24, -3.72], target: [0, 0.82, 0] },
};

export interface StudioCallbacks {
  onTapCharacter?: (zone: string) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export class StudioEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private bounceLight: THREE.DirectionalLight;
  private accentLight: THREE.PointLight;
  private softbox: THREE.RectAreaLight | null = null;
  private plinthMat: THREE.MeshStandardMaterial;
  private plinthRingMat: THREE.MeshStandardMaterial;
  private mirrorFloor: Reflector;
  private mirrorGlass: THREE.Mesh;
  private stageHaloMat: THREE.MeshBasicMaterial;
  private stageHalo: THREE.Mesh;
  private cinemaStageGroup: THREE.Group;
  private beamRimMat: THREE.MeshBasicMaterial;
  private beamKeyMat: THREE.MeshBasicMaterial;
  private stripCoreMat: THREE.MeshBasicMaterial;
  private stripAuraMat: THREE.MeshBasicMaterial;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private outputPass: OutputPass | null = null;
  private usePostProcessing = false;
  private particles: THREE.Points;
  private particleMat: THREE.PointsMaterial;
  private particleTex: THREE.CanvasTexture;
  private shadowDisc: THREE.Mesh;
  private shadowDiscMat: THREE.MeshBasicMaterial;
  private flashRing: THREE.Mesh;
  private flashRingMat: THREE.MeshBasicMaterial;
  private flashProgress = 1;

  private rig: CharacterRig;
  private skinTex: ProceduralPbrTextureSet | null = null;
  private faceTex: ProceduralPbrTextureSet | null = null;
  private outfitTex: ProceduralPbrTextureSet | null = null;
  private hairTex: ProceduralPbrTextureSet | null = null;
  private eyeTex: THREE.CanvasTexture | null = null;
  private floorTex: THREE.CanvasTexture;
  private contactTex: THREE.CanvasTexture;
  private stageBeamTex: THREE.CanvasTexture;
  private stageHaloTex: THREE.CanvasTexture;
  private sssUniforms = {
    uSssStrength: { value: 0 },
    uSssTint: { value: new THREE.Color('#f27462') },
  };

  private softBody: SoftBodyState = createSoftBodyState();
  private state: CharacterState;
  private isDancing = false;
  private danceTimer = 0;

  private lastSkinKey = '';
  private lastFaceKey = '';
  private lastOutfitKey = '';
  private lastHairKey = '';
  private lastEyeKey = '';
  private lastMorphStyleKey = '';
  private lastGraphicsKey = '';
  private currentShadowRes = 1024;
  private meshDetail: MeshDetailLevel = 'ultra';
  private activeQuality: ResolvedQuality = 'ultra';
  private lastRenderTime = 0;

  private camGoalPos = new THREE.Vector3();
  private camGoalTarget = new THREE.Vector3();
  private camTransitionActive = false;

  private lastAzimuth = 0;
  private prevTime = performance.now();
  private elapsed = 0;
  private posePushUp = 0;
  private frameId = 0;
  private disposed = false;

  // Interactive bust/glute grab-drag-shake state
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private downPos = { x: 0, y: 0 };
  private activeGrabZone: 'bust' | 'glute' | null = null;
  private activeGrabSide: 'L' | 'R' | 'both' = 'both';
  private activePointerId: number | null = null;
  private grabLastPos = { x: 0, y: 0 };
  private grabLastTime = 0;
  private grabMoved = false;
  private grabVel = { x: 0, y: 0, z: 0 };
  private grabTarget: GrabOffsets = {
    bustL: [0, 0, 0],
    bustR: [0, 0, 0],
    gluteL: [0, 0, 0],
    gluteR: [0, 0, 0],
  };
  private grabCurrent: GrabOffsets = {
    bustL: [0, 0, 0],
    bustR: [0, 0, 0],
    gluteL: [0, 0, 0],
    gluteR: [0, 0, 0],
  };
  private camRight = new THREE.Vector3();
  private camUp = new THREE.Vector3();
  private camFwd = new THREE.Vector3();
  private tmpDragWorld = new THREE.Vector3();
  private callbacks: StudioCallbacks;

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialState: CharacterState,
    callbacks: StudioCallbacks = {},
  ) {
    this.container = container;
    this.state = structuredClone(initialState);
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    const resolved = resolveQuality(this.state.graphics, { hasWebGl: true });
    this.activeQuality = resolved === 'lite2d' ? 'low' : resolved;
    this.meshDetail = this.resolveMeshDetail(this.activeQuality);
    const isLow = this.activeQuality === 'low';
    const isHigh = this.activeQuality === 'ultra' || this.activeQuality === 'cinema';

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !isLow,
      powerPreference: isLow ? 'low-power' : 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.computeTargetDpr());
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && isHigh;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAnisotropy = isLow ? 1 : Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 320);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'character-canvas');
    container.appendChild(this.renderer.domElement);

    // WebGL context safety
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0d0e13');
    this.scene.fog = new THREE.FogExp2('#0d0e13', 0.14);

    // Studio IBL environment reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 40);
    this.camera.position.set(...CAMERA_PRESETS.full.pos);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = false;
    this.controls.minDistance = 0.62;
    this.controls.maxDistance = 5.8;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI * 0.505;
    this.controls.target.set(...CAMERA_PRESETS.full.target);
    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });
    this.controls.update();
    this.lastAzimuth = this.controls.getAzimuthalAngle();

    // --- Cinematic 3-Point Studio Lighting (Warm Key / Cool Fill & Rim) ---
    this.keyLight = new THREE.DirectionalLight('#ffdfbf', 2.45);
    this.keyLight.position.set(3.8, 3.6, 2.2);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 0.5;
      this.keyLight.shadow.camera.far = 14;
      const d = 2.0;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d + 1;
      this.keyLight.shadow.camera.bottom = -d + 0.8;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    this.hemiLight = new THREE.HemisphereLight('#88a6cc', '#221814', 0.56);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight('#b8d8ff', 3.4);
    this.rimLight.position.set(-3.2, 2.8, -2.8);
    this.scene.add(this.rimLight);

    // Subtle upward warm bounce light enabled in PC cinema mode for lush 5-light depth
    this.bounceLight = new THREE.DirectionalLight('#f4c8a6', 0.65);
    this.bounceLight.position.set(0.4, -1.8, 2.2);
    this.bounceLight.visible = false;
    this.scene.add(this.bounceLight);

    this.accentLight = new THREE.PointLight('#ffaa66', 1.15, 9, 2);
    this.accentLight.position.set(1.9, 1.4, -1.5);
    this.scene.add(this.accentLight);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      this.softbox = new THREE.RectAreaLight('#fff0dc', 2.1, 2.0, 3.2);
      this.softbox.position.set(-2.5, 2.0, 2.0);
      this.softbox.lookAt(0, 1.1, 0);
      this.scene.add(this.softbox);
    }

    // --- Studio Floor & Turntable Plinth ---
    this.floorTex = createStudioFloorTexture(this.maxAnisotropy);
    this.plinthMat = new THREE.MeshStandardMaterial({
      color: '#1b1d24',
      map: this.floorTex,
      roughness: 0.36,
      metalness: 0.42,
    });

    const floorMesh = new THREE.Mesh(
      new THREE.CircleGeometry(14, 48),
      new THREE.MeshStandardMaterial({
        color: '#0e0f14',
        roughness: 0.88,
        metalness: 0.1,
      }),
    );
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.06;
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.18, 0.06, 48),
      this.plinthMat,
    );
    plinth.position.y = -0.03;
    plinth.receiveShadow = true;
    this.scene.add(plinth);

    // Real-time planar obsidian mirror floor (activated in PC Cinema mode)
    const mirrorSize = this.isSoftwareGl ? 360 : 1024;
    this.mirrorFloor = new Reflector(new THREE.CircleGeometry(1.11, 64), {
      clipBias: 0.003,
      textureWidth: mirrorSize,
      textureHeight: mirrorSize,
      color: 0x566078,
      multisample: this.isSoftwareGl ? 0 : 4,
    });
    this.mirrorFloor.rotation.x = -Math.PI / 2;
    this.mirrorFloor.position.y = 0.0015;
    this.mirrorFloor.visible = false;
    this.scene.add(this.mirrorFloor);

    this.mirrorGlass = new THREE.Mesh(
      new THREE.CircleGeometry(1.11, 64),
      new THREE.MeshPhysicalMaterial({
        color: '#0a0d14',
        transparent: true,
        opacity: 0.22,
        roughness: 0.07,
        metalness: 0.78,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        envMapIntensity: 1.45,
        depthWrite: false,
      }),
    );
    this.mirrorGlass.rotation.x = -Math.PI / 2;
    this.mirrorGlass.position.y = 0.0026;
    this.mirrorGlass.visible = false;
    this.scene.add(this.mirrorGlass);

    // Metallic turntable rim (lights up in PC Cinema mode)
    this.plinthRingMat = new THREE.MeshStandardMaterial({
      color: '#c99b6d',
      roughness: 0.22,
      metalness: 0.92,
      emissive: new THREE.Color('#bfd9ff'),
      emissiveIntensity: 0,
    });
    const plinthRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.13, 0.01, 14, 72),
      this.plinthRingMat,
    );
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = 0.0035;
    this.scene.add(plinthRing);

    // Soft additive feathered halo around plinth (PC Cinema mode)
    this.stageHaloTex = createFloorHaloTexture();
    this.stageHaloMat = new THREE.MeshBasicMaterial({
      color: '#bfd9ff',
      map: this.stageHaloTex,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.stageHalo = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), this.stageHaloMat);
    this.stageHalo.rotation.x = -Math.PI / 2;
    this.stageHalo.position.y = 0.0012;
    this.stageHalo.visible = false;
    this.scene.add(this.stageHalo);

    // Soft Gaussian volumetric spotlight beams & vertical LED rim light bars (PC Cinema mode)
    this.stageBeamTex = createVolumetricBeamTexture();
    this.cinemaStageGroup = new THREE.Group();
    this.cinemaStageGroup.visible = false;

    this.beamRimMat = new THREE.MeshBasicMaterial({
      color: '#bfd9ff',
      map: this.stageBeamTex,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamPlaneGeo = new THREE.PlaneGeometry(2.4, 3.8);
    const rimBeam = new THREE.Mesh(beamPlaneGeo, this.beamRimMat);
    rimBeam.position.set(-0.78, 1.82, -1.25);
    rimBeam.rotation.set(0.08, 0.28, -0.34);
    this.cinemaStageGroup.add(rimBeam);

    this.beamKeyMat = new THREE.MeshBasicMaterial({
      color: '#ffe0c0',
      map: this.stageBeamTex,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const keyBeam = new THREE.Mesh(beamPlaneGeo, this.beamKeyMat);
    keyBeam.position.set(0.86, 1.86, -1.18);
    keyBeam.rotation.set(0.08, -0.28, 0.36);
    this.cinemaStageGroup.add(keyBeam);

    this.stripCoreMat = new THREE.MeshBasicMaterial({
      color: '#bfd9ff',
      transparent: true,
      opacity: 0.78,
    });
    this.stripAuraMat = new THREE.MeshBasicMaterial({
      color: '#bfd9ff',
      map: this.stageBeamTex,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const stripGeo = new THREE.BoxGeometry(0.022, 2.24, 0.018);
    const auraGeo = new THREE.PlaneGeometry(0.55, 2.45);
    for (const side of [-1, 1]) {
      const stripHolder = new THREE.Group();
      stripHolder.position.set(side * 1.48, 1.14, -1.42);
      stripHolder.rotation.y = -side * 0.45;
      stripHolder.add(new THREE.Mesh(stripGeo, this.stripCoreMat));
      stripHolder.add(new THREE.Mesh(auraGeo, this.stripAuraMat));
      this.cinemaStageGroup.add(stripHolder);
    }
    this.scene.add(this.cinemaStageGroup);

    // Soft radial contact shadow directly beneath feet
    this.contactTex = createContactShadowTexture();
    this.shadowDiscMat = new THREE.MeshBasicMaterial({
      map: this.contactTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), this.shadowDiscMat);
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.005;
    this.scene.add(this.shadowDisc);

    // Dramatic expanding ring pulse on race transformation
    this.flashRingMat = new THREE.MeshBasicMaterial({
      color: '#d4a373',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.flashRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.38, 48), this.flashRingMat);
    this.flashRing.rotation.x = -Math.PI / 2;
    this.flashRing.position.y = 0.015;
    this.scene.add(this.flashRing);

    // Soft circular bokeh dust particles (drawRange switches smoothly between 70 & 420 in PC cinema mode)
    this.particleTex = createSoftParticleTexture();
    const maxParticles = 420;
    const pPos = new Float32Array(maxParticles * 3);
    for (let i = 0; i < maxParticles; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.85 + Math.random() * 2.9;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = 0.08 + Math.random() * 2.5;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    pGeom.setDrawRange(0, 70);
    this.particleMat = new THREE.PointsMaterial({
      color: '#ffe8d2',
      map: this.particleTex,
      size: 0.055,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.particles = new THREE.Points(pGeom, this.particleMat);
    this.scene.add(this.particles);

    // --- Character Rig & Subsurface Skin Scattering Shader ---
    this.rig = createCharacterRig(this.state.morphs, this.state.style, this.state.race);
    for (const sm of [this.rig.skinMaterial, this.rig.faceSkinMaterial, this.rig.torsoSkinMaterial]) {
      sm.customProgramCacheKey = () => 'skin-sss-v1';
      sm.onBeforeCompile = (shader) => {
        shader.uniforms.uSssStrength = this.sssUniforms.uSssStrength;
        shader.uniforms.uSssTint = this.sssUniforms.uSssTint;
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            '#include <common>\nuniform float uSssStrength;\nuniform vec3 uSssTint;',
          )
          .replace(
            '#include <lights_fragment_end>',
            `#include <lights_fragment_end>
            float sssRim = pow(1.0 - clamp(abs(dot(geometryNormal, geometryViewDir)), 0.0, 1.0), 2.1);
            float sssWrap = clamp(0.45 - length(reflectedLight.directDiffuse) * 0.35, 0.0, 0.55);
            reflectedLight.directDiffuse += diffuseColor.rgb * uSssTint * (sssRim * 0.34 + sssWrap * 0.22) * uSssStrength;`,
          );
      };
    }
    this.scene.add(this.rig.root);

    // Optical UnrealBloom post-processing pipeline for real GPU PC Cinema mode
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.setPixelRatio(this.computeTargetDpr());
      this.composer.setSize(w, h);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.28, 0.50, 0.80);
      this.outputPass = new OutputPass();
      this.composer.addPass(this.bloomPass);
      this.composer.addPass(this.outputPass);
    }

    this.applyGraphics(this.state);
    const initPcExtras = this.getPcExtras(this.state);
    if (this.meshDetail !== 'ultra' || initPcExtras) {
      applyMorphsAndStyle(
        this.rig,
        this.state.morphs,
        this.state.style,
        this.state.race,
        this.meshDetail,
        initPcExtras,
      );
    }
    this.syncMaterials(this.state);
    this.applyLighting(this.state.lighting);
    this.lastMorphStyleKey = this.makeMorphStyleKey(this.state);
    this.lastGraphicsKey = this.makeGraphicsKey(this.state);

    // Interactive pointer tap + direct grab/drag/shake on bust & glutes
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerUp);

    // Resize observation
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.prevTime = performance.now();
    this.tick();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextRestored?.();
  };

  private raycastZone(clientX: number, clientY: number): { zone: string; localX: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.rig.hitProxies, false);
    if (hits.length === 0) return null;
    const hit = hits[0];
    const zone = String(hit.object.userData.hitZone || 'tap');
    const localPt = this.rig.bodyGroup.worldToLocal(hit.point.clone());
    return { zone, localX: localPt.x };
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.downPos.x = e.clientX;
    this.downPos.y = e.clientY;
    this.grabLastPos.x = e.clientX;
    this.grabLastPos.y = e.clientY;
    this.grabLastTime = performance.now();
    this.grabMoved = false;
    this.grabVel.x = 0;
    this.grabVel.y = 0;
    this.grabVel.z = 0;

    if (!this.state.physics.enabled || e.button > 0) return;

    const hit = this.raycastZone(e.clientX, e.clientY);
    if (hit && (hit.zone === 'bust' || hit.zone === 'glute')) {
      this.activeGrabZone = hit.zone;
      this.activeGrabSide = Math.abs(hit.localX) < 0.022 ? 'both' : hit.localX > 0 ? 'L' : 'R';
      this.activePointerId = e.pointerId;
      this.controls.enabled = false;
      this.renderer.domElement.style.cursor = 'grabbing';
      try {
        this.renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture errors on synthetic events
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.activeGrabZone || e.pointerId !== this.activePointerId) return;

    const now = performance.now();
    const dt = Math.max(0.004, Math.min(0.05, (now - this.grabLastTime) * 0.001));
    const dx = e.clientX - this.grabLastPos.x;
    const dy = e.clientY - this.grabLastPos.y;
    const totalDx = e.clientX - this.downPos.x;
    const totalDy = e.clientY - this.downPos.y;
    if (totalDx * totalDx + totalDy * totalDy > 25) {
      this.grabMoved = true;
    }

    // Convert screen pointer drag directly into world space using camera basis
    this.camera.getWorldDirection(this.camFwd);
    this.camRight.crossVectors(this.camFwd, this.camera.up).normalize();
    this.camUp.crossVectors(this.camRight, this.camFwd).normalize();

    const sens = 0.00046;
    const wDx = dx * sens;
    const wDy = -dy * sens;
    this.tmpDragWorld.set(0, 0, 0)
      .addScaledVector(this.camRight, wDx)
      .addScaledVector(this.camUp, wDy);

    // Transform world drag vector into character local space (respects body twist)
    const invRotY = -this.rig.bodyGroup.rotation.y;
    const cosY = Math.cos(invRotY);
    const sinY = Math.sin(invRotY);
    const lDx = this.tmpDragWorld.x * cosY + this.tmpDragWorld.z * sinY;
    const lDy = this.tmpDragWorld.y;
    const lDz = -this.tmpDragWorld.x * sinY + this.tmpDragWorld.z * cosY;

    const maxPull = this.activeGrabZone === 'bust' ? 0.036 : 0.032;
    const applyPull = (arr: [number, number, number], scale: number) => {
      arr[0] = THREE.MathUtils.clamp(arr[0] + lDx * scale, -maxPull, maxPull);
      arr[1] = THREE.MathUtils.clamp(arr[1] + lDy * scale, -maxPull, maxPull);
      arr[2] = THREE.MathUtils.clamp(arr[2] + lDz * scale, -maxPull, maxPull);
    };

    if (this.activeGrabZone === 'bust') {
      if (this.activeGrabSide === 'L' || this.activeGrabSide === 'both') {
        applyPull(this.grabTarget.bustL, 1.0);
        applyPull(this.grabTarget.bustR, this.activeGrabSide === 'both' ? 1.0 : 0.25);
        applyImpulseToNode(this.softBody.bustL, (lDx / dt) * 0.42, (lDy / dt) * 0.42, (lDz / dt) * 0.42);
      } else {
        applyPull(this.grabTarget.bustR, 1.0);
        applyPull(this.grabTarget.bustL, 0.25);
        applyImpulseToNode(this.softBody.bustR, (lDx / dt) * 0.42, (lDy / dt) * 0.42, (lDz / dt) * 0.42);
      }
    } else {
      if (this.activeGrabSide === 'L' || this.activeGrabSide === 'both') {
        applyPull(this.grabTarget.gluteL, 1.0);
        applyPull(this.grabTarget.gluteR, this.activeGrabSide === 'both' ? 1.0 : 0.25);
        applyImpulseToNode(this.softBody.gluteL, (lDx / dt) * 0.42, (lDy / dt) * 0.42, (lDz / dt) * 0.42);
      } else {
        applyPull(this.grabTarget.gluteR, 1.0);
        applyPull(this.grabTarget.gluteL, 0.25);
        applyImpulseToNode(this.softBody.gluteR, (lDx / dt) * 0.42, (lDy / dt) * 0.42, (lDz / dt) * 0.42);
      }
    }

    // Track flick velocity for snappy release bounce
    this.grabVel.x = lDx / dt;
    this.grabVel.y = lDy / dt;
    this.grabVel.z = lDz / dt;
    this.grabLastPos.x = e.clientX;
    this.grabLastPos.y = e.clientY;
    this.grabLastTime = now;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    // Finish active bust/glute grab cleanly and release camera orbit controls
    if (this.activeGrabZone) {
      const zone = this.activeGrabZone;
      const moved = this.grabMoved;
      const side = this.activeGrabSide;
      const vx = THREE.MathUtils.clamp(this.grabVel.x * 0.9, -1.6, 1.6);
      const vy = THREE.MathUtils.clamp(this.grabVel.y * 0.9, -1.6, 1.6);
      const vz = THREE.MathUtils.clamp(this.grabVel.z * 0.9, -1.6, 1.6);

      if (zone === 'bust') {
        if (side === 'L' || side === 'both') {
          applyImpulseToNode(this.softBody.bustL, vx - this.grabTarget.bustL[0] * 26, vy - this.grabTarget.bustL[1] * 26, vz - this.grabTarget.bustL[2] * 26);
        }
        if (side === 'R' || side === 'both') {
          applyImpulseToNode(this.softBody.bustR, vx - this.grabTarget.bustR[0] * 26, vy - this.grabTarget.bustR[1] * 26, vz - this.grabTarget.bustR[2] * 26);
        }
      } else {
        if (side === 'L' || side === 'both') {
          applyImpulseToNode(this.softBody.gluteL, vx - this.grabTarget.gluteL[0] * 26, vy - this.grabTarget.gluteL[1] * 26, vz - this.grabTarget.gluteL[2] * 26);
        }
        if (side === 'R' || side === 'both') {
          applyImpulseToNode(this.softBody.gluteR, vx - this.grabTarget.gluteR[0] * 26, vy - this.grabTarget.gluteR[1] * 26, vz - this.grabTarget.gluteR[2] * 26);
        }
      }

      this.grabTarget.bustL = [0, 0, 0];
      this.grabTarget.bustR = [0, 0, 0];
      this.grabTarget.gluteL = [0, 0, 0];
      this.grabTarget.gluteR = [0, 0, 0];
      this.activeGrabZone = null;
      this.activePointerId = null;
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = '';
      try {
        this.renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }

      if (!moved) {
        triggerPhysicsImpulse(this.softBody, zone, 1.35);
        this.callbacks.onTapCharacter?.(zone);
      }
      return;
    }

    const dx = e.clientX - this.downPos.x;
    const dy = e.clientY - this.downPos.y;
    if (dx * dx + dy * dy > 64) return; // Dragged camera, not a tap

    const hit = this.raycastZone(e.clientX, e.clientY);
    if (hit) {
      if (hit.zone === 'bust') {
        triggerPhysicsImpulse(this.softBody, 'bust', 1.35);
      } else if (hit.zone === 'glute') {
        triggerPhysicsImpulse(this.softBody, 'glute', 1.35);
      } else {
        triggerPhysicsImpulse(this.softBody, 'tap', 1.15);
      }
      this.callbacks.onTapCharacter?.(hit.zone);
    }
  };

  private resolveMeshDetail(q: ResolvedQuality): MeshDetailLevel {
    if (q === 'low') return 'low';
    if (q === 'balanced') return 'balanced';
    if (q === 'cinema') return 'cinema';
    return 'ultra';
  }

  private computeTargetDpr(): number {
    if (this.isSoftwareGl || this.activeQuality === 'low') return 1;
    const raw = window.devicePixelRatio || 1;
    if (this.activeQuality === 'cinema') return Math.min(raw * 1.15, 2.5);
    return this.activeQuality === 'balanced' ? Math.min(raw, 1.25) : Math.min(raw, 2);
  }

  private makeGraphicsKey(s: CharacterState): string {
    const g = s.graphics;
    return `${g.quality}:${g.lowFps}:${g.reduceEffects}:${g.deviceMode}:${g.skinGloss.toFixed(2)}:${g.lightBoost.toFixed(2)}:${g.shadowBoost.toFixed(2)}`;
  }

  private applyGraphics(s: CharacterState): void {
    const resolved = resolveQuality(s.graphics, { hasWebGl: true });
    this.activeQuality = resolved === 'lite2d' ? 'low' : resolved;
    this.meshDetail = this.resolveMeshDetail(this.activeQuality);

    const isCinema = this.activeQuality === 'cinema';
    const isHigh = this.activeQuality === 'ultra' || isCinema;
    const allowShadows = !this.isSoftwareGl && isHigh;

    const dpr = this.computeTargetDpr();
    this.renderer.setPixelRatio(dpr);
    this.renderer.shadowMap.enabled = allowShadows;
    this.keyLight.castShadow = allowShadows;

    // 2048px HD shadows in PC cinema mode (avoids wasteful 4096 burn while staying tack-sharp)
    const targetShadowRes = isCinema && !this.isSoftwareGl ? 2048 : 1024;
    if (allowShadows && targetShadowRes !== this.currentShadowRes) {
      this.currentShadowRes = targetShadowRes;
      this.keyLight.shadow.mapSize.set(targetShadowRes, targetShadowRes);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
      this.keyLight.shadow.needsUpdate = true;
    }

    if (this.softbox) {
      this.softbox.visible = !this.isSoftwareGl && isHigh;
      this.softbox.intensity = isCinema ? 2.75 : 2.1;
    }
    this.bounceLight.visible = isCinema || s.graphics.deviceMode === 'pc';

    const hideFx = this.activeQuality === 'low' || s.graphics.reduceEffects;
    this.particles.visible = !hideFx;
    this.particles.geometry.setDrawRange(0, isCinema && !this.isSoftwareGl ? 420 : 70);
    this.particleMat.size = isCinema ? 0.052 : 0.055;
    this.particleMat.opacity = isCinema ? 0.46 : 0.35;
    this.flashRing.visible = !hideFx;

    // Unmistakable PC Cinema visual upgrades: real-time mirror floor, glowing stage rim, volumetric cones & Bloom
    const showMirror = isCinema && !s.graphics.reduceEffects;
    this.mirrorFloor.visible = showMirror;
    this.mirrorGlass.visible = showMirror;
    this.stageHalo.visible = showMirror;
    this.cinemaStageGroup.visible = showMirror;
    this.plinthRingMat.emissiveIntensity = showMirror ? 1.55 : 0;
    this.shadowDisc.scale.set(showMirror ? 0.68 : 1, showMirror ? 0.68 : 1, 1);

    this.usePostProcessing = Boolean(this.composer && isCinema && !s.graphics.reduceEffects);
    if (this.composer) {
      const cw = Math.max(this.container.clientWidth, 1);
      const ch = Math.max(this.container.clientHeight, 1);
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(cw, ch);
      this.bloomPass?.setSize(cw, ch);
    }

    // Re-apply lighting intensities to honor PC lightBoost/shadowBoost
    this.applyLighting(s.lighting);
  }

  private getPcExtras(s: CharacterState) {
    return s.graphics.deviceMode === 'pc' || this.activeQuality === 'cinema'
      ? { skinGloss: s.graphics.skinGloss, shadowBoost: s.graphics.shadowBoost }
      : undefined;
  }

  private makeMorphStyleKey(s: CharacterState): string {
    const pcKey = s.graphics.deviceMode === 'pc' ? `${s.graphics.skinGloss.toFixed(2)}:${s.graphics.shadowBoost.toFixed(2)}` : '';
    return JSON.stringify([s.race, s.morphs, s.style, this.meshDetail, pcKey]);
  }

  private syncMaterials(s: CharacterState): void {
    const isCinema = this.activeQuality === 'cinema';
    const texSize: 512 | 1024 = isCinema ? 1024 : 512;

    // Toggle real-time subsurface wrap skin scattering in PC Cinema mode
    this.sssUniforms.uSssStrength.value = isCinema ? 1.0 : 0.0;
    this.sssUniforms.uSssTint.value.set(
      s.race === 'cyber'
        ? '#38bdf8'
        : s.race === 'demon'
          ? '#ff6622'
          : s.race === 'orc'
            ? '#526e3c'
            : s.race === 'zombie'
              ? '#687358'
              : '#f27462',
    );

    const skinKey = `${s.race}:${s.style.skinColor}:${texSize}`;
    if (skinKey !== this.lastSkinKey) {
      this.skinTex?.dispose();
      this.skinTex = createSkinTextures(s.style.skinColor, s.race, this.maxAnisotropy, texSize);
      for (const sm of [this.rig.skinMaterial, this.rig.torsoSkinMaterial]) {
        sm.map = this.skinTex.albedo;
        sm.normalMap = this.skinTex.normal;
        sm.roughnessMap = this.skinTex.roughness;
        sm.needsUpdate = true;
      }
      this.lastSkinKey = skinKey;
    }

    const faceKey = `${s.race}:${s.style.skinColor}:${s.style.lipColor}:${texSize}`;
    if (faceKey !== this.lastFaceKey) {
      this.faceTex?.dispose();
      this.faceTex = createFaceTextures(
        s.style.skinColor,
        s.style.lipColor,
        s.race,
        this.maxAnisotropy,
        texSize,
      );
      this.rig.faceSkinMaterial.map = this.faceTex.albedo;
      this.rig.faceSkinMaterial.normalMap = this.faceTex.normal;
      this.rig.faceSkinMaterial.roughnessMap = this.faceTex.roughness;
      this.rig.faceSkinMaterial.needsUpdate = true;
      this.lastFaceKey = faceKey;
    }

    const outfitKey = `${s.style.outfitStyle}:${s.style.outfitColor}:${s.style.accentColor}:${texSize}`;
    if (outfitKey !== this.lastOutfitKey) {
      this.outfitTex?.dispose();
      this.outfitTex = createOutfitTextures(
        s.style.outfitStyle,
        s.style.outfitColor,
        s.style.accentColor,
        this.maxAnisotropy,
        texSize,
      );
      for (const om of [this.rig.outfitMaterial, this.rig.outfitTorsoMaterial]) {
        om.color.set('#ffffff');
        om.map = this.outfitTex.albedo;
        om.normalMap = this.outfitTex.normal;
        om.roughnessMap = this.outfitTex.roughness;
        om.needsUpdate = true;
      }
      this.lastOutfitKey = outfitKey;
    }

    const hairKey = `${s.style.hairColor}:${texSize}`;
    if (hairKey !== this.lastHairKey) {
      this.hairTex?.dispose();
      this.hairTex = createHairTextures(s.style.hairColor, this.maxAnisotropy, texSize);
      for (const hm of [this.rig.hairMaterial, this.rig.hairStrandMaterial]) {
        hm.color.set('#ffffff');
        hm.map = this.hairTex.albedo;
        hm.normalMap = this.hairTex.normal;
        hm.roughnessMap = this.hairTex.roughness;
        hm.needsUpdate = true;
      }
      this.lastHairKey = hairKey;
    }

    const eyeKey = `${s.race}:${s.style.eyeColor}`;
    if (eyeKey !== this.lastEyeKey) {
      this.eyeTex?.dispose();
      this.eyeTex = createEyeTexture(s.style.eyeColor, s.race);
      this.rig.eyeMaterial.map = this.eyeTex;
      this.rig.eyeMaterial.color.set('#ffffff');
      this.rig.eyeMaterial.emissive.set(s.style.eyeColor);
      this.rig.eyeMaterial.emissiveIntensity = s.style.eyeGlow * 0.28;
      this.rig.eyeMaterial.needsUpdate = true;
      this.lastEyeKey = eyeKey;
    }
  }

  private applyLighting(id: LightingPresetId): void {
    const preset = LIGHTING_MAP[id];
    const isPc = this.state.graphics.deviceMode === 'pc' || this.activeQuality === 'cinema';
    const boost = isPc ? this.state.graphics.lightBoost : 1.0;
    const rimBoost = isPc ? 0.85 + this.state.graphics.shadowBoost * 0.55 : 1.0;

    this.scene.background = new THREE.Color(preset.bgColor);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(preset.fogColor);
    }
    this.plinthMat.color.set(preset.floorTint);
    this.keyLight.color.set(preset.keyColor);
    this.keyLight.intensity = preset.keyIntensity * boost;
    this.keyLight.position.set(...preset.keyPos);

    this.hemiLight.color.set(preset.fillSkyColor);
    this.hemiLight.groundColor.set(preset.fillGroundColor);
    this.hemiLight.intensity = preset.fillIntensity * (isPc ? 1 - this.state.graphics.shadowBoost * 0.22 : 1.0);

    this.rimLight.color.set(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity * boost * rimBoost;
    this.rimLight.position.set(...preset.rimPos);

    this.bounceLight.color.set(preset.keyColor);
    this.bounceLight.intensity = 0.58 * boost;

    this.accentLight.color.set(preset.accentLightColor);
    this.accentLight.intensity = preset.accentLightIntensity * boost;
    this.particleMat.color.set(preset.rimColor);
    this.plinthRingMat.emissive.set(preset.rimColor);
    this.stageHaloMat.color.set(preset.rimColor);
    this.beamRimMat.color.set(preset.rimColor);
    this.beamKeyMat.color.set(preset.keyColor);
    this.stripCoreMat.color.set(preset.rimColor);
    this.stripAuraMat.color.set(preset.rimColor);
    this.renderer.toneMappingExposure = preset.exposure;
    if (this.softbox) {
      this.softbox.color.set(preset.keyColor);
    }
  }

  public updateState(next: CharacterState, transformed = false): void {
    const prevLighting = this.state.lighting;
    const prevCamera = this.state.camera;
    this.state = next;

    const gKey = this.makeGraphicsKey(next);
    if (gKey !== this.lastGraphicsKey) {
      this.applyGraphics(next);
      this.lastGraphicsKey = gKey;
    }

    const msKey = this.makeMorphStyleKey(next);
    if (msKey !== this.lastMorphStyleKey) {
      applyMorphsAndStyle(
        this.rig,
        next.morphs,
        next.style,
        next.race,
        this.meshDetail,
        this.getPcExtras(next),
      );
      this.syncMaterials(next);
      this.lastMorphStyleKey = msKey;
      if (transformed) {
        triggerPhysicsImpulse(this.softBody, 'transform', 1.25);
        this.flashProgress = 0;
        this.flashRingMat.color.set(next.style.accentColor);
      }
    }

    if (next.lighting !== prevLighting) {
      this.applyLighting(next.lighting);
    }

    if (next.camera !== prevCamera) {
      this.goToCamera(next.camera);
    }
  }

  public goToCamera(preset: CameraPresetId): void {
    const p = CAMERA_PRESETS[preset];
    const aspectScale = this.camera.aspect < 1 ? Math.min(1.5, 0.92 / Math.max(0.45, this.camera.aspect)) : 1;
    this.camGoalTarget.set(...p.target);
    this.camGoalPos.set(
      p.pos[0] * aspectScale,
      p.pos[1],
      p.pos[2] * aspectScale,
    );
    this.camTransitionActive = true;
  }

  public triggerAction(action: ActionId): void {
    if (action === 'jump') {
      this.isDancing = false;
      triggerPhysicsImpulse(this.softBody, 'jump', 1.35);
    } else if (action === 'turn') {
      this.isDancing = false;
      triggerPhysicsImpulse(this.softBody, 'spin', 1.25);
    } else if (action === 'impulse') {
      triggerPhysicsImpulse(this.softBody, 'bust', 1.45);
      triggerPhysicsImpulse(this.softBody, 'glute', 1.35);
    } else if (action === 'dance') {
      this.isDancing = !this.isDancing;
      this.danceTimer = this.isDancing ? 12 : 0;
      if (this.isDancing) triggerPhysicsImpulse(this.softBody, 'tap', 0.9);
    } else {
      this.isDancing = false;
    }
  }

  public capturePng(): string {
    if (this.composer && this.usePostProcessing) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.composer) {
      this.composer.setSize(w, h);
      this.bloomPass?.setSize(w, h);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    // Optional 30fps cap for iPhone 5 / low-end phones to prevent overheating & stutter
    const cap30 = !this.isSoftwareGl && (this.activeQuality === 'low' || this.state.graphics.lowFps);
    if (cap30 && now - this.lastRenderTime < 32) {
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }
    this.lastRenderTime = now;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.prevTime) * 0.001));
    this.prevTime = now;
    this.elapsed += dt;

    if (this.isDancing) {
      this.danceTimer -= dt;
      if (this.danceTimer <= 0) this.isDancing = false;
    }

    // Track camera azimuth rotation speed so spinning the view drives soft-body physics!
    const az = this.controls.getAzimuthalAngle();
    let dAz = az - this.lastAzimuth;
    if (dAz > Math.PI) dAz -= Math.PI * 2;
    if (dAz < -Math.PI) dAz += Math.PI * 2;
    this.lastAzimuth = az;
    const turnVelocity = THREE.MathUtils.clamp(dAz / dt, -6, 6);

    // Spherical orbit camera transition (prevents cutting straight through the torso!)
    if (this.camTransitionActive) {
      if (this.isSoftwareGl) {
        this.camera.position.copy(this.camGoalPos);
        this.controls.target.copy(this.camGoalTarget);
        this.camTransitionActive = false;
      } else {
        const k = 1 - Math.exp(-7 * dt);
        this.controls.target.lerp(this.camGoalTarget, k);

        const curOffset = this.camera.position.clone().sub(this.controls.target);
        const goalOffset = this.camGoalPos.clone().sub(this.camGoalTarget);
        const curSph = new THREE.Spherical().setFromVector3(curOffset);
        const goalSph = new THREE.Spherical().setFromVector3(goalOffset);

        let dTheta = goalSph.theta - curSph.theta;
        if (dTheta > Math.PI) dTheta -= Math.PI * 2;
        if (dTheta < -Math.PI) dTheta += Math.PI * 2;

        curSph.theta += dTheta * k;
        curSph.phi = THREE.MathUtils.lerp(curSph.phi, goalSph.phi, k);
        curSph.radius = THREE.MathUtils.lerp(curSph.radius, goalSph.radius, k);

        this.camera.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(curSph));

        if (Math.abs(dTheta) < 0.015 && Math.abs(curSph.radius - goalSph.radius) < 0.03) {
          this.camera.position.copy(this.camGoalPos);
          this.controls.target.copy(this.camGoalTarget);
          this.camTransitionActive = false;
        }
      }
    }

    this.controls.update();

    // Advance spring physics + drive real-time inertia from walk / run gait cycles
    let gaitTurn = 0;
    let gaitVert = 0;
    let gaitLat = 0;
    let gaitFwd = 0;
    if (this.state.pose === 'walk') {
      const w = this.elapsed * 4.4;
      gaitVert = Math.cos(w * 2) * 0.85;
      gaitLat = Math.sin(w) * 0.42;
      gaitFwd = Math.sin(w * 2 + 0.6) * 0.25;
      gaitTurn = Math.cos(w) * 0.48;
    } else if (this.state.pose === 'run') {
      const r = this.elapsed * 8.2;
      gaitVert = Math.cos(r * 2) * 2.25;
      gaitLat = Math.sin(r) * 0.88;
      gaitFwd = Math.sin(r * 2 + 0.5) * 0.85;
      gaitTurn = Math.cos(r) * 1.15;
    }

    stepSoftBodyPhysics(
      this.softBody,
      this.state.physics,
      this.state.morphs,
      dt,
      {
        turnVelocity: turnVelocity * 0.5 + gaitTurn,
        verticalAccel: gaitVert,
        lateralAccel: gaitLat,
        forwardAccel: gaitFwd,
      },
      this.isDancing,
    );

    const pushTarget = this.state.pose === 'crossedArms' ? 1 : 0;
    const pk = this.isSoftwareGl ? 1 : 1 - Math.exp(-7 * dt);
    this.posePushUp += (pushTarget - this.posePushUp) * pk;

    // Smoothly track interactive grab offsets so pulling & releasing feels velvety organic
    const gk = this.isSoftwareGl ? 1 : 1 - Math.exp(-18 * dt);
    const lerpVec = (cur: [number, number, number], tgt: [number, number, number]) => {
      cur[0] += (tgt[0] - cur[0]) * gk;
      cur[1] += (tgt[1] - cur[1]) * gk;
      cur[2] += (tgt[2] - cur[2]) * gk;
    };
    lerpVec(this.grabCurrent.bustL, this.grabTarget.bustL);
    lerpVec(this.grabCurrent.bustR, this.grabTarget.bustR);
    lerpVec(this.grabCurrent.gluteL, this.grabTarget.gluteL);
    lerpVec(this.grabCurrent.gluteR, this.grabTarget.gluteR);

    applySoftBodyToRig(this.rig, this.softBody, this.posePushUp, this.grabCurrent);
    applyPoseToRig(
      this.rig,
      this.state.pose,
      this.softBody,
      this.elapsed,
      dt,
      this.isSoftwareGl,
    );

    // Subtle floating dust drift
    this.particles.rotation.y += dt * 0.04;

    // Transformation floor ring pulse
    if (this.flashProgress < 1) {
      this.flashProgress = Math.min(1, this.flashProgress + dt * 1.4);
      const s = 1 + this.flashProgress * 4.5;
      this.flashRing.scale.set(s, s, 1);
      this.flashRingMat.opacity = (1 - this.flashProgress) * 0.72;
    } else {
      this.flashRingMat.opacity = 0;
    }

    // Contact shadow softens subtly during jump/levitate and stays subtle over mirror floor
    const heightAboveFloor = this.rig.bodyGroup.position.y;
    const baseShadowOpacity = this.mirrorFloor.visible ? 0.24 : 0.58;
    this.shadowDiscMat.opacity = THREE.MathUtils.clamp(
      baseShadowOpacity - heightAboveFloor * 0.65,
      0.1,
      baseShadowOpacity,
    );

    if (this.composer && this.usePostProcessing) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.controls.dispose();
    this.rig.dispose();
    this.skinTex?.dispose();
    this.faceTex?.dispose();
    this.outfitTex?.dispose();
    this.hairTex?.dispose();
    this.eyeTex?.dispose();
    this.floorTex.dispose();
    this.contactTex.dispose();
    this.particleTex.dispose();
    this.stageBeamTex.dispose();
    this.stageHaloTex.dispose();
    this.mirrorFloor.dispose();
    this.mirrorFloor.geometry.dispose();
    (this.mirrorFloor.material as THREE.Material).dispose();
    this.bloomPass?.dispose();
    this.outputPass?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
