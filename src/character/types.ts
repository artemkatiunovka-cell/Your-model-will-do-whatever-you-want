export type RaceId =
  | 'human'
  | 'vampire'
  | 'zombie'
  | 'orc'
  | 'elf'
  | 'demon'
  | 'cyber';

export type HairStyleId = 'waves' | 'ponytail' | 'bob' | 'braid' | 'mohawk' | 'long';

export type OutfitStyleId =
  | 'tshirt'
  | 'croptop'
  | 'dress'
  | 'sporttop'
  | 'bodysuit'
  | 'corset'
  | 'catsuit'
  | 'secondskin'
  | 'survivor'
  | 'armor'
  | 'tunic'
  | 'demon'
  | 'cyber';

export type PoseId =
  | 'neutral'
  | 'crossedArms'
  | 'handsOnHips'
  | 'walk'
  | 'run'
  | 'runway'
  | 'playful'
  | 'combat'
  | 'levitate';

export type LightingPresetId = 'studio' | 'sunset' | 'gothic' | 'moon' | 'neon';

export type CameraPresetId = 'full' | 'portrait' | 'torso' | 'side' | 'back';

export type QualityPresetId = 'auto' | 'cinema' | 'ultra' | 'balanced' | 'low' | 'lite2d';

export type DeviceMode = 'mobile' | 'pc';

export type PhysicsPresetId = 'natural' | 'firm' | 'soft' | 'zero';

export type ActionId = 'idle' | 'turn' | 'jump' | 'dance' | 'impulse';

export type VoiceEngineMode = 'auto' | 'ai' | 'browser';

export type DockTabId = 'race' | 'body' | 'physics' | 'style' | 'scene' | 'voice';

export interface BodyMorphs {
  /** 0.88 - 1.16 */
  height: number;
  /** 0.82 - 1.24 */
  shoulders: number;
  /** 0.72 - 1.24 */
  waist: number;
  /** 0.35 - 2.0 */
  bustSize: number;
  /** 0.0 - 1.0 (0 = soft drop, 1 = high lift) */
  bustLift: number;
  /** 0.82 - 1.32 */
  hips: number;
  /** 0.35 - 2.0 */
  gluteSize: number;
  /** 0.0 - 1.0 */
  gluteLift: number;
  /** 0.78 - 1.32 */
  thighs: number;
  /** 0.0 - 1.0 */
  muscle: number;
}

export interface PhysicsConfig {
  enabled: boolean;
  preset: PhysicsPresetId;
  /** 0.25 - 1.8 spring stiffness multiplier */
  stiffness: number;
  /** 0.15 - 1.4 damping ratio multiplier */
  damping: number;
  /** 0.0 - 2.0 jiggle amplitude multiplier */
  amplitude: number;
  /** 0.0 - 1.5 breathing intensity */
  breathing: number;
}

export interface AccessoriesConfig {
  horns: boolean;
  wings: boolean;
  fangs: boolean;
  tusks: boolean;
  pointedEars: boolean;
  cyberVisor: boolean;
}

export interface StyleConfig {
  skinColor: string;
  skinRoughness: number;
  eyeColor: string;
  eyeGlow: number;
  lipColor: string;
  hairStyle: HairStyleId;
  hairColor: string;
  outfitStyle: OutfitStyleId;
  outfitColor: string;
  accentColor: string;
  accessories: AccessoriesConfig;
}

export interface VoiceConfig {
  enabled: boolean;
  mode: VoiceEngineMode;
  pitch: number;
  rate: number;
}

export interface GraphicsConfig {
  quality: QualityPresetId;
  lowFps: boolean;
  reduceEffects: boolean;
  deviceMode: DeviceMode;
  /** 0.0 - 1.0 extra PC-mode skin sheen/clearcoat boost */
  skinGloss: number;
  /** 0.7 - 1.5 extra PC-mode studio light intensity multiplier */
  lightBoost: number;
  /** 0.0 - 1.0 extra PC-mode shadow depth / rim contrast */
  shadowBoost: number;
}

export interface CharacterState {
  race: RaceId;
  morphs: BodyMorphs;
  physics: PhysicsConfig;
  style: StyleConfig;
  pose: PoseId;
  lighting: LightingPresetId;
  camera: CameraPresetId;
  voice: VoiceConfig;
  graphics: GraphicsConfig;
}

export interface SavedPreset {
  id: string;
  name: string;
  createdAt: number;
  state: CharacterState;
}

export interface VoiceLine {
  id: string;
  label: string;
  text: string;
}

export interface RaceDefinition {
  id: RaceId;
  name: string;
  subtitle: string;
  swatch: string;
  defaultMorphs: Partial<BodyMorphs>;
  defaultStyle: StyleConfig;
  defaultPose: PoseId;
  defaultLighting: LightingPresetId;
  skinPalette: string[];
  eyePalette: string[];
  voicePitch: number;
  voiceRate: number;
  greeting: string;
  touchReactions: string[];
  lines: VoiceLine[];
}

export interface LightingDefinition {
  id: LightingPresetId;
  name: string;
  bgColor: string;
  fogColor: string;
  floorTint: string;
  keyColor: string;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillSkyColor: string;
  fillGroundColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  rimPos: [number, number, number];
  accentLightColor: string;
  accentLightIntensity: number;
  exposure: number;
}
