// SW-100 strain wave gear, the interactive page: the gear (gear.js) and its numbers (data.json) on the shared frame.
// One input, the wave generator's angle; the screen runs it at 1/100 of its speed.
import {createCamera} from '../camera.js';
import {add, pathOf, set} from '../draw.js';
import {ease, toward} from '../ease.js';
import {$, choice, createLabels, createTour, everyFrame, handle, put, shortcuts, slider, start, still, toggle, withWebGL} from '../frame.js';
import {createStage} from '../stage.js';
import {D, P, RATIO, apart, buildGear} from './gear.js';

const PLAY = 1 / 100;
const RUN = 8; // seconds for the 100-turn run
const START = {view: 'overview', explode: false, section: false, flex: false, rpm: 3000, paused: false};
const st = {...START, paused: still, turn: 30, ex: 0, fl: 0, run: null};

// ------------------------------------------------------------ views (mm, degrees)
const VIEWS = {
  overview: {x: 0, y: 0, z: 6, az: 218, el: 18, w: 96, h: 82},
  face: {x: 0, y: 0, z: 0, az: 180, el: 2, w: 76, h: 76},
  side: {x: 0, y: 0, z: 6, az: 262, el: 14, w: 92, h: 80},
};
function goal(view, {ex, size: [W]}) {
  const narrow = W < 620;
  const at = {...VIEWS[view], px: narrow ? 14 : 150, py: narrow ? 42 : 26};
  if (!ex) return at;
  const k = ease(ex);
  const out = {x: 0, y: 0, z: -20, az: 242, el: 14, w: 226, h: 88, px: narrow ? 6 : 24, py: narrow ? 48 : 70};
  for (const key in at) at[key] += (out[key] - at[key]) * k;
  return at;
}

// ------------------------------------------------------------ labels
const label4 = (at, rows) => [
  {id: 'cs' + rows, name: 'Circular spline', sub: `${D.ZC} internal teeth, fixed`, at: at.cs, row: rows && 'top'},
  {id: 'fs' + rows, name: 'Flexspline', sub: `${D.ZF} teeth, wall ${P.fs_wall_thickness} mm, output`, at: at.fs, row: rows && 'bottom'},
  {id: 'wg' + rows, name: 'Wave generator', sub: 'elliptical cam + flexible bearing', at: at.wg, row: rows && 'bottom'},
  {id: 'sh' + rows, name: 'Input shaft', sub: `Ø${P.shaft_d}`, at: at.sh, row: rows && 'top'},
];
function labels() {
  if (st.flex || st.fl > 0.05) return null;
  const off = apart(st.ex);
  if (st.ex > 0.85) {
    return label4({cs: [0, P.cs_od / 2, 5], fs: [0, -D.R_WALL, 24 + off.cup], wg: [0, -18, D.Z_B0 + off.generator], sh: [0, P.shaft_d / 2, -24 + off.shaft]}, 'x');
  }
  if (st.ex > 0.02) return null;
  if (st.section && st.view !== 'face') return label4({cs: [0, 32, 5], fs: [0, D.R_WALL - 0.3, 26], wg: [0, -14, 5], sh: [0, 0, -22]}, '');
  if (st.view === 'overview' && !st.section) return label4({cs: [24, 26, 0], fs: [-0.57 * D.R_WALL, 0.82 * D.R_WALL, 32], wg: [-14, 5, D.Z_B0], sh: [0, P.shaft_d / 2, -24]}, '');
  return null;
}

// ------------------------------------------------------------ the 3D view
const canvas = $('#view canvas');
const stage = withWebGL(() => createStage(canvas, {size: 72, floorY: -P.cs_od / 2 - 0.5, shadowArea: 130}));
const gear = stage && buildGear();
if (stage) stage.scene.add(gear.root);
const label = stage && createLabels($('.labels'), stage);
const camera = createCamera(goal, st.view, {elMin: -30, elMax: 70});

// ------------------------------------------------------------ what the controls do
const act = {
  view: (v) => {
    st.view = v;
    camera.go(v, still);
  },
  explode: () => (st.explode = !st.explode),
  section: () => (st.section = !st.section),
  flex: () => (st.flex = !st.flex),
  pause: () => {
    if (st.run) st.run = null;
    else st.paused = !st.paused;
  },
  run: () => {
    if (!st.run) st.run = {u: 0, from: st.turn};
  },
};
const show = {
  view: choice('#views', (v) => hand(() => act.view(v))),
  explode: toggle('#explode', () => hand(act.explode)),
  section: toggle('#section', () => hand(act.section)),
  flex: toggle('#flex', () => hand(act.flex)),
  rpm: slider('#speed', (v) => `${v.toLocaleString('en-US')} rpm, shown at 1/${1 / PLAY}`, (v) => hand(() => (st.rpm = v))),
};
$('#pause').addEventListener('click', () => hand(act.pause));
$('#run').addEventListener('click', () => hand(act.run));
const tour = createTour(
  '#tour',
  [
    [4, act.explode],
    [9, act.explode],
    [10.2, () => act.view('face')],
    [12, act.flex],
    [18.6, act.flex],
    [19.4, act.run],
    [28.2, () => act.view('side')],
    [29.2, act.section],
  ],
  34,
  {
    begin: () => {
      Object.assign(st, START, {run: null});
      act.view('overview');
    },
    end: () => {},
  },
);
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
  KeyC: () => hand(act.section),
  KeyF: () => hand(act.flex),
  Digit1: () => hand(() => act.view('overview')),
  Digit2: () => hand(() => act.view('face')),
  Digit3: () => hand(() => act.view('side')),
});

