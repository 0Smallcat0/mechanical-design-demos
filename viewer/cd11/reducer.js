// The CD-11 reducer built from code, every dimension from reducer.py through kin.js (millimetres, axis +z, input end
// at z < 0): the pin housing with its 12 half-round grooves and 8 bolt holes, 12 ring pins, two cycloid discs from
// profile.py's 720 points with the Ø32 bearing bore and six Ø9 output-pin holes, the eccentric input shaft (Ø15,
// two Ø20 cams at +e and -e, keyway), two 6804 bearings (races and balls; the ball set is schematic), the output
// flange (Ø72 x 6, Ø20 shaft, six Ø6 pins on PCD 50) and the two end covers. update(th, ops) poses everything for
// crank angle th from kin.pose(); ops sets the cutaway, the exploded view, the force arrows and the markers.
import * as THREE from 'three';
import {toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {e, N, NW, P, PROFILE, pose, R, r, RW, S, T, Z, pinLoads} from './kin.js';
import {COLD, HOT} from '../draw.js';
import {ease} from '../ease.js';
import {fillCuts} from '../section.js';
import {addEdges, lineMaterial} from '../stage.js';

const V3 = THREE.Vector3;
const D2R = Math.PI / 180;
const TAU = Math.PI * 2;

// ------------------------------------------------------------ geometry helpers (mm)
const circlePath = (cx, cy, rad, seg = 64, cw = false) => {
  const p = new THREE.Path();
  p.absarc(cx, cy, rad, 0, TAU, cw);
  return p;
};
/** extrude a shape along +z from z0 by depth */
const extrudeZ = (shape, z0, depth, seg = 48, bevel = 0.35) => {
  const g = new THREE.ExtrudeGeometry(shape, {depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: seg});
  g.translate(0, 0, z0 + bevel);
  return toCreasedNormals(g, 0.2); // round walls smooth, corners sharp
};
/** a solid of revolution about z: pts = [[radius, z], ...] */
const latheZ = (pts, seg = 96) => {
  const g = new THREE.LatheGeometry(pts.map(([rr, z]) => new THREE.Vector2(rr, z)), seg);
  g.rotateX(Math.PI / 2);
  return toCreasedNormals(g, 0.2);
};
/** a plain cylinder about z from z0 to z1 */
const cylZ = (rad, z0, z1, seg = 48) => {
  const g = new THREE.CylinderGeometry(rad, rad, z1 - z0, seg);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, (z0 + z1) / 2);
  return g;
};

/** the pin housing's bore: the R circle with a half-round groove (radius r) round every pin */
function boreContour() {
  const pts = [];
  // where the bore circle meets each groove circle
  const x = (2 * R * R - r * r) / (2 * R);
  const halfA = Math.atan2(Math.sqrt(R * R - x * x), x); // on the bore, either side of the pin
  for (let k = 0; k < N; k++) {
    const a = (TAU * k) / N;
    // the groove: round the far side of the pin, from -halfA to +halfA on the bore
    const cx = R * Math.cos(a);
    const cy = R * Math.sin(a);
    const p0 = [R * Math.cos(a - halfA) - cx, R * Math.sin(a - halfA) - cy];
    const p1 = [R * Math.cos(a + halfA) - cx, R * Math.sin(a + halfA) - cy];
    let g0 = Math.atan2(p0[1], p0[0]);
    let g1 = Math.atan2(p1[1], p1[0]);
    while (g1 < g0) g1 += TAU; // counter-clockwise round the outside of the pin
    const n = 18;
    for (let i = 0; i <= n; i++) {
      const g = g0 + ((g1 - g0) * i) / n;
      pts.push([cx + r * Math.cos(g), cy + r * Math.sin(g)]);
    }
    // the bore arc to the next groove
    const a2 = (TAU * (k + 1)) / N;
    const m = 10;
    for (let i = 1; i < m; i++) {
      const b = a + halfA + ((a2 - halfA - (a + halfA)) * i) / m;
      pts.push([R * Math.cos(b), R * Math.sin(b)]);
    }
  }
  return pts;
}
// an outer contour must run counter-clockwise: ExtrudeGeometry only puts the holes' walls the right way round (normals
// out of the metal) when it has to reverse the outline, and the section caps' face count relies on those normals
const signedArea = (pts) => pts.reduce((a, [x, y], i) => {
  const [x2, y2] = pts[(i + 1) % pts.length];
  return a + x * y2 - x2 * y;
}, 0) / 2;
const pathFrom = (pts0, P0 = THREE.Path) => {
  const pts = P0 === THREE.Shape && signedArea(pts0) < 0 ? [...pts0].reverse() : pts0;
  const p = new P0();
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
};
const boltHoles = (shape) => {
  for (let k = 0; k < P.housing_bolts; k++) {
    const a = (TAU * (k + 0.5)) / P.housing_bolts;
    const rb = P.housing_bolt_pcd / 2;
    shape.holes.push(circlePath(rb * Math.cos(a), rb * Math.sin(a), P.housing_bolt_d / 2, 24, true));
  }
};

