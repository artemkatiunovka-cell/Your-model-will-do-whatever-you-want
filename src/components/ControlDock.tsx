import { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Save,
  Trash2,
  Volume2,
  Zap,
} from 'lucide-react';
import {
  CAMERA_OPTIONS,
  HAIR_COLORS,
  HAIR_OPTIONS,
  LIGHTING_LIST,
  LIP_COLORS,
  OUTFIT_COLORS,
  OUTFIT_OPTIONS,
  PHYSICS_PRESETS,
  POSE_OPTIONS,
  QUALITY_OPTIONS,
  RACE_LIST,
  RACE_MAP,
} from '../character/presets';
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
  QualityPresetId,
  RaceId,
  SavedPreset,
  StyleConfig,
  VoiceConfig,
} from '../character/types';
import type { TranslationBundle } from '../i18n';

interface ControlDockProps {
  open: boolean;
  activeTab: DockTabId;
  state: CharacterState;
  savedPresets: SavedPreset[];
  voiceNotice: string | null;
  resolvedQuality: Exclude<QualityPresetId, 'auto'>;
  t: TranslationBundle;
  onToggleOpen: () => void;
  onTabChange: (tab: DockTabId) => void;
  onSelectRace: (race: RaceId) => void;
  onChangeMorphs: (patch: Partial<BodyMorphs>) => void;
  onChangePhysics: (patch: Partial<PhysicsConfig>) => void;
  onSelectPhysicsPreset: (preset: PhysicsPresetId) => void;
  onChangeStyle: (patch: Partial<StyleConfig>) => void;
  onToggleAccessory: (key: keyof StyleConfig['accessories']) => void;
  onSelectPose: (pose: PoseId) => void;
  onSelectLighting: (lighting: LightingPresetId) => void;
  onSelectCamera: (camera: CameraPresetId) => void;
  onChangeGraphics: (patch: Partial<GraphicsConfig>) => void;
  onSwitchDeviceMode: (mode: DeviceMode) => void;
  onTriggerAction: (action: ActionId) => void;
  onChangeVoice: (patch: Partial<VoiceConfig>) => void;
  onSpeakText: (text: string) => void;
  onSavePreset: (name: string) => void;
  onLoadPreset: (preset: SavedPreset) => void;
  onDeletePreset: (id: string) => void;
  onReset: () => void;
}

const TAB_IDS: DockTabId[] = ['race', 'body', 'physics', 'style', 'scene', 'voice'];

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}

