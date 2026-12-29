import type { CharacterState, SavedPreset } from './types';
import { DEFAULT_GRAPHICS } from './presets';
import { DEFAULT_LANGUAGE, isValidLanguage, type LanguageCode } from '../i18n';

const PRESETS_KEY = 'siluet_saved_presets_v1';
const LAST_STATE_KEY = 'siluet_last_state_v1';
const LANGUAGE_KEY = 'siluet_language_v1';

export function loadSavedLanguage(): LanguageCode {
  try {
    const raw = localStorage.getItem(LANGUAGE_KEY);
    return isValidLanguage(raw) ? raw : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function saveLanguageToStorage(lang: LanguageCode): void {
  try {
    localStorage.setItem(LANGUAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedPresets(): SavedPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedPreset =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          typeof item.createdAt === 'number' &&
          item.state &&
          typeof item.state.race === 'string',
      )
      .map((item) => ({
        ...item,
        state: {
          ...item.state,
          graphics: item.state.graphics
            ? { ...DEFAULT_GRAPHICS, ...item.state.graphics }
            : { ...DEFAULT_GRAPHICS },
        },
      }));
  } catch {
    return [];
  }
}

export function savePresetToStorage(name: string, state: CharacterState): SavedPreset[] {
  const cleanName = name.trim().slice(0, 32) || 'My Look';
  const existing = loadSavedPresets();
  const next: SavedPreset[] = [
    {
      id: `preset_${Date.now()}`,
      name: cleanName,
      createdAt: Date.now(),
      state: structuredClone(state),
    },
    ...existing,
  ].slice(0, 12);

  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function deletePresetFromStorage(id: string): SavedPreset[] {
  const next = loadSavedPresets().filter((p) => p.id !== id);
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function saveLastState(state: CharacterState): void {
  try {
    localStorage.setItem(LAST_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function loadLastState(): CharacterState | null {
  try {
    const raw = localStorage.getItem(LAST_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CharacterState;
    if (!parsed || !parsed.race || !parsed.morphs || !parsed.style || !parsed.physics) {
      return null;
    }
    return {
      ...parsed,
      graphics: parsed.graphics
        ? { ...DEFAULT_GRAPHICS, ...parsed.graphics }
        : { ...DEFAULT_GRAPHICS },
    };
  } catch {
    return null;
  }
}
