import type { GraphicsConfig, QualityPresetId } from './types';

export type ResolvedQuality = Exclude<QualityPresetId, 'auto'>;

export interface DeviceHintInput {
  userAgent?: string;
  screenWidth?: number;
  screenHeight?: number;
  deviceMemory?: number;
  hardwareConcurrency?: number;
  hasWebGl?: boolean;
  coarsePointer?: boolean;
}

/**
 * Pure helper to detect whether the user appears to be on a phone/touch device
 * so the UI can warn before enabling heavy PC-only cinema graphics.
 */
export function detectIsMobileDevice(hint?: DeviceHintInput): boolean {
  const ua = hint?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const screenW = hint?.screenWidth ?? (typeof window !== 'undefined' ? window.screen.width : 1440);
  const screenH = hint?.screenHeight ?? (typeof window !== 'undefined' ? window.screen.height : 900);
  const innerW = hint?.screenWidth !== undefined ? hint.screenWidth : (typeof window !== 'undefined' ? window.innerWidth : screenW);
  const minSide = Math.min(screenW, screenH, innerW);
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Honor|Samsung/i.test(ua);
  const coarse =
    hint?.coarsePointer ??
    (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false);
  return isMobileUa || (coarse && minSide < 900) || minSide < 640;
}

/**
 * Pure heuristic for picking a comfortable graphics preset on older phones
 * (including iPhone 5 / SE 1st gen and older Android devices) without WebGL crashes.
 */
export function detectRecommendedQuality(hint?: DeviceHintInput): ResolvedQuality {
  const ua = hint?.userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const screenW = hint?.screenWidth ?? (typeof window !== 'undefined' ? window.screen.width : 1440);
  const screenH = hint?.screenHeight ?? (typeof window !== 'undefined' ? window.screen.height : 900);
  const minSide = Math.min(screenW, screenH);
  const maxSide = Math.max(screenW, screenH);
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : undefined;
  const memory = hint?.deviceMemory ?? nav?.deviceMemory;
  const cores = hint?.hardwareConcurrency ?? (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : undefined);

  if (hint?.hasWebGl === false) return 'lite2d';

  // Detect iPhone 5 / 5s / SE 1st gen (320×568 CSS) and legacy iOS / Android
  const isLegacyIos = /iPhone OS (5|6|7|8|9|10)_/i.test(ua) || /iPad.*OS (5|6|7|8|9|10)_/i.test(ua);
  const isLegacyAndroid = /Android (4|5|6|7)\./i.test(ua);
  const isTinyScreen = minSide <= 360 && maxSide <= 640;
  const isLowMemory = typeof memory === 'number' && memory > 0 && memory <= 2;

  if (isLegacyIos || isLegacyAndroid || (isTinyScreen && isLowMemory)) {
    return 'low';
  }

  if (isTinyScreen || isLowMemory || (typeof cores === 'number' && cores > 0 && cores <= 4)) {
    return 'balanced';
  }

  return 'ultra';
}

export function resolveQuality(config: GraphicsConfig, hint?: DeviceHintInput): ResolvedQuality {
  if (config.quality === 'auto') {
    return detectRecommendedQuality(hint);
  }
  return config.quality;
}

export function getQualityDisplayName(quality: ResolvedQuality): string {
  switch (quality) {
    case 'cinema':
      return 'Ультра-ПК';
    case 'ultra':
      return 'Макс';
    case 'balanced':
      return 'Среднее';
    case 'low':
      return 'Слабый';
    case 'lite2d':
      return '2D-режим';
  }
}
