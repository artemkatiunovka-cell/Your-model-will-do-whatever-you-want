export type LanguageCode =
  | 'en'
  | 'ru'
  | 'uz'
  | 'zh'
  | 'es'
  | 'fr'
  | 'de'
  | 'tr'
  | 'ja'
  | 'ko';

export const DEFAULT_LANGUAGE: LanguageCode = 'en';

export interface LanguageOption {
  id: LanguageCode;
  short: string;
  nativeName: string;
  bcp47: string;
  speechName: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { id: 'en', short: 'EN', nativeName: 'English', bcp47: 'en-US', speechName: 'English' },
  { id: 'ru', short: 'RU', nativeName: 'Русский', bcp47: 'ru-RU', speechName: 'Russian' },
  { id: 'uz', short: 'UZ', nativeName: 'Oʻzbekcha', bcp47: 'uz-UZ', speechName: 'Uzbek' },
  { id: 'zh', short: 'ZH', nativeName: '中文', bcp47: 'zh-CN', speechName: 'Mandarin Chinese' },
  { id: 'es', short: 'ES', nativeName: 'Español', bcp47: 'es-ES', speechName: 'Spanish' },
  { id: 'fr', short: 'FR', nativeName: 'Français', bcp47: 'fr-FR', speechName: 'French' },
  { id: 'de', short: 'DE', nativeName: 'Deutsch', bcp47: 'de-DE', speechName: 'German' },
  { id: 'tr', short: 'TR', nativeName: 'Türkçe', bcp47: 'tr-TR', speechName: 'Turkish' },
  { id: 'ja', short: 'JA', nativeName: '日本語', bcp47: 'ja-JP', speechName: 'Japanese' },
  { id: 'ko', short: 'KO', nativeName: '한국어', bcp47: 'ko-KR', speechName: 'Korean' },
];

export const LANGUAGE_MAP: Record<LanguageCode, LanguageOption> = Object.fromEntries(
  LANGUAGE_OPTIONS.map((l) => [l.id, l]),
) as Record<LanguageCode, LanguageOption>;

import type {
  CameraPresetId,
  DockTabId,
  HairStyleId,
  LightingPresetId,
  OutfitStyleId,
  PhysicsPresetId,
  PoseId,
  QualityPresetId,
  RaceId,
  StyleConfig,
} from '../character/types';

export interface RaceTranslation {
  name: string;
  subtitle: string;
  greeting: string;
  touchReactions: [string, string, string];
  lines: { id: string; label: string; text: string }[];
}

export interface TranslationBundle {
  appTitle: string;
  brandName: string;
  hud: {
    speaking: string;
    deviceModeAria: string;
    mobileBtn: string;
    pcBtn: string;
    voiceOffAria: string;
    voiceOnAria: string;
    photoAria: string;
    hideDockAria: string;
    showDockAria: string;
    onlyLookBtn: string;
    settingsBtn: string;
    languageAria: string;
  };
  dock: {
    panelAria: string;
    hidePanel: string;
    openSettings: string;
    tabsAria: string;
    resetAria: string;
    resetBtn: string;
    tabs: Record<DockTabId, string>;
  };
  raceTab: {
    hintSuffix: string;
  };
  bodyTab: {
    bustSize: string;
    bustLift: string;
    gluteSize: string;
    gluteLift: string;
    waist: string;
    hips: string;
    thighs: string;
    height: string;
    heightUnit: string;
    shoulders: string;
    muscle: string;
    skinTone: string;
    skinToneAria: string;
  };
  physicsTab: {
    presets: Record<PhysicsPresetId, string>;
    physicsOn: string;
    physicsOff: string;
    actions: {
      impulse: string;
      jump: string;
      turn: string;
      dance: string;
    };
    stiffness: string;
    damping: string;
    amplitude: string;
    breathing: string;
    grabTip: string;
  };
  styleTab: {
    hairLabel: string;
    outfitLabel: string;
    hairColorLabel: string;
    outfitColorLabel: string;
    eyeColorLabel: string;
    lipColorLabel: string;
    detailsLabel: string;
    hairColorAria: string;
    outfitColorAria: string;
    eyeColorAria: string;
    lipColorAria: string;
    hair: Record<HairStyleId, string>;
    outfit: Record<OutfitStyleId, string>;
    outfitTagTight: string;
    outfitTagMaxTight: string;
    accessories: Record<keyof StyleConfig['accessories'], string>;
  };
  sceneTab: {
    poseLabel: string;
    lightingLabel: string;
    cameraLabel: string;
    modeLabel: string;
    graphicsLabel: string;
    currentLabel: string;
    fps30: string;
    noParticles: string;
    pcSkinGloss: string;
    pcLightBoost: string;
    pcShadowBoost: string;
    poses: Record<PoseId, string>;
    lightings: Record<LightingPresetId, string>;
    cameras: Record<CameraPresetId, string>;
    qualities: Record<QualityPresetId, { name: string; hint: string }>;
  };
  voiceTab: {
    modeAuto: string;
    modeAi: string;
    modeBrowser: string;
    customPhraseAria: string;
    customPhrasePlaceholder: string;
    speakBtn: string;
    presetNameAria: string;
    presetPlaceholder: string;
    savePresetBtn: string;
    deletePresetAria: string;
  };
  notices: {
    browserVoiceFallback: string;
    aiVoiceUnavailable: string;
    voiceConnectError: string;
    voicePlaybackError: string;
    browserSpeechUnsupported: string;
    webglContextLost: string;
    webglInitFailed: string;
    enable2dBtn: string;
    lowPhoneBtn: string;
    pcMobileWarning: string;
    backToPhoneBtn: string;
    photoSaved: string;
    photoFailed: string;
    stageAria: string;
    lite2dAria: string;
  };
  races: Record<RaceId, RaceTranslation>;
}
