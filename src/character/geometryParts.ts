import * as THREE from 'three';
import type { HairStyleId, RaceId } from './types';

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Builds an anatomical female head mesh with cranium, cheekbones, orbital eye hollows,
 * integrated nose bridge & nostrils, Cupid's-bow mouth pillow, jawline, and chin.
 * Oriented so front face (+Z) aligns cleanly with UV (0.5, 0.5).
 */
export function buildSculptedHeadGeometry(highRes = true): THREE.BufferGeometry {
  const lonSegs = highRes ? 56 : 30;
  const latSegs = highRes ? 44 : 24;
  const geom = new THREE.SphereGeometry(1, lonSegs, latSegs);
  // Rotate -90 deg around Y so UV u=0.5 faces +Z dead-center
  geom.rotateY(-Math.PI / 2);

  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    let sx = 0.082;
    let sy = 0.106;
    let sz = 0.093;

    // Graceful tapered jaw & soft feminine chin
    if (y < 0.02) {
      const t = Math.min(1, (0.02 - y) / 1.02);
      sx *= 1 - 0.36 * Math.pow(t, 1.38);
      sz *= 1 - 0.16 * Math.pow(t, 1.55);
      sy *= 1.02;
    }

    let px = x * sx;
    let py = y * sy;
    let pz = z * sz;

    if (z > 0.10) {
      // Soft zygomatic cheekbone fullness
      const cheek =
        Math.exp(-Math.pow((y - 0.02) / 0.20, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.42) / 0.22, 2));
      pz += cheek * 0.0095;
      px += Math.sign(x) * cheek * 0.006;

      // Subtle brow ridge & smooth forehead
      const brow =
        Math.exp(-Math.pow((y - 0.28) / 0.12, 2)) *
        Math.exp(-Math.pow(x / 0.46, 2));
      pz += brow * 0.004;

      // Gentle orbital eye hollows
      const eyeSocket =
        Math.exp(-Math.pow((y - 0.12) / 0.13, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.31) / 0.145, 2));
      pz -= eyeSocket * 0.0065;

      // Crisp sculpted feminine nose bridge, defined tip & delicate nostrils
      const bridgeProfile =
        smoothstep(0.18, 0.00, y) * smoothstep(-0.22, -0.07, y);
      const bridgeWidth = Math.exp(-Math.pow(x / 0.068, 2));
      pz += bridgeProfile * bridgeWidth * 0.015;

      const tipBulge =
        Math.exp(-Math.pow((y + 0.13) / 0.065, 2)) *
        Math.exp(-Math.pow(x / 0.078, 2));
      pz += tipBulge * 0.0105;

      const alarWings =
        Math.exp(-Math.pow((y + 0.165) / 0.05, 2)) *
        Math.exp(-Math.pow((Math.abs(x) - 0.075) / 0.05, 2));
      pz += alarWings * 0.0046;
      px += Math.sign(x) * alarWings * 0.0022;

      // Soft mouth pillow closer to nose (balanced facial thirds)
      const muzzle =
        Math.exp(-Math.pow((y + 0.36) / 0.15, 2)) *
        Math.exp(-Math.pow(x / 0.24, 2));
      pz += muzzle * 0.0055;

      if (y < -0.50) {
        const chin =
          Math.exp(-Math.pow(x / 0.22, 2)) * smoothstep(-0.50, -0.88, y);
        pz += chin * 0.0095;
        py -= chin * 0.004;
      }
    }

    // Natural occipital curve at back of skull
    if (z < 0) {
      const occiput = Math.exp(-Math.pow((y - 0.12) / 0.44, 2));
      pz -= occiput * 0.012 * (-z);
    }

    pos.setXYZ(i, px, py, pz);
  }

  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds an anatomical slender neck column connecting cleanly from under the jaw down into the collar.
 */
