import * as THREE from 'three';
import {
  buildHandGroup,
  buildNeckGeometry,
  buildSculptedEarMesh,
  buildSculptedHeadGeometry,
  buildSculptedLipsGroup,
  buildWingMesh,
  populateHairGroup,
  smoothstep,
} from './geometryParts';
import type { SoftBodyState } from './physics';
import type {
  BodyMorphs,
  OutfitStyleId,
  PoseId,
  RaceId,
  StyleConfig,
} from './types';

export { populateHairGroup };

/** Piecewise smooth cubic interpolation through profile control points. */
function sampleProfile(y: number, pts: [number, number][]): number {
  if (y <= pts[0][0]) return pts[0][1];
  if (y >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [y0, v0] = pts[i];
    const [y1, v1] = pts[i + 1];
    if (y >= y0 && y <= y1) {
      const t = (y - y0) / (y1 - y0);
      const s = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * s;
    }
  }
  return pts[0][1];
}

export interface DeformableMeshData {
  mesh: THREE.Mesh;
  basePos: Float32Array;
  bustLWeight: Float32Array;
  bustRWeight: Float32Array;
  gluteLWeight: Float32Array;
  gluteRWeight: Float32Array;
}

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  torsoDeformable: DeformableMeshData;
  outfitDeformable: DeformableMeshData;
  trimGroup: THREE.Group;
  headGroup: THREE.Group;
  headMesh: THREE.Mesh;
  neckMesh: THREE.Mesh;
  hairGroup: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  leftForearmPivot: THREE.Group;
  rightForearmPivot: THREE.Group;
  leftHandWrap: THREE.Group;
  rightHandWrap: THREE.Group;
  leftCuff: THREE.Mesh;
  rightCuff: THREE.Mesh;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  leftKneePivot: THREE.Group;
  rightKneePivot: THREE.Group;
  wingsGroup: THREE.Group;
  leftWingPivot: THREE.Group;
  rightWingPivot: THREE.Group;
  hornsGroup: THREE.Group;
  fangsGroup: THREE.Group;
  tusksGroup: THREE.Group;
  leftEar: THREE.Mesh;
  rightEar: THREE.Mesh;
  visorGroup: THREE.Group;
  skinMaterial: THREE.MeshPhysicalMaterial;
  faceSkinMaterial: THREE.MeshPhysicalMaterial;
  torsoSkinMaterial: THREE.MeshPhysicalMaterial;
  outfitMaterial: THREE.MeshPhysicalMaterial;
  outfitTorsoMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshPhysicalMaterial;
  hairMaterial: THREE.MeshPhysicalMaterial;
  hairStrandMaterial: THREE.MeshPhysicalMaterial;
  lipMaterial: THREE.MeshPhysicalMaterial;
  nailMaterial: THREE.MeshPhysicalMaterial;
  eyeMaterial: THREE.MeshPhysicalMaterial;
  eyeMeshL: THREE.Mesh;
  eyeMeshR: THREE.Mesh;
  leftSleeve: THREE.Mesh;
  rightSleeve: THREE.Mesh;
  leftLegCover: THREE.Mesh;
  rightLegCover: THREE.Mesh;
  bootTrims: THREE.Mesh[];
  hitProxies: THREE.Object3D[];
  lastDetailTier: MeshDetailLevel;
  dispose: () => void;
}

interface TorsoSampleResult {
  x: number;
  y: number;
  z: number;
  wBustL: number;
  wBustR: number;
  wGluteL: number;
  wGluteR: number;
}

/**
 * Evaluates a point on the seamless anatomical female torso + pelvis + bust + glute surface.
 * Includes clavicle contours, sternum hollow, navel indentation, lumbar arch & Venus dimples.
 */
export function evaluateTorsoPoint(
  y: number,
  theta: number,
  morphs: BodyMorphs,
  radialOffset = 0,
): TorsoSampleResult {
  const sh = morphs.shoulders;
  const wa = morphs.waist;
  const hi = morphs.hips;
  const mu = morphs.muscle;
  const bSize = morphs.bustSize;
  const bLift = morphs.bustLift;
  const gSize = morphs.gluteSize;
  const gLift = morphs.gluteLift;

  const baseRx = sampleProfile(y, [
    [0.74, 0.128 * hi],
    [0.79, 0.156 * hi],
    [0.86, 0.168 * hi],
    [0.94, 0.158 * hi],
    [1.02, 0.128 * (wa * 0.65 + hi * 0.35)],
    [1.11, 0.100 * wa],
    [1.20, 0.120 * (wa * 0.35 + sh * 0.65)],
    [1.29, 0.136 * sh],
    [1.37, 0.164 * sh + 0.012 * mu],
    [1.42, 0.118 * sh + 0.008 * mu],
    [1.46, 0.056 + 0.007 * mu],
    [1.52, 0.044 + 0.004 * mu],
  ]);

  const baseRz = sampleProfile(y, [
    [0.74, 0.088 * hi],
    [0.79, 0.104 * hi],
    [0.86, 0.108 * hi],
    [0.94, 0.100 * hi],
    [1.02, 0.088 * (wa * 0.65 + 0.35)],
    [1.11, 0.078 * wa],
    [1.20, 0.080],
    [1.29, 0.084],
    [1.37, 0.076 + 0.008 * mu],
    [1.42, 0.060],
    [1.46, 0.049],
    [1.52, 0.043],
  ]);

  const spineZ = sampleProfile(y, [
    [0.74, -0.016],
    [0.88, -0.018],
    [0.98, -0.004],
    [1.09, 0.012],
    [1.22, -0.002],
    [1.35, -0.012],
    [1.46, -0.002],
    [1.52, 0.007],
  ]);

  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);

  let x = sinT * (baseRx + radialOffset);
  let z = cosT * (baseRz + radialOffset) + spineZ;

  // Sculpted upper belly, linea alba, and subtle navel depression (skin only when radialOffset == 0)
  const bellyBand = Math.exp(-Math.pow((y - 1.005) / 0.065, 2));
  if (cosT > 0) {
    z += bellyBand * Math.pow(cosT, 2.2) * 0.011;
    if (radialOffset === 0) {
      const navel =
        Math.exp(-Math.pow((y - 1.012) / 0.012, 2)) *
        Math.exp(-Math.pow(sinT / 0.08, 2)) *
        smoothstep(0.75, 0.96, cosT);
      z -= navel * 0.0045;

      // Subtle clavicle ridges & suprasternal notch
      const clavLine = 1.394 - 0.014 * Math.exp(-Math.pow(sinT / 0.25, 2));
      const clavicle =
        Math.exp(-Math.pow((y - clavLine) / 0.011, 2)) *
        smoothstep(0.14, 0.42, Math.abs(sinT)) *
        (1 - smoothstep(0.68, 0.88, Math.abs(sinT))) *
        smoothstep(0.3, 0.75, cosT);
      z += clavicle * 0.0042;
    }
  }

  // Lower-back lumbar furrow & subtle dimples of Venus
  const backGrooveBand = smoothstep(0.95, 1.08, y) * (1 - smoothstep(1.24, 1.38, y));
  if (cosT < 0) {
    const centerBack = Math.exp(-Math.pow(sinT / 0.22, 2));
    z += backGrooveBand * centerBack * 0.011;
    if (radialOffset === 0) {
      const venusDimples =
        Math.exp(-Math.pow((y - 0.945) / 0.015, 2)) *
        Math.exp(-Math.pow((Math.abs(sinT) - 0.26) / 0.08, 2)) *
        smoothstep(-0.6, -0.92, cosT);
      z += venusDimples * 0.0038;
    }
  }

  // --- Sculpted Full True-Round Breast Hemispheres (L = +X, R = -X) on front (+Z) ---
  let wBustL = 0;
  let wBustR = 0;
  if (cosT > 0.02) {
    const bCenterY = 1.230 + bLift * 0.028 - (bSize - 1) * 0.012 * (1 - bLift);
    const bCenterX = 0.068 + 0.015 * Math.min(bSize, 2.0);
    const rxB = 0.072 + 0.024 * bSize;
    const ryUp = 0.074 + 0.022 * bSize;
    const ryDown = 0.068 + 0.024 * bSize;
    const proj = 0.032 + 0.042 * bSize;
    const dy = y - bCenterY;
    const ry = dy >= 0 ? ryUp : ryDown;
    const frontMask = smoothstep(0.05, 0.44, cosT);

    const sphereDome = (d2: number): number => {
      if (d2 >= 1) return 0;
      const d = Math.sqrt(d2);
      return Math.pow(1 - d2, 0.62) * smoothstep(1.0, 0.68, d);
    };

    const dLx = (x - bCenterX) / rxB;
    const dLy = dy / ry;
    const dL2 = dLx * dLx + dLy * dLy;
    if (dL2 < 1) {
      wBustL = sphereDome(dL2) * frontMask;
    }

    const dRx = (x + bCenterX) / rxB;
    const dRy = dy / ry;
    const dR2 = dRx * dRx + dRy * dRy;
    if (dR2 < 1) {
      wBustR = sphereDome(dR2) * frontMask;
    }

    const bustPair = Math.max(wBustL, wBustR);
    if (bustPair > 0) {
      const sternumSep = 1 - 0.34 * Math.exp(-Math.pow(x / 0.024, 2));
      const upperEase = 1 - smoothstep(1.315, 1.385, y);
      const sculpted = bustPair * sternumSep * upperEase;
      z += sculpted * proj;
      x += (wBustL * dLx + wBustR * dRx) * rxB * 0.14 * upperEase;
      y -= sculpted * 0.009 * Math.max(0, -dy / ryDown);
    }
  }

  // --- Sculpted Glute Lobes (L = +X, R = -X) on back (-Z) ---
  let wGluteL = 0;
  let wGluteR = 0;
  if (cosT < 0.14) {
    const gCenterY = 0.878 + gLift * 0.024 - (gSize - 1) * 0.010 * (1 - gLift);
    const gCenterX = 0.066 + 0.012 * Math.min(gSize, 2.0);
    const rxG = 0.096 + 0.020 * gSize;
    const ryUp = 0.098 + 0.024 * gSize;
    const ryDown = 0.094 + 0.024 * gSize;
    const proj = 0.026 + 0.038 * gSize;
    const dy = y - gCenterY;
    const ry = dy >= 0 ? ryUp : ryDown;
    const backMask = smoothstep(0.08, -0.58, cosT);

    const dLx = (x - gCenterX) / rxG;
    const dLy = dy / ry;
    const dL2 = dLx * dLx + dLy * dLy;
    if (dL2 < 1) {
      const dome = Math.pow(1 - dL2, 0.95) * smoothstep(1.0, 0.16, dL2);
      wGluteL = dome * backMask;
    }

    const dRx = (x + gCenterX) / rxG;
    const dRy = dy / ry;
    const dR2 = dRx * dRx + dRy * dRy;
    if (dR2 < 1) {
      const dome = Math.pow(1 - dR2, 0.95) * smoothstep(1.0, 0.16, dR2);
      wGluteR = dome * backMask;
    }

    const gluteCombined = 1 - (1 - wGluteL) * (1 - wGluteR);
    if (gluteCombined > 0) {
      const cleft = 1 - 0.38 * Math.exp(-Math.pow(x / 0.034, 2));
      const sculpted = gluteCombined * cleft;
      z -= sculpted * proj;
      x += (wGluteL - wGluteR) * 0.009 * gSize;
      y -= sculpted * 0.009 * Math.max(0, -dy / ryDown);
    }
  }

  if (y < 0.785) {
    const t = smoothstep(0.74, 0.785, y);
    x *= 0.80 + 0.20 * t;
    z = spineZ + (z - spineZ) * (0.76 + 0.24 * t);
  }

  return { x, y, z, wBustL, wBustR, wGluteL, wGluteR };
}

