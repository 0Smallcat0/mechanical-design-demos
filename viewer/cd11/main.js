// CD-11 cycloidal reducer, the interactive page: the model (reducer.js) and every number (kin.js, from data.json) on
// the shared frame. One input, the crank angle, runs at the rated 3000 rpm times the playback speed.
import {createCamera} from '../camera.js';
import {add, heat, pathOf, set} from '../draw.js';
import {clamp, ease, toward} from '../ease.js';
import {$, choice, createLabels, createTour, everyFrame, handle, put, shortcuts, slider, start, still, toggle, withWebGL} from '../frame.js';
import {createStage} from '../stage.js';
import {CYCLE, N, NW, P, PROFILE, R, RATED_T, RPM_IN, RW, S, T, Z, bearingLoad, e, l10h, outPinLoads, pinBending, pinLoads, pose, r} from './kin.js';
import {buildReducer} from './reducer.js';

const RAD = Math.PI / 180;
const SLOWEST = 1 / 400;
const FASTEST = 1 / 10;
const START = {view: 'overview', cut: 'solid', explode: false, forces: false, discB: true, labels: true, play: 1 / 100, tin: RATED_T, paused: false};

// ------------------------------------------------------------ state
const st = {...START, cut: 'section', paused: still, th: 20, th0: 20, why: null, ex: 0, fo: 0, b: 1, tinGoal: null, before: null};

// ------------------------------------------------------------ views (mm, degrees)
const VIEWS = {
  overview: {x: 0, y: 0, z: 12, az: 34, el: 19, w: 150, h: 122},
  face: {x: 0, y: 0, z: 0, az: 184, el: 4, w: 118, h: 118},
  side: {x: 0, y: 2, z: 4, az: 140, el: 27, w: 140, h: 126},
  close: {x: 0, y: -18, z: 4, az: 186, el: 6, w: 78, h: 62},
};
// taken apart, the row of parts is seen from the side it was seen from before
const APART = {x: 0, y: 0, z: 14, el: 15, w: 300, h: 132};
function goal(view, {ex, size: [W]}) {
  const v = VIEWS[view];
  const narrow = W < 620;
  const at = {...v, px: narrow ? 14 : 150, py: narrow ? 44 : 26};
  if (view === 'close') Object.assign(at, {px: 0, py: 0});
  if (!ex) return at;
  const k = ease(ex);
  const out = {...APART, az: view === 'overview' ? 62 : 118, px: narrow ? 6 : 24, py: narrow ? 50 : 74};
  for (const key in at) at[key] += (out[key] - at[key]) * k;
  return at;
}