export function buildNeckGeometry(highRes = true): THREE.BufferGeometry {
  const ySegs = highRes ? 16 : 8;
  const rSegs = highRes ? 28 : 16;
  const cols = rSegs + 1;
  const rows = ySegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);

  for (let i = 0; i <= ySegs; i++) {
    const t = i / ySegs; // 0 = top inside jaw (-0.044), 1 = base flared into collar (-0.174)
    const y = -0.044 - t * 0.130;
    const flare = Math.pow(Math.max(0, t - 0.45) / 0.55, 1.5);
    const rx = 0.036 + flare * 0.025;
    const rz = 0.039 + flare * 0.014;
    const zShift = -0.007 - t * 0.012;
    for (let j = 0; j <= rSegs; j++) {
      const u = j / rSegs;
      const theta = u * Math.PI * 2;
      const sterno = Math.abs(Math.sin(theta)) * Math.max(0, Math.cos(theta)) * 0.002 * (1 - flare);
      const idx = i * cols + j;
      positions[idx * 3] = Math.sin(theta) * (rx + sterno);
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = Math.cos(theta) * rz + zShift;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t;
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < ySegs; i++) {
    for (let j = 0; j < rSegs; j++) {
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
 * Builds sculpted Cupid's-bow upper lip and plush curved lower lip proportioned cleanly below nose.
 */
export function buildSculptedLipsGroup(lipMaterial: THREE.Material): THREE.Group {
  const grp = new THREE.Group();

  // Upper lip with subtle Cupid's bow dip at x=0 and tapered corners
  const upperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.021, -0.0415, 0.0802),
    new THREE.Vector3(-0.0076, -0.0378, 0.0892),
    new THREE.Vector3(0, -0.0394, 0.0902),
    new THREE.Vector3(0.0076, -0.0378, 0.0892),
    new THREE.Vector3(0.021, -0.0415, 0.0802),
  ]);
  const upperLip = new THREE.Mesh(
    buildTaperedTube(upperCurve, 22, 0.0046, 10, 0.24, 0.85, 0.34),
    lipMaterial,
  );
  grp.add(upperLip);

  // Full curved lower lip
  const lowerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.019, -0.0425, 0.0805),
    new THREE.Vector3(-0.0070, -0.0468, 0.0888),
    new THREE.Vector3(0, -0.0480, 0.0896),
    new THREE.Vector3(0.0070, -0.0468, 0.0888),
    new THREE.Vector3(0.019, -0.0425, 0.0805),
  ]);
  const lowerLip = new THREE.Mesh(
    buildTaperedTube(lowerCurve, 22, 0.0056, 10, 0.22, 0.90, 0.32),
    lipMaterial,
  );
  grp.add(lowerLip);

  return grp;
}

/**
 * Builds sculpted human or pointed fantasy ear with soft outer helix & lobe.
 */
export function buildSculptedEarMesh(
  isLeft: boolean,
  skinMaterial: THREE.Material,
): THREE.Mesh {
  const shape = new THREE.Shape();
  const s = isLeft ? 1 : -1;
  shape.moveTo(0, -0.018);
  shape.bezierCurveTo(s * 0.006, -0.024, s * 0.014, -0.012, s * 0.015, 0.006);
  shape.bezierCurveTo(s * 0.017, 0.022, s * 0.011, 0.032, s * 0.002, 0.026);
  shape.bezierCurveTo(-s * 0.004, 0.020, -s * 0.004, -0.008, 0, -0.018);

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0045,
    bevelEnabled: true,
    bevelThickness: 0.0028,
    bevelSize: 0.0026,
    bevelSegments: 2,
  });
  const mesh = new THREE.Mesh(geom, skinMaterial);
  mesh.position.set(s * 0.075, 0.004, -0.008);
  mesh.rotation.set(-0.08, s * 0.56, s * -0.14);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Builds an articulated hand (5 tapered fingers + thumb in PC/ultra mode; sleek palm silhouette on low mobile).
 */
