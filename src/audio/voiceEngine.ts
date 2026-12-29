import type { RaceId, VoiceConfig } from './types_bridge';
import { RACE_MAP } from '../character/presets';
import { DEFAULT_LANGUAGE, getLanguageMeta, getTranslation, type LanguageCode } from '../i18n';

export interface SpeakResult {
  usedEngine: 'ai' | 'browser' | 'none';
  error?: string;
}

class StudioVoiceEngine {
  private audioEl: HTMLAudioElement | null = null;
  private audioCtx: AudioContext | null = null;
  private currentUrl: string | null = null;
  private speakingCb: ((speaking: boolean) => void) | null = null;
  private aiUnavailableUntil = 0;

  public onSpeakingChange(cb: (speaking: boolean) => void): void {
    this.speakingCb = cb;
  }

  private setSpeaking(val: boolean): void {
    this.speakingCb?.(val);
  }

  private ensureAudioCtx(): AudioContext | null {
    try {
      if (!this.audioCtx && typeof window !== 'undefined') {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) this.audioCtx = new Ctx();
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  /** Plays a subtle procedural studio SFX via Web Audio API. */
  public playSfx(kind: 'transform' | 'tap' | 'jump' | 'ui'): void {
    const ctx = this.ensureAudioCtx();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'transform') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.22);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.45);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.start(now);
      osc.stop(now + 0.5);
    } else if (kind === 'jump') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (kind === 'tap') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.08);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.05, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.12);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }

  public stop(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.src = '';
    }
    if (this.currentUrl) {
      URL.revokeObjectURL(this.currentUrl);
      this.currentUrl = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.setSpeaking(false);
  }

  private pickVoiceForLanguage(lang: LanguageCode): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    const meta = getLanguageMeta(lang);
    const prefix = meta.bcp47.split('-')[0].toLowerCase();
    const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matching.length === 0) return null;
    const preferred = matching.find((v) =>
      /female|samantha|victoria|karen|irina|milena|elena|katya|svetlana|xiaoxiao|ting-ting|kyoko|yuna|paulina|monica|amélie|hedda|yelda|google/i.test(
        v.name,
      ),
    );
    return preferred || matching[0];
  }

  private speakBrowser(text: string, race: RaceId, cfg: VoiceConfig, lang: LanguageCode): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const raceDef = RACE_MAP[race];
      const meta = getLanguageMeta(lang);
      utter.lang = meta.bcp47;
      const voice = this.pickVoiceForLanguage(lang);
      if (voice) utter.voice = voice;
      utter.pitch = Math.max(0.5, Math.min(1.6, cfg.pitch ?? raceDef.voicePitch));
      utter.rate = Math.max(0.65, Math.min(1.35, cfg.rate ?? raceDef.voiceRate));
      utter.onstart = () => this.setSpeaking(true);
      utter.onend = () => this.setSpeaking(false);
      utter.onerror = () => this.setSpeaking(false);
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      return false;
    }
  }

  public async speak(
    text: string,
    race: RaceId,
    cfg: VoiceConfig,
    lang: LanguageCode = DEFAULT_LANGUAGE,
  ): Promise<SpeakResult> {
    if (!cfg.enabled || !text.trim()) {
      return { usedEngine: 'none' };
    }
    const t = getTranslation(lang);
    this.stop();

    const shouldTryAi =
      cfg.mode === 'ai' || (cfg.mode === 'auto' && Date.now() > this.aiUnavailableUntil);

    if (shouldTryAi) {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, race, lang }),
        });

        if (res.ok) {
          const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
          if (data.audioBase64) {
            const binary = atob(data.audioBase64);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
              bytes[i] = binary.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: data.mimeType || 'audio/wav' });
            this.currentUrl = URL.createObjectURL(blob);
            if (!this.audioEl) {
              this.audioEl = new Audio();
            }
            this.audioEl.src = this.currentUrl;
            this.audioEl.onplay = () => this.setSpeaking(true);
            this.audioEl.onended = () => this.setSpeaking(false);
            this.audioEl.onerror = () => this.setSpeaking(false);
            await this.audioEl.play();
            return { usedEngine: 'ai' };
          }
        }

        const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        if (cfg.mode === 'auto') {
          this.aiUnavailableUntil = Date.now() + 60_000;
          const ok = this.speakBrowser(text, race, cfg, lang);
          return {
            usedEngine: ok ? 'browser' : 'none',
            error: ok ? undefined : String(errData?.error || t.notices.voicePlaybackError),
          };
        }

        return {
          usedEngine: 'none',
          error: String(errData?.error || t.notices.aiVoiceUnavailable),
        };
      } catch {
        if (cfg.mode === 'auto') {
          this.aiUnavailableUntil = Date.now() + 30_000;
          const ok = this.speakBrowser(text, race, cfg, lang);
          return { usedEngine: ok ? 'browser' : 'none' };
        }
        return {
          usedEngine: 'none',
          error: t.notices.voiceConnectError,
        };
      }
    }

    const ok = this.speakBrowser(text, race, cfg, lang);
    return {
      usedEngine: ok ? 'browser' : 'none',
      error: ok ? undefined : t.notices.browserSpeechUnsupported,
    };
  }
}

export const voiceEngine = new StudioVoiceEngine();