// ------------------------------------------------------------ labels: points on the parts (mm)
const mid = S.Z_RING0 + S.RING_L / 2;
const part = (id, name, sub, at, row) => ({id, name, sub, at, row});
function labels() {
  if (!st.labels || st.why) return null;
  const p = pose(st.th);
  const turned = (rad, deg) => [rad * Math.cos(deg * RAD), rad * Math.sin(deg * RAD)];
  if (st.ex > 0.85) {
    const top = P.housing_od / 2 - 6;
    return [
      part('x1', 'Input cover', 'A6061-T6', [0, top, S.Z_RING0 - S.COVER_T - 78], 'top'),
      part('x2', 'Eccentric shaft', `Ø${S.SHAFT_D}, cams Ø${2 * S.CAM_R} at ±${e} mm`, [0, 0, st.cut === 'section' ? -12 : 7], 'top'), // where the housing leaves it in sight
      part('x3', 'Disc A', `${Z} lobes, AISI 52100`, [p.cA[0] + 36, p.cA[1] - 14, -38 + T], 'bottom'),
      part('x4', 'Pin housing', `${N} ring pins Ø${2 * r}`, [0, -P.housing_od / 2, mid], 'bottom'),
      part('x5', 'Disc B', `180° phase, profile +${(180 / Z).toFixed(1)}°`, [p.cB[0], p.cB[1] - 34, 36 + S.Z_DISC2 + T / 2], 'bottom'),
      part('x6', 'Output flange', `${NW} pins Ø${P.output_pin_diameter}`, [0, P.output_flange_d / 2 - 3, S.Z_FLANGE + 72 + P.output_flange_t], 'top'),
      part('x7', 'Output cover', 'A6061-T6', [0, top, S.Z_FLANGE - 0.5 + S.COVER_T + 112], 'top'),
    ];
  }
  if (st.ex > 0.02) return null;
  const hole = `Ø${P.output_pin_diameter + 2 * e} hole = pin + 2e`;
  if (st.view === 'overview') {
    return [
      part('o1', 'Pin housing', `Ø${P.housing_od}, ${N} pins Ø${2 * r}`, st.cut === 'section' ? [0.2, P.housing_od / 2 - 5, mid] : [...turned(P.housing_od / 2, 14), mid]),
      part('o2', 'Output cover', `A6061-T6, ${P.housing_bolts} bolts on Ø${P.housing_bolt_pcd}`, [-20, 36, S.Z_FLANGE - 0.5 + S.COVER_T]),
      part('o3', 'Output shaft', `Ø${P.shaft_d}, ${(RPM_IN / Z).toFixed(1)} rpm`, [0, -P.shaft_d / 2 + 4, S.Z_FLANGE + P.output_flange_t + 28]),
    ];
  }
  if (st.cut === 'solid') return null; // the housing hides the rest
  const nearest = (deg) => {
    // the output pin closest to that direction right now
    const step = 360 / NW;
    return turned(RW, p.flange + step * Math.round((deg - p.flange) / step));
  };
  if (st.view === 'face' && !st.forces) {
    return [
      part('f1', 'Ring pin', `${N} × Ø${2 * r}, contact gap 0`, [...turned(R, 30), S.Z_RING0]),
      part('f2', 'Disc A', `${Z} lobes, e = ${e} mm`, [p.cA[0] + 26, p.cA[1] - 21, 0]),
      part('f3', 'Output pin', hole, [...nearest(205), 0]),
    ];
  }
  if (st.view === 'side') {
    return [
      part('s1', 'Ring pin', `${N} × Ø${2 * r}, contact gap 0`, [...turned(R, 60), S.Z_RING0]),
      part('s2', 'Bearing 6804', '20 × 32 × 7 mm', [p.cA[0] + 9.2, p.cA[1] + 9.2, S.Z_DISC1]),
      part('s3', 'Output pin', hole, [...nearest(45), S.Z_DISC1]),
    ];
  }
  return null;
}

// ------------------------------------------------------------ the 3D view
const canvas = $('#view canvas');
const stage = withWebGL(() => createStage(canvas, {size: 110, floorY: -P.housing_od / 2 - 0.5, shadowArea: 190}));
const model = stage && buildReducer();
if (stage) stage.scene.add(model.root);
const label = stage && createLabels($('.labels'), stage);
const camera = createCamera(goal, st.view);

// ------------------------------------------------------------ what the controls do
const act = {
  view: (v) => {
    st.view = v;
    camera.go(v, still);
  },
  cut: (v) => (st.cut = v),
  explode: () => (st.explode = !st.explode),
  forces: () => (st.forces = !st.forces),
  discB: () => (st.discB = !st.discB),
  labels: () => (st.labels = !st.labels),
  pause: () => {
    if (st.why) st.why = null;
    else st.paused = !st.paused;
  },
  nudge: (deg) => {
    st.paused = true;
    st.why = null;
    st.th += deg;
  },
  why: (open = !st.before) => {
    if (open === !!st.before) return;
    if (open) {
      // look straight at the discs, through the housing if it is closed
      st.before = {view: st.view, cut: st.cut};
      if (st.cut === 'solid') st.cut = 'glass';
      st.explode = false;
      act.view('face');
      st.th0 = st.th;
      st.why = {u: 0, from: st.th, v0: st.paused ? 0 : (RPM_IN / 60) * st.play};
      st.paused = false;
    } else {
      st.cut = st.before.cut;
      act.view(st.before.view);
      st.before = null;
      st.why = null;
    }
    $('#why').hidden = !open;
    $('#why-open').setAttribute('aria-expanded', String(open));
  },
};

/** the 11:1 run: from the present speed to exactly Z crank turns at rest after RUN seconds */
const RUN = 5.4;
const runTurns = (u, v0) => {
  const x = clamp(u / RUN, 0, 1);
  return Z * ease(x) + v0 * RUN * (x - 6 * x ** 3 + 8 * x ** 4 - 3 * x ** 5);
};

