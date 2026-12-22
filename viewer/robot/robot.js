// Three.js geometry for the cell, built from kin.js numbers: the pick-up robot (eight Jansen legs on two clear acrylic
// leg modules, two decks with the electronics between, black turntable, lead-screw lift column, rack slider, white
// C-frame, synchronised-gear gripper, slanted storage box with its gate), the EV3 transport robot, the nut tray, the
// boards with the black line, and the wooden platform. poseRobot and poseEv3 set everything from one world state.
import * as THREE from 'three';
import {addEdges, lineMaterial} from '../stage.js';
import {BLOCK, CR, EV, G, jawGap, LEGS, legAt, LS, PATH, STAND, YC} from './kin.js';
import {linePoint, LAP, NUTS_DECOR, RIGHT_PHASE} from './world.js';

const V3 = THREE.Vector3;
const COL = {
  acrylic: '#a9cbd6',
  alu: '#aeb3b9',
  black: '#2b2c30',
  white: '#efeee9',
  steel: '#c3c7cc',
  brass: '#b48a3c',
  gear: '#9cc2cf',
  accent: '#dd4a08',
  uno: '#1d6aa5',
  l298: '#c0302e',
  lm: '#1e5c9c',
  hc: '#2753a8',
  cell: '#2f8f5b',
  motor: '#8d9298',
  servo: '#1f2024',
  wood: '#b98a57',
  green: '#2fa75a',
  ev3: '#dfe1e3',
  ev3d: '#4f5459',
  ev3r: '#c8332c',
  beige: '#e3cc98',
  pink: '#ee6a92',
  nut: '#b7bbc0',
  board: '#f6f6f3',
};

const std = (color, o = {}) => new THREE.MeshStandardMaterial({color, roughness: 0.55, metalness: 0, ...o});
const MAT = {
  acrylic: std(COL.acrylic, {roughness: 0.18, transparent: true, opacity: 0.5, depthWrite: false, envMapIntensity: 0.8}),
  acrylicGear: std(COL.gear, {roughness: 0.2, transparent: true, opacity: 0.62, depthWrite: false}),
  alu: std(COL.alu, {metalness: 0.55, roughness: 0.45, envMapIntensity: 0.5}),
  black: std(COL.black, {roughness: 0.62}),
  white: std(COL.white, {roughness: 0.62}),
  steel: std(COL.steel, {metalness: 0.75, roughness: 0.38, envMapIntensity: 0.6}),
  brass: std(COL.brass, {metalness: 0.7, roughness: 0.4}),
  motor: std(COL.motor, {metalness: 0.5, roughness: 0.45}),
  servo: std(COL.servo, {roughness: 0.55}),
  uno: std(COL.uno, {roughness: 0.5}),
  l298: std(COL.l298, {roughness: 0.5}),
  lm: std(COL.lm, {roughness: 0.5}),
  hc: std(COL.hc, {roughness: 0.5}),
  cell: std(COL.cell, {roughness: 0.4}),
  wood: std(COL.wood, {roughness: 0.75}),
  green: std(COL.green, {roughness: 0.5}),
  ev3: std(COL.ev3, {roughness: 0.5}),
  ev3d: std(COL.ev3d, {roughness: 0.55}),
  ev3r: std(COL.ev3r, {roughness: 0.5}),
  beige: std(COL.beige, {roughness: 0.7}),
  pink: std(COL.pink, {roughness: 0.6}),
  nut: std(COL.nut, {metalness: 0.7, roughness: 0.4, envMapIntensity: 0.7}),
  tire: std('#1b1b1d', {roughness: 0.8}),
  pcbChip: std('#151517', {roughness: 0.5}),
};
// a part that lights in the accent while it is driven: its own material, emissive kept under 1
const lit = (base) => {
  const m = base.clone();
  m.emissive = new THREE.Color(COL.accent);
  m.emissiveIntensity = 0;
  m.userData.base = base.color.clone();
  return m;
};
const setLit = (m, k) => {
  m.emissiveIntensity = 0.55 * k;
  m.color.copy(m.userData.base).lerp(new THREE.Color(COL.accent), 0.55 * k);
};

const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
const cyl = (r, h, mat, seg = 24, r2 = r) => new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, seg), mat);
const shadowAll = (o) => o.traverse((m) => {
  if (m.isMesh) {
    m.castShadow = !m.material.transparent;
    m.receiveShadow = true;
  }
});

