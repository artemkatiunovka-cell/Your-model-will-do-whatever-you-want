import { useCallback, useEffect, useRef, useState } from 'react';
import { StudioEngine } from './character/StudioEngine';
import {
  createStateForRace,
  INITIAL_CHARACTER_STATE,
  PHYSICS_PRESETS,
} from './character/presets';
import {
  deletePresetFromStorage,
  loadLastState,
  loadSavedLanguage,
  loadSavedPresets,
  saveLanguageToStorage,
  saveLastState,
  savePresetToStorage,
} from './character/storage';
import { detectIsMobileDevice, resolveQuality } from './character/quality';
import type {
  ActionId,
  BodyMorphs,
  CameraPresetId,
  CharacterState,
  DeviceMode,
  DockTabId,
  GraphicsConfig,
  LightingPresetId,
  PhysicsConfig,
  PhysicsPresetId,
  PoseId,
  RaceId,
  SavedPreset,
  StyleConfig,
  VoiceConfig,
} from './character/types';
import { voiceEngine } from './audio/voiceEngine';
import { TopHud } from './components/TopHud';
import { ControlDock } from './components/ControlDock';
import { Lite2DStage } from './components/Lite2DStage';
import { getTranslation, type LanguageCode } from './i18n';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<StudioEngine | null>(null);

  const [lang, setLang] = useState<LanguageCode>(() => loadSavedLanguage());
  const [state, setState] = useState<CharacterState>(
    () => loadLastState() ?? INITIAL_CHARACTER_STATE,
  );
  const [dockOpen, setDockOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<DockTabId>('race');
  const [savedPresets, setSavedPresets] = useState<SavedPreset[]>(() =>
    loadSavedPresets(),
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [photoToast, setPhotoToast] = useState<string | null>(null);

  const t = getTranslation(lang);

  const stateRef = useRef(state);
  stateRef.current = state;
  const langRef = useRef(lang);
  langRef.current = lang;
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t.appTitle;
  }, [lang, t.appTitle]);

  const handleChangeLang = useCallback((nextLang: LanguageCode) => {
    voiceEngine.playSfx('ui');
    voiceEngine.stop();
    setVoiceNotice(null);
    setLang(nextLang);
    saveLanguageToStorage(nextLang);
  }, []);

  const speak = useCallback(async (text: string, raceOverride?: RaceId, voiceOverride?: VoiceConfig) => {
    const s = stateRef.current;
    const race = raceOverride ?? s.race;
    const voiceCfg = voiceOverride ?? s.voice;
    const curLang = langRef.current;
    const curT = tRef.current;
    setVoiceNotice(null);
    const result = await voiceEngine.speak(text, race, voiceCfg, curLang);
    if (result.error) {
      setVoiceNotice(result.error);
    } else if (result.usedEngine === 'browser' && voiceCfg.mode === 'auto') {
      setVoiceNotice(curT.notices.browserVoiceFallback);
    }
  }, []);

  const resolvedQuality = resolveQuality(state.graphics);
  const isLite2D = resolvedQuality === 'lite2d';
  const [isMobileDevice, setIsMobileDevice] = useState(() => detectIsMobileDevice());
  useEffect(() => {
    const onResize = () => setIsMobileDevice(detectIsMobileDevice());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const showPcMobileWarning = state.graphics.deviceMode === 'pc' && isMobileDevice;

  const handleTapZone = useCallback(
    (zone: string) => {
      const cur = stateRef.current;
      const raceLoc = tRef.current.races[cur.race];
      voiceEngine.playSfx('tap');
      if (cur.voice.enabled) {
        const list = raceLoc.touchReactions;
        const phrase = list[Math.floor(Math.random() * list.length)];
        if (zone === 'bust' || zone === 'glute' || zone === 'head') {
          void speak(phrase, cur.race, cur.voice);
        }
      }
    },
    [speak],
  );

  // Mount Three.js studio when 3D mode is active; dispose cleanly in 2D mode
  useEffect(() => {
    voiceEngine.onSpeakingChange(setIsSpeaking);
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H' || e.key === 'р' || e.key === 'Р') {
        setDockOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);

    if (isLite2D) {
      setWebglError(null);
      return () => {
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    const el = mountRef.current;
    if (!el) {
      return () => {
        window.removeEventListener('keydown', onKeyDown);
      };
    }

    try {
      const engine = new StudioEngine(el, stateRef.current, {
        onTapCharacter: handleTapZone,
        onContextLost: () => {
          setWebglError(tRef.current.notices.webglContextLost);
        },
        onContextRestored: () => {
          setWebglError(null);
        },
      });
      engineRef.current = engine;
      setWebglError(null);
    } catch {
      setWebglError(tRef.current.notices.webglInitFailed);
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      voiceEngine.stop();
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [isLite2D, handleTapZone]);

  // Sync React state updates to Three.js engine + localStorage
  const prevRaceRef = useRef(state.race);
  useEffect(() => {
    const transformed = prevRaceRef.current !== state.race;
    prevRaceRef.current = state.race;
    engineRef.current?.updateState(state, transformed);
    saveLastState(state);
  }, [state]);

  // Handlers
  const handleSelectRace = useCallback(
    (race: RaceId) => {
      voiceEngine.playSfx('transform');
      const next = createStateForRace(race, stateRef.current);
      setState(next);
      if (next.voice.enabled) {
        void speak(tRef.current.races[race].greeting, race, next.voice);
      }
    },
    [speak],
  );

  const handleChangeMorphs = useCallback((patch: Partial<BodyMorphs>) => {
    setState((prev) => ({
      ...prev,
      morphs: { ...prev.morphs, ...patch },
    }));
  }, []);

  const handleChangePhysics = useCallback((patch: Partial<PhysicsConfig>) => {
    setState((prev) => ({
      ...prev,
      physics: { ...prev.physics, ...patch },
    }));
  }, []);

  const handleSelectPhysicsPreset = useCallback((preset: PhysicsPresetId) => {
    const p = PHYSICS_PRESETS[preset];
    voiceEngine.playSfx('ui');
    setState((prev) => ({
      ...prev,
      physics: {
        ...prev.physics,
        enabled: true,
        preset,
        stiffness: p.stiffness,
        damping: p.damping,
        amplitude: p.amplitude,
      },
    }));
    engineRef.current?.triggerAction('impulse');
  }, []);

  const handleChangeStyle = useCallback((patch: Partial<StyleConfig>) => {
    setState((prev) => ({
      ...prev,
      style: { ...prev.style, ...patch },
    }));
  }, []);

  const handleToggleAccessory = useCallback(
    (key: keyof StyleConfig['accessories']) => {
      voiceEngine.playSfx('ui');
      setState((prev) => ({
        ...prev,
        style: {
          ...prev.style,
          accessories: {
            ...prev.style.accessories,
            [key]: !prev.style.accessories[key],
          },
        },
      }));
    },
    [],
  );

  const handleSelectPose = useCallback((pose: PoseId) => {
    voiceEngine.playSfx('ui');
    setState((prev) => ({ ...prev, pose }));
    engineRef.current?.triggerAction('impulse');
  }, []);

  const handleSelectLighting = useCallback((lighting: LightingPresetId) => {
    voiceEngine.playSfx('ui');
    setState((prev) => ({ ...prev, lighting }));
  }, []);

  const handleSelectCamera = useCallback((camera: CameraPresetId) => {
    setState((prev) => ({ ...prev, camera }));
    engineRef.current?.goToCamera(camera);
  }, []);

  const handleChangeGraphics = useCallback((patch: Partial<GraphicsConfig>) => {
    voiceEngine.playSfx('ui');
    setState((prev) => ({
      ...prev,
      graphics: { ...prev.graphics, ...patch },
    }));
  }, []);

  const handleSwitchDeviceMode = useCallback((mode: DeviceMode) => {
    voiceEngine.playSfx('ui');
    setState((prev) => ({
      ...prev,
      graphics: {
        ...prev.graphics,
        deviceMode: mode,
        quality: mode === 'pc' ? 'cinema' : prev.graphics.quality === 'cinema' ? 'auto' : prev.graphics.quality,
        lowFps: mode === 'pc' ? false : prev.graphics.lowFps,
        reduceEffects: mode === 'pc' ? false : prev.graphics.reduceEffects,
      },
    }));
  }, []);

  const handleTriggerAction = useCallback((action: ActionId) => {
    voiceEngine.playSfx(action === 'jump' ? 'jump' : 'tap');
    engineRef.current?.triggerAction(action);
  }, []);

  const handleChangeVoice = useCallback((patch: Partial<VoiceConfig>) => {
    setState((prev) => ({
      ...prev,
      voice: { ...prev.voice, ...patch },
    }));
  }, []);

  const handleToggleVoice = useCallback(() => {
    setState((prev) => {
      const enabled = !prev.voice.enabled;
      if (!enabled) voiceEngine.stop();
      return { ...prev, voice: { ...prev.voice, enabled } };
    });
  }, []);

  const handleCapturePhoto = useCallback(() => {
    if (!engineRef.current) return;
    try {
      const url = engineRef.current.capturePng();
      const link = document.createElement('a');
      link.href = url;
      link.download = `silhouette-${stateRef.current.race}.png`;
      link.click();
      setPhotoToast(tRef.current.notices.photoSaved);
      window.setTimeout(() => setPhotoToast(null), 2200);
    } catch {
      setPhotoToast(tRef.current.notices.photoFailed);
      window.setTimeout(() => setPhotoToast(null), 2200);
    }
  }, []);

  const handleSavePreset = useCallback((name: string) => {
    voiceEngine.playSfx('ui');
    setSavedPresets(savePresetToStorage(name, stateRef.current));
  }, []);

  const handleLoadPreset = useCallback((preset: SavedPreset) => {
    voiceEngine.playSfx('transform');
    setState(structuredClone(preset.state));
  }, []);

  const handleDeletePreset = useCallback((id: string) => {
    setSavedPresets(deletePresetFromStorage(id));
  }, []);

  const handleReset = useCallback(() => {
    voiceEngine.playSfx('transform');
    setState(createStateForRace('human'));
  }, []);

  return (
    <main
      className="relative h-screen w-screen overflow-hidden bg-[#0b0c10]"
      data-lang={lang}
      data-race={state.race}
      data-lighting={state.lighting}
      data-pose={state.pose}
      data-quality={resolvedQuality}
      data-dock-open={dockOpen ? 'true' : 'false'}
    >
      {/* Full-viewport 3D WebGL stage or ultra-light 2D SVG fallback */}
      {isLite2D ? (
        <Lite2DStage state={state} ariaLabel={t.notices.lite2dAria} onTap={handleTapZone} />
      ) : (
        <div
          ref={mountRef}
          className="absolute inset-0 h-full w-full touch-none"
          aria-label={t.notices.stageAria}
        />
      )}

      {webglError && !isLite2D && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0d0e13] px-6 text-center">
          <div className="max-w-sm rounded-2xl border border-white/10 bg-[#14161e] p-6">
            <h2
              className="text-2xl font-semibold text-stone-100"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {t.brandName}
            </h2>
            <p className="mt-2 text-sm text-stone-300">{webglError}</p>
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleChangeGraphics({ quality: 'lite2d', reduceEffects: true, lowFps: true })}
                className="min-h-[42px] rounded-xl bg-[#d4a373] px-4 text-xs font-semibold text-[#111216] hover:bg-[#e1b68c]"
              >
                {t.notices.enable2dBtn}
              </button>
              <button
                type="button"
                onClick={() => handleChangeGraphics({ quality: 'low', reduceEffects: true, lowFps: true })}
                className="min-h-[42px] rounded-xl border border-white/15 bg-white/[0.05] px-4 text-xs font-medium text-stone-200 hover:bg-white/[0.1]"
              >
                {t.notices.lowPhoneBtn}
              </button>
            </div>
          </div>
        </div>
      )}

      <TopHud
        raceId={state.race}
        lightingId={state.lighting}
        voiceEnabled={state.voice.enabled}
        isSpeaking={isSpeaking}
        dockOpen={dockOpen}
        deviceMode={state.graphics.deviceMode}
        lang={lang}
        t={t}
        onChangeLang={handleChangeLang}
        onSwitchDeviceMode={handleSwitchDeviceMode}
        onToggleVoice={handleToggleVoice}
        onCapturePhoto={handleCapturePhoto}
        onToggleDock={() => setDockOpen((prev) => !prev)}
      />

      {showPcMobileWarning && (
        <div
          role="alert"
          data-testid="pc-mobile-warning"
          className="pointer-events-auto fixed left-1/2 top-16 z-30 flex max-w-[92vw] -translate-x-1/2 flex-wrap items-center justify-center gap-2.5 rounded-xl border border-[#d4a373]/40 bg-[#1a130e]/95 px-3.5 py-2 text-center text-xs text-amber-100 shadow-lg"
        >
          <span>{t.notices.pcMobileWarning}</span>
          <button
            type="button"
            onClick={() => handleSwitchDeviceMode('mobile')}
            className="rounded-lg bg-[#d4a373] px-2.5 py-1 text-[11px] font-semibold text-[#111216] hover:bg-[#e1b68c] whitespace-nowrap"
          >
            {t.notices.backToPhoneBtn}
          </button>
        </div>
      )}

      {photoToast && (
        <div
          role="status"
          className="pointer-events-none fixed left-1/2 top-16 z-40 -translate-x-1/2 rounded-lg border border-white/15 bg-[#0c0d12]/92 px-3.5 py-2 text-xs text-stone-100"
        >
          {photoToast}
        </div>
      )}

      <ControlDock
        open={dockOpen}
        activeTab={activeTab}
        state={state}
        savedPresets={savedPresets}
        voiceNotice={voiceNotice}
        resolvedQuality={resolvedQuality}
        t={t}
        onToggleOpen={() => setDockOpen((prev) => !prev)}
        onTabChange={setActiveTab}
        onSelectRace={handleSelectRace}
        onChangeMorphs={handleChangeMorphs}
        onChangePhysics={handleChangePhysics}
        onSelectPhysicsPreset={handleSelectPhysicsPreset}
        onChangeStyle={handleChangeStyle}
        onToggleAccessory={handleToggleAccessory}
        onSelectPose={handleSelectPose}
        onSelectLighting={handleSelectLighting}
        onSelectCamera={handleSelectCamera}
        onChangeGraphics={handleChangeGraphics}
        onSwitchDeviceMode={handleSwitchDeviceMode}
        onTriggerAction={handleTriggerAction}
        onChangeVoice={handleChangeVoice}
        onSpeakText={(text) => void speak(text)}
        onSavePreset={handleSavePreset}
        onLoadPreset={handleLoadPreset}
        onDeletePreset={handleDeletePreset}
        onReset={handleReset}
      />
    </main>
  );
}