export function buildHandGroup(
  isLeft: boolean,
  articulatedFingers: boolean,
  skinMaterial: THREE.Material,
  nailMaterial: THREE.Material,
): THREE.Group {
  const s = isLeft ? 1 : -1;
  const hand = new THREE.Group();

  // Seamless spherical wrist bridge joining forearm cleanly into palm
  const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.019, 14, 12), skinMaterial);
  wrist.scale.set(0.95, 1.0, 0.90);
  wrist.castShadow = true;
  hand.add(wrist);

  // Contoured anatomical palm
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.025, 16, 12), skinMaterial);
  palm.scale.set(0.64, 1.24, 0.92);
  palm.position.set(0, -0.023, 0.001);
  palm.castShadow = true;
  hand.add(palm);

  // Opposable thumb on forward (+Z) palm edge
  const thumbPivot = new THREE.Group();
  thumbPivot.position.set(-s * 0.006, -0.012, 0.019);
  thumbPivot.rotation.set(-0.52, s * 0.24, s * 0.26);
  const thumb1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0058, 0.026, 8), skinMaterial);
  thumb1.position.set(0, -0.012, 0);
  thumb1.castShadow = true;
  const thumbTip = new THREE.Mesh(new THREE.SphereGeometry(0.0058, 8, 8), skinMaterial);
  thumbTip.position.set(0, -0.025, 0);
  thumbPivot.add(thumb1, thumbTip);
  hand.add(thumbPivot);

  if (!articulatedFingers) {
    const mitt = new THREE.Mesh(new THREE.SphereGeometry(0.019, 12, 10), skinMaterial);
    mitt.scale.set(0.54, 1.42, 0.92);
    mitt.position.set(s * 0.002, -0.058, 0.001);
    mitt.rotation.z = s * 0.14;
    mitt.castShadow = true;
    hand.add(mitt);
    return hand;
  }

  // Four individually sculpted fingers with slight natural resting curl
  const fingerSpecs: { z: number; len: number; rad: number; curl: number }[] = [
    { z: 0.016, len: 0.052, rad: 0.0056, curl: 0.22 },
    { z: 0.0055, len: 0.058, rad: 0.0059, curl: 0.27 },
    { z: -0.0055, len: 0.053, rad: 0.0055, curl: 0.32 },
    { z: -0.0155, len: 0.043, rad: 0.0047, curl: 0.38 },
  ];

  for (const f of fingerSpecs) {
    const fPivot = new THREE.Group();
    fPivot.position.set(0, -0.049, f.z);
    fPivot.rotation.z = s * f.curl;

    const seg1Len = f.len * 0.56;
    const seg2Len = f.len * 0.44;
    const seg1 = new THREE.Mesh(
      new THREE.CylinderGeometry(f.rad, f.rad * 0.86, seg1Len, 8),
      skinMaterial,
    );
    seg1.position.set(0, -seg1Len * 0.5, 0);
    seg1.castShadow = true;
    fPivot.add(seg1);

    const midJoint = new THREE.Group();
    midJoint.position.set(0, -seg1Len, 0);
    midJoint.rotation.z = s * (f.curl * 0.85);
    const seg2 = new THREE.Mesh(
      new THREE.CylinderGeometry(f.rad * 0.85, f.rad * 0.68, seg2Len, 8),
      skinMaterial,
    );
    seg2.position.set(0, -seg2Len * 0.5, 0);
    seg2.castShadow = true;
    midJoint.add(seg2);

    const tip = new THREE.Mesh(new THREE.SphereGeometry(f.rad * 0.68, 8, 8), skinMaterial);
    tip.position.set(0, -seg2Len, 0);
    midJoint.add(tip);

    // Subtle manicured fingernail plate on dorsal finger tip
    const nail = new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.0072, f.rad * 1.15), nailMaterial);
    nail.position.set(-s * f.rad * 0.58, -seg2Len + 0.003, 0);
    midJoint.add(nail);

    fPivot.add(midJoint);
    hand.add(fPivot);
  }

  return hand;
}

/**
 * Builds sculpted curved demon/bat or translucent fairy wings.
 */