/** a cycloid disc: profile.py's outline (turned by phaseDeg), the bearing bore, six output-pin holes (not turned) */
function discGeo(phaseDeg) {
  const c = Math.cos(phaseDeg * D2R);
  const s = Math.sin(phaseDeg * D2R);
  const sh = pathFrom(PROFILE.map(([x, y]) => [c * x - s * y, s * x + c * y]), THREE.Shape);
  sh.holes.push(circlePath(0, 0, P.disc_bore / 2, 64, true));
  const hr = (P.output_pin_diameter + 2 * e) / 2;
  for (let k = 0; k < NW; k++) {
    const a = (TAU * k) / NW;
    sh.holes.push(circlePath(RW * Math.cos(a), RW * Math.sin(a), hr, 40, true));
  }
  return extrudeZ(sh, 0, T, 48, 0.3);
}

export function buildReducer() {
  const root = new THREE.Group();
  const M = {
    housing: new THREE.MeshPhysicalMaterial({color: '#484d56', roughness: 0.42, metalness: 0.35, clearcoat: 0.5, clearcoatRoughness: 0.3}),
    cover: new THREE.MeshStandardMaterial({color: '#c3c7cd', roughness: 0.5, metalness: 0.75, envMapIntensity: 0.6}),
    pin: new THREE.MeshStandardMaterial({color: '#e2e5e9', roughness: 0.22, metalness: 1, envMapIntensity: 0.8}),
    discA: new THREE.MeshStandardMaterial({color: '#5e7a91', roughness: 0.45, metalness: 0.7, envMapIntensity: 0.55}),
    discB: new THREE.MeshStandardMaterial({color: '#b4bbc3', roughness: 0.45, metalness: 0.7, envMapIntensity: 0.55}),
    shaft: new THREE.MeshStandardMaterial({color: '#565b64', roughness: 0.4, metalness: 0.8, envMapIntensity: 0.6}),
    race: new THREE.MeshStandardMaterial({color: '#d4d7db', roughness: 0.3, metalness: 1, envMapIntensity: 0.7}),
    ball: new THREE.MeshStandardMaterial({color: '#eef0f2', roughness: 0.15, metalness: 1, envMapIntensity: 0.9}),
    flange: new THREE.MeshStandardMaterial({color: '#8c939b', roughness: 0.45, metalness: 0.8, envMapIntensity: 0.6}),
    red: new THREE.MeshBasicMaterial({color: HOT, toneMapped: false}),
  };
  // drawing lines: dark on bright metal, light on the dark housing and shaft
  const darkLine = lineMaterial('#23272d', 0.5);
  const lightLine = lineMaterial('#aeb4bd', 0.55);
  const enclLine = lineMaterial('#8d949e', 0.6);
  /** Hang a mesh on parent; it takes shadows, and casts them unless told not to. */
  const add = (parent, geometry, material, castShadow = true) => {
    const mesh = Object.assign(new THREE.Mesh(geometry, material), {castShadow, receiveShadow: true});
    parent.add(mesh);
    return mesh;
  };
  const group = (name) => {
    const g = new THREE.Group();
    g.name = name;
    root.add(g);
    return g;
  };

  // ------------------------------------------------------------ housing and ring pins (fixed)
  const housing = group('housing');
  {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, P.housing_od / 2, 0, TAU, false);
    sh.holes.push(pathFrom(boreContour().reverse()));
    boltHoles(sh);
    add(housing, extrudeZ(sh, S.Z_RING0, S.RING_L, 96, 0.5), M.housing);
  }
  const ringPins = group('ringPins');
  for (let k = 0; k < N; k++) {
    const a = (TAU * k) / N;
    const m = add(ringPins, cylZ(r, S.Z_RING0 + 0.15, S.Z_RING0 + S.RING_L - 0.15, 32), M.pin);
    m.position.set(R * Math.cos(a), R * Math.sin(a), 0);
  }

  // ------------------------------------------------------------ covers
  const coverIn = group('coverIn');
  {
    const sh = new THREE.Shape();
    sh.absarc(0, 0, P.housing_od / 2, 0, TAU, false);
    sh.holes.push(circlePath(0, 0, S.SHAFT_D / 2 + 0.5, 48, true));
    boltHoles(sh);
    add(coverIn, extrudeZ(sh, S.Z_RING0 - S.COVER_T, S.COVER_T, 96, 0.6), M.cover);
  }
  const coverOut = group('coverOut');
  {
    const z0 = S.Z_FLANGE - 0.5;
    const rec = P.output_flange_d / 2 + 1;
    const recD = P.output_flange_t + 1;
    // the recess ring (z0 .. z0+recD) and the plate with the shaft bore
    const ring = new THREE.Shape();
    ring.absarc(0, 0, P.housing_od / 2, 0, TAU, false);
    ring.holes.push(circlePath(0, 0, rec, 96, true));
    boltHoles(ring);
    add(coverOut, extrudeZ(ring, z0, recD, 96, 0.4), M.cover);
    const plate = new THREE.Shape();
    plate.absarc(0, 0, P.housing_od / 2, 0, TAU, false);
    plate.holes.push(circlePath(0, 0, P.shaft_d / 2 + 0.5, 48, true));
    boltHoles(plate);
    add(coverOut, extrudeZ(plate, z0 + recD, S.COVER_T - recD, 96, 0.3), M.cover);
  }

  // ------------------------------------------------------------ discs (each in a group posed at its centre)
  const mkDisc = (name, phase, mat, z0) => {
    const g = group(name);
    const inner = new THREE.Group();
    g.add(inner);
    add(inner, discGeo(phase), mat).position.z = z0;
    return {g, inner, z0};
  };
  const discA = mkDisc('discA', 0, M.discA, S.Z_DISC1);
  const discB = mkDisc('discB', 180 / Z, M.discB, S.Z_DISC2);
  // a marker on one lobe of disc A, both faces (the 11:1 explainer follows it)
  const lobeMark = new THREE.Group();
  discA.inner.add(lobeMark);
  {
    // the lobe tip nearest +x in the disc frame: the profile's outermost point
    let best = 0;
    PROFILE.forEach(([x, y], i) => {
      const [bx, by] = PROFILE[best];
      if (Math.hypot(x, y) > Math.hypot(bx, by) && Math.abs(Math.atan2(y, x)) < 0.4) best = i;
    });
    const [x, y] = PROFILE[best];
    const a = Math.atan2(y, x);
    const rr = Math.hypot(x, y);
    for (const z of [S.Z_DISC1 - 0.12, S.Z_DISC1 + T + 0.12]) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1.7, 24), M.red);
      m.position.set((rr - 3.2) * Math.cos(a), (rr - 3.2) * Math.sin(a), z);
      if (z < 1) m.rotation.y = Math.PI;
      lobeMark.add(m);
    }
    lobeMark.userData.angle = a;
  }

  // ------------------------------------------------------------ bearings: outer race in the disc bore, inner race on the cam
  const BR = S.BEARING; // [ID, OD, width]
  const ballR = 1.6; // schematic ball set
  const pitchR = (BR[0] + BR[1]) / 4;
  const NBALL = 12;
  const mkBearing = (name, zDisc) => {
    const z0 = zDisc + 0.5;
    const z1 = z0 + BR[2];
    const g = group(name);
    const outer = add(g, latheZ([[BR[1] / 2, z0], [BR[1] / 2, z1], [pitchR + ballR * 0.55, z1], [pitchR + ballR * 0.55, z0], [BR[1] / 2, z0]], 64), M.race);
    const inner = add(g, latheZ([[pitchR - ballR * 0.55, z0], [pitchR - ballR * 0.55, z1], [BR[0] / 2, z1], [BR[0] / 2, z0], [pitchR - ballR * 0.55, z0]], 64), M.race);
    const cage = new THREE.Group();
    g.add(cage);
    const bg = new THREE.SphereGeometry(ballR, 16, 12);
    for (let k = 0; k < NBALL; k++) {
      const a = (TAU * k) / NBALL;
      add(cage, bg, M.ball).position.set(pitchR * Math.cos(a), pitchR * Math.sin(a), (z0 + z1) / 2);
    }
    // the shields' dark faces read the races apart from the balls
    return {g, outer, inner, cage};
  };
  const brgA = mkBearing('brgA', S.Z_DISC1);
  const brgB = mkBearing('brgB', S.Z_DISC2);

  // ------------------------------------------------------------ eccentric input shaft (turns with the crank)
  const shaft = group('shaft');
  const zs0 = S.Z_RING0 - S.COVER_T - S.INPUT_STUB;
  const zs1 = S.Z_FLANGE + P.output_flange_t - 2;
  {
    const [kw, kd, kl] = S.KEYWAY;
    const rs = S.SHAFT_D / 2;
    // the keyed stub: a round section with the keyway cut on +y
    const stub = new THREE.Shape();
    const ka = Math.asin(kw / 2 / rs);
    stub.absarc(0, 0, rs, Math.PI / 2 + ka, Math.PI / 2 - ka + TAU, false);
    stub.lineTo(kw / 2, rs - kd);
    stub.lineTo(-kw / 2, rs - kd);
    stub.closePath();
    const zk0 = zs0 + 4;
    add(shaft, extrudeZ(stub, zk0, kl, 48, 0.2), M.shaft);
    add(shaft, latheZ([[0, zs0], [rs - 0.6, zs0], [rs, zs0 + 0.6], [rs, zk0], [0, zk0]], 48), M.shaft);
    add(shaft, cylZ(rs, zk0 + kl, zs1 - 0.6, 48), M.shaft);
    add(shaft, latheZ([[0, zs1 - 0.6], [rs, zs1 - 0.6], [rs - 0.6, zs1], [0, zs1]], 48), M.shaft);
    // the two cams: Ø20 at +e (disc A) and -e (disc B)
    add(shaft, cylZ(S.CAM_R, S.Z_DISC1, S.Z_DISC1 + T, 64), M.shaft).position.x = e;
    add(shaft, cylZ(S.CAM_R, S.Z_DISC2, S.Z_DISC2 + T, 64), M.shaft).position.x = -e;
    // an index on the input end face so the crank angle reads
    const dot = new THREE.Mesh(new THREE.CircleGeometry(1.6, 24), M.red);
    dot.position.set(0, -4.2, zs0 - 0.05);
    dot.rotation.y = Math.PI;
    shaft.add(dot);
  }

  // ------------------------------------------------------------ output flange with its six pins (turns with the discs)
  const flange = group('flange');
  {
    const zf = S.Z_FLANGE;
    const fr = P.output_flange_d / 2;
    const [rr, rd] = S.FLANGE_RECESS;
    add(flange, latheZ([[rr, zf], [fr - 0.6, zf], [fr, zf + 0.6], [fr, zf + P.output_flange_t - 0.6], [fr - 0.6, zf + P.output_flange_t], [P.shaft_d / 2, zf + P.output_flange_t], [P.shaft_d / 2, zf + P.output_flange_t + S.OUT_SHAFT_L - 0.8], [P.shaft_d / 2 - 0.8, zf + P.output_flange_t + S.OUT_SHAFT_L], [0, zf + P.output_flange_t + S.OUT_SHAFT_L], [0, zf + rd], [rr, zf + rd], [rr, zf]], 96), M.flange);
    const pinLen = zf - S.Z_DISC1 + 1;
    for (let k = 0; k < NW; k++) {
      const a = (TAU * k) / NW;
      const m = add(flange, cylZ(P.output_pin_diameter / 2, zf - pinLen, zf + 0.5, 32), M.pin);
      m.position.set(RW * Math.cos(a), RW * Math.sin(a), 0);
    }
    // an index on the output shaft end: a bar from centre to rim
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.2, P.shaft_d / 2 - 1.5), M.red);
    bar.position.set(0, (P.shaft_d / 2 - 1.5) / 2 + 0.6, zf + P.output_flange_t + S.OUT_SHAFT_L + 0.05);
    flange.add(bar);
    // and a notch on the flange rim
    const nb = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 7), M.red);
    nb.position.set(0, fr - 4.5, zf + P.output_flange_t + 0.05);
    flange.add(nb);
  }

  // ------------------------------------------------------------ force arrows on disc A's contacts (drawn over the model)
  const arrows = [];
  {
    const shaftG = new THREE.CylinderGeometry(0.55, 0.55, 1, 12);
    shaftG.translate(0, 0.5, 0);
    const tipG = new THREE.ConeGeometry(1.5, 3.6, 16);
    tipG.translate(0, 1.8, 0);
    const dotG = new THREE.CircleGeometry(1.25, 20);
    for (let k = 0; k < N; k++) {
      const mat = new THREE.MeshBasicMaterial({toneMapped: false, depthTest: false, depthWrite: false, transparent: true});
      const g = new THREE.Group();
      g.renderOrder = 20;
      const sm = new THREE.Mesh(shaftG, mat);
      const tm = new THREE.Mesh(tipG, mat);
      const dm = new THREE.Mesh(dotG, mat);
      for (const m of [sm, tm, dm]) m.renderOrder = 20;
      g.add(sm, tm, dm);
      root.add(g);
      arrows.push({g, sm, tm, dm, mat});
    }
  }
  // the colour scale of the force arrows and bars: amber at 0 to the site's orange at 140 N
  const cold = new THREE.Color(COLD);
  const hot = new THREE.Color(HOT);
  const forceColor = (F, out) => out.copy(cold).lerp(hot, Math.min(1, F / 140));

  // ------------------------------------------------------------ cutaway: glass (enclosure see-through), section (quarter cut)
  const encl = [housing, coverIn, coverOut];
  // the quarter cut takes the enclosure's x > 0, y > 0 corner (both planes must clip: clipIntersection); discs, pins,
  // bearings, shaft and flange stay whole so the meshing reads
  const CLIPS = [new THREE.Plane(new V3(-1, 0, 0), 0), new THREE.Plane(new V3(0, -1, 0), 0)];
  // the two sheets that fill the cut: on x = 0 over y > 0 and on y = 0 over x > 0, as long as the exploded assembly
  const onX = new THREE.PlaneGeometry(320, 70).rotateY(Math.PI / 2).translate(0, 35, 30);
  const onY = new THREE.PlaneGeometry(70, 320).rotateX(-Math.PI / 2).translate(35, 0, 30);
  const solids = encl.flatMap((g) => g.children.filter((m) => m.isMesh));
  const showCuts = fillCuts(root, solids, [{plane: CLIPS[0], geometry: onX}, {plane: CLIPS[1], geometry: onY}], '#e9b7a2');
  // see-through twins for glass mode
  const GLASS = new Map();
  for (const k of ['housing', 'cover', 'flange']) {
    const g = M[k].clone();
    g.transparent = true;
    g.opacity = k === 'housing' ? 0.22 : k === 'cover' ? 0.07 : 0.1;
    g.depthWrite = false;
    g.side = THREE.DoubleSide;
    GLASS.set(M[k], g);
  }
  for (const g of [...encl, flange]) for (const m of g.children) m.userData.mat0 = m.material;
  const discBGhost = M.discB.clone();
  discBGhost.transparent = true;
  discBGhost.depthWrite = false;
  const clipped = [M.housing, M.cover, enclLine];
  let cutNow = 'solid';
  const setCut = (mode) => {
    if (mode === cutNow) return;
    cutNow = mode;
    for (const m of clipped) {
      m.clippingPlanes = mode === 'section' ? CLIPS : null;
      m.clipIntersection = true;
      m.needsUpdate = true;
    }
    showCuts(mode === 'section');
    for (const g of [...encl, flange]) {
      for (const m of g.children) {
        const glass = mode === 'glass' && GLASS.has(m.userData.mat0);
        m.material = glass ? GLASS.get(m.userData.mat0) : m.userData.mat0;
        m.castShadow = !glass;
      }
    }
  };

  /**
   * ops: explode 0..1, forces 0..1 (arrow visibility), tin (input torque N m), discB 0..1 (1 shows disc B, below 1
   * fades it to a ghost), mark 0..1 (the lobe marker)
   */
  const update = (th, ops = {}) => {
    const p = pose(th);
    const ex = ops.explode ?? 0;
    // where each layer stands (mm along the axis): covers go first, then the flange with its pins, then the discs
    const moved = (distance, from) => distance * ease((ex - from) / 0.5);
    const zIn = moved(-78, 0);
    const zOut = moved(112, 0);
    const zFl = moved(72, 0.18);
    const zA = moved(-38, 0.42);
    const zB = moved(36, 0.42);
    coverIn.position.z = zIn;
    coverOut.position.z = zOut;

    discA.g.position.set(p.cA[0], p.cA[1], zA);
    discA.g.rotation.z = p.rotA * D2R;
    discB.g.position.set(p.cB[0], p.cB[1], zB);
    discB.g.rotation.z = (p.rotB - 180 / Z) * D2R; // the geometry already carries the 180/(N-1) profile phase
    shaft.rotation.z = th * D2R;
    flange.rotation.z = p.flange * D2R;
    flange.position.z = zFl;
    // bearings: outer race with the disc, inner race with the cam, balls at the cage speed between them
    const gam = (2 * ballR) / (2 * pitchR);
    for (const [b, c, rot, z] of [[brgA, p.cA, p.rotA, zA], [brgB, p.cB, p.rotA, zB]]) {
      b.g.position.set(c[0], c[1], z);
      b.outer.rotation.z = rot * D2R;
      b.inner.rotation.z = th * D2R;
      b.cage.rotation.z = (0.5 * (th * (1 - gam) + rot * (1 + gam))) * D2R;
    }
    // disc B: shown, or faded to a ghost so disc A reads alone
    const showB = ops.discB ?? 1;
    discB.g.visible = showB > 0.02;
    brgB.g.visible = showB > 0.02;
    const bMat = showB > 0.98 ? M.discB : discBGhost;
    discBGhost.opacity = 0.18 + 0.82 * showB;
    discB.inner.children[0].material = bMat;
    lobeMark.visible = (ops.mark ?? 0) > 0.5;

    // force arrows on disc A
    const fo = ops.forces ?? 0;
    const L = pinLoads(th, ops.tin);
    // normally drawn over everything at the disc's mid-plane; in the cutaway they lie on disc A's input face and are
    // depth tested, so only the contacts the open quarter shows carry an arrow
    const sec = cutNow === 'section';
    const zArrow = sec ? S.Z_DISC1 - 0.9 + zA : S.Z_DISC1 + T / 2 + zA;
    for (let k = 0; k < N; k++) {
      const a = arrows[k];
      const ld = L[k];
      const on = fo > 0.01 && ld.FA > 0.5;
      a.g.visible = on;
      if (!on) continue;
      // the arrow starts on the contact point and points along the force on the disc (-normal: the pin pushes the
      // disc toward its centre side); its length grows with the force
      const len = 1.5 + ld.FA * 0.1 * (0.4 + 0.6 * fo);
      const dir = ld.nA + Math.PI;
      a.g.position.set(ld.cA[0], ld.cA[1], zArrow);
      a.g.rotation.z = dir - Math.PI / 2;
      a.sm.scale.y = len;
      a.sm.position.y = 0;
      a.tm.position.y = len;
      a.dm.position.y = 0;
      forceColor(ld.FA, a.mat.color);
      a.mat.opacity = Math.min(1, fo * 1.2);
      a.mat.depthTest = sec;
    }
  };
  addEdges(root, (m) => (encl.includes(m.parent) ? enclLine : m.material === M.ball || m.material === M.red ? null : m.material === M.shaft ? lightLine : darkLine));
  return {root, update, setCut};
}