const show = {
  view: choice('#views', (v) => hand(() => act.view(v))),
  cut: choice('#housing', (v) => hand(() => act.cut(v))),
  explode: toggle('#explode', () => hand(act.explode)),
  forces: toggle('#forces', () => hand(act.forces)),
  discB: toggle('#discB', () => hand(act.discB)),
  labels: toggle('#labels', () => hand(act.labels)),
  play: slider('#play', (k) => `1/${Math.round(1 / playOf(k))} of real speed`, (k) => hand(() => (st.play = playOf(k)))),
  tin: slider('#torque', (v) => `${v.toFixed(2)} N·m${Math.abs(v - RATED_T) < 0.01 ? ' (rated)' : ''}`, (v) =>
    hand(() => {
      st.tin = v;
      st.tinGoal = null;
    })),
};
function playOf(k) {
  return SLOWEST * (FASTEST / SLOWEST) ** k;
}
const kOf = (play) => Math.log(play / SLOWEST) / Math.log(FASTEST / SLOWEST);
$('#pause').addEventListener('click', () => hand(act.pause));
$('#back').addEventListener('click', () => hand(() => act.nudge(-15)));
$('#ahead').addEventListener('click', () => hand(() => act.nudge(15)));
$('#why-open').addEventListener('click', () => hand(() => act.why()));

const load = (v, seconds) => () => (st.tinGoal = {from: st.tin, to: v, u: 0, seconds});
const tour = createTour(
  '#tour',
  [
    [3.6, act.explode],
    [8.6, act.explode],
    [10.2, () => act.cut('glass')],
    [11.2, () => act.view('face')],
    [15.6, act.forces],
    [19.8, load(2, 1.4)],
    [23.6, load(RATED_T, 0.8)],
    [25.2, () => act.why(true)],
    [31.8, () => act.why(false)],
    [32.4, act.forces],
    [33.2, () => act.view('side')],
    [35.2, () => act.cut('section')],
  ],
  41,
  {
    begin: () => {
      act.why(false);
      Object.assign(st, START);
      act.view('overview');
    },
    end: () => {},
  },
);
/** the visitor did something: the tour hands over where it stands */
function hand(fn) {
  tour.stop();
  fn();
}
handle(canvas, {
  turn: (az, el) => camera.turn(az, el, {ex: st.ex, size: stage.size}),
  zoom: (f) => camera.zoom(f),
  touched: () => tour.stop(),
});
shortcuts({
  Space: () => hand(act.pause),
  KeyE: () => hand(act.explode),
  KeyF: () => hand(act.forces),
  KeyW: () => hand(() => act.why()),
  KeyC: () => hand(() => act.cut({solid: 'glass', glass: 'section', section: 'solid'}[st.cut])),
  Digit1: () => hand(() => act.view('overview')),
  Digit2: () => hand(() => act.view('face')),
  Digit3: () => hand(() => act.view('side')),
  Digit4: () => hand(() => act.view('close')),
  ArrowLeft: () => hand(() => act.nudge(-15)),
  ArrowRight: () => hand(() => act.nudge(15)),
  Escape: () => hand(() => act.why(false)),
});

// ------------------------------------------------------------ drawings in the data column; all seen from the input end, +x to the left
const css = (name) => `var(--${name})`;

const dials = (() => {
  const g = $('#dials');
  const dial = (cx, ticks, color, name) => {
    add(g, 'text', {x: cx, y: 106, 'text-anchor': 'middle', text: name});
    add(g, 'circle', {cx, cy: 46, r: 42, fill: 'none', stroke: css('line')});
    for (let i = 0; i < ticks; i++) {
      const a = (2 * Math.PI * i) / ticks;
      add(g, 'line', {x1: cx + 37 * Math.sin(a), y1: 46 - 37 * Math.cos(a), x2: cx + 42 * Math.sin(a), y2: 46 - 42 * Math.cos(a), stroke: css('muted')});
    }
    const hand = add(g, 'line', {x1: cx, y1: 46, stroke: color, 'stroke-width': 3, 'stroke-linecap': 'round'});
    add(g, 'circle', {cx, cy: 46, r: 4, fill: color});
    return (turns) => set(hand, {x2: cx + 33 * Math.sin(360 * turns * RAD), y2: 46 - 33 * Math.cos(360 * turns * RAD)}); // 0 is at the top
  };
  const input = dial(46, 12, css('fg'), 'Input');
  const output = dial(160, Z, css('hot'), 'Output');
  return (turns) => {
    input(turns);
    output(-turns / Z);
  };
})();

