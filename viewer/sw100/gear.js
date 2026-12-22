// SW-100 cup-type strain wave gear, built from code. Every dimension comes from data.json, which model.py and
// analysis.py write (millimetres, input along +z, tooth band z 0..B, cup toward +z).
// One input: the wave-generator angle wg. The flexspline turns -wg/100 (circular spline fixed); its tooth band takes
// the radial wave w = E*w0*cos 2(θ - wg), fading linearly to 0 at the diaphragm (coning). E = 1 is true scale.
import * as THREE from 'three';
import {HOT} from '../draw.js';
import {clamp, ease} from '../ease.js';
import {fillCuts} from '../section.js';
import {addEdges, lineMaterial} from '../stage.js';
import D from './data.json';

export {D};
const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
export const P = D.P;
export const RATIO = D.RATIO;

// ------------------------------------------------------------ geometry
const W0 = D.W0;
const NA = D.ZF * 8; // samples round the flexspline
const fsTooth = (a) => D.A * Math.cos(D.ZF * a);
const cone = (z) => clamp((D.Z_DIA - z) / (D.Z_DIA - D.B), 0, 1);
const HUB_R = P.fs_hub_d / 2;
const ZHUB = D.L_CUP + P.fs_hub_t;
const TW = P.fs_wall_thickness;
// the cup's half profile, open end first: [r, z, toothed]
const FS_PROFILE = [
  [[D.R_FS_IN, 0, 0], [D.RF, 0, 1]],
  [[D.RF, 0, 1], [D.RF, D.B, 1]],
  [[D.RF, D.B, 1], [D.R_WALL, D.B, 0]],
  [[D.R_WALL, D.B, 0], [D.R_WALL, D.L_CUP, 0]],
  [[D.R_WALL, D.L_CUP, 0], [HUB_R, D.L_CUP, 0]],
  [[HUB_R, D.L_CUP, 0], [HUB_R, ZHUB, 0]],
  [[HUB_R, ZHUB, 0], [4.5, ZHUB, 0]],
  [[4.5, ZHUB, 0], [4.5, D.Z_DIA, 0]],
  [[4.5, D.Z_DIA, 0], [D.R_WALL - TW, D.Z_DIA, 0]],
  [[D.R_WALL - TW, D.Z_DIA, 0], [D.R_WALL - TW, D.B, 0]],
  [[D.R_WALL - TW, D.B, 0], [D.R_FS_IN, D.B, 0]],
  [[D.R_FS_IN, D.B, 0], [D.R_FS_IN, 0, 0]],
];
function buildFlexspline(mat, line) {
  const nv = FS_PROFILE.length * 2 * (NA + 1);
  const pos = new Float32Array(nv * 3);
  const idx = [];
  FS_PROFILE.forEach((_, s) => {
    const o = s * 2 * (NA + 1);
    for (let i = 0; i < NA; i++) {
      const a = o + i;
      const b = o + i + 1;
      const c = o + NA + 1 + i;
      const d = o + NA + 1 + i + 1;
      idx.push(a, c, b, b, c, d);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  const mesh = new THREE.Mesh(g, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  // drawing lines along the cup's corners: the same vertices, so they flex with it
  const rings = [0, 2, 10, 12, 14].flatMap((row) => Array.from({length: NA}, (_, i) => [row * (NA + 1) + i, row * (NA + 1) + i + 1]).flat());
  const lines = new THREE.BufferGeometry();
  lines.setAttribute('position', g.attributes.position);
  lines.setIndex(rings);
  const rim = new THREE.LineSegments(lines, line);
  rim.frustumCulled = mesh.frustumCulled = false;
  mesh.add(rim);
  /** pose: wg and fs phase in radians, E = deflection scale */
  mesh.userData.pose = (wg, ph, E) => {
    let k = 0;
    FS_PROFILE.forEach((seg) => {
      for (const [r0, z, tooth] of seg) {
        const cz = cone(z);
        for (let i = 0; i <= NA; i++) {
          const a = (TAU * i) / NA; // material angle on the flexspline
          const th = a + ph; // world angle
          const r = r0 + (tooth ? fsTooth(a) : 0) + E * W0 * Math.cos(2 * (th - wg)) * cz;
          pos[k++] = r * Math.cos(th);
          pos[k++] = r * Math.sin(th);
          pos[k++] = z;
        }
      }
    });
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
  };
  return mesh;
}
const curve = (fn, n, P0 = THREE.Shape, rev = false) => {
  const p = new P0();
  for (let i = 0; i <= n; i++) {
    const a = (TAU * (rev ? n - i : i)) / n;
    const r = fn(a);
    i ? p.lineTo(r * Math.cos(a), r * Math.sin(a)) : p.moveTo(r * Math.cos(a), r * Math.sin(a));
  }
  return p;
};
const ext = (shape, z0, h, seg = 64) => {
  const g = new THREE.ExtrudeGeometry(shape, {depth: h, bevelEnabled: false, curveSegments: seg});
  g.translate(0, 0, z0);
  return g;
};
function buildCS(mat) {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, P.cs_od / 2, 0, TAU, false);
  sh.holes.push(curve((a) => D.RC + D.A * Math.cos(D.ZC * a), D.ZC * 8, THREE.Path, true));
  for (let k = 0; k < P.cs_bolts; k++) {
    const a = (TAU * (k + 0.5)) / P.cs_bolts;
    const h = new THREE.Path();
    h.absarc((P.cs_bolt_pcd / 2) * Math.cos(a), (P.cs_bolt_pcd / 2) * Math.sin(a), P.cs_bolt_d / 2, 0, TAU, true);
    sh.holes.push(h);
  }
  const m = new THREE.Mesh(ext(sh, -1, P.cs_width, 96), mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** wave generator in its own frame (major axis on +x) for deflection scale E: cam, inner race, outer race */
function wgGeos(E) {
  const w = (a) => E * W0 * Math.cos(2 * a);
  const cam = new THREE.Shape();
  const cp = curve((a) => D.R_CAM + w(a), 360);
  cam.curves = cp.curves;
  const bore = new THREE.Path();
  bore.absarc(0, 0, P.shaft_d / 2, 0, TAU, true);
  cam.holes.push(bore);
  const ring = (r0, r1) => {
    const s = curve((a) => r1 + w(a), 360);
    s.holes.push(curve((a) => r0 + w(a), 360, THREE.Path, true));
    return ext(s, D.Z_B0, D.BW, 360);
  };
  return {cam: ext(cam, D.Z_B0, D.BW, 360), ir: ring(D.R_CAM + 0.01, D.R_IR_OUT), or: ring(D.R_OR_IN, D.R_FS_IN - 0.01)};
}

// ------------------------------------------------------------ the parts, posed from one angle
/** how far each group stands off along the axis when taken apart by ex (0..1) */
export const apart = (ex) => ({cup: 58 * ease(ex / 0.7), generator: -44 * ease((ex - 0.2) / 0.8), shaft: -86 * ease((ex - 0.2) / 0.8)});

export function buildGear() {
  const root = new THREE.Group();
  const steel = (o) => new THREE.MeshStandardMaterial({side: THREE.DoubleSide, ...o});
  const M = {
    cs: steel({color: '#4b505a', roughness: 0.42, metalness: 0.6}),
    fs: steel({color: '#d3d6da', roughness: 0.28, metalness: 1, envMapIntensity: 0.9}),
    cam: steel({color: '#d9481c', roughness: 0.4, metalness: 0.45}),
    race: steel({color: '#b9bec4', roughness: 0.3, metalness: 1}),
    ball: steel({color: '#eef0f2', roughness: 0.12, metalness: 1}),
    shaft: steel({color: '#8d939a', roughness: 0.35, metalness: 1}),
  };
  const mark = new THREE.MeshBasicMaterial({color: HOT, side: THREE.DoubleSide, toneMapped: false});
  const lightLine = lineMaterial('#9aa1ab', 0.6);
  const darkLine = lineMaterial('#23272d', 0.5);
  const cut = [...Object.values(M), lightLine, darkLine];
  const HALF = [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)];

  const cs = buildCS(M.cs);
  const fs = buildFlexspline(M.fs, darkLine);
  root.add(cs, fs);

  // the wave generator is rebuilt whenever the drawn deflection changes
  const wg = new THREE.Group();
  root.add(wg);
  const turning = {cam: new THREE.Mesh(undefined, M.cam), ir: new THREE.Mesh(undefined, M.race), or: new THREE.Mesh(undefined, M.race)};
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(9, 9, 6, 64).rotateX(Math.PI / 2).translate(0, 0, D.Z_B0 - 3), M.cam);
  for (const m of [...Object.values(turning), boss]) {
    m.castShadow = m.receiveShadow = true;
    wg.add(m);
  }
  const outline = new THREE.LineSegments(new THREE.BufferGeometry(), darkLine);
  wg.add(outline);
  let drawn = -1;
  const deflect = (E) => {
    if (Math.abs(E - drawn) < 0.02) return;
    drawn = E;
    const geos = wgGeos(E);
    for (const k in geos) {
      turning[k].geometry.dispose();
      turning[k].geometry = geos[k];
    }
    const pts = [];
    const at = (r0, a) => {
      const r = r0 + E * W0 * Math.cos(2 * a);
      return [r * Math.cos(a), r * Math.sin(a)];
    };
    for (const r0 of [D.R_CAM, D.R_IR_OUT, D.R_OR_IN, D.R_FS_IN - 0.01]) {
      for (let i = 0; i < 180; i++) for (const z of [D.Z_B0, D.Z_B0 + D.BW]) pts.push(...at(r0, (TAU * i) / 180), z, ...at(r0, (TAU * (i + 1)) / 180), z);
    }
    outline.geometry.dispose();
    outline.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  };

  const ballSet = new THREE.Group();
  root.add(ballSet);
  const ball = new THREE.SphereGeometry(P.ball_d / 2 - 0.02, 20, 14);
  const balls = Array.from({length: P.ball_count}, () => {
    const b = new THREE.Mesh(ball, M.ball);
    b.castShadow = true;
    ballSet.add(b);
    return b;
  });

  const shaft = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(P.shaft_d / 2, P.shaft_d / 2, 30 + D.Z_B0 + D.BW, 48).rotateX(Math.PI / 2).translate(0, 0, (-30 + D.Z_B0 + D.BW) / 2), M.shaft);
  bar.castShadow = bar.receiveShadow = true;
  const inMark = new THREE.Mesh(new THREE.CircleGeometry(1.1, 20), mark);
  inMark.position.set(0, 2.4, -30.05);
  inMark.rotation.y = Math.PI;
  shaft.add(bar, inMark);
  const outMark = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 6), mark);
  root.add(shaft, outMark);

  // cut open, every part shows its own section; the shaft comes last because it runs through the boss
  const sheet = new THREE.PlaneGeometry(260, 80).rotateY(Math.PI / 2).translate(0, 0, -5);
  const fills = [
    [[cs], '#4f5a6e'],
    [[fs], '#7f97b2'],
    [[turning.cam, boss], '#e2703f'],
    [[turning.ir, turning.or], '#aab1bb'],
    [balls, '#dde1e6'],
    [[bar], '#6a7382'],
  ].map(([solids, color]) => fillCuts(root, solids, [{plane: HALF[0], geometry: sheet}], color));

  addEdges(cs, () => lightLine);
  addEdges(shaft, (m) => (m === bar ? darkLine : null));
  addEdges(boss, () => darkLine);

  let opened = false;
  /** turn: wave generator, degrees; ex: taken apart 0..1; flex: 0 true scale .. 1 deflection drawn ×20; section: cut open */
  const pose = ({turn, ex, flex, section}) => {
    const a = turn * D2R;
    const out = -a / RATIO;
    const E = 1 + 19 * flex;
    const off = apart(ex);
    deflect(E);
    fs.userData.pose(a, out, E);
    fs.position.z = off.cup;
    wg.rotation.z = a;
    wg.position.z = ballSet.position.z = off.generator;
    balls.forEach((b, k) => {
      const t = (TAU * k) / P.ball_count + a / 2;
      const r = D.R_BALL + E * W0 * Math.cos(2 * (t - a));
      b.position.set(r * Math.cos(t), r * Math.sin(t), D.B / 2);
    });
    shaft.rotation.z = a;
    shaft.position.z = off.shaft;
    outMark.position.set(8.5 * Math.cos(out + Math.PI / 2), 8.5 * Math.sin(out + Math.PI / 2), ZHUB + 0.05 + off.cup);
    outMark.rotation.z = out;
    // flexed ×20 the teeth would push into the ring: it turns to glass while the deflection is exaggerated
    M.cs.transparent = flex > 0.01;
    M.cs.opacity = 1 - 0.8 * flex;
    M.cs.depthWrite = flex < 0.5;
    if (section !== opened) {
      opened = section;
      for (const m of cut) m.clippingPlanes = section ? HALF : null;
      for (const show of fills) show(section);
    }
  };
  return {root, pose};
}