function SliderRow({ id, label, value, min, max, step, display, onChange }: SliderRowProps) {
  return (
    <div className="flex flex-col gap-0.5 min-w-0">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label htmlFor={id} className="text-stone-300 truncate">
          {label}
        </label>
        <span className="font-mono tabular-nums text-stone-100/90 text-[11px] shrink-0">
          {display}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
}

export function ControlDock({
  open,
  activeTab,
  state,
  savedPresets,
  voiceNotice,
  resolvedQuality,
  t,
  onToggleOpen,
  onTabChange,
  onSelectRace,
  onChangeMorphs,
  onChangePhysics,
  onSelectPhysicsPreset,
  onChangeStyle,
  onToggleAccessory,
  onSelectPose,
  onSelectLighting,
  onSelectCamera,
  onChangeGraphics,
  onSwitchDeviceMode,
  onTriggerAction,
  onChangeVoice,
  onSpeakText,
  onSavePreset,
  onLoadPreset,
  onDeletePreset,
  onReset,
}: ControlDockProps) {
  const [customPhrase, setCustomPhrase] = useState('');
  const [presetName, setPresetName] = useState('');
  const raceDef = RACE_MAP[state.race];
  const raceLoc = t.races[state.race];

  const handleSave = () => {
    const label = presetName.trim() || `${raceLoc.name} ${savedPresets.length + 1}`;
    onSavePreset(label);
    setPresetName('');
  };

  const handleSpeakCustom = () => {
    const phrase = customPhrase.trim();
    if (!phrase) return;
    onSpeakText(phrase);
  };

  return (
    <section
      aria-label={t.dock.panelAria}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center px-0 md:px-4 md:pb-4"
    >
      {/* Collapse/Expand Handle */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={open}
        className="pointer-events-auto mb-0 md:mb-1.5 flex h-9 items-center gap-1.5 rounded-t-xl md:rounded-full border border-b-0 md:border-b border-white/14 bg-[#0c0d12]/90 px-4 text-xs font-medium text-stone-200 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-[#d4a373] whitespace-nowrap"
      >
        {open ? (
          <>
            <ChevronDown className="h-3.5 w-3.5" />
            <span>{t.dock.hidePanel}</span>
          </>
        ) : (
          <>
            <ChevronUp className="h-3.5 w-3.5" />
            <span>{t.dock.openSettings}</span>
          </>
        )}
      </button>

      {/* Main Collapsible Dock / Mobile Bottom Sheet */}
      {open && (
        <div
          data-testid="control-dock"
          className="pointer-events-auto w-full max-w-[940px] rounded-t-2xl md:rounded-2xl border border-b-0 md:border-b border-white/12 bg-[#0c0d12]/90 text-stone-100 pb-safe md:pb-3.5 shadow-2xl"
        >
          {/* Tab Strip */}
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-3 pt-2 pb-1.5 md:px-4">
            <div
              role="tablist"
              aria-label={t.dock.tabsAria}
              className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0"
            >
              {TAB_IDS.map((tabId) => {
                const active = activeTab === tabId;
                return (
                  <button
                    key={tabId}
                    role="tab"
                    type="button"
                    data-testid={`tab-${tabId}`}
                    aria-selected={active}
                    onClick={() => onTabChange(tabId)}
                    className={`min-h-[38px] md:min-h-[34px] rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4a373] ${
                      active
                        ? 'bg-[#d4a373] text-[#111216]'
                        : 'text-stone-300 hover:bg-white/8 hover:text-white'
                    }`}
                  >
                    {t.dock.tabs[tabId]}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onReset}
              aria-label={t.dock.resetAria}
              className="hidden sm:flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-stone-400 transition-colors hover:bg-white/8 hover:text-stone-100 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.dock.resetBtn}</span>
            </button>
          </div>

          {/* Panel Body */}
          <div className="max-h-[38vh] md:max-h-[356px] overflow-y-auto px-3.5 py-3 md:px-5 md:py-3.5">
            {activeTab === 'race' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
                  {RACE_LIST.map((race) => {
                    const active = state.race === race.id;
                    return (
                      <button
                        key={race.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onSelectRace(race.id)}
                        className={`flex min-h-[56px] flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#d4a373] ${
                          active
                            ? 'border-[#d4a373] bg-[#d4a373]/16 text-white'
                            : 'border-white/10 bg-white/[0.03] text-stone-200 hover:border-white/25 hover:bg-white/[0.06]'
                        }`}
                      >
                        <span
                          className="h-3 w-3 rounded-full border border-white/25"
                          style={{ backgroundColor: race.swatch }}
                        />
                        <span className="mt-1.5 text-xs font-medium leading-tight">
                          {t.races[race.id].name}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-stone-400">
                  {raceLoc.subtitle} — {t.raceTab.hintSuffix}
                </p>
              </div>
            )}

            {activeTab === 'body' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 md:grid-cols-5 gap-x-5 gap-y-2">
                  <SliderRow
                    id="morph-bust"
                    label={t.bodyTab.bustSize}
                    value={state.morphs.bustSize}
                    min={0.35}
                    max={2.0}
                    step={0.01}
                    display={`${Math.round(state.morphs.bustSize * 100)}%`}
                    onChange={(v) => onChangeMorphs({ bustSize: v })}
                  />
                  <SliderRow
                    id="morph-bust-lift"
                    label={t.bodyTab.bustLift}
                    value={state.morphs.bustLift}
                    min={0}
                    max={1}
                    step={0.02}
                    display={`${Math.round(state.morphs.bustLift * 100)}%`}
                    onChange={(v) => onChangeMorphs({ bustLift: v })}
                  />
                  <SliderRow
                    id="morph-glute"
                    label={t.bodyTab.gluteSize}
                    value={state.morphs.gluteSize}
                    min={0.35}
                    max={2.0}
                    step={0.01}
                    display={`${Math.round(state.morphs.gluteSize * 100)}%`}
                    onChange={(v) => onChangeMorphs({ gluteSize: v })}
                  />
                  <SliderRow
                    id="morph-glute-lift"
                    label={t.bodyTab.gluteLift}
                    value={state.morphs.gluteLift}
                    min={0}
                    max={1}
                    step={0.02}
                    display={`${Math.round(state.morphs.gluteLift * 100)}%`}
                    onChange={(v) => onChangeMorphs({ gluteLift: v })}
                  />
                  <SliderRow
                    id="morph-waist"
                    label={t.bodyTab.waist}
                    value={state.morphs.waist}
                    min={0.72}
                    max={1.24}
                    step={0.01}
                    display={`${Math.round(state.morphs.waist * 100)}%`}
                    onChange={(v) => onChangeMorphs({ waist: v })}
                  />
                  <SliderRow
                    id="morph-hips"
                    label={t.bodyTab.hips}
                    value={state.morphs.hips}
                    min={0.82}
                    max={1.32}
                    step={0.01}
                    display={`${Math.round(state.morphs.hips * 100)}%`}
                    onChange={(v) => onChangeMorphs({ hips: v })}
                  />
                  <SliderRow
                    id="morph-thighs"
                    label={t.bodyTab.thighs}
                    value={state.morphs.thighs}
                    min={0.78}
                    max={1.32}
                    step={0.01}
                    display={`${Math.round(state.morphs.thighs * 100)}%`}
                    onChange={(v) => onChangeMorphs({ thighs: v })}
                  />
                  <SliderRow
                    id="morph-height"
                    label={t.bodyTab.height}
                    value={state.morphs.height}
                    min={0.88}
                    max={1.16}
                    step={0.01}
                    display={`${Math.round(state.morphs.height * 173)} ${t.bodyTab.heightUnit}`}
                    onChange={(v) => onChangeMorphs({ height: v })}
                  />
                  <SliderRow
                    id="morph-shoulders"
                    label={t.bodyTab.shoulders}
                    value={state.morphs.shoulders}
                    min={0.82}
                    max={1.24}
                    step={0.01}
                    display={`${Math.round(state.morphs.shoulders * 100)}%`}
                    onChange={(v) => onChangeMorphs({ shoulders: v })}
                  />
                  <SliderRow
                    id="morph-muscle"
                    label={t.bodyTab.muscle}
                    value={state.morphs.muscle}
                    min={0}
                    max={1}
                    step={0.02}
                    display={`${Math.round(state.morphs.muscle * 100)}%`}
                    onChange={(v) => onChangeMorphs({ muscle: v })}
                  />
                </div>

                {/* Skin tone strip */}
                <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-white/8">
                  <span className="text-xs text-stone-400">{t.bodyTab.skinTone}</span>
                  <div className="flex items-center gap-2">
                    {raceDef.skinPalette.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`${t.bodyTab.skinToneAria} ${hex}`}
                        aria-pressed={state.style.skinColor === hex}
                        onClick={() => onChangeStyle({ skinColor: hex })}
                        className={`h-7 w-7 rounded-full border-2 transition-transform ${
                          state.style.skinColor === hex
                            ? 'border-[#d4a373] scale-110'
                            : 'border-white/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'physics' && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(Object.keys(PHYSICS_PRESETS) as PhysicsPresetId[]).map((pid) => {
                      const active = state.physics.enabled && state.physics.preset === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          aria-pressed={active}
                          onClick={() => onSelectPhysicsPreset(pid)}
                          className={`min-h-[38px] rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                              : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25'
                          }`}
                        >
                          {t.physicsTab.presets[pid]}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      aria-pressed={!state.physics.enabled}
                      onClick={() => onChangePhysics({ enabled: !state.physics.enabled })}
                      className={`min-h-[38px] rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                        !state.physics.enabled
                          ? 'border-white/30 bg-white/15 text-white'
                          : 'border-white/10 bg-white/[0.03] text-stone-400 hover:text-stone-200'
                      }`}
                    >
                      {state.physics.enabled ? t.physicsTab.physicsOn : t.physicsTab.physicsOff}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'impulse', label: t.physicsTab.actions.impulse },
                        { id: 'jump', label: t.physicsTab.actions.jump },
                        { id: 'turn', label: t.physicsTab.actions.turn },
                        { id: 'dance', label: t.physicsTab.actions.dance },
                      ] as { id: ActionId; label: string }[]
                    ).map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => onTriggerAction(act.id)}
                        className="flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#d4a373]/90 px-3 text-xs font-semibold text-[#111216] transition-colors hover:bg-[#e1b68c] whitespace-nowrap"
                      >
                        <Zap className="h-3 w-3" />
                        <span>{act.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-x-5 gap-y-2">
                  <SliderRow
                    id="phys-stiff"
                    label={t.physicsTab.stiffness}
                    value={state.physics.stiffness}
                    min={0.25}
                    max={1.8}
                    step={0.05}
                    display={`${Math.round(state.physics.stiffness * 100)}%`}
                    onChange={(v) => onChangePhysics({ stiffness: v })}
                  />
                  <SliderRow
                    id="phys-damp"
                    label={t.physicsTab.damping}
                    value={state.physics.damping}
                    min={0.15}
                    max={1.4}
                    step={0.04}
                    display={`${Math.round(state.physics.damping * 100)}%`}
                    onChange={(v) => onChangePhysics({ damping: v })}
                  />
                  <SliderRow
                    id="phys-amp"
                    label={t.physicsTab.amplitude}
                    value={state.physics.amplitude}
                    min={0}
                    max={2.0}
                    step={0.05}
                    display={`${Math.round(state.physics.amplitude * 100)}%`}
                    onChange={(v) => onChangePhysics({ amplitude: v })}
                  />
                  <SliderRow
                    id="phys-breath"
                    label={t.physicsTab.breathing}
                    value={state.physics.breathing}
                    min={0}
                    max={1.5}
                    step={0.05}
                    display={`${Math.round(state.physics.breathing * 100)}%`}
                    onChange={(v) => onChangePhysics({ breathing: v })}
                  />
                </div>
                <p className="text-xs text-stone-400">
                  {t.physicsTab.grabTip}
                </p>
              </div>
            )}

            {activeTab === 'style' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <p className="mb-1.5 text-xs text-stone-400">{t.styleTab.hairLabel}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {HAIR_OPTIONS.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          aria-pressed={state.style.hairStyle === h.id}
                          onClick={() => onChangeStyle({ hairStyle: h.id })}
                          className={`min-h-[36px] rounded-lg border px-2.5 text-xs transition-colors whitespace-nowrap ${
                            state.style.hairStyle === h.id
                              ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                              : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25'
                          }`}
                        >
                          {t.styleTab.hair[h.id]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs text-stone-400">{t.styleTab.outfitLabel}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {OUTFIT_OPTIONS.map((o) => {
                        const tagText =
                          o.id === 'catsuit'
                            ? t.styleTab.outfitTagTight
                            : o.id === 'secondskin'
                              ? t.styleTab.outfitTagMaxTight
                              : undefined;
                        return (
                          <button
                            key={o.id}
                            type="button"
                            aria-pressed={state.style.outfitStyle === o.id}
                            onClick={() => onChangeStyle({ outfitStyle: o.id })}
                            title={tagText}
                            className={`min-h-[34px] rounded-lg border px-2.5 text-xs transition-colors whitespace-nowrap ${
                              state.style.outfitStyle === o.id
                                ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                                : tagText
                                  ? 'border-[#d4a373]/30 bg-white/[0.04] text-stone-200 hover:border-[#d4a373]/60'
                                  : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25'
                            }`}
                          >
                            {t.styleTab.outfit[o.id]}
                            {tagText && (
                              <span className="ml-1 text-[10px] text-[#e1b68c]">•</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Color strips */}
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/8 pt-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-400">{t.styleTab.hairColorLabel}</span>
                    {HAIR_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`${t.styleTab.hairColorAria} ${c}`}
                        onClick={() => onChangeStyle({ hairColor: c })}
                        className={`h-6 w-6 rounded-full border-2 ${
                          state.style.hairColor === c ? 'border-[#d4a373]' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-400">{t.styleTab.outfitColorLabel}</span>
                    {OUTFIT_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`${t.styleTab.outfitColorAria} ${c}`}
                        onClick={() => onChangeStyle({ outfitColor: c })}
                        className={`h-6 w-6 rounded-full border-2 ${
                          state.style.outfitColor === c ? 'border-[#d4a373]' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-400">{t.styleTab.eyeColorLabel}</span>
                    {raceDef.eyePalette.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`${t.styleTab.eyeColorAria} ${c}`}
                        onClick={() => onChangeStyle({ eyeColor: c })}
                        className={`h-6 w-6 rounded-full border-2 ${
                          state.style.eyeColor === c ? 'border-[#d4a373]' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-400">{t.styleTab.lipColorLabel}</span>
                    {LIP_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`${t.styleTab.lipColorAria} ${c}`}
                        onClick={() => onChangeStyle({ lipColor: c })}
                        className={`h-6 w-6 rounded-full border-2 ${
                          state.style.lipColor === c ? 'border-[#d4a373]' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                {/* Accessories */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-white/8 pt-2">
                  <span className="mr-1 text-xs text-stone-400">{t.styleTab.detailsLabel}</span>
                  {(
                    [
                      ['horns', t.styleTab.accessories.horns],
                      ['wings', t.styleTab.accessories.wings],
                      ['fangs', t.styleTab.accessories.fangs],
                      ['tusks', t.styleTab.accessories.tusks],
                      ['pointedEars', t.styleTab.accessories.pointedEars],
                      ['cyberVisor', t.styleTab.accessories.cyberVisor],
                    ] as [keyof StyleConfig['accessories'], string][]
                  ).map(([key, label]) => {
                    const active = state.style.accessories[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onToggleAccessory(key)}
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs transition-colors whitespace-nowrap ${
                          active
                            ? 'border-[#d4a373] bg-[#d4a373]/20 text-white'
                            : 'border-white/10 bg-white/[0.03] text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'scene' && (
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <p className="mb-1.5 text-xs text-stone-400">{t.sceneTab.poseLabel}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {POSE_OPTIONS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={state.pose === p.id}
                          onClick={() => onSelectPose(p.id)}
                          className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            state.pose === p.id
                              ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                              : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25'
                          }`}
                        >
                          {t.sceneTab.poses[p.id]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-1.5 text-xs text-stone-400">{t.sceneTab.lightingLabel}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {LIGHTING_LIST.map((l) => (
                        <button
                          key={l.id}
                          type="button"
                          aria-pressed={state.lighting === l.id}
                          onClick={() => onSelectLighting(l.id)}
                          className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            state.lighting === l.id
                              ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                              : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25'
                          }`}
                        >
                          {t.sceneTab.lightings[l.id]}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-1.5 text-xs text-stone-400">{t.sceneTab.cameraLabel}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {CAMERA_OPTIONS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={state.camera === c.id}
                          onClick={() => onSelectCamera(c.id)}
                          className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            state.camera === c.id
                              ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                              : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25'
                          }`}
                        >
                          {t.sceneTab.cameras[c.id]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Graphics / Device Mode (Phone vs Heavy PC Cinema Mode) */}
                <div className="flex flex-col gap-2.5 border-t border-white/10 pt-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs text-stone-400">{t.sceneTab.modeLabel}</span>
                      <button
                        type="button"
                        aria-pressed={state.graphics.deviceMode === 'mobile'}
                        onClick={() => onSwitchDeviceMode('mobile')}
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                          state.graphics.deviceMode === 'mobile'
                            ? 'border-white/30 bg-white/14 text-white'
                            : 'border-white/10 bg-white/[0.03] text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        {t.hud.mobileBtn}
                      </button>
                      <button
                        type="button"
                        aria-pressed={state.graphics.deviceMode === 'pc'}
                        onClick={() => onSwitchDeviceMode('pc')}
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                          state.graphics.deviceMode === 'pc'
                            ? 'border-[#d4a373] bg-[#d4a373] text-[#111216]'
                            : 'border-[#d4a373]/35 bg-white/[0.04] text-[#e1b68c] hover:border-[#d4a373]'
                        }`}
                      >
                        {t.hud.pcBtn}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs text-stone-400">{t.sceneTab.graphicsLabel}</span>
                      {QUALITY_OPTIONS.filter((q) => !q.pcOnly || state.graphics.deviceMode === 'pc').map((q) => {
                        const active = state.graphics.quality === q.id;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => onChangeGraphics({ quality: q.id })}
                            className={`min-h-[34px] rounded-lg border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'border-[#d4a373] bg-[#d4a373]/20 text-white'
                                : q.pcOnly
                                  ? 'border-[#d4a373]/40 bg-[#d4a373]/10 text-[#e9c49d] hover:border-[#d4a373]'
                                  : 'border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25'
                            }`}
                          >
                            {t.sceneTab.qualities[q.id].name}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        aria-pressed={state.graphics.lowFps}
                        onClick={() => onChangeGraphics({ lowFps: !state.graphics.lowFps })}
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs transition-colors whitespace-nowrap ${
                          state.graphics.lowFps
                            ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                            : 'border-white/10 bg-white/[0.03] text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        {t.sceneTab.fps30}
                      </button>
                      <button
                        type="button"
                        aria-pressed={state.graphics.reduceEffects}
                        onClick={() => onChangeGraphics({ reduceEffects: !state.graphics.reduceEffects })}
                        className={`min-h-[34px] rounded-lg border px-2.5 text-xs transition-colors whitespace-nowrap ${
                          state.graphics.reduceEffects
                            ? 'border-[#d4a373] bg-[#d4a373]/18 text-white'
                            : 'border-white/10 bg-white/[0.03] text-stone-400 hover:text-stone-200'
                        }`}
                      >
                        {t.sceneTab.noParticles}
                      </button>
                    </div>
                  </div>

                  {state.graphics.deviceMode === 'pc' && (
                    <div
                      data-testid="pc-extra-controls"
                      className="grid grid-cols-1 sm:grid-cols-3 gap-x-5 gap-y-2 rounded-xl border border-[#d4a373]/25 bg-[#d4a373]/[0.06] px-3 py-2.5"
                    >
                      <SliderRow
                        id="pc-skin-gloss"
                        label={t.sceneTab.pcSkinGloss}
                        value={state.graphics.skinGloss}
                        min={0}
                        max={1}
                        step={0.02}
                        display={`${Math.round(state.graphics.skinGloss * 100)}%`}
                        onChange={(v) => onChangeGraphics({ skinGloss: v })}
                      />
                      <SliderRow
                        id="pc-light-boost"
                        label={t.sceneTab.pcLightBoost}
                        value={state.graphics.lightBoost}
                        min={0.7}
                        max={1.5}
                        step={0.02}
                        display={`${Math.round(state.graphics.lightBoost * 100)}%`}
                        onChange={(v) => onChangeGraphics({ lightBoost: v })}
                      />
                      <SliderRow
                        id="pc-shadow-boost"
                        label={t.sceneTab.pcShadowBoost}
                        value={state.graphics.shadowBoost}
                        min={0}
                        max={1}
                        step={0.02}
                        display={`${Math.round(state.graphics.shadowBoost * 100)}%`}
                        onChange={(v) => onChangeGraphics({ shadowBoost: v })}
                      />
                    </div>
                  )}

                  <p className="text-[11px] text-stone-400">
                    {t.sceneTab.qualities[state.graphics.quality].hint}
                    {state.graphics.quality === 'auto' &&
                      ` ${t.sceneTab.currentLabel} ${t.sceneTab.qualities[resolvedQuality].name}.`}
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'voice' && (
              <div className="flex flex-col gap-3">
                {/* Curated localized phrases for active race */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {raceLoc.lines.map((line) => (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => onSpeakText(line.text)}
                      className="flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs font-medium text-stone-100 transition-colors hover:border-[#d4a373] hover:bg-[#d4a373]/15 whitespace-nowrap"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-[#d4a373]" />
                      <span>{line.label}</span>
                    </button>
                  ))}

                  <div className="ml-auto flex items-center gap-1 rounded-lg bg-white/[0.05] p-0.5">
                    {(
                      [
                        ['auto', t.voiceTab.modeAuto],
                        ['ai', t.voiceTab.modeAi],
                        ['browser', t.voiceTab.modeBrowser],
                      ] as const
                    ).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={state.voice.mode === m}
                        onClick={() => onChangeVoice({ mode: m })}
                        className={`rounded-md px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap ${
                          state.voice.mode === m
                            ? 'bg-[#d4a373] text-[#111216]'
                            : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Custom phrase input */}
                <div className="flex flex-col sm:flex-row gap-2">
                  <label htmlFor="custom-voice-input" className="sr-only">
                    {t.voiceTab.customPhraseAria}
                  </label>
                  <input
                    id="custom-voice-input"
                    type="text"
                    value={customPhrase}
                    onChange={(e) => setCustomPhrase(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSpeakCustom();
                    }}
                    placeholder={t.voiceTab.customPhrasePlaceholder}
                    className="h-10 flex-1 rounded-lg border border-white/12 bg-white/[0.04] px-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#d4a373] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSpeakCustom}
                    className="h-10 rounded-lg bg-[#d4a373] px-4 text-xs font-semibold text-[#111216] transition-colors hover:bg-[#e1b68c] whitespace-nowrap shrink-0"
                  >
                    {t.voiceTab.speakBtn}
                  </button>
                </div>

                {voiceNotice && (
                  <p className="text-xs text-[#e7be93]" role="status">
                    {voiceNotice}
                  </p>
                )}

                {/* Saved Presets row */}
                <div className="flex flex-col gap-2 border-t border-white/8 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="preset-name-input" className="sr-only">
                      {t.voiceTab.presetNameAria}
                    </label>
                    <input
                      id="preset-name-input"
                      type="text"
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder={t.voiceTab.presetPlaceholder}
                      className="h-9 flex-1 min-w-[180px] rounded-lg border border-white/10 bg-white/[0.04] px-3 text-xs text-stone-100 placeholder:text-stone-500 focus:border-[#d4a373] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSave}
                      className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-stone-100 hover:border-[#d4a373] whitespace-nowrap"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{t.voiceTab.savePresetBtn}</span>
                    </button>
                  </div>

                  {savedPresets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {savedPresets.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center rounded-lg border border-white/10 bg-white/[0.03]"
                        >
                          <button
                            type="button"
                            onClick={() => onLoadPreset(p)}
                            className="px-2.5 py-1.5 text-xs text-stone-200 hover:text-white whitespace-nowrap"
                          >
                            {p.name}
                          </button>
                          <button
                            type="button"
                            aria-label={`${t.voiceTab.deletePresetAria} ${p.name}`}
                            onClick={() => onDeletePreset(p.id)}
                            className="px-1.5 py-1.5 text-stone-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
