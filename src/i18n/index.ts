import { LOCALES_MAIN } from './localesMain';
import { LOCALES_MORE } from './localesMore';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_MAP,
  LANGUAGE_OPTIONS,
  type LanguageCode,
  type TranslationBundle,
} from './types';

export * from './types';

export const TRANSLATIONS: Record<LanguageCode, TranslationBundle> = {
  ...LOCALES_MAIN,
  ...LOCALES_MORE,
};

export function isValidLanguage(code: unknown): code is LanguageCode {
  return typeof code === 'string' && code in TRANSLATIONS;
}

export function getTranslation(lang: LanguageCode): TranslationBundle {
  return TRANSLATIONS[lang] ?? TRANSLATIONS[DEFAULT_LANGUAGE];
}

export function getLanguageMeta(lang: LanguageCode) {
  return LANGUAGE_MAP[lang] ?? LANGUAGE_MAP[DEFAULT_LANGUAGE];
}

export { LANGUAGE_OPTIONS };
