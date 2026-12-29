import * as THREE from 'three';
import type { OutfitStyleId, RaceId } from './types';

function hexToRgb(hex: string): [number, number, number] {
  const c = new THREE.Color(hex);
  return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)];
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Converts a scalar heightfield [0..1] into a crisp tileable tangent-space NormalMap.
 */
function heightToNormalTexture(
  height: Float32Array,
  size: number,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);
      const dx = (hL - hR) * strength;
      const dy = (hU - hD) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);
      const idx = (y * size + x) * 4;
      img.data[idx] = clampByte((dx * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 1] = clampByte((dy * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 2] = clampByte((dz * invLen * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export interface ProceduralPbrTextureSet {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  dispose: () => void;
}

export type ProceduralSkinTextures = ProceduralPbrTextureSet;

/**
 * Generates anatomical multi-map PBR skin textures (albedo, tangent-space micro-pore normal map,
 * and specular roughness map) tailored to each race and resolution tier.
 */
export function createSkinTextures(
  baseHex: string,
  race: RaceId,
  maxAnisotropy: number,
  texSize: 512 | 1024 = 512,
): ProceduralPbrTextureSet {
  const size = texSize;
  const scale = size / 512;
  const rand = seededRandom(race.charCodeAt(0) * 1337 + 42);
  const [r, g, b] = hexToRgb(baseHex);

  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const ctxA = cAlb.getContext('2d')!;
  ctxA.fillStyle = `rgb(${r},${g},${b})`;
  ctxA.fillRect(0, 0, size, size);

  // Subtle vertical anatomical warmth gradient (warmer flush across mid-chest & limbs, cooler shadows)
  const vGrad = ctxA.createLinearGradient(0, 0, 0, size);
  if (race === 'cyber') {
    vGrad.addColorStop(0, 'rgba(210, 232, 255, 0.06)');
    vGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.02)');
    vGrad.addColorStop(1, 'rgba(30, 50, 75, 0.09)');
  } else if (race === 'zombie') {
    vGrad.addColorStop(0, 'rgba(130, 145, 110, 0.08)');
    vGrad.addColorStop(1, 'rgba(42, 32, 36, 0.16)');
  } else {
    vGrad.addColorStop(0, 'rgba(255, 210, 194, 0.07)');
    vGrad.addColorStop(0.45, 'rgba(235, 152, 134, 0.06)');
    vGrad.addColorStop(1, 'rgba(145, 92, 84, 0.08)');
  }
  ctxA.fillStyle = vGrad;
  ctxA.fillRect(0, 0, size, size);

  // Multi-scale organic melanin/hemoglobin mottling (makes close-up skin look alive vs flat CG)
  const mottleCount = texSize === 1024 ? 950 : 420;
  for (let i = 0; i < mottleCount; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = (8 + rand() * 44) * scale;
    const warm = rand() > 0.48 ? 1 : -1;
    const alpha = 0.018 + rand() * 0.028;
    const grad = ctxA.createRadialGradient(x, y, 0, x, y, rad);
    if (race === 'zombie') {
      grad.addColorStop(0, warm > 0 ? `rgba(74, 52, 62, ${alpha * 2.2})` : `rgba(116, 138, 92, ${alpha * 1.8})`);
    } else if (race === 'demon') {
      grad.addColorStop(0, warm > 0 ? `rgba(42, 12, 14, ${alpha * 2.0})` : `rgba(214, 78, 38, ${alpha * 1.3})`);
    } else if (race === 'orc') {
      grad.addColorStop(0, warm > 0 ? `rgba(38, 56, 28, ${alpha * 1.8})` : `rgba(128, 154, 92, ${alpha * 1.4})`);
    } else if (race === 'cyber') {
      grad.addColorStop(0, warm > 0 ? `rgba(255, 255, 255, ${alpha})` : `rgba(110, 140, 175, ${alpha})`);
    } else {
      grad.addColorStop(0, warm > 0 ? `rgba(218, 114, 102, ${alpha})` : `rgba(250, 224, 206, ${alpha})`);
    }
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxA.fillStyle = grad;
    ctxA.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Delicate natural micro-freckles / skin pores for human & elf in high-res PC mode
  if ((race === 'human' || race === 'elf') && texSize === 1024) {
    for (let f = 0; f < 340; f++) {
      const fx = rand() * size;
      const fy = rand() * size;
      const fr = (0.7 + rand() * 1.3) * scale;
      ctxA.fillStyle = `rgba(154, 96, 74, ${0.05 + rand() * 0.08})`;
      ctxA.beginPath();
      ctxA.arc(fx, fy, fr, 0, Math.PI * 2);
      ctxA.fill();
    }
  }

  // Micro-pore heightfield (subtle dermal tension without orange-peel bumpiness)
  const mapRes = texSize === 1024 ? 512 : 256;
  const poreHeight = new Float32Array(mapRes * mapRes);
  for (let y = 0; y < mapRes; y++) {
    for (let x = 0; x < mapRes; x++) {
      const wave =
        Math.sin(x * 0.25 + y * 0.15) * 0.05 +
        Math.cos(x * 0.42 - y * 0.31) * 0.04;
      const fine = (rand() - 0.5) * 0.16;
      poreHeight[y * mapRes + x] = 0.5 + wave + fine;
    }
  }

  // Race-specific markings & normal sculpting
  if (race === 'zombie') {
    ctxA.strokeStyle = 'rgba(54, 28, 32, 0.58)';
    ctxA.lineWidth = 2.2 * scale;
    for (let s = 0; s < 14; s++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const len = (35 + rand() * 75) * scale;
      const ang = (rand() - 0.5) * Math.PI;
      ctxA.beginPath();
      ctxA.moveTo(sx, sy);
      ctxA.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
      ctxA.stroke();
      ctxA.strokeStyle = 'rgba(20, 18, 16, 0.72)';
      ctxA.lineWidth = 1.4 * scale;
      for (let t = 0.2; t < 0.85; t += 0.2) {
        const px = sx + Math.cos(ang) * len * t;
        const py = sy + Math.sin(ang) * len * t;
        ctxA.beginPath();
        ctxA.moveTo(px - Math.sin(ang) * 5 * scale, py + Math.cos(ang) * 5 * scale);
        ctxA.lineTo(px + Math.sin(ang) * 5 * scale, py - Math.cos(ang) * 5 * scale);
        ctxA.stroke();
      }
      ctxA.strokeStyle = 'rgba(54, 28, 32, 0.58)';
      ctxA.lineWidth = 2.2 * scale;
    }
  } else if (race === 'orc') {
    for (let k = 0; k < 48; k++) {
      const px = rand() * size;
      const py = rand() * size;
      const pr = (18 + rand() * 38) * scale;
      const gr = ctxA.createRadialGradient(px, py, 0, px, py, pr);
      gr.addColorStop(0, k % 3 === 0 ? 'rgba(205, 194, 168, 0.08)' : 'rgba(34, 48, 24, 0.14)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctxA.fillStyle = gr;
      ctxA.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    }
  } else if (race === 'demon') {
    ctxA.strokeStyle = 'rgba(255, 112, 34, 0.48)';
    ctxA.lineWidth = 1.9 * scale;
    for (let c = 0; c < 20; c++) {
      let cx = rand() * size;
      let cy = rand() * size;
      ctxA.beginPath();
      ctxA.moveTo(cx, cy);
      for (let seg = 0; seg < 5; seg++) {
        cx += (rand() - 0.5) * 48 * scale;
        cy += (rand() - 0.5) * 48 * scale;
        ctxA.lineTo(cx, cy);
      }
      ctxA.stroke();
    }
  } else if (race === 'cyber') {
    const step = 128 * scale;
    ctxA.strokeStyle = 'rgba(26, 52, 74, 0.55)';
    ctxA.lineWidth = 1.8 * scale;
    for (let p = 64 * scale; p < size; p += step) {
      ctxA.beginPath();
      ctxA.moveTo(p, 0);
      ctxA.lineTo(p, size);
      ctxA.stroke();
      ctxA.beginPath();
      ctxA.moveTo(0, p);
      ctxA.lineTo(size, p);
      ctxA.stroke();
    }
    // Etch panel seams cleanly into the normal heightfield too!
    const hStep = Math.round(mapRes / 4);
    for (let i = 0; i < mapRes; i++) {
      for (let p = Math.round(hStep / 2); p < mapRes; p += hStep) {
        poreHeight[i * mapRes + p] -= 0.45;
        poreHeight[p * mapRes + i] -= 0.45;
      }
    }
    ctxA.fillStyle = 'rgba(56, 189, 248, 0.62)';
    for (let x = 64 * scale; x < size; x += step) {
      for (let y = 64 * scale; y < size; y += step) {
        ctxA.beginPath();
        ctxA.arc(x, y, 2.3 * scale, 0, Math.PI * 2);
        ctxA.fill();
      }
    }
  } else if (race === 'vampire') {
    ctxA.strokeStyle = 'rgba(116, 112, 152, 0.14)';
    ctxA.lineWidth = 1.4 * scale;
    for (let v = 0; v < 16; v++) {
      let vx = rand() * size;
      let vy = rand() * size;
      ctxA.beginPath();
      ctxA.moveTo(vx, vy);
      for (let s = 0; s < 4; s++) {
        vx += (rand() - 0.5) * 44 * scale;
        vy += (18 + rand() * 28) * scale;
        ctxA.lineTo(vx, vy);
      }
      ctxA.stroke();
    }
  }

  // Specular roughness map (realistic micro-sheen variation across pores)
  const cRough = document.createElement('canvas');
  cRough.width = mapRes;
  cRough.height = mapRes;
  const ctxR = cRough.getContext('2d')!;
  const baseR = race === 'cyber' ? 105 : race === 'zombie' ? 190 : 144;
  ctxR.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
  ctxR.fillRect(0, 0, mapRes, mapRes);
  const roughBlobs = texSize === 1024 ? 360 : 160;
  const rScale = mapRes / 256;
  for (let i = 0; i < roughBlobs; i++) {
    const x = rand() * mapRes;
    const y = rand() * mapRes;
    const rad = (10 + rand() * 26) * rScale;
    const delta = Math.floor((rand() - 0.5) * 56);
    const rv = clampByte(Math.max(40, Math.min(245, baseR + delta)));
    const grad = ctxR.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(${rv},${rv},${rv},0.38)`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxR.fillStyle = grad;
    ctxR.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  const albedo = new THREE.CanvasTexture(cAlb);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  const normal = heightToNormalTexture(
    poreHeight,
    mapRes,
    race === 'cyber' ? 2.1 : 0.72,
    maxAnisotropy,
    race === 'cyber' ? 1 : 3,
    race === 'cyber' ? 1 : 3,
  );

  const roughness = new THREE.CanvasTexture(cRough);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  roughness.anisotropy = maxAnisotropy;

  return {
    albedo,
    normal,
    roughness,
    dispose: () => {
      albedo.dispose();
      normal.dispose();
      roughness.dispose();
    },
  };
}

/**
 * Generates a dedicated UV-mapped Portrait Face Albedo + Roughness + Normal set
 * aligned so front center (+Z) sits squarely at UV (0.5, 0.5) after head geometry rotateY(-PI/2).
 */
export function createFaceTextures(
  baseHex: string,
  lipHex: string,
  race: RaceId,
  maxAnisotropy: number,
  texSize: 512 | 1024 = 512,
): ProceduralPbrTextureSet {
  const size = texSize;
  const s = size / 512;
  const rand = seededRandom(race.charCodeAt(0) * 911 + 17);
  const [r, g, b] = hexToRgb(baseHex);

  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const ctx = cAlb.getContext('2d')!;
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, size, size);

  // Subtle facial skin mottling
  for (let i = 0; i < (texSize === 1024 ? 320 : 160); i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = (10 + rand() * 26) * s;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(224,132,118,0.025)' : 'rgba(255,234,218,0.025)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }

  // Face center on UV sphere rotated by -PI/2 is at (0.5 * size, 0.5 * size)
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Soft warm cheekbone blush (natural rosy warmth across cheekbones)
  const blushTint =
    race === 'zombie'
      ? 'rgba(104, 118, 90, 0.20)'
      : race === 'orc'
        ? 'rgba(84, 108, 62, 0.22)'
        : race === 'cyber'
          ? 'rgba(130, 178, 224, 0.14)'
          : 'rgba(218, 98, 98, 0.18)';
  for (const side of [-1, 1]) {
    const bx = cx + side * 42 * s;
    const by = cy + 16 * s;
    const bGrad = ctx.createRadialGradient(bx, by, 2 * s, bx, by, 34 * s);
    bGrad.addColorStop(0, blushTint);
    bGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bGrad;
    ctx.fillRect(bx - 36 * s, by - 36 * s, 72 * s, 72 * s);
  }

  // Subtle bridge of nose & forehead warm subsurface flush + delicate freckles
  const noseGrad = ctx.createRadialGradient(cx, cy + 4 * s, 2 * s, cx, cy + 4 * s, 22 * s);
  noseGrad.addColorStop(0, race === 'cyber' ? 'rgba(220,240,255,0.09)' : 'rgba(232,126,112,0.12)');
  noseGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = noseGrad;
  ctx.fillRect(cx - 24 * s, cy - 20 * s, 48 * s, 48 * s);

  if ((race === 'human' || race === 'elf') && texSize === 1024) {
    for (let f = 0; f < 55; f++) {
      const fx = cx + (rand() - 0.5) * 95 * s;
      const fy = cy + (rand() - 0.35) * 32 * s;
      ctx.fillStyle = `rgba(148, 88, 66, ${0.09 + rand() * 0.10})`;
      ctx.beginPath();
      ctx.arc(fx, fy, (0.8 + rand() * 1.1) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft natural upper-eyelid shading, lash shadow & eye socket depth
  for (const side of [-1, 1]) {
    const ex = cx + side * 26 * s;
    const ey = cy - 4 * s;
    const eGrad = ctx.createRadialGradient(ex, ey, 3 * s, ex, ey, 20 * s);
    eGrad.addColorStop(0, race === 'vampire' ? 'rgba(72, 24, 38, 0.28)' : 'rgba(78, 46, 40, 0.22)');
    eGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = eGrad;
    ctx.fillRect(ex - 22 * s, ey - 22 * s, 44 * s, 44 * s);
  }

  // Soft sculpted under-nose shadow & delicate nostril shading so nose reads 3D in front lighting
  const underNose = ctx.createRadialGradient(cx, cy + 20 * s, 1 * s, cx, cy + 20 * s, 11 * s);
  underNose.addColorStop(0, 'rgba(110, 58, 48, 0.24)');
  underNose.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = underNose;
  ctx.fillRect(cx - 12 * s, cy + 8 * s, 24 * s, 24 * s);

  for (const side of [-1, 1]) {
    ctx.fillStyle = 'rgba(84, 42, 36, 0.34)';
    ctx.beginPath();
    ctx.ellipse(cx + side * 5.2 * s, cy + 20 * s, 2.6 * s, 1.5 * s, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle lip-perimeter contour & soft chin shadow around mouth area
  const [lr, lg, lb] = hexToRgb(lipHex);
  const mouthGrad = ctx.createRadialGradient(cx, cy + 36 * s, 2 * s, cx, cy + 36 * s, 16 * s);
  mouthGrad.addColorStop(0, `rgba(${lr},${lg},${lb},0.22)`);
  mouthGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mouthGrad;
  ctx.fillRect(cx - 18 * s, cy + 18 * s, 36 * s, 36 * s);

  // Subtle cyber facial seam lines if cybernetic race
  if (race === 'cyber') {
    ctx.strokeStyle = 'rgba(40, 82, 118, 0.45)';
    ctx.lineWidth = 1.4 * s;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * 32 * s, cy + 16 * s);
      ctx.lineTo(cx + side * 46 * s, cy + 44 * s);
      ctx.lineTo(cx + side * 24 * s, cy + 78 * s);
      ctx.stroke();
    }
  }

  // Smooth velvety face micro-pore normal & balanced T-zone roughness
  const mapRes = texSize === 1024 ? 512 : 256;
  const fHeight = new Float32Array(mapRes * mapRes);
  for (let i = 0; i < fHeight.length; i++) {
    fHeight[i] = 0.5 + (rand() - 0.5) * 0.12;
  }

  const cRough = document.createElement('canvas');
  cRough.width = mapRes;
  cRough.height = mapRes;
  const ctxR = cRough.getContext('2d')!;
  const baseR = race === 'cyber' ? 115 : 172;
  ctxR.fillStyle = `rgb(${baseR},${baseR},${baseR})`;
  ctxR.fillRect(0, 0, mapRes, mapRes);
  // Subtle healthy sheen on cheekbones & nose bridge (not oily)
  const mr = mapRes / 512;
  for (const [tx, ty, rad, val] of [
    [256, 268, 22, 140],
    [214, 268, 30, 138],
    [298, 268, 30, 138],
  ]) {
    const tGrad = ctxR.createRadialGradient(tx * mr, ty * mr, 2, tx * mr, ty * mr, rad * mr);
    tGrad.addColorStop(0, `rgba(${val},${val},${val},0.35)`);
    tGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctxR.fillStyle = tGrad;
    ctxR.fillRect((tx - rad) * mr, (ty - rad) * mr, rad * 2 * mr, rad * 2 * mr);
  }

  const albedo = new THREE.CanvasTexture(cAlb);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = maxAnisotropy;

  const normal = heightToNormalTexture(fHeight, mapRes, 0.55, maxAnisotropy);

  const roughness = new THREE.CanvasTexture(cRough);
  roughness.anisotropy = maxAnisotropy;

  return {
    albedo,
    normal,
    roughness,
    dispose: () => {
      albedo.dispose();
      normal.dispose();
      roughness.dispose();
    },
  };
}

/**
 * Generates an ultra-detailed photorealistic eyeball texture (sclera vasculature,
 * dark limbal ring, multi-layered radial iris fibers, collarette, and crisp pupil)
 * aligned so front iris sits squarely at UV (0.5, 0.5).
 */
export function createEyeTexture(irisHex: string, race: RaceId): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Natural clean sclera (bright porcelain white so iris stands out sharply)
  ctx.fillStyle =
    race === 'zombie' ? '#c5bfab' : race === 'demon' ? '#190e10' : '#f8f6f3';
  ctx.fillRect(0, 0, size, size);

  // Realistic outer sclera curvature shadow far outside front aperture
  const sGrad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.48);
  sGrad.addColorStop(0, 'rgba(0,0,0,0)');
  sGrad.addColorStop(0.76, race === 'vampire' ? 'rgba(98, 22, 30, 0.20)' : 'rgba(130, 94, 92, 0.12)');
  sGrad.addColorStop(1, race === 'vampire' ? 'rgba(72, 14, 20, 0.50)' : 'rgba(84, 62, 60, 0.30)');
  ctx.fillStyle = sGrad;
  ctx.fillRect(0, 0, size, size);

  // Iris occupies tight central forward region (~13.5% radius) so crisp white sclera frames both sides
  const irisR = size * 0.135;

  // Deep limbal ring
  const limbGrad = ctx.createRadialGradient(cx, cy, irisR * 0.78, cx, cy, irisR * 1.10);
  limbGrad.addColorStop(0, 'rgba(10,12,18,0)');
  limbGrad.addColorStop(0.75, 'rgba(10,12,18,0.88)');
  limbGrad.addColorStop(1, 'rgba(10,12,18,0)');
  ctx.fillStyle = limbGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 1.10, 0, Math.PI * 2);
  ctx.fill();

  // Rich iris gradient with brighter inner collarette ring
  const irisCol = new THREE.Color(irisHex);
  const inner = irisCol.clone().offsetHSL(0.03, 0.14, 0.24).getStyle();
  const outer = irisCol.clone().offsetHSL(-0.02, 0.08, -0.22).getStyle();
  const iGrad = ctx.createRadialGradient(cx, cy, irisR * 0.22, cx, cy, irisR);
  iGrad.addColorStop(0, inner);
  iGrad.addColorStop(0.32, irisCol.clone().offsetHSL(0.05, 0.12, 0.10).getStyle());
  iGrad.addColorStop(0.72, irisHex);
  iGrad.addColorStop(1, outer);
  ctx.fillStyle = iGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR, 0, Math.PI * 2);
  ctx.fill();

  // Radial organic iris crypts & fibrous striations
  ctx.save();
  ctx.translate(cx, cy);
  const rand = seededRandom(77);
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2 + (rand() - 0.5) * 0.03;
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(255,255,255,0.24)' : i % 2 === 0 ? 'rgba(0,0,0,0.26)' : 'rgba(255,228,175,0.16)';
    ctx.lineWidth = 0.8 + rand() * 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * irisR * 0.26, Math.sin(a) * irisR * 0.26);
    ctx.lineTo(Math.cos(a) * irisR * 0.94, Math.sin(a) * irisR * 0.94);
    ctx.stroke();
  }
  ctx.restore();

  // Subtle upper-eyelid ambient occlusion across very top of iris
  const lidAo = ctx.createLinearGradient(0, cy - irisR * 1.05, 0, cy - irisR * 0.15);
  lidAo.addColorStop(0, 'rgba(8, 8, 12, 0.36)');
  lidAo.addColorStop(1, 'rgba(8, 8, 12, 0)');
  ctx.fillStyle = lidAo;
  ctx.beginPath();
  ctx.arc(cx, cy, irisR * 1.02, 0, Math.PI * 2);
  ctx.fill();

  // Crisp deep pupil (vertical slit for demon, round otherwise)
  ctx.fillStyle = '#030305';
  ctx.beginPath();
  if (race === 'demon') {
    ctx.ellipse(cx, cy, irisR * 0.14, irisR * 0.64, 0, 0, Math.PI * 2);
  } else {
    ctx.arc(cx, cy, irisR * 0.40, 0, Math.PI * 2);
  }
  ctx.fill();

  // Crisp studio softbox catchlight highlight on cornea/iris
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.beginPath();
  ctx.arc(cx - irisR * 0.32, cy - irisR * 0.34, irisR * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.52)';
  ctx.beginPath();
  ctx.arc(cx + irisR * 0.26, cy + irisR * 0.28, irisR * 0.06, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates tailored PBR clothing texture sets (albedo weave/seams, tangent-space normal map,
 * and roughness variation) distinct to each outfit material class!
 */
export function createOutfitTextures(
  outfitStyle: OutfitStyleId,
  outfitHex: string,
  accentHex: string,
  maxAnisotropy: number,
  texSize: 512 | 1024 = 512,
): ProceduralPbrTextureSet {
  const size = texSize;
  const s = size / 512;
  const rand = seededRandom(outfitStyle.charCodeAt(0) * 733 + 99);
  const [r, g, b] = hexToRgb(outfitHex);
  const [ar, ag, ab] = hexToRgb(accentHex);

  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const ctxA = cAlb.getContext('2d')!;
  ctxA.fillStyle = `rgb(${r},${g},${b})`;
  ctxA.fillRect(0, 0, size, size);

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const ctxR = cRough.getContext('2d')!;
  const baseRough =
    outfitStyle === 'catsuit' ? 54 :
    outfitStyle === 'secondskin' ? 76 :
    outfitStyle === 'cyber' ? 88 :
    outfitStyle === 'corset' || outfitStyle === 'demon' ? 102 :
    outfitStyle === 'tshirt' ? 215 :
    outfitStyle === 'sporttop' || outfitStyle === 'croptop' ? 168 : 126;
  ctxR.fillStyle = `rgb(${baseRough},${baseRough},${baseRough})`;
  ctxR.fillRect(0, 0, size, size);

  const height = new Float32Array(size * size);
  height.fill(0.5);

  if (outfitStyle === 'corset' || outfitStyle === 'demon') {
    // Sculpted vertical structural boning ribs + fine pebble leather / brocade grain
    const panels = 12;
    const panelW = size / panels;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const local = ((x % panelW) / panelW) * Math.PI;
        const rib = Math.sin(local) * 0.22;
        const grain = (Math.sin(x * 0.72) * Math.cos(y * 0.68)) * 0.08 + (rand() - 0.5) * 0.09;
        height[y * size + x] = 0.5 + rib + grain;
      }
    }
    for (let p = 0; p < panels; p++) {
      const px = p * panelW;
      ctxA.fillStyle = 'rgba(0,0,0,0.22)';
      ctxA.fillRect(px - 1.5 * s, 0, 3 * s, size);
      ctxA.strokeStyle = `rgba(${ar},${ag},${ab},0.28)`;
      ctxA.lineWidth = 1.1 * s;
      ctxA.setLineDash([4 * s, 4 * s]);
      ctxA.beginPath();
      ctxA.moveTo(px + 3 * s, 0);
      ctxA.lineTo(px + 3 * s, size);
      ctxA.stroke();
      ctxA.setLineDash([]);
      // Glossy metallic/satin seam variation in roughness map
      ctxR.fillStyle = 'rgba(190,190,190,0.35)';
      ctxR.fillRect(px - 2 * s, 0, 4 * s, size);
    }
  } else if (outfitStyle === 'cyber' || outfitStyle === 'armor') {
    // Brushed metallic + hexagonal tactical micro-mesh + crisp armor panel seams
    const hexS = 14 * s;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const gx = Math.sin((x / hexS) * Math.PI * 2);
        const gy = Math.sin((y / hexS) * Math.PI * 2 + (Math.floor(x / hexS) % 2) * Math.PI * 0.5);
        height[y * size + x] = 0.5 + gx * gy * 0.14 + (rand() - 0.5) * 0.04;
      }
    }
    ctxA.strokeStyle = 'rgba(0,0,0,0.36)';
    ctxA.lineWidth = 2.4 * s;
    const step = size / 4;
    for (let k = step; k < size; k += step) {
      ctxA.beginPath();
      ctxA.moveTo(k, 0);
      ctxA.lineTo(k, size);
      ctxA.stroke();
      ctxA.beginPath();
      ctxA.moveTo(0, k);
      ctxA.lineTo(size, k);
      ctxA.stroke();
    }
    // Luminous micro-piping accent lines on cyber
    if (outfitStyle === 'cyber') {
      ctxA.strokeStyle = `rgba(${ar},${ag},${ab},0.55)`;
      ctxA.lineWidth = 1.4 * s;
      ctxA.strokeRect(step * 0.5, step * 0.4, step * 3, step * 3.2);
    }
  } else if (outfitStyle === 'tshirt' || outfitStyle === 'sporttop' || outfitStyle === 'croptop') {
    // Authentic fine knitted cotton-jersey V-weave + heather thread variation
    const freq = outfitStyle === 'tshirt' ? 0.55 : 0.78;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const knit = Math.sin(x * freq + (y % 4) * 0.6) * Math.cos(y * freq * 1.4);
        height[y * size + x] = 0.5 + knit * 0.18 + (rand() - 0.5) * 0.06;
      }
    }
    // Subtle heathered thread mottling
    for (let i = 0; i < 650; i++) {
      const hx = rand() * size;
      const hy = rand() * size;
      ctxA.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      ctxA.fillRect(hx, hy, (6 + rand() * 14) * s, 1.4 * s);
    }
    // Athletic/contour side seams
    ctxA.strokeStyle = 'rgba(0,0,0,0.18)';
    ctxA.lineWidth = 2 * s;
    for (const sx of [size * 0.25, size * 0.75]) {
      ctxA.beginPath();
      ctxA.moveTo(sx, 0);
      ctxA.lineTo(sx, size);
      ctxA.stroke();
    }
  } else if (outfitStyle === 'catsuit' || outfitStyle === 'secondskin' || outfitStyle === 'bodysuit') {
    // Ultra-fine luxury satin/neoprene microfiber + tailored princess contour seams (no coarse grid)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fineGrain = Math.sin(x * 2.1 + y * 0.65) * 0.014 + (rand() - 0.5) * 0.024;
        height[y * size + x] = 0.5 + fineGrain;
      }
    }
    for (const sx of [size * 0.19, size * 0.5, size * 0.81]) {
      ctxA.strokeStyle = 'rgba(0,0,0,0.24)';
      ctxA.lineWidth = 1.8 * s;
      ctxA.beginPath();
      ctxA.moveTo(sx, 0);
      ctxA.lineTo(sx, size);
      ctxA.stroke();
      ctxA.strokeStyle = 'rgba(255,255,255,0.06)';
      ctxA.lineWidth = 1.0 * s;
      ctxA.beginPath();
      ctxA.moveTo(sx + 1.8 * s, 0);
      ctxA.lineTo(sx + 1.8 * s, size);
      ctxA.stroke();
    }
  } else {
    // Woven velvet / linen drape (dress, tunic, survivor)
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const linen = (Math.sin(x * 0.65) + Math.sin(y * 0.65)) * 0.10;
        height[y * size + x] = 0.5 + linen + (rand() - 0.5) * 0.08;
      }
    }
  }

  const albedo = new THREE.CanvasTexture(cAlb);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(2, 2);
  albedo.anisotropy = maxAnisotropy;

  const normal = heightToNormalTexture(
    height,
    size,
    outfitStyle === 'catsuit' || outfitStyle === 'secondskin' || outfitStyle === 'bodysuit'
      ? 0.55
      : 2.15,
    maxAnisotropy,
    2,
    2,
  );

  const roughness = new THREE.CanvasTexture(cRough);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  roughness.repeat.set(2, 2);
  roughness.anisotropy = maxAnisotropy;

  return {
    albedo,
    normal,
    roughness,
    dispose: () => {
      albedo.dispose();
      normal.dispose();
      roughness.dispose();
    },
  };
}

/**
 * Generates combed anisotropic longitudinal hair-strand albedo + normal + roughness textures
 * so hair locks read as fine silky hair strands rather than smooth plastic tubes.
 */
export function createHairTextures(
  hairHex: string,
  maxAnisotropy: number,
  texSize: 512 | 1024 = 512,
): ProceduralPbrTextureSet {
  const size = texSize === 1024 ? 512 : 256;
  const rand = seededRandom(Math.round(new THREE.Color(hairHex).getHex()) + 303);
  const [r, g, b] = hexToRgb(hairHex);

  const cAlb = document.createElement('canvas');
  cAlb.width = size;
  cAlb.height = size;
  const ctxA = cAlb.getContext('2d')!;
  ctxA.fillStyle = `rgb(${r},${g},${b})`;
  ctxA.fillRect(0, 0, size, size);

  const cRough = document.createElement('canvas');
  cRough.width = size;
  cRough.height = size;
  const ctxR = cRough.getContext('2d')!;
  ctxR.fillStyle = 'rgb(118,118,118)';
  ctxR.fillRect(0, 0, size, size);

  const height = new Float32Array(size * size);
  const strandCount = size * 2;
  const colBias = new Float32Array(size);
  for (let x = 0; x < size; x++) {
    colBias[x] = (rand() - 0.5) * 0.45 + Math.sin(x * 0.52) * 0.35;
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const sheenBand = Math.exp(-Math.pow((v - 0.42) / 0.22, 2));
    for (let x = 0; x < size; x++) {
      height[y * size + x] = 0.5 + colBias[x] * 0.45 + Math.sin(x * 1.4 + v * 3.0) * 0.05;
    }
    if (sheenBand > 0.05) {
      ctxR.fillStyle = `rgba(74,74,74,${sheenBand * 0.38})`;
      ctxR.fillRect(0, y, size, 1);
    }
  }

  for (let i = 0; i < strandCount; i++) {
    const x = rand() * size;
    const bright = rand() > 0.45;
    ctxA.strokeStyle = bright
      ? `rgba(255, 245, 232, ${0.05 + rand() * 0.09})`
      : `rgba(12, 8, 6, ${0.06 + rand() * 0.11})`;
    ctxA.lineWidth = 0.7 + rand() * 1.0;
    ctxA.beginPath();
    ctxA.moveTo(x, 0);
    ctxA.bezierCurveTo(x + (rand() - 0.5) * 6, size * 0.33, x + (rand() - 0.5) * 6, size * 0.66, x, size);
    ctxA.stroke();
  }

  const albedo = new THREE.CanvasTexture(cAlb);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.anisotropy = maxAnisotropy;

  const normal = heightToNormalTexture(height, size, 0.95, maxAnisotropy, 1, 1);

  const roughness = new THREE.CanvasTexture(cRough);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;
  roughness.anisotropy = maxAnisotropy;

  return {
    albedo,
    normal,
    roughness,
    dispose: () => {
      albedo.dispose();
      normal.dispose();
      roughness.dispose();
    },
  };
}

/**
 * Generates fine fabric micro-weave bump map fallback.
 */
export function createFabricBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#707070';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const alt = ((x + y) / 4) % 2 === 0;
      ctx.fillStyle = alt ? '#9e9e9e' : '#4a4a4a';
      ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = alt ? '#5a5a5a' : '#8c8c8c';
      ctx.fillRect(x + 2, y + 2, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 10);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates brushed radial basalt studio floor texture + soft radial contact shadow.
 */
export function createStudioFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.5);
  grad.addColorStop(0, '#2a2d36');
  grad.addColorStop(0.55, '#171920');
  grad.addColorStop(1, '#0d0e13');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1.2;
  for (const frac of [0.18, 0.34, 0.44]) {
    ctx.beginPath();
    ctx.arc(cx, cy, size * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  const rand = seededRandom(909);
  for (let i = 0; i < 900; i++) {
    const a = rand() * Math.PI * 2;
    const rad = rand() * size * 0.48;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, size * 0.04, c, c, size * 0.48);
  grad.addColorStop(0, 'rgba(0,0,0,0.78)');
  grad.addColorStop(0.45, 'rgba(0,0,0,0.4)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, 0, c, c, c);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createVolumetricBeamTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const v = y / (h - 1);
    const vFade = Math.sin(Math.min(1, v / 0.14) * Math.PI * 0.5) * Math.pow(1 - v, 1.35);
    const halfWidth = 0.14 + v * 0.36;
    for (let x = 0; x < w; x++) {
      const u = (x / (w - 1) - 0.5) / halfWidth;
      const hFade = Math.exp(-u * u * 2.6) * Math.max(0, 1 - Math.pow(Math.abs(x / (w - 1) - 0.5) * 2, 3));
      const a = Math.max(0, Math.min(255, Math.round(vFade * hFade * 255)));
      const idx = (y * w + x) * 4;
      img.data[idx] = 255;
      img.data[idx + 1] = 255;
      img.data[idx + 2] = 255;
      img.data[idx + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFloorHaloTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;
  const grad = ctx.createRadialGradient(c, c, size * 0.24, c, c, size * 0.5);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