// ------------------------------------------------------------ drawings in the data column
const css = (name) => `var(--${name})`;
const RAD = Math.PI / 180;
/** the rim as an ellipse, its deflection drawn OVAL times too large, with its major axis, seen from the input end like the Face view */
const OVAL = 12;
const wave = (() => {
  const g = $('#wave');
  add(g, 'circle', {cx: 186, cy: 92, r: 72, fill: 'none', stroke: css('muted'), 'stroke-width': 1.5, 'stroke-dasharray': '4 4'});
  const rim = add(g, 'g');
  const more = (OVAL * D.W0) / ((D.RF + D.R_FS_IN) / 2);
  add(rim, 'path', {d: pathOf(Array.from({length: 120}, (_, i) => [72 * (1 + more * Math.cos((4 * Math.PI * i) / 120)) * Math.cos((2 * Math.PI * i) / 120), 72 * (1 + more * Math.cos((4 * Math.PI * i) / 120)) * Math.sin((2 * Math.PI * i) / 120)]), true), fill: 'none', stroke: css('fg'), 'stroke-width': 2});
  add(rim, 'line', {x1: -84, x2: 84, stroke: css('hot'), 'stroke-width': 1.5});
  for (const cx of [-81, 81]) add(rim, 'circle', {cx, r: 4.5, fill: css('hot')});
  return (deg) => set(rim, {transform: `translate(186 92) rotate(${deg.toFixed(2)})`});
})();
/** bending strain over the circle: two waves, drawn once and shifted with the generator */
const strain = (() => {
  const g = $('#strain');
  const X = (deg) => 40 + (deg / 360) * 332;
  add(g, 'line', {x1: 40, x2: 372, y1: 44, y2: 44, stroke: css('muted')});
  for (const [y, text] of [[10, 'max'], [44, '0'], [78, 'min']]) {
    if (y !== 44) add(g, 'line', {x1: 40, x2: 372, y1: y, y2: y, stroke: css('line')});
    add(g, 'text', {x: 32, y: y + 4, 'text-anchor': 'end', text});
  }
  for (const [deg, anchor] of [[0, 'start'], [90, 'middle'], [180, 'middle'], [270, 'middle'], [360, 'end']]) add(g, 'text', {x: X(deg), y: 100, 'text-anchor': anchor, text: `${deg}°`});
  const curve = add(g, 'path', {fill: 'none', stroke: css('hot'), 'stroke-width': 2});
  return (deg) => set(curve, {d: pathOf(Array.from({length: 91}, (_, i) => [X(i * 4), 44 - 34 * Math.cos(2 * (i * 4 - deg) * RAD)]))});
})();

// ------------------------------------------------------------ numbers
const f = D.AN.flexspline_fatigue;
put('strain', `${Math.round(f.peak_bending_strain * 1e6).toLocaleString('en-US')} µε`);
put('root', `${f.tooth_root_bending_stress_MPa.toFixed(0)} MPa`);
put('safety', f.goodman_safety_factor.toFixed(2));
put('gap', `${(D.AN.meshing.min_radial_gap_mm * 1000).toFixed(0)} µm`);
put('torque', `${P.rated_output_torque_Nm.toFixed(1)} N·m`);
function numbers(turn) {
  put('rin', st.rpm.toLocaleString('en-US'));
  put('rout', `${st.rpm ? '−' : ''}${(st.rpm / RATIO).toFixed(1)}`);
  const turns = st.run ? RATIO * ease(st.run.u / RUN) : 0;
  put('ain', st.run ? `${turns.toFixed(1)} turns` : `${Math.round(turn % (360 * RATIO)).toLocaleString('en-US')}°`);
  put('aout', st.run ? `−${((turns * 360) / RATIO).toFixed(1)}°` : `−${((turn / RATIO) % 360).toFixed(2)}°`);
  put('scale', st.flex ? 'The model now shows it ×20.' : '');
  wave(turn);
  strain(turn);
}

// ------------------------------------------------------------ every frame
let sinceNumbers = 1; // the first frame writes them
function move(dt) {
  tour.step(dt);
  if (!st.paused || st.run) st.turn += 360 * (st.rpm / 60) * PLAY * dt;
  if (st.run) {
    st.run.u += dt;
    if (st.run.u >= RUN) {
      st.turn += 360 * RATIO;
      st.run = null;
    }
  }
  const turn = st.turn + (st.run ? 360 * RATIO * ease(st.run.u / RUN) : 0);
  st.ex = toward(st.ex, st.explode ? 1 : 0, dt, still ? 0.01 : 1.6);
  st.fl = toward(st.fl, st.flex ? 1 : 0, dt, still ? 0.01 : 1);
  show.view(camera.moved ? null : st.view);
  show.explode(st.explode);
  show.section(st.section);
  show.flex(st.flex);
  show.rpm(st.rpm);
  put('pause', st.paused && !st.run ? 'Run' : 'Pause');
  sinceNumbers += dt;
  if (sinceNumbers > 0.066) {
    sinceNumbers = 0;
    numbers(turn);
  }
  return turn;
}
if (stage) {
  start($('#view'), stage, (dt, ms) => {
    gear.pose({turn: move(dt), ex: st.ex, flex: ease(st.fl), section: st.section});
    stage.setCamera(camera.step(dt, {ex: st.ex, size: stage.size}));
    label(labels(), dt, st.ex > 0.85);
    stage.render(ms);
  });
} else everyFrame((dt) => move(dt));