const bars = (() => {
  const g = $('#pins');
  const TOP = 200;
  const y = (F) => 8 + 132 * (1 - Math.min(F, TOP) / TOP);
  for (const v of [0, 50, 100, 150, 200]) {
    add(g, 'line', {x1: 30, x2: 372, y1: y(v), y2: y(v), stroke: css(v ? 'line' : 'muted')});
    add(g, 'text', {x: 24, y: y(v) + 4, 'text-anchor': 'end', text: String(v)});
  }
  const step = 342 / N;
  const cols = Array.from({length: N}, (_, k) => {
    const x = 30 + step * k;
    return {
      a: add(g, 'rect', {x: x + 4, width: 9.5, rx: 1.5}),
      b: add(g, 'rect', {x: x + 15, width: 9.5, rx: 1.5, fill: css('partB')}),
      n: add(g, 'text', {x: x + step / 2, y: 157, 'text-anchor': 'middle', text: String(k + 1)}),
    };
  });
  return (L) =>
    L.forEach(({FA, FB}, k) => {
      const c = cols[k];
      set(c.a, {y: y(FA), height: Math.max(0, y(0) - y(FA)), fill: heat(FA / 140)});
      set(c.b, {y: y(FB), height: Math.max(0, y(0) - y(FB))});
      c.n.classList.toggle('strong', FA > 0.2);
    });
})();

const outPins = (() => {
  const g = $('#outpins');
  add(g, 'circle', {cx: 44, cy: 44, r: 30, fill: 'none', stroke: css('line')});
  const dots = Array.from({length: NW}, () => add(g, 'circle', {}));
  return (F, turn) =>
    F.forEach((f, k) => {
      const a = (2 * Math.PI * k) / NW + turn * RAD;
      const on = f > 0.5;
      set(dots[k], {cx: 44 - 30 * Math.cos(a), cy: 44 - 30 * Math.sin(a), r: 4.5 + 7 * Math.min(1, f / 200), fill: on ? heat(f / 200) : css('bg'), stroke: on ? 'none' : css('muted')});
    });
})();

const centres = (() => {
  const g = $('#centres');
  add(g, 'circle', {cx: 44, cy: 44, r: 26, fill: 'none', stroke: css('muted'), 'stroke-dasharray': '3 4'});
  const arm = add(g, 'line', {stroke: css('fg')});
  add(g, 'circle', {cx: 44, cy: 44, r: 3, fill: css('fg')});
  const disc = (color, name) => [add(g, 'circle', {r: 10, fill: css(color)}), add(g, 'text', {'text-anchor': 'middle', class: 'on-part', text: name})];
  const A = disc('partA', 'A');
  const B = disc('partB', 'B');
  return (th) => {
    const dx = 26 * Math.cos(th * RAD);
    const dy = 26 * Math.sin(th * RAD);
    set(arm, {x1: 44 - dx, y1: 44 - dy, x2: 44 + dx, y2: 44 + dy});
    for (const [[c, t], s] of [[A, -1], [B, 1]]) {
      set(c, {cx: 44 + s * dx, cy: 44 + s * dy});
      set(t, {x: 44 + s * dx, y: 48 + s * dy});
    }
  };
})();

