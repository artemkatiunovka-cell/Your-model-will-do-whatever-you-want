import { useState } from 'react';
import { LIGHTING_MAP } from '../character/presets';
import type { CharacterState } from '../character/types';

interface Lite2DStageProps {
  state: CharacterState;
  ariaLabel?: string;
  onTap: (zone: string) => void;
}

/**
 * Ultra-lightweight SVG character preview for very old phones (e.g. iPhone 5)
 * or devices where WebGL fails or lags heavily. Reflects race colors, morph curves,
 * accessories, and tap reactions with zero GPU overhead.
 */
export function Lite2DStage({ state, ariaLabel = 'Lightweight 2D character preview', onTap }: Lite2DStageProps) {
  const [pulse, setPulse] = useState<'idle' | 'bust' | 'glute' | 'head'>('idle');
  const lighting = LIGHTING_MAP[state.lighting];
  const { morphs, style, camera } = state;

  const triggerTap = (zone: 'bust' | 'glute' | 'head') => {
    setPulse(zone);
    onTap(zone);
    window.setTimeout(() => setPulse('idle'), 420);
  };

  const shW = 54 * morphs.shoulders;
  const waW = 29 * morphs.waist;
  const hiW = 52 * morphs.hips;
  const bSize = morphs.bustSize;
  const gSize = morphs.gluteSize;
  const heightScale = morphs.height;
  const bustCurve = 12 + bSize * 18;
  const gluteCurve = 12 + gSize * 19;
  const isBack = camera === 'back';
  const isSide = camera === 'side';
  const isPortrait = camera === 'portrait';
  const isTorso = camera === 'torso';

  const viewBox = isPortrait
    ? '110 28 180 185'
    : isTorso
      ? '90 120 220 220'
      : '0 0 400 620';

  const bustBounce = pulse === 'bust' ? 5 : 0;
  const gluteBounce = pulse === 'glute' ? 6 : 0;
  const headBounce = pulse === 'head' ? -3 : 0;

  return (
    <div
      data-testid="lite-2d-stage"
      className="absolute inset-0 flex items-center justify-center overflow-hidden select-none"
      style={{
        background: `radial-gradient(circle at 50% 35%, ${lighting.floorTint} 0%, ${lighting.bgColor} 72%)`,
      }}
    >
      <svg
        viewBox={viewBox}
        className="h-[80vh] w-auto max-w-full transition-transform duration-300"
        style={{ transform: `translateY(${isPortrait || isTorso ? '0' : '-10vh'})` }}
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id="lite-skin" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={style.skinColor} stopOpacity="1" />
            <stop offset="100%" stopColor={style.skinColor} stopOpacity="0.78" />
          </linearGradient>
          <linearGradient id="lite-outfit" x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor={style.outfitColor} />
            <stop offset="55%" stopColor={style.outfitColor} stopOpacity="0.92" />
            <stop offset="100%" stopColor={style.accentColor} stopOpacity="0.38" />
          </linearGradient>
        </defs>

        {/* Studio plinth ellipse */}
        {!isPortrait && !isTorso && (
          <g opacity="0.9">
            <ellipse cx="200" cy="548" rx="125" ry="18" fill="#181a22" stroke={style.accentColor} strokeWidth="1.5" strokeOpacity="0.55" />
            <ellipse cx="200" cy="544" rx="72" ry="9" fill="#000000" opacity="0.38" />
          </g>
        )}

        <g transform={`translate(200, 540) scale(1, ${heightScale}) translate(-200, -540)`}>
          {/* Wings */}
          {style.accessories.wings && (
            <g opacity="0.85">
              <path
                d="M 185 188 C 120 130, 62 145, 58 210 C 92 205, 118 225, 128 265 C 150 245, 168 232, 186 230 Z"
                fill={state.race === 'elf' ? '#a7f3d0' : '#2a141b'}
                stroke={style.accentColor}
                strokeWidth="2"
              />
              <path
                d="M 215 188 C 280 130, 338 145, 342 210 C 308 205, 282 225, 272 265 C 250 245, 232 232, 214 230 Z"
                fill={state.race === 'elf' ? '#a7f3d0' : '#2a141b'}
                stroke={style.accentColor}
                strokeWidth="2"
              />
            </g>
          )}

          {/* Hair back mass */}
          <path
            d={`M ${200 - 44} 98 C ${200 - 62} 145, ${200 - 68} 215, ${200 - 42} 265 L ${200 + 42} 265 C ${200 + 68} 215, ${200 + 62} 145, ${200 + 44} 98 Z`}
            fill={style.hairColor}
          />

          {/* Legs */}
          <g>
            {isSide ? (
              <path
                d={`M 184 328 C 172 372, 178 418, 184 445 L 182 532 L 222 536 L 210 442 C 216 408, 224 362, 214 325 Z`}
                fill="url(#lite-skin)"
              />
            ) : (
              <>
                <path
                  d={`M ${200 - hiW * 0.65} 325 C ${200 - hiW * 0.85} 380, ${200 - 30} 428, ${200 - 28} 445 L ${200 - 12} 445 L ${200 - 10} 335 Z`}
                  fill={style.outfitStyle === 'catsuit' ? 'url(#lite-outfit)' : 'url(#lite-skin)'}
                  stroke={style.outfitStyle === 'catsuit' ? style.accentColor : 'none'}
                  strokeWidth="1.2"
                />
                <path
                  d={`M ${200 + hiW * 0.65} 325 C ${200 + hiW * 0.85} 380, ${200 + 30} 428, ${200 + 28} 445 L ${200 + 12} 445 L ${200 + 10} 335 Z`}
                  fill={style.outfitStyle === 'catsuit' ? 'url(#lite-outfit)' : 'url(#lite-skin)'}
                  stroke={style.outfitStyle === 'catsuit' ? style.accentColor : 'none'}
                  strokeWidth="1.2"
                />
              </>
            )}
            {/* Boots */}
            {isSide ? (
              <path d="M 182 435 L 214 435 L 218 525 L 236 536 L 178 536 Z" fill={style.outfitColor} stroke={style.accentColor} strokeWidth="1.5" />
            ) : (
              <>
                <path d={`M ${200 - 30} 432 L ${200 - 10} 432 L ${200 - 12} 534 L ${200 - 34} 536 Z`} fill={style.outfitColor} stroke={style.accentColor} strokeWidth="1.5" />
                <path d={`M ${200 + 10} 432 L ${200 + 30} 432 L ${200 + 34} 536 L ${200 + 12} 534 Z`} fill={style.outfitColor} stroke={style.accentColor} strokeWidth="1.5" />
              </>
            )}
          </g>

          {/* Torso & expressive silhouette */}
          {isSide ? (
            <g>
              {/* Neck sits cleanly behind head & torso */}
              <rect x="190" y="120" width="20" height="36" rx="8" fill="url(#lite-skin)" />
              <path
                d={`
                  M 192 150
                  C 208 158, ${208 + bustCurve * 1.45} ${194 + bustBounce}, ${208 + bustCurve * 1.15} ${228 + bustBounce}
                  C 202 246, 198 265, 206 280
                  C 214 298, 212 318, 206 340
                  L 180 340
                  C ${174 - gluteCurve * 1.45} ${318 + gluteBounce}, ${172 - gluteCurve * 1.35} ${286 + gluteBounce}, 182 268
                  C 188 250, 184 226, 182 200
                  C 180 176, 182 158, 192 150 Z
                `}
                fill="url(#lite-outfit)"
                stroke={style.accentColor}
                strokeWidth="1.6"
                className="cursor-pointer"
                onClick={() => triggerTap('bust')}
              />
              {/* Bust tap zone */}
              <ellipse
                cx={208 + bustCurve * 0.6}
                cy={208 + bustBounce}
                rx={24}
                ry={26}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => triggerTap('bust')}
              />
              {/* Glute tap zone */}
              <ellipse
                cx={176 - gluteCurve * 0.6}
                cy={300 + gluteBounce}
                rx={26}
                ry={30}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => triggerTap('glute')}
              />
            </g>
          ) : (
            <g>
              {/* Arms */}
              <path
                d={`M ${200 - shW + 4} 165 C ${200 - shW - 22} 225, ${200 - shW - 20} 278, ${200 - shW - 14} 316`}
                stroke={style.skinColor}
                strokeWidth="16"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d={`M ${200 + shW - 4} 165 C ${200 + shW + 22} 225, ${200 + shW + 20} 278, ${200 + shW + 14} 316`}
                stroke={style.skinColor}
                strokeWidth="16"
                strokeLinecap="round"
                fill="none"
              />
              {/* Neck */}
              <rect x="188" y="128" width="24" height="32" rx="8" fill="url(#lite-skin)" />
              {/* Outfit / Torso */}
              <path
                d={`
                  M ${200 - shW + 8} 162
                  C ${200 - 18} 170, ${200 + 18} 170, ${200 + shW - 8} 162
                  C ${200 + shW + 4} 200, ${200 + waW + 6} 232, ${200 + waW} 252
                  C ${200 + hiW + (isBack ? gluteCurve * 0.3 : 4)} 278, ${200 + hiW + 6} 312, ${200 + hiW * 0.65} 342
                  L 200 350
                  L ${200 - hiW * 0.65} 342
                  C ${200 - hiW - 6} 312, ${200 - hiW - (isBack ? gluteCurve * 0.3 : 4)} 278, ${200 - waW} 252
                  C ${200 - waW - 6} 232, ${200 - shW - 4} 200, ${200 - shW + 8} 162 Z
                `}
                fill="url(#lite-outfit)"
                stroke={style.accentColor}
                strokeWidth="1.5"
              />
              {/* Short sleeves on T-shirt */}
              {style.outfitStyle === 'tshirt' && (
                <>
                  <path
                    d={`M ${200 - shW + 4} 165 L ${200 - shW - 18} 206`}
                    stroke={style.outfitColor}
                    strokeWidth="24"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M ${200 + shW - 4} 165 L ${200 + shW + 18} 206`}
                    stroke={style.outfitColor}
                    strokeWidth="24"
                    strokeLinecap="round"
                  />
                </>
              )}
              {/* Optional bare midriff strip for croptop / sporttop */}
              {(style.outfitStyle === 'croptop' || style.outfitStyle === 'sporttop') && (
                <rect
                  x={200 - waW - 1}
                  y="236"
                  width={waW * 2 + 2}
                  height="22"
                  rx="6"
                  fill="url(#lite-skin)"
                />
              )}
              {/* Bust sculpted shading front */}
              {!isBack && (
                <g className="cursor-pointer" onClick={() => triggerTap('bust')}>
                  <ellipse
                    cx={200 - 18 - bSize * 4}
                    cy={208 + bustBounce}
                    rx={18 + bSize * 9}
                    ry={17 + bSize * 8}
                    fill={style.outfitColor}
                    stroke={style.accentColor}
                    strokeWidth="1.6"
                    strokeOpacity="0.82"
                  />
                  <ellipse
                    cx={200 + 18 + bSize * 4}
                    cy={208 + bustBounce}
                    rx={18 + bSize * 9}
                    ry={17 + bSize * 8}
                    fill={style.outfitColor}
                    stroke={style.accentColor}
                    strokeWidth="1.6"
                    strokeOpacity="0.82"
                  />
                  <ellipse cx={200 - 20 - bSize * 3} cy={201 + bustBounce} rx={9 + bSize * 3} ry={5 + bSize * 2} fill="#ffffff" opacity="0.18" />
                  <ellipse cx={200 + 16 + bSize * 3} cy={201 + bustBounce} rx={9 + bSize * 3} ry={5 + bSize * 2} fill="#ffffff" opacity="0.18" />
                </g>
              )}
              {/* Glute sculpted shading back */}
              {isBack && (
                <g className="cursor-pointer" onClick={() => triggerTap('glute')}>
                  <ellipse
                    cx={200 - 20 - gSize * 4}
                    cy={306 + gluteBounce}
                    rx={22 + gSize * 9}
                    ry={24 + gSize * 10}
                    fill={style.outfitColor}
                    stroke={style.accentColor}
                    strokeWidth="1.7"
                    strokeOpacity="0.85"
                  />
                  <ellipse
                    cx={200 + 20 + gSize * 4}
                    cy={306 + gluteBounce}
                    rx={22 + gSize * 9}
                    ry={24 + gSize * 10}
                    fill={style.outfitColor}
                    stroke={style.accentColor}
                    strokeWidth="1.7"
                    strokeOpacity="0.85"
                  />
                </g>
              )}
              {/* Waist belt */}
              <rect
                x={200 - waW - 2}
                y="249"
                width={waW * 2 + 4}
                height="8"
                rx="4"
                fill={style.accentColor}
                opacity="0.9"
              />
            </g>
          )}

          {/* Head */}
          <g transform={`translate(0, ${headBounce})`} className="cursor-pointer" onClick={() => triggerTap('head')}>
            <ellipse cx="200" cy="96" rx="33" ry="42" fill="url(#lite-skin)" />
            {/* Pointed ears */}
            {style.accessories.pointedEars && (
              <>
                <polygon points="168,94 146,84 168,104" fill={style.skinColor} />
                <polygon points="232,94 254,84 232,104" fill={style.skinColor} />
              </>
            )}
            {/* Horns */}
            {style.accessories.horns && (
              <>
                <path d="M 180 62 C 166 42, 152 30, 158 14 C 168 30, 178 44, 188 58 Z" fill="#1b1519" stroke={style.accentColor} strokeWidth="1" />
                <path d="M 220 62 C 234 42, 248 30, 242 14 C 232 30, 222 44, 212 58 Z" fill="#1b1519" stroke={style.accentColor} strokeWidth="1" />
              </>
            )}
            {/* Lush hair crown dome covering top skull */}
            <path
              d="M 164 102 C 158 58, 178 44, 200 44 C 222 44, 242 58, 236 102 C 232 82, 216 74, 200 74 C 184 74, 168 82, 164 102 Z"
              fill={style.hairColor}
            />
            {!isBack && (
              <>
                <ellipse cx="187" cy="96" rx="5.5" ry="4" fill="#f3f0ea" />
                <ellipse cx="213" cy="96" rx="5.5" ry="4" fill="#f3f0ea" />
                <circle cx="187" cy="96" r="3" fill={style.eyeColor} />
                <circle cx="213" cy="96" r="3" fill={style.eyeColor} />
                <path d="M 190 116 Q 200 121 210 116" stroke={style.lipColor} strokeWidth="3.5" strokeLinecap="round" fill="none" />
                {style.accessories.cyberVisor && (
                  <rect x="171" y="89" width="58" height="12" rx="6" fill={style.accentColor} opacity="0.62" />
                )}
              </>
            )}
          </g>
        </g>
      </svg>
    </div>
  );
}