/** Shared 360° neckline curve so garment edges and accent trims always match smoothly. */
function getNecklineDrop(outfitStyle: OutfitStyleId, theta: number): number {
  const front = Math.cos(theta);
  const back = -front;
  const sinAbs = Math.abs(Math.sin(theta));
  if (outfitStyle === 'corset' || outfitStyle === 'demon') {
    const centerDip = Math.max(0, front) * 0.044 * Math.exp(-Math.pow(sinAbs / 0.48, 2));
    const sideEase = Math.pow(sinAbs, 2.0) * 0.022;
    const backDip = Math.max(0, back) * 0.046;
    return centerDip + sideEase + backDip;
  }
  if (
    outfitStyle === 'bodysuit' ||
    outfitStyle === 'cyber' ||
    outfitStyle === 'secondskin' ||
    outfitStyle === 'catsuit'
  ) {
    return front > 0 ? (outfitStyle === 'secondskin' ? 0.046 : 0.042) * Math.pow(front, 2.1) : 0;
  }
  if (outfitStyle === 'tshirt') {
    return front > 0 ? 0.024 * Math.pow(front, 2) : 0;
  }
  return 0;
}

function buildDeformableTorsoGeometry(
  morphs: BodyMorphs,
  yMin: number,
  yMax: number,
  ySegs: number,
  thetaSegs: number,
  radialOffset: number,
  outfitClip?: OutfitStyleId,
): {
  geometry: THREE.BufferGeometry;
  basePos: Float32Array;
  bustLWeight: Float32Array;
  bustRWeight: Float32Array;
  gluteLWeight: Float32Array;
  gluteRWeight: Float32Array;
} {
  const cols = thetaSegs + 1;
  const rows = ySegs + 1;
  const vertCount = cols * rows;

  const positions = new Float32Array(vertCount * 3);
  const basePos = new Float32Array(vertCount * 3);
  const colors = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const bustLWeight = new Float32Array(vertCount);
  const bustRWeight = new Float32Array(vertCount);
  const gluteLWeight = new Float32Array(vertCount);
  const gluteRWeight = new Float32Array(vertCount);

  const isTightOutfit =
    outfitClip === 'catsuit' ||
    outfitClip === 'secondskin' ||
    outfitClip === 'corset' ||
    outfitClip === 'bodysuit' ||
    outfitClip === 'sporttop' ||
    outfitClip === 'croptop';

  for (let i = 0; i <= ySegs; i++) {
    const v = i / ySegs;
    const yBase = yMin + (yMax - yMin) * v;
    for (let j = 0; j <= thetaSegs; j++) {
      const u = j / thetaSegs;
      const theta = u * Math.PI * 2;
      const idx = i * cols + j;

      let ySample = yBase;
      let offset = radialOffset;

      if (outfitClip) {
        const front = Math.cos(theta);
        const back = -front;
        const topBevel = 1 - 0.28 * smoothstep(0.90, 1.0, v);
        const botBevel =
          outfitClip === 'tunic' || outfitClip === 'dress' || outfitClip === 'tshirt'
            ? 1
            : 1 - 0.24 * (1 - smoothstep(0.0, 0.09, v));
        offset = Math.max(0.0040, offset * topBevel * botBevel);

        const bustZone = smoothstep(1.13, 1.20, ySample) * (1 - smoothstep(1.29, 1.35, ySample));
        if (front > 0 && bustZone > 0 && outfitClip !== 'tshirt') {
          const centerDip = Math.exp(-Math.pow(Math.sin(theta) / 0.26, 2));
          offset = Math.max(0.0036, offset - centerDip * bustZone * 0.0022);
        }

        const gluteZone = smoothstep(0.76, 0.84, ySample) * (1 - smoothstep(0.95, 1.02, ySample));
        if (back > 0 && gluteZone > 0 && isTightOutfit) {
          const cleftDip = Math.exp(-Math.pow(Math.sin(theta) / 0.22, 2));
          offset = Math.max(0.0036, offset - cleftDip * gluteZone * 0.0020);
        }

        if (outfitClip === 'corset' || outfitClip === 'demon') {
          const topBlend = smoothstep(0.84, 1.0, v);
          if (topBlend > 0) {
            ySample = yBase - getNecklineDrop(outfitClip, theta) * topBlend;
          }
          offset += 0.0018 + smoothstep(0.95, 1.15, ySample) * 0.0018;
        } else if (
          outfitClip === 'bodysuit' ||
          outfitClip === 'cyber' ||
          outfitClip === 'secondskin' ||
          outfitClip === 'catsuit'
        ) {
          const topBlend = smoothstep(0.82, 1.0, v);
          if (topBlend > 0 && front > 0) {
            ySample = yBase - getNecklineDrop(outfitClip, theta) * topBlend;
            offset += topBlend * 0.0018;
          }
          if (i <= 2 && outfitClip !== 'catsuit') {
            const blend = 1 - i / 2;
            const sideLift = Math.pow(Math.abs(Math.sin(theta)), 1.6) * 0.022 * blend;
            ySample = yBase + sideLift;
          }
        } else if (outfitClip === 'tunic' || outfitClip === 'dress') {
          const flareStrength = outfitClip === 'dress' ? 0.042 : 0.026;
          offset += (1 - smoothstep(0.64, 1.0, ySample)) * flareStrength;
        } else if (outfitClip === 'tshirt') {
          const waistEase = Math.exp(-Math.pow((ySample - 1.08) / 0.14, 2));
          offset += waistEase * 0.015;
          const topBlend = smoothstep(0.86, 1.0, v);
          if (topBlend > 0 && front > 0) {
            ySample -= getNecklineDrop(outfitClip, theta) * topBlend;
          }
        } else if (outfitClip === 'survivor') {
          if (i === 0) {
            ySample += Math.sin(theta * 3) * 0.012;
          }
        } else if (outfitClip === 'armor') {
          offset += 0.0025 * topBevel * botBevel;
        }
      }

      const pt = evaluateTorsoPoint(ySample, theta, morphs, offset);
      positions[idx * 3] = pt.x;
      positions[idx * 3 + 1] = pt.y;
      positions[idx * 3 + 2] = pt.z;
      basePos[idx * 3] = pt.x;
      basePos[idx * 3 + 1] = pt.y;
      basePos[idx * 3 + 2] = pt.z;

      let shade = 1.0;
      const front = Math.cos(theta);
      const back = -front;
      const bMax = Math.max(pt.wBustL, pt.wBustR);
      const gMax = Math.max(pt.wGluteL, pt.wGluteR);
      const contourGain = outfitClip
        ? isTightOutfit
          ? 1.12
          : outfitClip === 'tshirt'
            ? 0.35
            : 0.72
        : 0.85;

      if (front > 0) {
        const bApexY = 1.230 + morphs.bustLift * 0.028 - (morphs.bustSize - 1) * 0.012 * (1 - morphs.bustLift);
        const ryDown = 0.068 + 0.024 * morphs.bustSize;
        const underY = bApexY - ryDown * 0.82;
        const cleavageAO =
          Math.exp(-Math.pow(pt.x / 0.024, 2)) *
          smoothstep(underY - 0.01, bApexY - 0.01, pt.y) *
          (1 - smoothstep(bApexY + 0.055, bApexY + 0.115, pt.y));
        const underBustAO =
          Math.exp(-Math.pow((pt.y - underY) / 0.018, 2)) *
          smoothstep(0.10, 0.55, front) *
          Math.min(1, morphs.bustSize * 0.78);
        const bustEdge =
          Math.exp(-Math.pow((bMax - 0.16) / 0.075, 2)) *
          (pt.y < bApexY + 0.03 ? 1 : 0.48) *
          smoothstep(0.15, 0.55, front);
        shade -= (cleavageAO * 0.42 + underBustAO * 0.32 + bustEdge * (isTightOutfit ? 0.22 : 0.10)) * contourGain;
        shade += bMax * 0.09 * contourGain;

        // Subtle collarbone shadow & navel AO on bare skin
        if (!outfitClip) {
          const clavShadow =
            Math.exp(-Math.pow((pt.y - 1.384) / 0.012, 2)) *
            smoothstep(0.12, 0.45, Math.abs(Math.sin(theta))) *
            smoothstep(0.3, 0.8, front);
          const navelShadow =
            Math.exp(-Math.pow((pt.y - 1.012) / 0.013, 2)) *
            Math.exp(-Math.pow(pt.x / 0.012, 2)) *
            smoothstep(0.75, 0.96, front);
          shade -= clavShadow * 0.12 + navelShadow * 0.18;
        }
      }

      if (back > 0) {
        const cleftAO =
          Math.exp(-Math.pow(pt.x / 0.035, 2)) *
          smoothstep(0.76, 0.84, pt.y) *
          (1 - smoothstep(0.95, 1.01, pt.y));
        const underGluteAO =
          Math.exp(-Math.pow((pt.y - (0.785 + morphs.gluteLift * 0.022)) / 0.022, 2)) *
          smoothstep(0.15, 0.65, back) *
          Math.min(1, morphs.gluteSize * 0.7);
        const gluteEdge =
          Math.exp(-Math.pow((gMax - 0.14) / 0.065, 2)) * smoothstep(0.2, 0.6, back);
        shade -= (cleftAO * 0.34 + underGluteAO * 0.28 + gluteEdge * (isTightOutfit ? 0.22 : 0.09)) * contourGain;
        shade += gMax * 0.08 * contourGain;
      }

      const clampedShade = Math.max(0.48, Math.min(1.14, shade));
      colors[idx * 3] = clampedShade;
      colors[idx * 3 + 1] = clampedShade;
      colors[idx * 3 + 2] = clampedShade;

      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;

      bustLWeight[idx] = pt.wBustL;
      bustRWeight[idx] = pt.wBustR;
      gluteLWeight[idx] = pt.wGluteL;
      gluteRWeight[idx] = pt.wGluteR;
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < ySegs; i++) {
    const vMid = (i + 0.5) / ySegs;
    const yMid = yMin + (yMax - yMin) * vMid;
    if (outfitClip === 'croptop' && yMid > 1.025 && yMid < 1.135) continue;
    if (outfitClip === 'sporttop' && yMid > 1.05 && yMid < 1.125) continue;

    for (let j = 0; j < thetaSegs; j++) {
      const a = i * cols + j;
      const b = i * cols + j + 1;
      const c = (i + 1) * cols + j + 1;
      const d = (i + 1) * cols + j;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  return {
    geometry,
    basePos,
    bustLWeight,
    bustRWeight,
    gluteLWeight,
    gluteRWeight,
  };
}

/**
 * Builds a smooth parametric lofted limb (arm/forearm/thigh/calf) centered at pivot (0,0,0)
 * extending downward along -Y.
 */
function buildLimbGeometry(
  length: number,
  profile: [number, number, number, number][],
  ySegs = 24,
  radialSegs = 32,
): THREE.BufferGeometry {
  const cols = radialSegs + 1;
  const rows = ySegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  const rxPts = profile.map(([t, rx]) => [t, rx] as [number, number]);
  const rzPts = profile.map(([t, , rz]) => [t, rz] as [number, number]);
  const zPts = profile.map(([t, , , z]) => [t, z] as [number, number]);

  for (let i = 0; i <= ySegs; i++) {
    const t = i / ySegs;
    const y = -t * length;
    const rx = sampleProfile(t, rxPts);
    const rz = sampleProfile(t, rzPts);
    const oz = sampleProfile(t, zPts);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const idx = i * cols + j;
      positions[idx * 3] = Math.sin(theta) * rx;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = Math.cos(theta) * rz + oz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t;
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < ySegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = i * cols + j + 1;
      const c = (i + 1) * cols + j + 1;
      const d = (i + 1) * cols + j;
      indices.push(a, c, b, a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Adds tailored shoulder straps, neckline trim, waist belts, armor pauldrons, and collars.
 */
function populateOutfitTrims(
  trimGroup: THREE.Group,
  morphs: BodyMorphs,
  outfitStyle: OutfitStyleId,
  accentMat: THREE.Material,
  outfitMat: THREE.Material,
): void {
  while (trimGroup.children.length > 0) {
    const obj = trimGroup.children[0] as THREE.Mesh;
    trimGroup.remove(obj);
    if (obj.geometry) obj.geometry.dispose();
  }

  if (outfitStyle !== 'tshirt' && outfitStyle !== 'croptop' && outfitStyle !== 'sporttop') {
    const waistPt = evaluateTorsoPoint(1.09, Math.PI / 2, morphs, 0.011);
    const waistFront = evaluateTorsoPoint(1.09, 0, morphs, 0.011);
    const belt = new THREE.Mesh(
      new THREE.TorusGeometry(1, outfitStyle === 'armor' ? 0.024 : 0.014, 14, 52),
      accentMat,
    );
    belt.scale.set(waistPt.x, Math.max(0.08, waistFront.z), 0.7);
    belt.rotation.x = Math.PI / 2;
    belt.position.set(0, 1.09, 0.008);
    belt.castShadow = true;
    trimGroup.add(belt);

    const buckle = new THREE.Mesh(
      new THREE.OctahedronGeometry(outfitStyle === 'demon' ? 0.024 : 0.017, 0),
      accentMat,
    );
    buckle.scale.set(1.0, 1.25, 0.4);
    buckle.position.set(0, 1.09, waistFront.z + 0.016);
    trimGroup.add(buckle);
  }

  // Sleek fitted choker / collar only on gothic / demon / cyber styles (clean bare neck for human!)
  if (outfitStyle === 'corset' || outfitStyle === 'demon' || outfitStyle === 'cyber') {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.0058, 10, 32), accentMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.452, 0.002);
    trimGroup.add(collar);
  }

  const topY = getOutfitBounds(outfitStyle).yMax;
  const neckPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const theta = (i / 40) * Math.PI * 2;
    const ySample = topY - getNecklineDrop(outfitStyle, theta) - 0.004;
    const p = evaluateTorsoPoint(
      ySample,
      theta,
      morphs,
      getOutfitBounds(outfitStyle).offset * 0.78 + 0.0008,
    );
    neckPts.push(new THREE.Vector3(p.x, p.y, p.z));
  }
  const neckCurve = new THREE.CatmullRomCurve3(neckPts, true);
  const neckTrim = new THREE.Mesh(
    new THREE.TubeGeometry(neckCurve, 64, outfitStyle === 'tshirt' ? 0.0058 : 0.0042, 8, true),
    accentMat,
  );
  trimGroup.add(neckTrim);

  if (outfitStyle !== 'corset' && outfitStyle !== 'demon') {
    for (const s of [-1, 1]) {
      const fPt = evaluateTorsoPoint(topY - 0.006, s * 0.55, morphs, 0.011);
      const bPt = evaluateTorsoPoint(topY - 0.01, Math.PI - s * 0.55, morphs, 0.011);
      const shPt = evaluateTorsoPoint(1.405, s * Math.PI * 0.48, morphs, 0.01);
      const strapCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(fPt.x, fPt.y, fPt.z),
        new THREE.Vector3(shPt.x * 0.72, 1.425, 0.012),
        new THREE.Vector3(bPt.x, bPt.y, bPt.z),
      ]);
      const strap = new THREE.Mesh(
        new THREE.TubeGeometry(strapCurve, 14, 0.009, 8, false),
        outfitMat,
      );
      strap.castShadow = true;
      trimGroup.add(strap);
    }
  }

  if (outfitStyle === 'armor' || outfitStyle === 'demon' || outfitStyle === 'cyber') {
    for (const s of [-1, 1]) {
      const shPt = evaluateTorsoPoint(1.375, s * Math.PI * 0.5, morphs, 0.01);
      const pauldron = new THREE.Mesh(
        new THREE.SphereGeometry(
          outfitStyle === 'armor' ? 0.07 : 0.048,
          18,
          14,
          0,
          Math.PI * 2,
          0,
          Math.PI * 0.55,
        ),
        outfitStyle === 'cyber' ? accentMat : outfitMat,
      );
      pauldron.position.set(shPt.x + s * 0.01, 1.385, -0.005);
      pauldron.rotation.z = s * -0.45;
      pauldron.scale.set(1.25, 0.85, 1.15);
      pauldron.castShadow = true;
      trimGroup.add(pauldron);
    }
  }
}

/**
 * Creates the full composite female character rig with PBR materials,
 * deformable spring-driven torso + outfit, sculpted face, 3D cornea eyes,
 * 5-finger articulated hands, contoured limbs, boots, and layered hair.
 */
export function createCharacterRig(
  morphs: BodyMorphs,
  style: StyleConfig,
  race: RaceId,
): CharacterRig {
  const root = new THREE.Group();
  root.name = 'CharacterRoot';
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const skinMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: style.skinRoughness,
    metalness: race === 'cyber' ? 0.24 : 0.0,
    sheen: race === 'cyber' ? 0.14 : 0.58,
    sheenRoughness: 0.62,
    sheenColor: new THREE.Color('#ffd6c4'),
    clearcoat: race === 'cyber' ? 0.42 : 0.06,
    clearcoatRoughness: 0.42,
    normalScale: new THREE.Vector2(0.45, 0.45),
  });

  const faceSkinMaterial = skinMaterial.clone();
  const torsoSkinMaterial = skinMaterial.clone();
  torsoSkinMaterial.vertexColors = true;

  const outfitMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: style.outfitStyle === 'cyber' ? 0.28 : style.outfitStyle === 'corset' ? 0.38 : 0.44,
    metalness: style.outfitStyle === 'cyber' ? 0.65 : style.outfitStyle === 'armor' ? 0.38 : 0.14,
    clearcoat: style.outfitStyle === 'bodysuit' || style.outfitStyle === 'cyber' ? 0.32 : 0.08,
    clearcoatRoughness: 0.34,
    sheen: style.outfitStyle === 'tunic' || style.outfitStyle === 'corset' ? 0.85 : 0.3,
    sheenColor: new THREE.Color(style.accentColor),
    normalScale: new THREE.Vector2(0.75, 0.75),
    side: THREE.DoubleSide,
  });

  const outfitTorsoMaterial = outfitMaterial.clone();
  outfitTorsoMaterial.vertexColors = true;

  const accentMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(style.accentColor),
    roughness: 0.22,
    metalness: 0.90,
    emissive: race === 'cyber' || race === 'demon' ? new THREE.Color(style.accentColor) : new THREE.Color(0x000000),
    emissiveIntensity: race === 'cyber' ? 0.85 : race === 'demon' ? 0.55 : 0,
  });

  const hairMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.46,
    metalness: 0.04,
    sheen: 0.76,
    sheenRoughness: 0.38,
    sheenColor: new THREE.Color(style.hairColor).offsetHSL(0, 0.06, 0.24),
    normalScale: new THREE.Vector2(0.7, 0.7),
    side: THREE.DoubleSide,
  });

  const hairStrandMaterial = hairMaterial.clone();
  hairStrandMaterial.vertexColors = true;

  const lipMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(style.lipColor),
    roughness: 0.24,
    clearcoat: 0.62,
    clearcoatRoughness: 0.18,
  });

  const nailMaterial = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(style.lipColor).lerp(new THREE.Color('#f7e8e4'), 0.45),
    roughness: 0.18,
    clearcoat: 0.8,
  });

  const eyeMaterial = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.14,
    metalness: 0.0,
    emissive: new THREE.Color(style.eyeColor),
    emissiveIntensity: style.eyeGlow * 0.28,
  });

  // --- Torso + Outfit Deformable ---
  const torsoData = buildDeformableTorsoGeometry(morphs, 0.74, 1.52, 72, 64, 0);
  const torsoMesh = new THREE.Mesh(torsoData.geometry, torsoSkinMaterial);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torsoMesh.userData.hitZone = 'bust';
  bodyGroup.add(torsoMesh);

  const outfitBounds = getOutfitBounds(style.outfitStyle);
  const outfitData = buildDeformableTorsoGeometry(
    morphs,
    outfitBounds.yMin,
    outfitBounds.yMax,
    56,
    56,
    outfitBounds.offset,
    style.outfitStyle,
  );
  const outfitMesh = new THREE.Mesh(outfitData.geometry, outfitTorsoMaterial);
  outfitMesh.castShadow = true;
  outfitMesh.receiveShadow = true;
  outfitMesh.userData.hitZone = 'torso';
  bodyGroup.add(outfitMesh);

  const trimGroup = new THREE.Group();
  populateOutfitTrims(trimGroup, morphs, style.outfitStyle, accentMaterial, outfitMaterial);
  bodyGroup.add(trimGroup);

  // --- Head, Seamless Neck & Sculpted Realistic Face ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.615, 0.012);
  bodyGroup.add(headGroup);

  const neckMesh = new THREE.Mesh(buildNeckGeometry(true), skinMaterial);
  neckMesh.castShadow = true;
  neckMesh.receiveShadow = true;
  headGroup.add(neckMesh);

  const headMesh = new THREE.Mesh(buildSculptedHeadGeometry(true), faceSkinMaterial);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  headMesh.userData.hitZone = 'head';
  headGroup.add(headMesh);

  // Sculpted Cupid's-bow lips
  const lipsGroup = buildSculptedLipsGroup(lipMaterial);
  headGroup.add(lipsGroup);

  // 3D Eyeballs with textured iris + clearcoat corneal gloss dome + open natural eyelids + sleek lashes
  const eyeballGeom = new THREE.SphereGeometry(0.0138, 28, 22);
  eyeballGeom.rotateY(-Math.PI / 2); // Align iris center (u=0.5, v=0.5) to +Z
  const corneaGeom = new THREE.SphereGeometry(0.0142, 24, 18);
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.16,
    roughness: 0.02,
    clearcoat: 1.0,
    clearcoatRoughness: 0.01,
    depthWrite: false,
  });

  const eyeMeshL = new THREE.Mesh(eyeballGeom, eyeMaterial);
  const eyeMeshR = new THREE.Mesh(eyeballGeom, eyeMaterial);
  const lashMat = new THREE.MeshStandardMaterial({ color: '#110e12', roughness: 0.48 });

  for (const s of [-1, 1]) {
    const eyePivot = new THREE.Group();
    eyePivot.position.set(s * 0.0252, 0.013, 0.0802);
    headGroup.add(eyePivot);

    const eyeball = s === 1 ? eyeMeshL : eyeMeshR;
    eyeball.scale.set(1.06, 0.98, 0.96);
    eyePivot.add(eyeball);

    const cornea = new THREE.Mesh(corneaGeom, corneaMat);
    cornea.scale.set(1.07, 0.99, 0.99);
    eyePivot.add(cornea);

    // Relaxed natural upper eyelid hood gently grazing top edge of iris
    const upperLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0148, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.33),
      faceSkinMaterial,
    );
    upperLid.scale.set(1.12, 0.96, 1.03);
    upperLid.rotation.set(0.24, 0, s * -0.04);
    eyePivot.add(upperLid);

    // Subtle lower eyelid skin fold
    const lowerLid = new THREE.Mesh(
      new THREE.SphereGeometry(0.0146, 20, 8, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.16),
      faceSkinMaterial,
    );
    lowerLid.scale.set(1.10, 0.94, 1.02);
    lowerLid.rotation.set(-0.08, 0, 0);
    eyePivot.add(lowerLid);

    // Sleek upper lash fringe hugging the relaxed lid margin + subtle winged outer corner
    const lashCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-s * 0.0128, 0.0012, 0.0094),
      new THREE.Vector3(0, 0.0068, 0.0136),
      new THREE.Vector3(s * 0.0138, 0.0032, 0.0096),
      new THREE.Vector3(s * 0.0172, 0.0052, 0.0064),
    ]);
    const lash = new THREE.Mesh(
      new THREE.TubeGeometry(lashCurve, 16, 0.0011, 6, false),
      lashMat,
    );
    eyePivot.add(lash);

    // Delicate lower lash rim
    const lowCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-s * 0.010, -0.0052, 0.0092),
      new THREE.Vector3(0, -0.0074, 0.0122),
      new THREE.Vector3(s * 0.010, -0.0050, 0.0092),
    ]);
    const lowLash = new THREE.Mesh(
      new THREE.TubeGeometry(lowCurve, 12, 0.0006, 5, false),
      lashMat,
    );
    eyePivot.add(lowLash);

    // Sculpted gracefully arched eyebrow
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.012, 0.0285, 0.0858),
      new THREE.Vector3(s * 0.027, 0.0340, 0.0872),
      new THREE.Vector3(s * 0.045, 0.028, 0.0785),
    ]);
    const brow = new THREE.Mesh(
      new THREE.TubeGeometry(browCurve, 16, 0.0016, 7, false),
      hairMaterial,
    );
    headGroup.add(brow);
  }

  // Sculpted ears (refined human auricles; scale up into pointed ears when accessory toggled)
  const leftEar = buildSculptedEarMesh(true, skinMaterial);
  const rightEar = buildSculptedEarMesh(false, skinMaterial);
  headGroup.add(leftEar, rightEar);

  // Horns
  const hornsGroup = new THREE.Group();
  const hornMat = new THREE.MeshPhysicalMaterial({
    color: '#1b1519',
    roughness: 0.28,
    metalness: 0.2,
    clearcoat: 0.55,
  });
  for (const s of [-1, 1]) {
    const hCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.044, 0.085, 0.032),
      new THREE.Vector3(s * 0.095, 0.165, -0.018),
      new THREE.Vector3(s * 0.125, 0.225, -0.095),
      new THREE.Vector3(s * 0.105, 0.275, -0.075),
    ]);
    const horn = new THREE.Mesh(new THREE.TubeGeometry(hCurve, 18, 0.014, 10, false), hornMat);
    horn.castShadow = true;
    hornsGroup.add(horn);
  }
  headGroup.add(hornsGroup);

  // Fangs
  const fangsGroup = new THREE.Group();
  const toothMat = new THREE.MeshStandardMaterial({ color: '#f3efe8', roughness: 0.2 });
  for (const s of [-1, 1]) {
    const fang = new THREE.Mesh(new THREE.ConeGeometry(0.0024, 0.0095, 8), toothMat);
    fang.position.set(s * 0.0085, -0.044, 0.089);
    fang.rotation.x = Math.PI;
    fangsGroup.add(fang);
  }
  headGroup.add(fangsGroup);

  // Tusks
  const tusksGroup = new THREE.Group();
  for (const s of [-1, 1]) {
    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.0052, 0.024, 8), toothMat);
    tusk.position.set(s * 0.017, -0.050, 0.090);
    tusk.rotation.set(0.28, 0, s * -0.22);
    tusksGroup.add(tusk);
  }
  headGroup.add(tusksGroup);

  // Cyber Visor
  const visorGroup = new THREE.Group();
  const visorGeom = new THREE.CylinderGeometry(
    0.091,
    0.087,
    0.023,
    28,
    1,
    true,
    -Math.PI * 0.36,
    Math.PI * 0.72,
  );
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(style.accentColor),
    emissive: new THREE.Color(style.accentColor),
    emissiveIntensity: 0.9,
    transparent: true,
    opacity: 0.62,
    roughness: 0.08,
    metalness: 0.4,
    side: THREE.DoubleSide,
  });
  const visorMesh = new THREE.Mesh(visorGeom, visorMat);
  visorMesh.position.set(0, 0.010, 0.008);
  visorGroup.add(visorMesh);
  headGroup.add(visorGroup);

  // Hair group
  const hairGroup = new THREE.Group();
  populateHairGroup(hairGroup, style.hairStyle, hairStrandMaterial, accentMaterial, true);
  headGroup.add(hairGroup);

  // --- Arms & Articulated 5-Finger Hands ---
  const upperArmGeom = buildLimbGeometry(0.28, [
    [0, 0.048, 0.046, 0],
    [0.18, 0.045, 0.044, 0],
    [0.62, 0.037, 0.037, -0.002],
    [1, 0.032, 0.032, 0],
  ], 28, 36);
  const forearmGeom = buildLimbGeometry(0.26, [
    [0, 0.033, 0.032, 0],
    [0.24, 0.036, 0.034, 0.002],
    [0.72, 0.024, 0.023, 0],
    [1, 0.020, 0.018, 0],
  ], 28, 34);

  function buildArm(isLeft: boolean) {
    const s = isLeft ? 1 : -1;
    const pivot = new THREE.Group();
    const shPt = evaluateTorsoPoint(1.372, s * Math.PI * 0.5, morphs);
    pivot.position.set(shPt.x - s * 0.018, 1.370, -0.012);

    const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.046, 26, 20), skinMaterial);
    shoulderCap.scale.set(0.98, 0.96, 0.96);
    shoulderCap.position.set(0, -0.010, 0);
    shoulderCap.castShadow = true;
    pivot.add(shoulderCap);

    const upperMesh = new THREE.Mesh(upperArmGeom, skinMaterial);
    upperMesh.castShadow = true;
    pivot.add(upperMesh);

    const sleeveGeom = buildLimbGeometry(0.14, [
      [0, 0.056, 0.054, 0],
      [0.35, 0.055, 0.053, 0],
      [1, 0.051, 0.050, 0],
    ], 12, 24);
    const sleeve = new THREE.Mesh(sleeveGeom, outfitMaterial);
    sleeve.castShadow = true;
    sleeve.visible = false;
    pivot.add(sleeve);

    const forearmPivot = new THREE.Group();
    forearmPivot.position.set(0, -0.272, 0);
    pivot.add(forearmPivot);

    const elbowCap = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), skinMaterial);
    forearmPivot.add(elbowCap);

    const forearmMesh = new THREE.Mesh(forearmGeom, skinMaterial);
    forearmMesh.castShadow = true;
    forearmPivot.add(forearmMesh);

    // Optional bracer cuff (shown only for armor/demon/cyber/survivor, never awkward rings on bare arms)
    const cuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.021, 0.052, 18),
      outfitMaterial,
    );
    cuff.position.set(0, -0.205, 0);
    cuff.castShadow = true;
    forearmPivot.add(cuff);

    const handWrap = new THREE.Group();
    handWrap.position.set(0, -0.253, 0.001);
    handWrap.add(buildHandGroup(isLeft, true, skinMaterial, nailMaterial));
    forearmPivot.add(handWrap);

    return { pivot, forearmPivot, sleeve, cuff, handWrap };
  }

  const armL = buildArm(true);
  const armR = buildArm(false);
  bodyGroup.add(armL.pivot, armR.pivot);

  // --- Legs & Tailored Boots (40-segment smooth anatomical curvature) ---
  const thighGeom = buildLimbGeometry(0.38, [
    [0, 0.088, 0.086, -0.006],
    [0.24, 0.090, 0.088, -0.004],
    [0.62, 0.071, 0.073, 0.004],
    [1, 0.053, 0.054, 0.004],
  ], 30, 40);
  const calfGeom = buildLimbGeometry(0.41, [
    [0, 0.053, 0.054, 0.002],
    [0.26, 0.060, 0.062, -0.008],
    [0.62, 0.043, 0.045, -0.004],
    [1, 0.032, 0.035, 0],
  ], 30, 40);

  const bootTrims: THREE.Mesh[] = [];

  function buildLeg(isLeft: boolean) {
    const s = isLeft ? 1 : -1;
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.088 * morphs.hips, 0.815, -0.006);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.082, 28, 22), skinMaterial);
    hipCap.scale.set(0.95, 1.0, 1.02);
    hipCap.castShadow = true;
    pivot.add(hipCap);

    const thighMesh = new THREE.Mesh(thighGeom, skinMaterial);
    thighMesh.castShadow = true;
    thighMesh.receiveShadow = true;
    thighMesh.userData.hitZone = 'glute';
    pivot.add(thighMesh);

    const legCoverGeom = buildLimbGeometry(0.38, [
      [0, 0.091, 0.089, -0.006],
      [0.24, 0.093, 0.091, -0.004],
      [0.62, 0.074, 0.076, 0.004],
      [1, 0.056, 0.057, 0.004],
    ], 26, 36);
    const legCover = new THREE.Mesh(legCoverGeom, outfitMaterial);
    legCover.castShadow = true;
    legCover.receiveShadow = true;
    legCover.visible = false;
    legCover.userData.hitZone = 'glute';
    pivot.add(legCover);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.37, 0.004);
    pivot.add(kneePivot);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.051, 18, 14), skinMaterial);
    kneeCap.castShadow = true;
    kneePivot.add(kneeCap);

    const calfMesh = new THREE.Mesh(calfGeom, outfitMaterial);
    calfMesh.castShadow = true;
    calfMesh.receiveShadow = true;
    kneePivot.add(calfMesh);

    const bootTrim = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0065, 10, 28), accentMaterial);
    bootTrim.rotation.x = Math.PI / 2;
    bootTrim.position.set(0, -0.015, 0.002);
    kneePivot.add(bootTrim);
    bootTrims.push(bootTrim);

    const ankleCounter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.037, 0.046, 18),
      outfitMaterial,
    );
    ankleCounter.scale.set(0.96, 1, 1.12);
    ankleCounter.position.set(0, -0.412, 0.004);
    ankleCounter.castShadow = true;
    ankleCounter.receiveShadow = true;
    kneePivot.add(ankleCounter);

    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.041, 20, 14), outfitMaterial);
    foot.scale.set(0.96, 0.60, 2.02);
    foot.position.set(0, -0.419, 0.042);
    foot.castShadow = true;
    foot.receiveShadow = true;
    kneePivot.add(foot);

    const heel = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.048, 16), accentMaterial);
    heel.position.set(0, -0.421, -0.014);
    heel.castShadow = true;
    kneePivot.add(heel);

    return { pivot, kneePivot, legCover };
  }

  const legL = buildLeg(true);
  const legR = buildLeg(false);
  bodyGroup.add(legL.pivot, legR.pivot);

  // --- Wings ---
  const wingsGroup = new THREE.Group();
  wingsGroup.position.set(0, 1.31, -0.105);
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: race === 'elf' ? '#a7f3d0' : '#2a141b',
    roughness: race === 'elf' ? 0.18 : 0.45,
    metalness: 0.15,
    transparent: race === 'elf',
    opacity: race === 'elf' ? 0.72 : 1.0,
    side: THREE.DoubleSide,
  });
  const leftWingPivot = buildWingMesh(true, race, wingMat, accentMaterial);
  const rightWingPivot = buildWingMesh(false, race, wingMat, accentMaterial);
  wingsGroup.add(leftWingPivot, rightWingPivot);
  bodyGroup.add(wingsGroup);

  // --- Hit proxies ---
  const hitBust = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitBust.position.set(0, 1.24, 0.11);
  hitBust.scale.set(1.08, 0.86, 0.96);
  hitBust.userData.hitZone = 'bust';
  bodyGroup.add(hitBust);

  const hitGlute = new THREE.Mesh(
    new THREE.SphereGeometry(0.23, 10, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitGlute.position.set(0, 0.89, -0.11);
  hitGlute.scale.set(1.08, 0.92, 0.98);
  hitGlute.userData.hitZone = 'glute';
  bodyGroup.add(hitGlute);

  const hitHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitHead.position.set(0, 1.61, 0.01);
  hitHead.userData.hitZone = 'head';
  bodyGroup.add(hitHead);

  const rig: CharacterRig = {
    root,
    bodyGroup,
    torsoDeformable: { mesh: torsoMesh, ...torsoData },
    outfitDeformable: { mesh: outfitMesh, ...outfitData },
    trimGroup,
    headGroup,
    headMesh,
    neckMesh,
    hairGroup,
    leftArmPivot: armL.pivot,
    rightArmPivot: armR.pivot,
    leftForearmPivot: armL.forearmPivot,
    rightForearmPivot: armR.forearmPivot,
    leftHandWrap: armL.handWrap,
    rightHandWrap: armR.handWrap,
    leftCuff: armL.cuff,
    rightCuff: armR.cuff,
    leftLegPivot: legL.pivot,
    rightLegPivot: legR.pivot,
    leftKneePivot: legL.kneePivot,
    rightKneePivot: legR.kneePivot,
    wingsGroup,
    leftWingPivot,
    rightWingPivot,
    hornsGroup,
    fangsGroup,
    tusksGroup,
    leftEar,
    rightEar,
    visorGroup,
    skinMaterial,
    faceSkinMaterial,
    torsoSkinMaterial,
    outfitMaterial,
    outfitTorsoMaterial,
    accentMaterial,
    hairMaterial,
    hairStrandMaterial,
    lipMaterial,
    nailMaterial,
    eyeMaterial,
    eyeMeshL,
    eyeMeshR,
    leftSleeve: armL.sleeve,
    rightSleeve: armR.sleeve,
    leftLegCover: legL.legCover,
    rightLegCover: legR.legCover,
    bootTrims,
    hitProxies: [hitBust, hitGlute, hitHead, torsoMesh],
    lastDetailTier: 'ultra',
    dispose: () => {
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
      skinMaterial.dispose();
      faceSkinMaterial.dispose();
      torsoSkinMaterial.dispose();
      outfitMaterial.dispose();
      outfitTorsoMaterial.dispose();
      accentMaterial.dispose();
      hairMaterial.dispose();
      hairStrandMaterial.dispose();
      lipMaterial.dispose();
      nailMaterial.dispose();
      eyeMaterial.dispose();
    },
  };

  applyMorphsAndStyle(rig, morphs, style, race);
  return rig;
}

function getOutfitBounds(outfitStyle: OutfitStyleId): {
  yMin: number;
  yMax: number;
  offset: number;
} {
  switch (outfitStyle) {
    case 'tshirt':
      return { yMin: 0.742, yMax: 1.40, offset: 0.014 };
    case 'croptop':
      return { yMin: 0.742, yMax: 1.38, offset: 0.006 };
    case 'sporttop':
      return { yMin: 0.742, yMax: 1.38, offset: 0.0062 };
    case 'dress':
      return { yMin: 0.64, yMax: 1.36, offset: 0.010 };
    case 'corset':
    case 'demon':
      return { yMin: 0.742, yMax: 1.33, offset: 0.0072 };
    case 'catsuit':
      return { yMin: 0.742, yMax: 1.40, offset: 0.0062 };
    case 'secondskin':
      return { yMin: 0.742, yMax: 1.40, offset: 0.0054 };
    case 'tunic':
      return { yMin: 0.725, yMax: 1.37, offset: 0.011 };
    case 'armor':
      return { yMin: 0.742, yMax: 1.38, offset: 0.010 };
    case 'survivor':
      return { yMin: 0.744, yMax: 1.37, offset: 0.009 };
    case 'cyber':
    case 'bodysuit':
    default:
      return { yMin: 0.742, yMax: 1.40, offset: 0.0055 };
  }
}

export type MeshDetailLevel = 'cinema' | 'ultra' | 'balanced' | 'low';

export interface PcMaterialExtras {
  skinGloss: number;
  shadowBoost: number;
}

function replaceHandChildren(
  wrap: THREE.Group,
  isLeft: boolean,
  articulated: boolean,
  skinMat: THREE.Material,
  nailMat: THREE.Material,
): void {
  while (wrap.children.length > 0) {
    const child = wrap.children[0];
    wrap.remove(child);
    child.traverse((obj) => {
      if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
    });
  }
  wrap.add(buildHandGroup(isLeft, articulated, skinMat, nailMat));
}

/**
 * Rebuilds morphed torso/outfit geometries and updates all style colors, PBR materials,
 * face/hand detail tiers, and accessories.
 */
export function applyMorphsAndStyle(
  rig: CharacterRig,
  morphs: BodyMorphs,
  style: StyleConfig,
  race: RaceId,
  meshDetail: MeshDetailLevel = 'ultra',
  pcExtras?: PcMaterialExtras,
): void {
  const isCinema = meshDetail === 'cinema';
  const isHighTier = isCinema || meshDetail === 'ultra';
  const tY = meshDetail === 'low' ? 28 : meshDetail === 'balanced' ? 46 : isCinema ? 116 : 72;
  const tTheta = meshDetail === 'low' ? 26 : meshDetail === 'balanced' ? 44 : isCinema ? 116 : 72;

  rig.torsoDeformable.mesh.geometry.dispose();
  const nextTorso = buildDeformableTorsoGeometry(morphs, 0.74, 1.52, tY, tTheta, 0);
  rig.torsoDeformable.mesh.geometry = nextTorso.geometry;
  rig.torsoDeformable.basePos = nextTorso.basePos;
  rig.torsoDeformable.bustLWeight = nextTorso.bustLWeight;
  rig.torsoDeformable.bustRWeight = nextTorso.bustRWeight;
  rig.torsoDeformable.gluteLWeight = nextTorso.gluteLWeight;
  rig.torsoDeformable.gluteRWeight = nextTorso.gluteRWeight;

  const bounds = getOutfitBounds(style.outfitStyle);
  rig.outfitDeformable.mesh.geometry.dispose();
  const nextOutfit = buildDeformableTorsoGeometry(
    morphs,
    bounds.yMin,
    bounds.yMax,
    tY,
    tTheta,
    bounds.offset,
    style.outfitStyle,
  );
  rig.outfitDeformable.mesh.geometry = nextOutfit.geometry;
  rig.outfitDeformable.basePos = nextOutfit.basePos;
  rig.outfitDeformable.bustLWeight = nextOutfit.bustLWeight;
  rig.outfitDeformable.bustRWeight = nextOutfit.bustRWeight;
  rig.outfitDeformable.gluteLWeight = nextOutfit.gluteLWeight;
  rig.outfitDeformable.gluteRWeight = nextOutfit.gluteRWeight;

  // Rebuild sculpted head & articulated 5-finger hands when detail tier shifts between Phone and PC
  if (rig.lastDetailTier !== meshDetail) {
    rig.headMesh.geometry.dispose();
    rig.headMesh.geometry = buildSculptedHeadGeometry(isHighTier);
    rig.neckMesh.geometry.dispose();
    rig.neckMesh.geometry = buildNeckGeometry(isHighTier);
    replaceHandChildren(rig.leftHandWrap, true, isHighTier, rig.skinMaterial, rig.nailMaterial);
    replaceHandChildren(rig.rightHandWrap, false, isHighTier, rig.skinMaterial, rig.nailMaterial);
    rig.lastDetailTier = meshDetail;
  }

  rig.bodyGroup.scale.set(1, morphs.height, 1);

  const shL = evaluateTorsoPoint(1.366, Math.PI * 0.5, morphs);
  const shR = evaluateTorsoPoint(1.366, -Math.PI * 0.5, morphs);
  rig.leftArmPivot.position.set(shL.x - 0.028, 1.366, -0.01);
  rig.rightArmPivot.position.set(shR.x + 0.028, 1.366, -0.01);
  const armScale = 0.94 + morphs.muscle * 0.24;
  rig.leftArmPivot.scale.set(armScale, 1, armScale);
  rig.rightArmPivot.scale.set(armScale, 1, armScale);

  const thighScale = morphs.thighs;
  rig.leftLegPivot.position.set(0.088 * morphs.hips, 0.815, -0.006);
  rig.rightLegPivot.position.set(-0.088 * morphs.hips, 0.815, -0.006);
  rig.leftLegPivot.scale.set(thighScale, 1, thighScale);
  rig.rightLegPivot.scale.set(thighScale, 1, thighScale);

  const isLow = meshDetail === 'low';
  const glossExtra = pcExtras ? pcExtras.skinGloss : 0;
  const skinMetal = race === 'cyber' ? 0.24 : 0.0;
  const skinSheen = isLow ? 0 : race === 'cyber' ? 0.14 : isCinema ? 0.44 + glossExtra * 0.18 : 0.22;
  const skinCoat = isLow
    ? 0
    : race === 'cyber'
      ? 0.42 + glossExtra * 0.22
      : isCinema
        ? 0.01 + glossExtra * 0.14
        : 0.0;
  const skinEnv = isLow ? 0.30 : isCinema ? 0.56 + (pcExtras ? pcExtras.shadowBoost * 0.12 : 0) : 0.42;

  for (const sm of [rig.skinMaterial, rig.faceSkinMaterial, rig.torsoSkinMaterial]) {
    sm.roughness = Math.max(
      0.38,
      style.skinRoughness + (isCinema ? 0.08 - glossExtra * 0.14 : 0.14),
    );
    sm.metalness = skinMetal;
    sm.sheen = skinSheen;
    sm.clearcoat = skinCoat;
    sm.clearcoatRoughness = Math.max(0.26, 0.48 - glossExtra * 0.14);
    const nAmt = sm === rig.faceSkinMaterial ? (isCinema ? 0.26 : 0.14) : isCinema ? 0.42 : 0.20;
    sm.normalScale.set(nAmt, nAmt);
    sm.envMapIntensity = skinEnv;
  }

  const os = style.outfitStyle;
  const outMetal =
    os === 'cyber' ? 0.65 : os === 'armor' ? 0.38 : os === 'catsuit' ? 0.18 : os === 'secondskin' ? 0.14 : 0.04;
  const outRough =
    os === 'catsuit'
      ? 0.22
      : os === 'secondskin'
        ? 0.28
        : os === 'cyber'
          ? 0.28
          : os === 'corset'
            ? 0.38
            : os === 'tshirt'
              ? 0.88
              : os === 'sporttop' || os === 'croptop'
                ? 0.68
                : 0.48;
  const outSheen = isLow
    ? 0
    : os === 'tunic' || os === 'corset' || os === 'dress'
      ? 0.78
      : os === 'tshirt'
        ? 0.45
        : isCinema
          ? 0.34
          : 0.15;
  const outCoat = isLow
    ? 0
    : os === 'catsuit'
      ? 0.65
      : os === 'secondskin'
        ? 0.42
        : os === 'bodysuit' || os === 'cyber'
          ? isCinema
            ? 0.22
            : 0.08
          : os === 'corset'
            ? 0.16
            : 0.0;
  const outEnv = isLow ? 0.28 : isCinema ? 0.82 : 0.54;
  const sheenTint = new THREE.Color(style.outfitColor).lerp(
    new THREE.Color(style.accentColor),
    os === 'tunic' || os === 'corset' || os === 'dress' ? 0.35 : 0.08,
  );
  const outNorm =
    os === 'bodysuit' || os === 'secondskin' || os === 'catsuit'
      ? isCinema
        ? 0.42
        : 0.22
      : isCinema
        ? 0.90
        : 0.48;

  for (const om of [rig.outfitMaterial, rig.outfitTorsoMaterial]) {
    om.metalness = outMetal;
    om.roughness = outRough;
    om.sheen = outSheen;
    om.clearcoat = outCoat;
    om.sheenColor.copy(sheenTint);
    om.normalScale.set(outNorm, outNorm);
    om.envMapIntensity = outEnv;
  }

  // Sleeve, wrist cuff & thigh coverage
  const showSleeves = os === 'tshirt';
  rig.leftSleeve.visible = showSleeves;
  rig.rightSleeve.visible = showSleeves;

  const showCuffs = os === 'armor' || os === 'demon' || os === 'cyber' || os === 'survivor';
  rig.leftCuff.visible = showCuffs;
  rig.rightCuff.visible = showCuffs;

  const showFullLegs = os === 'catsuit';
  const showShorts = os === 'sporttop' || os === 'secondskin' || os === 'croptop';
  const showLegCover = showFullLegs || showShorts;
  rig.leftLegCover.visible = showLegCover;
  rig.rightLegCover.visible = showLegCover;
  const legCoverYScale = showFullLegs ? 1.0 : os === 'sporttop' ? 0.46 : 0.34;
  rig.leftLegCover.scale.set(1, legCoverYScale, 1);
  rig.rightLegCover.scale.set(1, legCoverYScale, 1);

  for (const bt of rig.bootTrims) {
    bt.visible = os !== 'tshirt' && os !== 'sporttop';
  }

  rig.accentMaterial.color.set(style.accentColor);
  rig.accentMaterial.emissive.set(
    race === 'cyber' || race === 'demon' ? style.accentColor : '#000000',
  );
  rig.accentMaterial.emissiveIntensity =
    race === 'cyber' ? 0.95 : race === 'demon' ? 0.55 : 0;

  rig.hairMaterial.roughness = isCinema ? 0.40 : 0.50;
  rig.hairMaterial.sheen = isLow ? 0 : isCinema ? 0.85 : 0.65;
  rig.hairMaterial.sheenRoughness = 0.36;
  rig.hairMaterial.normalScale.set(isCinema ? 0.36 : 0.20, isCinema ? 0.36 : 0.20);
  rig.hairStrandMaterial.roughness = rig.hairMaterial.roughness;
  rig.hairStrandMaterial.sheen = rig.hairMaterial.sheen;
  rig.hairStrandMaterial.sheenRoughness = rig.hairMaterial.sheenRoughness;
  rig.hairStrandMaterial.normalScale.copy(rig.hairMaterial.normalScale);
  rig.hairStrandMaterial.sheenColor.set(style.hairColor).offsetHSL(0, 0.06, 0.24);

  rig.lipMaterial.color.set(style.lipColor);
  rig.lipMaterial.clearcoat = isLow ? 0 : 0.62;
  rig.nailMaterial.color.set(style.lipColor).lerp(new THREE.Color('#f7e8e4'), 0.45);
  rig.eyeMaterial.emissive.set(style.eyeColor);
  rig.eyeMaterial.emissiveIntensity = style.eyeGlow * 0.32;

  populateOutfitTrims(rig.trimGroup, morphs, style.outfitStyle, rig.accentMaterial, rig.outfitMaterial);
  populateHairGroup(rig.hairGroup, style.hairStyle, rig.hairStrandMaterial, rig.accentMaterial, isHighTier);

  // Accessories visibility
  rig.hornsGroup.visible = style.accessories.horns;
  rig.wingsGroup.visible = style.accessories.wings;
  rig.fangsGroup.visible = style.accessories.fangs;
  rig.tusksGroup.visible = style.accessories.tusks;
  rig.visorGroup.visible = style.accessories.cyberVisor;

  // Sculpted human ears always visible; elongated/pointed when pointedEars active
  rig.leftEar.visible = true;
  rig.rightEar.visible = true;
  const earScale = style.accessories.pointedEars ? 1.65 : 0.82;
  rig.leftEar.scale.set(1, earScale, 1);
  rig.rightEar.scale.set(1, earScale, 1);
}

export interface GrabOffsets {
  bustL: [number, number, number];
  bustR: [number, number, number];
  gluteL: [number, number, number];
  gluteR: [number, number, number];
}

const ZERO_GRAB: GrabOffsets = {
  bustL: [0, 0, 0],
  bustR: [0, 0, 0],
  gluteL: [0, 0, 0],
  gluteR: [0, 0, 0],
};

function clampGrab(v: number, limit = 0.036): number {
  return Math.max(-limit, Math.min(limit, v));
}

function applyDeformationToMesh(
  data: DeformableMeshData,
  soft: SoftBodyState,
  posePushUp = 0,
  grab: GrabOffsets = ZERO_GRAB,
): void {
  const posAttr = data.mesh.geometry.attributes.position as THREE.BufferAttribute;
  const arr = posAttr.array as Float32Array;
  const base = data.basePos;
  const wBL = data.bustLWeight;
  const wBR = data.bustRWeight;
  const wGL = data.gluteLWeight;
  const wGR = data.gluteRWeight;

  const blx = clampGrab(soft.bustL.pos.x - posePushUp * 0.011 + grab.bustL[0], 0.052);
  const bly = clampGrab(soft.bustL.pos.y + posePushUp * 0.016 + grab.bustL[1], 0.052);
  const blz = clampGrab(soft.bustL.pos.z + posePushUp * 0.014 + grab.bustL[2], 0.052);
  const brx = clampGrab(soft.bustR.pos.x + posePushUp * 0.011 + grab.bustR[0], 0.052);
  const bry = clampGrab(soft.bustR.pos.y + posePushUp * 0.016 + grab.bustR[1], 0.052);
  const brz = clampGrab(soft.bustR.pos.z + posePushUp * 0.014 + grab.bustR[2], 0.052);

  const glx = clampGrab(soft.gluteL.pos.x + grab.gluteL[0], 0.048);
  const gly = clampGrab(soft.gluteL.pos.y + grab.gluteL[1], 0.048);
  const glz = clampGrab(soft.gluteL.pos.z + grab.gluteL[2], 0.048);
  const grx = clampGrab(soft.gluteR.pos.x + grab.gluteR[0], 0.048);
  const gry = clampGrab(soft.gluteR.pos.y + grab.gluteR[1], 0.048);
  const grz = clampGrab(soft.gluteR.pos.z + grab.gluteR[2], 0.048);

  const cohesive = (w: number): number => {
    if (w <= 0) return 0;
    const u = Math.min(1, w * 1.45);
    return u * (2 - u);
  };

  const count = wBL.length;
  for (let i = 0; i < count; i++) {
    const wl = wBL[i];
    const wr = wBR[i];
    const wgl = wGL[i];
    const wgr = wGR[i];
    const i3 = i * 3;
    if (wl === 0 && wr === 0 && wgl === 0 && wgr === 0) {
      arr[i3] = base[i3];
      arr[i3 + 1] = base[i3 + 1];
      arr[i3 + 2] = base[i3 + 2];
    } else {
      const cBL = cohesive(wl);
      const cBR = cohesive(wr);
      const cGL = cohesive(wgl);
      const cGR = cohesive(wgr);
      arr[i3] = base[i3] + cBL * blx + cBR * brx + cGL * glx + cGR * grx;
      arr[i3 + 1] = base[i3 + 1] + cBL * bly + cBR * bry + cGL * gly + cGR * gry;
      arr[i3 + 2] = base[i3 + 2] + cBL * blz + cBR * brz + cGL * glz + cGR * grz;
    }
  }
  posAttr.needsUpdate = true;
  data.mesh.geometry.computeVertexNormals();
}

export function applySoftBodyToRig(
  rig: CharacterRig,
  soft: SoftBodyState,
  posePushUp = 0,
  grab: GrabOffsets = ZERO_GRAB,
): void {
  applyDeformationToMesh(rig.torsoDeformable, soft, posePushUp, grab);
  applyDeformationToMesh(rig.outfitDeformable, soft, posePushUp, grab);

  rig.hairGroup.rotation.x = THREE.MathUtils.clamp(-soft.hair.pos.z * 1.4, -0.25, 0.25);
  rig.hairGroup.rotation.z = THREE.MathUtils.clamp(soft.hair.pos.x * 1.8, -0.28, 0.28);
}

/**
 * Smoothly blends skeletal pose angles + idle breathing + physics twist/bounce.
 */
export function applyPoseToRig(
  rig: CharacterRig,
  pose: PoseId,
  soft: SoftBodyState,
  time: number,
  dt: number,
  isSoftwareGl: boolean,
): void {
  const k = isSoftwareGl ? 1 : 1 - Math.exp(-8 * dt);

  let lArmX = 0.05, lArmY = 0, lArmZ = 0.22;
  let rArmX = 0.05, rArmY = 0, rArmZ = -0.22;
  let lForeX = -0.18, lForeY = 0, lForeZ = 0;
  let rForeX = -0.18, rForeY = 0, rForeZ = 0;
  let lLegX = 0, lLegZ = 0.05, rLegX = 0, rLegZ = -0.05;
  let lKneeX = 0, rKneeX = 0;
  let headX = 0, headY = 0, bodyYOffset = 0, bodyTiltZ = 0, bodyPitchX = 0, hipTwistY = 0;

  if (pose === 'crossedArms') {
    lArmX = -0.64; lArmY = -0.20; lArmZ = 0.08;
    lForeX = -0.32; lForeY = -0.22; lForeZ = -1.36;
    rArmX = -0.74; rArmY = 0.22; rArmZ = -0.08;
    rForeX = -0.32; rForeY = 0.22; rForeZ = 1.36;
    lLegX = -0.06; lLegZ = 0.07; lKneeX = 0.08;
    rLegX = 0.04; rLegZ = -0.03; rKneeX = 0;
    headX = -0.04; headY = -0.10;
    bodyTiltZ = 0.032;
  } else if (pose === 'handsOnHips') {
    lArmX = -0.08; lArmY = 0.16; lArmZ = 0.56;
    lForeX = -0.24; lForeY = 0; lForeZ = -1.22;
    rArmX = -0.08; rArmY = -0.16; rArmZ = -0.56;
    rForeX = -0.24; rForeY = 0; rForeZ = 1.22;
    lLegX = -0.08; lLegZ = 0.08; lKneeX = 0.1;
    rLegX = 0.05; rLegZ = -0.03; rKneeX = 0;
    headX = -0.03; headY = 0.1;
    bodyTiltZ = -0.036;
  } else if (pose === 'walk') {
    const w = time * 4.4;
    const stride = Math.sin(w);
    const bob = Math.abs(Math.cos(w));
    lLegX = stride * 0.42;
    rLegX = -stride * 0.42;
    lKneeX = Math.max(0, -Math.cos(w - 0.35)) * 0.62;
    rKneeX = Math.max(0, Math.cos(w - 0.35)) * 0.62;
    lArmX = -stride * 0.34; lArmZ = 0.19; lForeX = -0.28 - Math.max(0, -stride) * 0.28;
    rArmX = stride * 0.34; rArmZ = -0.19; rForeX = -0.28 - Math.max(0, stride) * 0.28;
    bodyYOffset = bob * 0.026;
    bodyTiltZ = Math.sin(w) * 0.032;
    bodyPitchX = 0.04;
    hipTwistY = Math.sin(w) * 0.11;
    headY = -hipTwistY * 0.65;
  } else if (pose === 'run') {
    const r = time * 8.2;
    const stride = Math.sin(r);
    const bob = Math.abs(Math.cos(r));
    lLegX = stride * 0.78 - 0.12;
    rLegX = -stride * 0.78 - 0.12;
    lKneeX = Math.max(0.08, -Math.cos(r - 0.4) * 1.15);
    rKneeX = Math.max(0.08, Math.cos(r - 0.4) * 1.15);
    lArmX = -stride * 0.72 - 0.12; lArmZ = 0.22; lForeX = -1.32 - Math.max(0, -stride) * 0.18;
    rArmX = stride * 0.72 - 0.12; rArmZ = -0.22; rForeX = -1.32 - Math.max(0, stride) * 0.18;
    bodyYOffset = bob * 0.058;
    bodyTiltZ = Math.sin(r) * 0.038;
    bodyPitchX = 0.16;
    hipTwistY = Math.sin(r) * 0.15;
    headX = -0.11;
    headY = -hipTwistY * 0.55;
  } else if (pose === 'runway') {
    lArmX = -0.12; lArmZ = 0.34; lForeX = -0.68;
    rArmX = 0.08; rArmZ = -0.18; rForeX = -0.15;
    lLegX = -0.08; lLegZ = 0.06; lKneeX = 0.08;
    rLegX = 0.05; rLegZ = -0.02; rKneeX = 0;
    headY = -0.12;
    bodyTiltZ = 0.035;
  } else if (pose === 'playful') {
    lArmX = -0.35; lArmZ = 0.56; lForeX = -1.15;
    rArmX = 0.14; rArmZ = -0.28; rForeX = -0.45;
    lLegX = -0.12; lLegZ = 0.12; lKneeX = 0.18;
    rLegX = 0.04; rLegZ = -0.06;
    headX = -0.06; headY = 0.16;
    bodyTiltZ = -0.045;
  } else if (pose === 'combat') {
    lArmX = -0.65; lArmZ = 0.38; lForeX = -0.92;
    rArmX = -0.35; rArmZ = -0.48; rForeX = -0.78;
    lLegX = -0.22; lLegZ = 0.16; lKneeX = 0.28;
    rLegX = 0.16; rLegZ = -0.16; rKneeX = 0.14;
    headY = -0.18;
    bodyYOffset = -0.035;
  } else if (pose === 'levitate') {
    lArmX = -0.18; lArmZ = 0.58; lForeX = -0.32;
    rArmX = -0.18; rArmZ = -0.58; rForeX = -0.32;
    lLegX = 0.22; lLegZ = 0.08; lKneeX = 0.42;
    rLegX = 0.08; rLegZ = -0.08; rKneeX = 0.18;
    headX = -0.12;
    bodyYOffset = 0.22 + Math.sin(time * 1.4) * 0.055;
  }

  const breath = Math.sin(soft.breathPhase);
  lArmZ += breath * 0.015;
  rArmZ -= breath * 0.015;
  headX += breath * 0.02;

  const lerp = (a: number, b: number) => a + (b - a) * k;

  rig.leftArmPivot.rotation.x = lerp(rig.leftArmPivot.rotation.x, lArmX);
  rig.leftArmPivot.rotation.y = lerp(rig.leftArmPivot.rotation.y, lArmY);
  rig.leftArmPivot.rotation.z = lerp(rig.leftArmPivot.rotation.z, lArmZ);
  rig.rightArmPivot.rotation.x = lerp(rig.rightArmPivot.rotation.x, rArmX);
  rig.rightArmPivot.rotation.y = lerp(rig.rightArmPivot.rotation.y, rArmY);
  rig.rightArmPivot.rotation.z = lerp(rig.rightArmPivot.rotation.z, rArmZ);

  rig.leftForearmPivot.rotation.x = lerp(rig.leftForearmPivot.rotation.x, lForeX);
  rig.leftForearmPivot.rotation.y = lerp(rig.leftForearmPivot.rotation.y, lForeY);
  rig.leftForearmPivot.rotation.z = lerp(rig.leftForearmPivot.rotation.z, lForeZ);
  rig.rightForearmPivot.rotation.x = lerp(rig.rightForearmPivot.rotation.x, rForeX);
  rig.rightForearmPivot.rotation.y = lerp(rig.rightForearmPivot.rotation.y, rForeY);
  rig.rightForearmPivot.rotation.z = lerp(rig.rightForearmPivot.rotation.z, rForeZ);

  rig.leftLegPivot.rotation.x = lerp(rig.leftLegPivot.rotation.x, lLegX);
  rig.leftLegPivot.rotation.z = lerp(rig.leftLegPivot.rotation.z, lLegZ);
  rig.rightLegPivot.rotation.x = lerp(rig.rightLegPivot.rotation.x, rLegX);
  rig.rightLegPivot.rotation.z = lerp(rig.rightLegPivot.rotation.z, rLegZ);

  rig.leftKneePivot.rotation.x = lerp(rig.leftKneePivot.rotation.x, lKneeX);
  rig.rightKneePivot.rotation.x = lerp(rig.rightKneePivot.rotation.x, rKneeX);

  rig.headGroup.rotation.x = lerp(rig.headGroup.rotation.x, headX);
  rig.headGroup.rotation.y = lerp(rig.headGroup.rotation.y, headY);

  if (rig.wingsGroup.visible) {
    const flap = Math.sin(time * (pose === 'levitate' ? 2.6 : pose === 'run' ? 4.2 : 1.1)) * 0.14;
    rig.leftWingPivot.rotation.y = 0.22 + flap;
    rig.rightWingPivot.rotation.y = -0.22 - flap;
  }

  rig.bodyGroup.position.y = Math.max(0, bodyYOffset + Math.max(0, soft.bodyBounceY * 0.18));
  rig.bodyGroup.rotation.x = lerp(rig.bodyGroup.rotation.x, bodyPitchX);
  rig.bodyGroup.rotation.y = soft.bodyTwist + hipTwistY;
  rig.bodyGroup.rotation.z = lerp(rig.bodyGroup.rotation.z, bodyTiltZ + soft.bodyTiltZ);
}
