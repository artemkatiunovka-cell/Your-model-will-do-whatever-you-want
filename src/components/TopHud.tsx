import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Globe,
  Volume2,
  VolumeX,
  Eye,
  EyeOff,
  Monitor,
  Smartphone,
} from 'lucide-react';
import type { DeviceMode, LightingPresetId, RaceId } from '../character/types';
import {
  getLanguageMeta,
  LANGUAGE_OPTIONS,
  type LanguageCode,
  type TranslationBundle,
} from '../i18n';

interface TopHudProps {
  raceId: RaceId;
  lightingId: LightingPresetId;
  voiceEnabled: boolean;
  isSpeaking: boolean;
  dockOpen: boolean;
  deviceMode: DeviceMode;
  lang: LanguageCode;
  t: TranslationBundle;
  onChangeLang: (lang: LanguageCode) => void;
  onSwitchDeviceMode: (mode: DeviceMode) => void;
  onToggleVoice: () => void;
  onCapturePhoto: () => void;
  onToggleDock: () => void;
}

export function TopHud({
  raceId,
  lightingId,
  voiceEnabled,
  isSpeaking,
  dockOpen,
  deviceMode,
  lang,
  t,
  onChangeLang,
  onSwitchDeviceMode,
  onToggleVoice,
  onCapturePhoto,
  onToggleDock,
}: TopHudProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langWrapRef = useRef<HTMLDivElement | null>(null);
  const langMeta = getLanguageMeta(lang);

  useEffect(() => {
    if (!langMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (langWrapRef.current && !langWrapRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLangMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [langMenuOpen]);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-2 px-3 pt-safe pb-3 sm:px-5 md:px-7 md:pt-5">
      <div className="pointer-events-auto flex flex-col min-w-0">
        <h1
          className="text-xl sm:text-2xl md:text-3xl font-semibold tracking-tight text-stone-100 leading-none whitespace-nowrap truncate"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {t.brandName}
        </h1>
        <p className="mt-1 flex items-center gap-1 text-[11px] sm:text-xs text-stone-300/80 whitespace-nowrap truncate">
          <span>{t.races[raceId].name}</span>
          <span aria-hidden="true" className="text-stone-500">·</span>
          <span>{t.sceneTab.lightings[lightingId]}</span>
          {isSpeaking && (
            <>
              <span aria-hidden="true" className="text-stone-500">·</span>
              <span className="text-[#d4a373]">{t.hud.speaking}</span>
            </>
          )}
        </p>
      </div>

      <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
        {/* 10-Language Selector */}
        <div ref={langWrapRef} className="relative">
          <button
            type="button"
            data-testid="language-switcher-btn"
            aria-label={t.hud.languageAria}
            aria-expanded={langMenuOpen}
            aria-haspopup="listbox"
            onClick={() => setLangMenuOpen((prev) => !prev)}
            className="flex h-9 sm:h-10 items-center gap-1 sm:gap-1.5 rounded-full border border-white/12 bg-[#0c0d12]/88 px-2 sm:px-3 text-[11px] sm:text-xs font-semibold text-stone-200 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-[#d4a373] whitespace-nowrap"
          >
            <Globe className="h-3.5 w-3.5 text-[#d4a373]" />
            <span>{langMeta.short}</span>
          </button>

          {langMenuOpen && (
            <div
              role="listbox"
              aria-label={t.hud.languageAria}
              data-testid="language-menu"
              className="fixed right-3 top-14 sm:absolute sm:right-0 sm:top-full sm:mt-2 w-60 max-w-[calc(100vw-24px)] rounded-2xl border border-white/14 bg-[#0c0d12]/96 p-1.5 shadow-2xl grid grid-cols-2 gap-1 z-50"
            >
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = opt.id === lang;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-testid={`lang-opt-${opt.id}`}
                    onClick={() => {
                      onChangeLang(opt.id);
                      setLangMenuOpen(false);
                    }}
                    className={`flex items-center justify-between gap-1.5 rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'bg-[#d4a373] text-[#111216] font-semibold'
                        : 'text-stone-200 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span className="truncate">{opt.nativeName}</span>
                    {selected ? (
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <span className="text-[10px] font-mono opacity-55 shrink-0">{opt.short}</span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div
          role="group"
          aria-label={t.hud.deviceModeAria}
          className="flex items-center rounded-full border border-white/12 bg-[#0c0d12]/88 p-0.5"
        >
          <button
            type="button"
            data-testid="mode-mobile-btn"
            aria-pressed={deviceMode === 'mobile'}
            onClick={() => onSwitchDeviceMode('mobile')}
            className={`flex h-7 sm:h-8 items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              deviceMode === 'mobile'
                ? 'bg-white/16 text-white'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.hud.mobileBtn}</span>
          </button>
          <button
            type="button"
            data-testid="mode-pc-btn"
            aria-pressed={deviceMode === 'pc'}
            onClick={() => onSwitchDeviceMode('pc')}
            className={`flex h-7 sm:h-8 items-center gap-1 rounded-full px-2 sm:px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              deviceMode === 'pc'
                ? 'bg-[#d4a373] text-[#111216]'
                : 'text-stone-400 hover:text-stone-200'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.hud.pcBtn}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={voiceEnabled ? t.hud.voiceOffAria : t.hud.voiceOnAria}
          aria-pressed={voiceEnabled}
          className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-white/12 bg-[#0c0d12]/85 text-stone-200 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-[#d4a373]"
        >
          {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-stone-400" />}
        </button>

        <button
          type="button"
          onClick={onCapturePhoto}
          aria-label={t.hud.photoAria}
          className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full border border-white/12 bg-[#0c0d12]/85 text-stone-200 transition-colors hover:border-white/25 hover:text-white focus-visible:outline-2 focus-visible:outline-[#d4a373]"
        >
          <Camera className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onToggleDock}
          aria-label={dockOpen ? t.hud.hideDockAria : t.hud.showDockAria}
          className="flex h-9 w-9 sm:h-10 sm:w-auto items-center justify-center gap-2 rounded-full border border-white/12 bg-[#0c0d12]/85 sm:px-3.5 text-xs font-medium text-stone-200 transition-colors hover:border-white/25 hover:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#d4a373]"
        >
          {dockOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          <span className="hidden sm:inline">{dockOpen ? t.hud.onlyLookBtn : t.hud.settingsBtn}</span>
        </button>
      </div>
    </header>
  );
}