export function buildWingMesh(
  isLeft: boolean,
  race: RaceId,
  mat: THREE.Material,
  trimMat: THREE.Material,
): THREE.Group {
  const grp = new THREE.Group();
  const s = isLeft ? 1 : -1;

  const shape = new THREE.Shape();
  if (race === 'elf') {
    shape.moveTo(0, 0);
    shape.bezierCurveTo(s * 0.14, 0.18, s * 0.46, 0.28, s * 0.56, 0.1);
    shape.bezierCurveTo(s * 0.52, -0.02, s * 0.36, -0.08, s * 0.24, -0.06);
    shape.bezierCurveTo(s * 0.36, -0.18, s * 0.28, -0.34, s * 0.12, -0.32);
    shape.bezierCurveTo(s * 0.05, -0.22, s * 0.02, -0.08, 0, 0);
  } else {
    shape.moveTo(0, 0);
    shape.bezierCurveTo(s * 0.16, 0.22, s * 0.38, 0.36, s * 0.62, 0.22);
    shape.bezierCurveTo(s * 0.48, 0.12, s * 0.42, 0.02, s * 0.48, -0.08);
    shape.bezierCurveTo(s * 0.34, -0.06, s * 0.26, -0.14, s * 0.28, -0.24);
    shape.bezierCurveTo(s * 0.16, -0.16, s * 0.08, -0.18, 0, -0.22);
    shape.closePath();
  }

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  const mesh = new THREE.Mesh(extrude, mat);
  mesh.castShadow = true;
  mesh.rotation.y = s * -0.38;
  grp.add(mesh);

  const boneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0.006),
    new THREE.Vector3(s * 0.22, race === 'elf' ? 0.14 : 0.22, -0.06),
    new THREE.Vector3(s * 0.52, race === 'elf' ? 0.12 : 0.22, -0.18),
  ]);
  const boneGeom = new THREE.TubeGeometry(boneCurve, 12, 0.011, 8, false);
  const boneMesh = new THREE.Mesh(boneGeom, trimMat);
  grp.add(boneMesh);

  return grp;
}

/**
 * Generalized silky tapered tube with Frenet-aligned normals, root/tip taper, and vertex-color shading.
 */
function buildTaperedTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegs: number,
  baseRadius: number,
  radialSegs: number,
  tipScale = 0.08,
  flattenZ = 0.66,
  rootFraction = 0.72,
  shadeVariation = 1.0,
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const cols = radialSegs + 1;
  const rows = tubularSegs + 1;
  const positions = new Float32Array(cols * rows * 3);
  const colors = new Float32Array(cols * rows * 3);
  const uvs = new Float32Array(cols * rows * 2);
  const pt = new THREE.Vector3();
  const v = new THREE.Vector3();

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, pt);
    const rootEase =
      i === 0 ? 0.01 : rootFraction + (1 - rootFraction) * smoothstep(0.0, 0.14, t);
    const tipEase =
      i === tubularSegs ? 0.01 : Math.max(tipScale, Math.pow(1 - t, 0.62));
    const rad = baseRadius * rootEase * tipEase;
    const tone = (0.58 + 0.46 * smoothstep(0.04, 0.72, t)) * shadeVariation;

    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cx = Math.cos(theta) * rad;
      const sy = Math.sin(theta) * rad * flattenZ;
      v.copy(pt).addScaledVector(N, cx).addScaledVector(B, sy);
      const idx = i * cols + j;
      positions[idx * 3] = v.x;
      positions[idx * 3 + 1] = v.y;
      positions[idx * 3 + 2] = v.z;
      colors[idx * 3] = tone;
      colors[idx * 3 + 1] = tone;
      colors[idx * 3 + 2] = tone;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = t;
    }
  }

  const indices: number[] = [];
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * cols + j;
      const b = (i + 1) * cols + j;
      const c = (i + 1) * cols + j + 1;
      const d = i * cols + j + 1;
      indices.push(a, d, b, b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function buildTaperedHairTube(
  curve: THREE.CatmullRomCurve3,
  tubularSegs: number,
  baseRadius: number,
  radialSegs: number,
  tipScale = 0.08,
  flattenZ = 0.66,
  shadeVariation = 1.0,
): THREE.BufferGeometry {
  return buildTaperedTube(
    curve,
    tubularSegs,
    baseRadius,
    radialSegs,
    tipScale,
    flattenZ,
    0.72,
    shadeVariation,
  );
}

/**
 * Rebuilds voluminous layered, combed hair locks inside hairGroup (higher strand density & wisps in PC mode).
 */
export function populateHairGroup(
  hairGroup: THREE.Group,
  style: HairStyleId,
  hairMat: THREE.Material,
  accentMat: THREE.Material,
  highRes = true,
): void {
  while (hairGroup.children.length > 0) {
    const child = hairGroup.children[0] as THREE.Mesh;
    hairGroup.remove(child);
    if (child.geometry) child.geometry.dispose();
  }

  // Tilted parted crown cap wrapping skull cleanly without horizontal bowl-cut line on forehead
  const capGeom = new THREE.SphereGeometry(
    0.095,
    highRes ? 42 : 24,
    highRes ? 28 : 18,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.48,
  );
  capGeom.scale(0.95, 1.12, 1.06);
  const cap = new THREE.Mesh(capGeom, hairMat);
  cap.position.set(0, 0.015, -0.016);
  cap.rotation.x = -0.58;
  cap.castShadow = true;
  hairGroup.add(cap);

  const backShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.093, highRes ? 28 : 18, highRes ? 20 : 14),
    hairMat,
  );
  backShell.scale.set(0.96, 1.12, 0.92);
  backShell.position.set(0, 0.008, -0.044);
  backShell.castShadow = true;
  hairGroup.add(backShell);

  // Flush parted curtain bangs + delicate temple wisps framing face without stiff top loops
  for (const s of [-1, 1]) {
    const bangCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.002, 0.104, 0.042),
      new THREE.Vector3(s * 0.036, 0.088, 0.068),
      new THREE.Vector3(s * 0.072, 0.042, 0.062),
      new THREE.Vector3(s * 0.086, -0.035, 0.046),
      new THREE.Vector3(s * 0.090, style === 'bob' ? -0.115 : -0.255, 0.022),
    ]);
    const r = style === 'mohawk' ? 0.008 : 0.020;
    const mesh = new THREE.Mesh(
      buildTaperedHairTube(bangCurve, highRes ? 24 : 16, r, highRes ? 12 : 8, 0.10, 0.48),
      hairMat,
    );
    mesh.castShadow = true;
    hairGroup.add(mesh);

    if (style !== 'mohawk') {
      const sideCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.034, 0.096, 0.020),
        new THREE.Vector3(s * 0.082, 0.022, 0.012),
        new THREE.Vector3(s * 0.098, -0.115, -0.012),
        new THREE.Vector3(s * 0.108, style === 'bob' ? -0.138 : -0.275, -0.026),
      ]);
      const sideMesh = new THREE.Mesh(
        buildTaperedHairTube(sideCurve, highRes ? 22 : 14, 0.022, highRes ? 12 : 8, 0.12, 0.52, 0.94),
        hairMat,
      );
      sideMesh.castShadow = true;
      hairGroup.add(sideMesh);

      if (highRes) {
        const wispCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.016, 0.098, 0.056),
          new THREE.Vector3(s * 0.058, 0.058, 0.068),
          new THREE.Vector3(s * 0.075, -0.028, 0.056),
          new THREE.Vector3(s * 0.082, -0.132, 0.036),
        ]);
        const wisp = new THREE.Mesh(
          buildTaperedHairTube(wispCurve, 18, 0.012, 8, 0.08, 0.46, 1.06),
          hairMat,
        );
        wisp.castShadow = true;
        hairGroup.add(wisp);
      }
    }
  }

  if (style === 'waves' || style === 'long') {
    const length = style === 'long' ? -0.54 : -0.36;
    const strands = highRes ? 34 : 15;
    for (let i = 0; i < strands; i++) {
      const f = i / (strands - 1) - 0.5;
      const sx = f * 0.21;
      const waveAmp = style === 'waves' ? 0.024 : 0.010;
      const tipDrift = ((i % 5) - 2) * 0.008;
      const depthLayer = i % 2 === 0 ? -0.006 : 0.008;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.50, 0.094, -0.068 + depthLayer * 0.5),
        new THREE.Vector3(sx * 0.90, -0.028, -0.112 + depthLayer),
        new THREE.Vector3(sx * 1.12 + waveAmp * (i % 2 === 0 ? 1 : -1), length * 0.40, -0.130 + depthLayer),
        new THREE.Vector3(sx * 1.24 - waveAmp * (i % 2 === 0 ? 1 : -1), length * 0.74, -0.116 + depthLayer),
        new THREE.Vector3(sx * 1.10 + tipDrift, length - Math.abs(f) * 0.045, -0.092 + depthLayer),
      ]);
      const rad = highRes ? 0.020 : 0.025;
      const mesh = new THREE.Mesh(
        buildTaperedHairTube(
          curve,
          highRes ? 24 : 16,
          rad,
          highRes ? 10 : 8,
          0.10,
          0.54,
          i % 3 === 0 ? 1.07 : i % 2 === 0 ? 0.95 : 0.86,
        ),
        hairMat,
      );
      mesh.castShadow = true;
      hairGroup.add(mesh);
    }
  } else if (style === 'ponytail') {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0085, 8, 18), accentMat);
    tie.position.set(0, 0.068, -0.112);
    tie.rotation.x = 0.5;
    hairGroup.add(tie);
    const strands = highRes ? 19 : 10;
    for (let i = 0; i < strands; i++) {
      const f = (i / (strands - 1) - 0.5) * 0.064;
      const zLayer = ((i % 3) - 1) * 0.009;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(f * 0.35, 0.072, -0.112),
        new THREE.Vector3(f * 1.05, 0.056, -0.198 + zLayer),
        new THREE.Vector3(f * 1.48, -0.125, -0.228 + zLayer),
        new THREE.Vector3(f * 0.92, -0.37, -0.184 + zLayer),
      ]);
      const mesh = new THREE.Mesh(
        buildTaperedHairTube(curve, highRes ? 20 : 14, highRes ? 0.019 : 0.023, 9, 0.12, 0.60, i % 2 === 0 ? 1.05 : 0.90),
        hairMat,
      );
      mesh.castShadow = true;
      hairGroup.add(mesh);
    }
  } else if (style === 'bob') {
    const strands = highRes ? 28 : 15;
    for (let i = 0; i < strands; i++) {
      const f = i / (strands - 1) - 0.5;
      const a = f * Math.PI * 1.18;
      const sx = Math.sin(a) * 0.098;
      const sz = -Math.cos(a) * 0.106;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx * 0.80, 0.065, sz * 0.80),
        new THREE.Vector3(sx * 1.12, -0.022, sz * 1.06),
        new THREE.Vector3(sx * 0.96, -0.132, sz * 0.90),
      ]);
      const mesh = new THREE.Mesh(
        buildTaperedHairTube(curve, highRes ? 18 : 12, highRes ? 0.020 : 0.025, 9, 0.20, 0.54, i % 2 === 0 ? 1.04 : 0.90),
        hairMat,
      );
      mesh.castShadow = true;
      hairGroup.add(mesh);
    }
  } else if (style === 'braid') {
    const braidNodes = highRes ? 18 : 12;
    for (let i = 0; i < braidNodes; i++) {
      const t = i / (braidNodes - 1);
      const y = 0.02 - t * 0.49;
      const z = -0.125 - Math.sin(t * Math.PI) * 0.032;
      const x = (i % 2 === 0 ? -1 : 1) * 0.015 * (1 - t * 0.42);
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(0.030 * (1 - t * 0.52), 14, 12),
        hairMat,
      );
      bead.scale.set(1.12, 1.32, 0.88);
      bead.position.set(x, y, z);
      bead.castShadow = true;
      hairGroup.add(bead);
    }
    const clasp = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0055, 8, 14), accentMat);
    clasp.position.set(0, -0.34, -0.145);
    clasp.rotation.x = Math.PI / 2;
    hairGroup.add(clasp);
  } else if (style === 'mohawk') {
    const spikes = highRes ? 14 : 9;
    for (let i = 0; i < spikes; i++) {
      const t = i / (spikes - 1);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.115 - t * 0.055, 0.065 - t * 0.18),
        new THREE.Vector3(0, 0.182 - t * 0.088, 0.02 - t * 0.24),
        new THREE.Vector3(0, 0.155 - t * 0.15, -0.055 - t * 0.24),
      ]);
      const mesh = new THREE.Mesh(
        buildTaperedHairTube(curve, 16, 0.022 * (1 - t * 0.2), 9, 0.22, 0.62, i % 2 === 0 ? 1.04 : 0.90),
        hairMat,
      );
      mesh.castShadow = true;
      hairGroup.add(mesh);
    }
  }
}