// one lobe is marked: where it started (dashed) and where it is now
const lobe = (() => {
  const g = $('#lobe');
  const c = 150;
  const k = 3.1;
  const at = (x, y) => [c - x * k, c - y * k];
  add(g, 'circle', {cx: c, cy: c, r: (R + r + 3) * k, fill: 'color-mix(in srgb, var(--fg) 8%, transparent)'});
  const disc = add(g, 'path', {d: pathOf(PROFILE.filter((_, i) => i % 3 === 0).map(([x, y]) => [-x * k, -y * k]), true), fill: css('partA')});
  for (let i = 0; i < N; i++) {
    const [cx, cy] = at(R * Math.cos((2 * Math.PI * i) / N), R * Math.sin((2 * Math.PI * i) / N));
    add(g, 'circle', {cx, cy, r: r * k, fill: css('bg'), stroke: css('fg')});
  }
  const from = add(g, 'line', {x1: c, y1: c, stroke: css('fg'), 'stroke-dasharray': '4 4'});
  const swept = add(g, 'path', {fill: 'none', stroke: css('hot'), 'stroke-width': 2.5});
  const now = add(g, 'line', {stroke: css('hot'), 'stroke-width': 3});
  const tip = add(g, 'circle', {r: 6, fill: css('hot')});
  const crank = add(g, 'line', {x1: c, y1: c, stroke: css('fg'), 'stroke-width': 2.5});
  add(g, 'circle', {cx: c, cy: c, r: 3.5, fill: css('fg')});
  return (p, start) => {
    const a = p.rotA * RAD;
    const [cx, cy] = at(...p.cA);
    set(disc, {transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${p.rotA.toFixed(3)})`});
    const [x0, y0] = at(29.4 * Math.cos(start), 29.4 * Math.sin(start));
    set(from, {x2: x0, y2: y0});
    const n = Math.max(2, Math.ceil(Math.abs(a - start) / 0.05));
    set(swept, {d: pathOf(Array.from({length: n + 1}, (_, i) => at(22 * Math.cos(start + ((a - start) * i) / n), 22 * Math.sin(start + ((a - start) * i) / n))))});
    const [x1, y1] = at(p.cA[0] + 30 * Math.cos(a), p.cA[1] + 30 * Math.sin(a));
    set(now, {x1: cx, y1: cy, x2: x1, y2: y1});
    set(tip, {cx: x1, cy: y1});
    const [x2, y2] = at(p.cA[0] * 6, p.cA[1] * 6);
    set(crank, {x2, y2});
  };
})();

// ------------------------------------------------------------ numbers
const whole = (v) => Math.round(v).toLocaleString('en-US');
function numbers() {
  const {th, tin} = st;
  const p = pose(th);
  const L = pinLoads(th, tin);
  const most = (key) => Math.max(...L.map((x) => x[key]));
  const F = outPinLoads(th, tin);
  const turns = (th - st.th0) / 360;
  bars(L);
  dials(turns);
  outPins(F, p.flange);
  centres(th);
  put('tin', tin.toFixed(2));
  put('tout', (tin * Z * P.efficiency).toFixed(2));
  put('turns-in', turns.toFixed(2));
  put('turns-out', (turns / Z).toFixed(3));
  put('crank', `${Math.round(((th % 360) + 360) % 360)}°`);
  put('pin', `${most('FA').toFixed(1)} N`);
  put('contact', `${L.filter((x) => x.FA > 0.2).length} of ${N}`);
  put('hertz', `${whole(most('pA'))} MPa`);
  put('hertz-peak', `${whole(CYCLE.pMax * Math.sqrt(tin / RATED_T))} MPa`);
  put('bearing', `${whole(bearingLoad(th, tin))} N`);
  put('bearing-peak', `${whole(CYCLE.bMax * (tin / RATED_T))} N`);
  put('life', `${whole(l10h(tin))} h`);
  const f = Math.max(...F);
  put('outpin', `${f.toFixed(1)} N`);
  put('bending', `${pinBending(f).toFixed(1)} MPa`);
  if (st.before) {
    const start0 = (-st.th0 / Z) * RAD;
    const deg = p.rotA - start0 / RAD;
    lobe(p, start0);
    put('why-turns', turns.toFixed(2));
    put('why-deg', `${deg < -0.05 ? '−' : ''}${Math.abs(deg).toFixed(1)}°`);
    put('why-lobes', (-deg / (360 / Z)).toFixed(2));
  }
}

// ------------------------------------------------------------ every frame
function controls() {
  show.view(camera.moved ? null : st.view);
  show.cut(st.cut);
  show.explode(st.explode);
  show.forces(st.forces);
  show.discB(st.discB);
  show.labels(st.labels);
  show.play(kOf(st.play));
  show.tin(st.tin);
  put('pause', st.paused ? 'Run' : 'Pause');
  $('.scale').classList.toggle('on', st.forces);
}
let sinceNumbers = 1; // the first frame writes them
function move(dt) {
  tour.step(dt);
  if (st.why) {
    st.why.u += dt;
    st.th = st.why.from + 360 * runTurns(st.why.u, st.why.v0);
  } else if (!st.paused) st.th += 360 * (RPM_IN / 60) * st.play * dt;
  if (st.tinGoal) {
    const g = st.tinGoal;
    g.u += dt / g.seconds;
    st.tin = g.from + (g.to - g.from) * ease(g.u);
    if (g.u >= 1) st.tinGoal = null;
  }
  st.ex = toward(st.ex, st.explode ? 1 : 0, dt, still ? 0.01 : 1.6);
  st.fo = toward(st.fo, st.forces ? 1 : 0, dt, 0.4);
  st.b = toward(st.b, st.discB ? 1 : 0, dt, 0.4);
  controls();
  sinceNumbers += dt;
  if (sinceNumbers > 0.066) {
    sinceNumbers = 0;
    numbers();
  }
}
if (stage) {
  start($('#view'), stage, (dt, ms) => {
    move(dt);
    model.setCut(st.cut);
    model.update(st.th, {explode: st.ex, forces: st.fo, tin: st.tin, discB: st.b, mark: st.before ? 1 : 0});
    stage.setCamera(camera.step(dt, {ex: st.ex, size: stage.size}));
    label(labels(), dt, st.ex > 0.85);
    stage.render(ms);
  });
} else everyFrame((dt) => move(dt));