/** A spur gear outline: teeth on pitch radius r, extruded to t, centred on z. */
function gearGeo(teeth, r, t, hole = 0.003) {
  const s = new THREE.Shape();
  const m = (2 * r) / teeth;
  const ra = r + m;
  const rd = r - 1.25 * m;
  const N = teeth * 4;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const ph = i % 4;
    const rr = ph === 0 || ph === 3 ? rd : ra;
    const aa = a + (ph === 1 ? 0.12 : ph === 2 ? -0.12 : 0) * ((Math.PI * 2) / teeth);
    const x = rr * Math.cos(aa);
    const y = rr * Math.sin(aa);
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  const hp = new THREE.Path();
  hp.absarc(0, 0, hole, 0, Math.PI * 2, true);
  s.holes.push(hp);
  const g = new THREE.ExtrudeGeometry(s, {depth: t, bevelEnabled: false, curveSegments: 6});
  g.translate(0, 0, -t / 2);
  return g;
}
/** A flat plate from a 2D polygon (metres), extruded to t and centred on z. */
function plateGeo(pts, t, r = 0.004) {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, {depth: t, bevelEnabled: true, bevelThickness: 0.0006, bevelSize: Math.min(r, 0.0015), bevelSegments: 1, curveSegments: 4});
  g.translate(0, 0, -t / 2);
  return g;
}
function hexNutGeo() {
  const s = new THREE.Shape();
  const R = G.nutAF / Math.sqrt(3);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    if (i) s.lineTo(R * Math.cos(a), R * Math.sin(a));
    else s.moveTo(R * Math.cos(a), R * Math.sin(a));
  }
  s.closePath();
  const h = new THREE.Path();
  h.absarc(0, 0, 0.0078, 0, Math.PI * 2, true);
  s.holes.push(h);
  const g = new THREE.ExtrudeGeometry(s, {depth: G.nutH, bevelEnabled: true, bevelThickness: 0.0008, bevelSize: 0.0008, bevelSegments: 1, curveSegments: 16});
  g.translate(0, 0, -G.nutH / 2);
  g.rotateX(-Math.PI / 2);
  return g;
}
const NUT_GEO = hexNutGeo();

// a bar between two points in a mesh's parent plane (x-y), thickness along z
const BAR_GEO = new THREE.BoxGeometry(1, 1, 1);
const setBar = (mesh, a, b, w, t, z) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy);
  mesh.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z);
  mesh.rotation.set(0, 0, Math.atan2(dy, dx));
  mesh.scale.set(L + w, w, t);
};

// ------------------------------------------------------------ the pick-up robot
function buildRobot() {
  const root = new THREE.Group();
  const out = {root, lit: {}, legs: [], gears: [], parts: {}};
  const L = {};
  for (const k of ['walkL', 'walkR', 'lift', 'rot', 'h2', 'h3', 'claw', 'gate', 'l298a', 'l298b', 'uno', 'hc']) L[k] = null;

  // ---- the two leg modules
  const sides = [-1, 1];
  const plateH = G.plateTop - G.plateBot;
  for (const side of sides) {
    const mod = new THREE.Group();
    mod.position.set(0, YC, side * G.plateZ);
    root.add(mod);
    // the side plate: a clear acrylic panel with the gear train on its outer face (CAD side view)
    const pl = new THREE.Mesh(plateGeo([[-G.plateLen / 2, G.plateBot], [G.plateLen / 2, G.plateBot], [G.plateLen / 2, G.plateTop], [-G.plateLen / 2, G.plateTop]], 0.004), MAT.acrylic);
    mod.add(pl);
    const motorMat = lit(MAT.motor);
    L[side < 0 ? 'walkL' : 'walkR'] = motorMat;
    // drive gear between the crank gears, gearmotor behind it on the inner face
    const rg = CR / 2;
    const gT = 0.003;
    const gz = side * 0.006;
    const gears = [];
    for (const [u0, kind] of [[-CR, 'crank'], [0, 'drive'], [CR, 'crank']]) {
      const g = new THREE.Mesh(gearGeo(20, rg * 0.98, gT, 0.003), MAT.acrylicGear);
      g.position.set(u0, 0, gz);
      mod.add(g);
      gears.push({mesh: g, kind});
      const hub = cyl(0.0045, 0.012, MAT.steel, 12);
      hub.rotation.x = Math.PI / 2;
      hub.position.set(u0, 0, side * 0.004);
      mod.add(hub);
    }
    out.gears.push({side, gears});
    const motor = cyl(0.0125, 0.05, motorMat, 20);
    motor.rotation.x = Math.PI / 2;
    motor.position.set(0, 0, -side * 0.03);
    mod.add(motor);
    const gb = box(0.026, 0.022, 0.02, std('#e3c23a', {roughness: 0.5}));
    gb.position.set(0, 0, -side * 0.006);
    mod.add(gb);
    // legs: 4 a side, two per crank gear, one on each face of the plate
    for (const leg of LEGS) {
      const lg = {leg, side, bars: [], tri: []};
      const z = side * leg.face * G.face;
      const ref = legAt(leg, 0);
      const W = (p) => [p[0] * LS, p[1] * LS];
      // the two rigid triangles (P-B-D and C-E-F) as acrylic plates, in their reference pose
      for (const [a, b, c] of [['P', 'B', 'D'], ['C', 'E', 'F']]) {
        const A0 = W(ref[a]);
        const pts = [A0, W(ref[b]), W(ref[c])].map((p) => [p[0] - A0[0], p[1] - A0[1]]);
        const m = new THREE.Mesh(plateGeo(pts, 0.003), MAT.acrylic);
        m.renderOrder = 2;
        mod.add(m);
        const r0 = Math.atan2(ref[b][1] - ref[a][1], ref[b][0] - ref[a][0]);
        lg.tri.push({m, a, b, r0});
      }
      for (const [a, b] of [['A', 'B'], ['A', 'C'], ['P', 'C'], ['D', 'E'], ['O', 'A']]) {
        const m = new THREE.Mesh(BAR_GEO, a === 'O' ? MAT.black : MAT.acrylic);
        m.renderOrder = 2;
        mod.add(m);
        lg.bars.push({m, a, b});
      }
      lg.pins = ['A', 'B', 'C', 'D', 'E', 'P'].map((k) => {
        const p = cyl(0.0022, 0.012, MAT.steel, 8);
        p.rotation.x = Math.PI / 2;
        mod.add(p);
        return {m: p, k};
      });
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 10, 8), MAT.black);
      mod.add(foot);
      lg.foot = foot;
      lg.z = z;
      lg.u0 = leg.u0;
      lg.mod = mod;
      out.legs.push(lg);
    }
  }
  // ---- decks, posts, electronics
  const deck = (y) => {
    const d = box(G.deckL, G.deckT, G.deckW, MAT.acrylic.clone());
    d.position.y = y + G.deckT / 2;
    d.renderOrder = 3;
    root.add(d);
    return d;
  };
  out.parts.deck1 = deck(G.deck1);
  out.parts.deck2 = deck(G.deck2);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const p = box(0.02, G.deck2 - G.deck1, 0.02, MAT.alu);
      p.position.set(sx * (G.deckL / 2 - 0.02), (G.deck1 + G.deck2) / 2 + G.deckT / 2, sz * (G.deckW / 2 - 0.02));
      root.add(p);
      // the extrusion legs carry the decks on the side plates
      const q = box(0.02, G.deck1 - (YC + G.plateTop) + 0.004, 0.02, MAT.alu);
      q.position.set(sx * 0.1, (G.deck1 + YC + G.plateTop) / 2, sz * (G.plateZ - 0.014));
      root.add(q);
    }
  const elec = new THREE.Group();
  const y1 = G.deck1 + G.deckT;
  const pcb = (w, d, mat, x, z, name) => {
    const g = new THREE.Group();
    const b = box(w, 0.0016, d, mat);
    b.position.y = 0.006;
    g.add(b);
    const ch = box(w * 0.3, 0.003, d * 0.25, MAT.pcbChip);
    ch.position.set(w * 0.1, 0.009, 0);
    g.add(ch);
    for (const k of [-1, 1])
      for (const j of [-1, 1]) {
        const st = cyl(0.002, 0.006, MAT.alu, 6);
        st.position.set(k * (w / 2 - 0.004), 0.003, j * (d / 2 - 0.004));
        g.add(st);
      }
    g.position.set(x, y1, z);
    elec.add(g);
    out.parts[name] = g;
    return g;
  };
  // UNO + Sensor Shield V5 in the middle, the two L298N either side, LM2596 and HC-05 in front, 18650 packs behind
  const uno = pcb(0.0686, 0.0534, lit(MAT.uno), 0.01, 0, 'uno');
  const shield = box(0.066, 0.002, 0.05, std('#d9d2c0', {roughness: 0.6}));
  shield.position.y = 0.014;
  uno.add(shield);
  for (let i = 0; i < 4; i++) {
    const hdr = box(0.008, 0.008, 0.004, MAT.pcbChip);
    hdr.position.set(-0.02 + i * 0.012, 0.019, 0.02);
    uno.add(hdr);
  }
  L.uno = uno.children[0].material;
  const l298 = (z, key) => {
    const g = pcb(0.043, 0.043, lit(MAT.l298), -0.075, z, key);
    const hs = box(0.024, 0.024, 0.016, MAT.black);
    hs.position.set(-0.006, 0.02, 0);
    g.add(hs);
    for (let i = 0; i < 4; i++) {
      const fin = box(0.024, 0.006, 0.0015, MAT.black);
      fin.position.set(-0.006, 0.035, -0.006 + i * 0.004);
      g.add(fin);
    }
    L[key] = g.children[0].material;
  };
  l298(-0.06, 'l298a');
  l298(0.06, 'l298b');
  pcb(0.043, 0.021, MAT.lm, 0.085, -0.075, 'lm2596');
  {
    const ind = cyl(0.006, 0.008, MAT.black, 12);
    ind.position.set(0.006, 0.012, 0);
    out.parts.lm2596.add(ind);
  }
  pcb(0.027, 0.016, lit(MAT.hc), 0.085, 0.065, 'hc05');
  L.hc = out.parts.hc05.children[0].material;
  {
    const g = new THREE.Group();
    for (let i = 0; i < 2; i++) {
      const hold = box(0.078, 0.02, 0.042, MAT.black);
      hold.position.set(0, 0.01, i * 0.05 - 0.025);
      g.add(hold);
      for (let j = 0; j < 2; j++) {
        const c = cyl(0.009, 0.065, MAT.cell, 16);
        c.rotation.z = Math.PI / 2;
        c.position.set(0, 0.018, i * 0.05 - 0.025 + (j - 0.5) * 0.019);
        g.add(c);
      }
    }
    out.parts.cells = g;
    elec.add(g);
    // the packs sit at the front between LM2596 and HC-05; the UNO moves back a little to fit
    uno.position.x = -0.005;
    g.position.set(0.085, y1, -0.005);
    g.scale.set(0.55, 1, 0.75);
  }
  root.add(elec);
  out.elec = elec;

  // ---- turntable (black 3D print) with its big gear and the rotation gearmotor
  const ax = G.axis[0];
  const az = G.axis[1];
  const y2 = G.deck2 + G.deckT;
  const base = cyl(G.turnR, 0.012, MAT.black, 40);
  base.position.set(ax, y2 + 0.006, az);
  root.add(base);
  const rotMat = lit(MAT.motor);
  L.rot = rotMat;
  const rm = cyl(0.0125, 0.045, rotMat, 18);
  rm.position.set(ax - 0.084, y2 - 0.0225, az);
  root.add(rm);
  const pin = new THREE.Mesh(gearGeo(10, 0.009, 0.006), MAT.black);
  pin.rotation.x = Math.PI / 2;
  pin.position.set(ax - 0.084, y2 + 0.016, az);
  root.add(pin);
  out.pinion = pin;
  const arm = new THREE.Group(); // everything that turns with the turntable
  arm.position.set(ax, y2, az);
  root.add(arm);
  out.arm = arm;
  const ring = new THREE.Mesh(gearGeo(72, 0.075, 0.008, 0.06), MAT.black);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.016;
  arm.add(ring);
  const drum = cyl(G.turnR * 0.92, G.turnH - 0.012, MAT.black, 40);
  drum.position.y = 0.012 + (G.turnH - 0.012) / 2;
  arm.add(drum);
  // column: two smooth rods and the lead screw, top disk, lift motor on top
  const colH = G.colTop - y2 - G.turnH;
  for (const k of [-1, 1]) {
    const rod = cyl(0.004, colH, MAT.steel, 12);
    rod.position.set(0, G.turnH + colH / 2, k * G.rodOff);
    arm.add(rod);
  }
  const screw = cyl(0.004, colH, MAT.steel, 12);
  screw.position.set(0, G.turnH + colH / 2, 0);
  arm.add(screw);
  out.screw = screw;
  {
    const tex = (() => {
      const c = document.createElement('canvas');
      c.width = 8;
      c.height = 64;
      const g = c.getContext('2d');
      for (let i = 0; i < 64; i++) {
        g.fillStyle = i % 4 < 2 ? '#d6d9dd' : '#6d7176';
        g.fillRect(0, i, 8, 1);
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1, colH / 0.008);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    screw.material = new THREE.MeshStandardMaterial({map: tex, metalness: 0.6, roughness: 0.42});
    out.screwTex = tex;
  }
  const top = cyl(0.06, 0.012, MAT.black, 36);
  top.position.y = G.colTop - y2 + 0.006;
  arm.add(top);
  const liftMat = lit(MAT.motor);
  L.lift = liftMat;
  const lm = cyl(0.016, 0.055, liftMat, 20);
  lm.position.y = G.colTop - y2 + 0.012 + 0.0275;
  arm.add(lm);
  const lmCap = cyl(0.012, 0.01, MAT.steel, 16);
  lmCap.position.y = G.colTop - y2 + 0.072;
  arm.add(lmCap);

  // lift carriage: acrylic platform with a brass nut and the two horizontal servos
  const car = new THREE.Group();
  arm.add(car);
  out.car = car;
  const cplate = box(0.12, 0.005, 0.13, MAT.acrylic);
  cplate.renderOrder = 3;
  car.add(cplate);
  const bnut = cyl(0.009, 0.014, MAT.brass, 16);
  car.add(bnut);
  for (const k of [-1, 1]) {
    const bear = cyl(0.008, 0.02, MAT.black, 14);
    bear.position.set(0, 0, k * G.rodOff);
    car.add(bear);
  }
  const h2 = lit(MAT.servo);
  const h3 = lit(MAT.servo);
  L.h2 = h2;
  L.h3 = h3;
  out.hpin = [];
  for (const [k, m] of [[-1, h2], [1, h3]]) {
    const sv = box(0.04, 0.02, 0.036, m);
    sv.position.set(0.04, 0.0125, k * 0.045);
    car.add(sv);
    const pn = new THREE.Mesh(gearGeo(12, 0.008, 0.006), MAT.black);
    pn.rotation.x = Math.PI / 2;
    pn.position.set(0.05, 0.028, k * 0.03);
    car.add(pn);
    out.hpin.push(pn);
  }
  // rack slider: an acrylic frame with rack teeth on both long sides, sliding radially through the carriage
  const slider = new THREE.Group();
  car.add(slider);
  out.slider = slider;
  const SL = 0.26;
  const sliderY = 0.03;
  for (const k of [-1, 1]) {
    const rail = box(SL, 0.012, 0.008, MAT.acrylic);
    rail.position.set(-SL / 2, sliderY, k * 0.03);
    rail.renderOrder = 3;
    slider.add(rail);
    const teeth = new THREE.InstancedMesh(new THREE.BoxGeometry(0.003, 0.006, 0.008), MAT.acrylicGear, 50);
    for (let i = 0; i < 50; i++) teeth.setMatrixAt(i, new THREE.Matrix4().makeTranslation(-SL + 0.004 + i * 0.005, sliderY + 0.009, k * 0.03));
    slider.add(teeth);
  }
  for (const x of [0, -SL]) {
    const cr = box(0.008, 0.012, 0.068, MAT.acrylic);
    cr.position.set(x, sliderY, 0);
    slider.add(cr);
  }
  // white C-frame down from the slider's outer end
  const cf = new THREE.Group();
  slider.add(cf);
  out.cframe = cf;
  const cfW = 0.09;
  const cfTop = box(0.028, 0.012, cfW, MAT.white);
  cfTop.position.set(0, sliderY, 0);
  cf.add(cfTop);
  for (const k of [-1, 1]) {
    const post = box(0.028, G.hangDrop + sliderY - 0.01, 0.012, MAT.white);
    post.position.set(0, (sliderY - G.hangDrop + 0.01) / 2, k * (cfW / 2 - 0.006));
    cf.add(post);
  }
  for (const k of [-1, 1]) {
    const mag = cyl(0.006, 0.003, MAT.steel, 14);
    mag.position.set(0, sliderY + 0.0075, k * 0.022);
    cf.add(mag);
  }
  // gripper housing: acrylic plate with the two synchronising gears, the claw servo, two black jaws
  const grip = new THREE.Group();
  grip.position.set(0, -G.hangDrop, 0);
  cf.add(grip);
  out.grip = grip;
  const gplate = box(0.006, 0.04, cfW - 0.012, MAT.acrylic);
  gplate.position.set(-0.006, -0.01, 0);
  gplate.renderOrder = 3;
  grip.add(gplate);
  const clawMat = lit(MAT.servo);
  L.claw = clawMat;
  const csv = box(0.022, 0.02, 0.04, clawMat);
  csv.position.set(-0.02, 0.008, 0);
  grip.add(csv);
  out.syncGears = [];
  for (const k of [-1, 1]) {
    const g = new THREE.Mesh(gearGeo(14, 0.0105, 0.004), MAT.acrylicGear);
    g.rotation.y = Math.PI / 2;
    g.position.set(0.0, -0.02, k * 0.0105);
    grip.add(g);
    out.syncGears.push(g);
  }
  out.jaws = [-1, 1].map((k) => {
    const j = new THREE.Mesh(BAR_GEO, MAT.black);
    grip.add(j);
    return {m: j, k};
  });
  out.jawPads = [-1, 1].map(() => {
    const p = box(0.012, 0.014, 0.004, MAT.black);
    grip.add(p);
    return p;
  });

  // storage box with the slanted floor and the gate on its +z face, gate servo beside it
  const B = G.box;
  const bx = new THREE.Group();
  root.add(bx);
  out.box = bx;
  const bmat = std('#c9ced6', {roughness: 0.3, transparent: true, opacity: 0.42, depthWrite: false});
  const bw = B.x1 - B.x0;
  const bd = B.z1 - B.z0;
  const cxb = (B.x0 + B.x1) / 2;
  const czb = (B.z0 + B.z1) / 2;
  const floorLen = bd / Math.cos(G.slope);
  const fl = box(bw, 0.003, floorLen, bmat);
  fl.position.set(cxb, (B.yLo + B.yHi) / 2 - 0.0015, czb);
  fl.rotation.x = G.slope;
  bx.add(fl);
  for (const [w, d, x, z] of [[0.003, bd, B.x0, czb], [0.003, bd, B.x1, czb], [bw, 0.003, cxb, B.z0]]) {
    const wall = box(w, B.top - G.deck2 - G.deckT, d, bmat);
    wall.position.set(x, (B.top + G.deck2 + G.deckT) / 2, z);
    wall.renderOrder = 4;
    bx.add(wall);
  }
  const gate = new THREE.Group();
  gate.position.set(cxb, B.yLo, B.z1);
  bx.add(gate);
  const gp = box(bw - 0.004, G.gateLen, 0.003, std('#d8dde4', {roughness: 0.3, transparent: true, opacity: 0.6, depthWrite: false}));
  gp.position.y = G.gateLen / 2;
  gp.renderOrder = 4;
  gate.add(gp);
  out.gate = gate;
  const gateMat = lit(MAT.servo);
  L.gate = gateMat;
  const gsv = box(0.02, 0.022, 0.036, gateMat);
  gsv.position.set(B.x1 + 0.014, B.yLo + 0.011, B.z1 - 0.01);
  bx.add(gsv);

  // the path of one foot, drawn in the left module's plane, the side the Legs view shows
  {
    const L0 = LEGS[0];
    const pts = PATH.filter((_, i) => i % 3 === 0).map(([u, v]) => new V3(L0.u0 + u * LS, v * LS, 0));
    pts.push(pts[0].clone());
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.Line(g, new THREE.LineDashedMaterial({color: COL.accent, dashSize: 0.006, gapSize: 0.004, transparent: true, opacity: 0.9}));
    line.computeLineDistances();
    line.position.set(0, YC, -G.plateZ - G.face - 0.004);
    line.visible = false;
    root.add(line);
    out.trace = line;
  }
  out.lit = L;
  shadowAll(root);
  return out;
}

const _q = new THREE.Quaternion();
/** Pose the robot from a world state; act: accent weights by actuator. */
function poseRobot(R, s, act = {}) {
  R.root.position.set(s.x, 0, s.z);
  R.root.rotation.y = s.yaw;
  for (const lg of R.legs) {
    const phi = lg.side < 0 ? s.phiL : s.phiR + RIGHT_PHASE;
    const J = legAt(lg.leg, phi);
    const W = (k) => [lg.u0 + J[k][0] * LS, J[k][1] * LS];
    const z = lg.z;
    for (const t of lg.tri) {
      const A = W(t.a);
      const r = Math.atan2(J[t.b][1] - J[t.a][1], J[t.b][0] - J[t.a][0]);
      t.m.position.set(A[0], A[1], z);
      t.m.rotation.set(0, 0, r - t.r0);
    }
    for (const b of lg.bars) setBar(b.m, W(b.a), W(b.b), b.a === 'O' ? 0.007 : 0.006, 0.003, z + (b.a === 'O' ? lg.side * 0.0035 * lg.leg.face : 0));
    for (const p of lg.pins) {
      const P = W(p.k);
      p.m.position.set(P[0], P[1], z);
    }
    const F = W('F');
    lg.foot.position.set(F[0], F[1], z);
  }
  // gear trains: crank gears turn with the crank, the drive gear the other way (1 : 1)
  for (const {side, gears} of R.gears) {
    const phi = side < 0 ? s.phiL : s.phiR + RIGHT_PHASE;
    const th = -phi; // DIR
    for (const g of gears) g.mesh.rotation.z = g.kind === 'crank' ? th : -th + Math.PI / 20;
  }
  // arm
  R.arm.rotation.y = -s.rot;
  R.pinion.rotation.z = (s.rot * 0.075) / 0.009;
  R.car.position.y = s.lift - (G.deck2 + G.deckT);
  R.screwTex.offset.y = (s.lift / 0.008) * 0.25; // the thread turns as the carriage climbs
  R.slider.position.x = G.R0 + s.ext;
  for (const [i, p] of R.hpin.entries()) p.rotation.z = ((i ? -1 : 1) * s.ext) / 0.008;
  // gripper: pivots hang hangDrop + 0.02 below the carriage, the tips where tipDrop() and jawGap() put them
  const pivotY = -0.02;
  const tipRel = pivotY - G.jawL * Math.cos(s.jaw);
  const half = jawGap(s.jaw) / 2;
  for (const j of R.jaws) {
    const a = new V3(0, pivotY, j.k * 0.0105);
    const b = new V3(0, tipRel, j.k * (half + 0.0025));
    const d = b.clone().sub(a);
    const len = d.length();
    j.m.position.copy(a).add(b).multiplyScalar(0.5);
    j.m.scale.set(0.012, len + 0.004, 0.005);
    _q.setFromUnitVectors(new V3(0, 1, 0), d.normalize());
    j.m.quaternion.copy(_q);
  }
  R.jawPads.forEach((p, i) => p.position.set(0, tipRel + 0.007, (i ? 1 : -1) * (half + 0.002)));
  R.syncGears[0].rotation.x = s.jaw * 2;
  R.syncGears[1].rotation.x = -s.jaw * 2;
  R.gate.rotation.x = s.gate; // hinged at the bottom edge, swings out toward +z
  // accents
  for (const [k, m] of Object.entries(R.lit)) if (m) setLit(m, act[k] ?? 0);
}


// ------------------------------------------------------------ the EV3 transport robot
function buildEv3() {
  const root = new THREE.Group();
  const out = {root};
  // chassis: brick, motors, wheels, caster
  const brick = box(0.11, 0.045, 0.075, MAT.ev3);
  brick.position.set(-0.02, 0.085, 0);
  root.add(brick);
  const scr = box(0.03, 0.002, 0.04, std('#9fb0a2', {roughness: 0.3}));
  scr.position.set(0.0, 0.1085, 0);
  root.add(scr);
  const btns = box(0.022, 0.003, 0.022, MAT.ev3d);
  btns.position.set(-0.045, 0.1085, 0);
  root.add(btns);
  for (const k of [-1, 1]) {
    const mot = box(0.12, 0.035, 0.03, MAT.ev3);
    mot.position.set(-0.01, 0.045, k * 0.04);
    root.add(mot);
    const mr = box(0.03, 0.03, 0.031, MAT.ev3r);
    mr.position.set(0.035, 0.05, k * 0.04);
    root.add(mr);
  }
  out.wheels = [-1, 1].map((k) => {
    const g = new THREE.Group();
    g.position.set(0, EV.wheelR, k * EV.halfTrack);
    const t = cyl(EV.wheelR, 0.022, MAT.tire, 24);
    t.rotation.x = Math.PI / 2;
    g.add(t);
    const hub = cyl(EV.wheelR * 0.6, 0.024, MAT.ev3, 12);
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
    const spoke = box(EV.wheelR * 1.1, 0.006, 0.025, MAT.ev3r);
    g.add(spoke);
    root.add(g);
    return g;
  });
  const cast = new THREE.Mesh(new THREE.SphereGeometry(0.01, 12, 10), MAT.steel);
  cast.position.set(-0.085, 0.01, 0);
  root.add(cast);
  const beam = box(0.13, 0.008, 0.012, MAT.ev3d);
  beam.position.set(0.02, 0.025, 0);
  root.add(beam);
  // light sensor: ahead, looking down at the line
  const ls = box(0.022, 0.03, 0.022, MAT.ev3);
  ls.position.set(EV.sensorX, 0.02, 0);
  root.add(ls);
  const lsEye = cyl(0.005, 0.002, std('#ff3b30', {emissive: new THREE.Color('#ff3b30'), emissiveIntensity: 0.6}), 12);
  lsEye.position.set(EV.sensorX, 0.004, 0);
  root.add(lsEye);
  out.lightSensor = ls;
  // ultrasonic: on the +z side at the rear, two "eyes" facing out
  const us = new THREE.Group();
  us.position.set(EV.usX, 0.07, EV.halfW - 0.005);
  const usb = box(0.045, 0.024, 0.02, MAT.ev3);
  us.add(usb);
  for (const k of [-1, 1]) {
    const e = cyl(0.008, 0.006, std('#d0352d', {roughness: 0.4}), 16);
    e.rotation.x = Math.PI / 2;
    e.position.set(k * 0.012, 0, 0.012);
    us.add(e);
  }
  root.add(us);
  out.us = us;
  // the tilting tray: beige board on a hinge along its +z edge, pink rear plate, the start button on a post
  const pivot = new THREE.Group();
  pivot.position.set(0, EV.trayY, EV.trayHalf);
  root.add(pivot);
  out.tray = pivot;
  const tl = EV.trayX[1] - EV.trayX[0];
  const tray = box(tl, 0.004, EV.trayHalf * 2, MAT.beige);
  tray.position.set((EV.trayX[0] + EV.trayX[1]) / 2, -0.002, -EV.trayHalf);
  pivot.add(tray);
  const rear = box(0.004, 0.05, EV.trayHalf * 2, MAT.pink);
  rear.position.set(EV.trayX[0] + 0.002, 0.025, -EV.trayHalf);
  pivot.add(rear);
  const front = box(0.004, 0.012, EV.trayHalf * 2, MAT.beige);
  front.position.set(EV.trayX[1] - 0.002, 0.006, -EV.trayHalf);
  pivot.add(front);
  const tower = box(0.03, EV.trayY - 0.1, 0.03, MAT.ev3d);
  tower.position.set(0, (EV.trayY + 0.1) / 2 - 0.004, 0);
  root.add(tower);
  // the button: a grey touch-sensor block with a red plunger, on a post at the tray's rear corner
  const bt = new THREE.Group();
  bt.position.set(EV.button[0], 0, EV.button[1]);
  root.add(bt);
  const post = box(0.014, EV.buttonTop - 0.012 - 0.1, 0.014, MAT.ev3d);
  post.position.y = 0.1 + (EV.buttonTop - 0.012 - 0.1) / 2;
  bt.add(post);
  const body = box(0.022, 0.012, 0.022, MAT.ev3);
  body.position.y = EV.buttonTop - 0.012;
  bt.add(body);
  const plMat = lit(MAT.ev3r);
  const plunger = cyl(0.006, 0.008, plMat, 12);
  plunger.position.y = EV.buttonTop - 0.004;
  bt.add(plunger);
  out.plunger = plunger;
  out.plMat = plMat;
  out.buttonGroup = bt;
  shadowAll(root);
  return out;
}
function poseEv3(E, s) {
  E.root.position.set(s.ex, 0, s.ez);
  E.root.rotation.y = s.eh;
  E.wheels[0].rotation.z = -s.ewl;
  E.wheels[1].rotation.z = -s.ewr;
  E.tray.rotation.x = s.etilt; // raises the -z edge: the nut slides off the +z side
  E.plunger.position.y = EV.buttonTop - 0.004 - (s.btn ? 0.003 : 0);
  setLit(E.plMat, s.btn ? 1 : 0);
}

// ------------------------------------------------------------ props: boards with the line, platform, nut tray, nuts
function buildProps(sx, sz) {
  const root = new THREE.Group();
  const out = {root};
  // white boards with the black line, the red start tape and the yellow mark at the platform
  const B0 = {x0: -0.66, x1: 1.42, z0: 0.18, z1: 0.98};
  const W = B0.x1 - B0.x0;
  const D = B0.z1 - B0.z0;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = Math.round((2048 * D) / W);
  const g = c.getContext('2d');
  const toPx = (x, z) => [((x - B0.x0) / W) * c.width, ((z - B0.z0) / D) * c.height];
  g.fillStyle = '#f7f7f4';
  g.fillRect(0, 0, c.width, c.height);
  // board seams
  g.strokeStyle = 'rgba(0,0,0,.12)';
  g.lineWidth = 2;
  for (const x of [0.38]) {
    const [a] = toPx(x, 0);
    g.beginPath();
    g.moveTo(a, 0);
    g.lineTo(a, c.height);
    g.stroke();
  }
  g.strokeStyle = '#151515';
  g.lineWidth = (EV.lineW / W) * c.width;
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i <= 400; i++) {
    const [x, z] = linePoint((i / 400) * LAP);
    const [px, py] = toPx(x, z);
    if (i) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.stroke();
  const tape = (x, z, w, d, col) => {
    const [a, b] = toPx(x - w / 2, z - d / 2);
    const [e, f] = toPx(x + w / 2, z + d / 2);
    g.fillStyle = col;
    g.fillRect(a, b, e - a, f - b);
  };
  tape(0.15 + EV.sensorX, 0.3, 0.025, 0.16, 'rgba(214,40,40,.85)');
  tape((BLOCK.x0 + BLOCK.x1) / 2, 0.3, 0.025, 0.14, 'rgba(240,184,20,.9)');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const board = new THREE.Mesh(new THREE.BoxGeometry(W, 0.006, D), [MAT.white, MAT.white, new THREE.MeshStandardMaterial({map: tex, roughness: 0.7}), MAT.white, MAT.white, MAT.white]);
  board.position.set((B0.x0 + B0.x1) / 2, 0.003, (B0.z0 + B0.z1) / 2);
  board.receiveShadow = true;
  root.add(board);
  out.board = board;
  // the wooden platform
  const blk = box(BLOCK.x1 - BLOCK.x0, BLOCK.h - 0.006, BLOCK.z1 - BLOCK.z0, MAT.wood);
  blk.position.set((BLOCK.x0 + BLOCK.x1) / 2, 0.006 + (BLOCK.h - 0.006) / 2, (BLOCK.z0 + BLOCK.z1) / 2);
  root.add(blk);
  // nut tray: green tray on an aluminium-extrusion stand
  const st = new THREE.Group();
  st.position.set(sx, 0, sz);
  root.add(st);
  for (const kx of [-1, 1])
    for (const kz of [-1, 1]) {
      const leg = box(0.02, STAND.h, 0.02, MAT.alu);
      leg.position.set(kx * (STAND.w / 2 - 0.01), STAND.h / 2, kz * (STAND.d / 2 - 0.01));
      st.add(leg);
    }
  for (const kz of [-1, 1]) {
    const r = box(STAND.w, 0.02, 0.02, MAT.alu);
    r.position.set(0, STAND.h - 0.01, kz * (STAND.d / 2 - 0.01));
    st.add(r);
  }
  for (const kx of [-1, 1]) {
    const r = box(0.02, 0.02, STAND.d, MAT.alu);
    r.position.set(kx * (STAND.w / 2 - 0.01), STAND.h - 0.01, 0);
    st.add(r);
  }
  const trayFloor = box(STAND.w - 0.03, 0.004, STAND.d - 0.03, MAT.green);
  trayFloor.position.y = STAND.floor - 0.002;
  st.add(trayFloor);
  for (const [w, d, x, z] of [[STAND.w - 0.02, 0.006, 0, STAND.d / 2 - 0.013], [STAND.w - 0.02, 0.006, 0, -(STAND.d / 2 - 0.013)], [0.006, STAND.d - 0.02, STAND.w / 2 - 0.013, 0], [0.006, STAND.d - 0.02, -(STAND.w / 2 - 0.013), 0]]) {
    const r = box(w, STAND.rim - STAND.floor + 0.004, d, MAT.green);
    r.position.set(x, (STAND.rim + STAND.floor) / 2, z);
    st.add(r);
  }
  for (const [dx, dz] of NUTS_DECOR) {
    const n = new THREE.Mesh(NUT_GEO, MAT.nut);
    n.position.set(dx, STAND.floor + G.nutH / 2, dz);
    n.rotation.y = dx * 9;
    st.add(n);
  }
  shadowAll(root);
  board.castShadow = false;
  return out;
}

// ------------------------------------------------------------ the whole cell
/** Everything on the floor, with thin edges. pose(s, act, {xray, trail}) sets it from one world state; act says which
 *  actuators are being driven (they turn orange), xray 0..1 fades the decks over the electronics. */
export function buildCell(sx, sz) {
  const root = new THREE.Group();
  const robot = buildRobot();
  const ev3 = buildEv3();
  const props = buildProps(sx, sz);
  const nut = new THREE.Mesh(NUT_GEO, MAT.nut);
  nut.castShadow = true;
  root.add(robot.root, ev3.root, props.root, nut);

  const dark = lineMaterial('#2c3540', 0.55);
  const light = lineMaterial('#aeb7c0', 0.5); // on black parts a dark edge would vanish
  const black = new Set([MAT.black, MAT.servo, MAT.tire, MAT.pcbChip, MAT.ev3d]);
  const small = (m) => {
    m.geometry.computeBoundingSphere();
    return m.geometry.boundingSphere.radius * Math.max(m.scale.x, m.scale.y, m.scale.z) < 0.009;
  };
  addEdges(root, (m) => (Array.isArray(m.material) || (m.geometry !== BAR_GEO && small(m)) ? null : black.has(m.material) ? light : dark), 30);

  const decks = [robot.parts.deck1.material, robot.parts.deck2.material];
  const deckEdge = dark.clone();
  for (const d of [robot.parts.deck1, robot.parts.deck2]) for (const c of d.children) c.material = deckEdge;
  return {
    root,
    pose(s, act, {xray = 0, trail = false} = {}) {
      poseRobot(robot, s, act);
      poseEv3(ev3, s);
      nut.position.set(s.px, s.py, s.pz);
      // in the box and on the gate the nut tips with the robot, on the tray with the EV3
      const rides = s.pm === 3 || s.pm === 4 ? s.yaw : s.pm === 5 ? s.eh : null;
      nut.rotation.set(0, rides ?? s.pyaw, 0);
      if (rides !== null) nut.rotateX(s.ptilt);
      robot.trace.visible = trail;
      for (const m of decks) m.opacity = 0.5 - 0.4 * xray;
      deckEdge.opacity = 0.55 - 0.3 * xray;
    },
  };
}
