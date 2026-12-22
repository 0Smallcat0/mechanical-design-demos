// The pick-up robot and the EV3, the interactive page: the simulated cell (cell.js, world.js) stepped at 240 Hz, its
// geometry (robot.js) and the shared frame. The buttons, the keyboard and the 44 s tour all press the same pad.
import {createCamera} from '../camera.js';
import {add, pathOf, set} from '../draw.js';
import {clamp, toward} from '../ease.js';
import {$, $$, choice, createLabels, createTour, everyFrame, handle, put, shortcuts, start, still, toggle, withWebGL} from '../frame.js';
import {createStage} from '../stage.js';
import {createCell, DT, TRIP} from './cell.js';
import {BLOCK, clawLocal, CR, EV, G, jawGap, LEGS, legAt, LS, STRIDE, tipDrop, toWorld, YC} from './kin.js';
import {buildCell} from './robot.js';
import {HELD, LENGTH, LOOK, SAY} from './tour.js';
import {supportAt} from './world.js';

const HOLD = matchMedia('(pointer: coarse)').matches ? 'Hold a key below to drive.' : 'Hold a key below, or its letter on the keyboard, to drive.';
const st = {view: 'overview', xray: false, trail: false, paused: false, x: 0, say: HOLD};
const say = (text) => (st.say = text);

// ------------------------------------------------------------ the cell
const GROUPS = ['Walking', 'The reach', 'The lift', 'Rotation', 'The gripper', 'The gate'];
const EVENTS = {
  grip: 'The gripper has the nut.',
  ev3go: 'The button press is the start signal: the EV3 starts following the line.',
  ev3stop: 'The side ultrasonic sees the platform under 10 cm: stop, tip the tray, unload.',
  ev3back: 'Unloaded; the EV3 follows the line back.',
  ev3home: 'The EV3 is back at its start.',
};
const cell = createCell({
  event: (what) => EVENTS[what] && say(EVENTS[what]),
  timeout: (g) => say(`No command for 500 ms: ${GROUPS[g].toLowerCase()} stops by itself, as the firmware does.`),
});

// ------------------------------------------------------------ views (m, degrees); they follow the two robots
const VIEWS = {
  // from the tray, left of the robot at the start, to the platform on the right, and back a little while the EV3 is nearer
  overview: (s) => {
    const az = 44;
    const [c, n] = [Math.cos((az * Math.PI) / 180), Math.sin((az * Math.PI) / 180)];
    const [bx, bz] = [(BLOCK.x0 + BLOCK.x1) / 2, (BLOCK.z0 + BLOCK.z1) / 2];
    const across = (x, z) => x * c - z * n; // to the right on the screen
    const near = Math.max(0, (s.ex - bx) * n + (s.ez - bz) * c); // the EV3 in front of the platform
    const [robot, platform] = [across(s.x, s.z), across(bx, bz)];
    const left = Math.min(robot, platform) - 0.45;
    const right = Math.max(robot, platform + 0.2, across(s.ex, s.ez) + 0.17);
    const aside = (left + right) / 2 - (robot + platform) / 2;
    return {x: (s.x + bx) / 2 + aside * c, y: 0.27 - 0.15 * near, z: (s.z + bz) / 2 - aside * n, az, el: 13, w: right - left, h: 1.2 + 0.45 * near};
  },
  gripper: (s) => ({x: s.sx + 0.01, y: 0.2, z: 0.2, az: 56, el: 13, w: 0.52, h: 0.34}),
  electronics: (s) => ({x: s.x - 0.01, y: 0.22, z: s.z, az: 152, el: 36, w: 0.5, h: 0.36}),
  arm: (s) => ({x: s.x - 0.04, y: 0.45, z: s.z + 0.06, az: 48, el: 13, w: 0.6, h: 0.82}),
  box: (s) => {
    const [x, , z] = toWorld(s, [(G.box.x0 + G.box.x1) / 2, 0, (G.box.z0 + G.box.z1) / 2]);
    return {x, y: G.box.yLo + 0.02, z, az: 48, el: 52, w: 0.36, h: 0.25};
  },
  legs: (s) => ({x: s.x - 0.02, y: 0.14, z: s.z - 0.1, az: 184, el: 7, w: 0.5, h: 0.34}), // from the side away from the tray
  handoff: (s) => ({x: s.x + 0.1, y: 0.2, z: s.z + 0.22, az: 358, el: 30, w: 0.66, h: 0.46}),
  button: (s) => ({x: s.ex - 0.06, y: 0.17, z: 0.24, az: 25, el: 30, w: 0.6, h: 0.44}),
  ev3: (s) => ({x: s.ex + 0.03, y: 0.08, z: s.ez + 0.04, az: 160, el: 44, w: 0.52, h: 0.42}), // from the far side: the platform behind it
};
function goal(view, {s, size: [W]}) {
  const narrow = W < 620;
  const at = {...VIEWS[view](s), px: narrow ? 8 : 120, py: narrow ? 34 : 14};
  if (narrow && view === 'overview') at.y -= 0.05; // room for the lower row of names
  return at;
}

// ------------------------------------------------------------ labels: points on the parts
/** The joint between an outer leg's two triangles on the left side: the rear leg (0) or the front one (2). */
const knee = (s, leg = 0) => {
  const [u, v] = legAt(LEGS[leg], s.phiL).E;
  return [LEGS[leg].u0 + u * LS, YC + v * LS, -G.plateZ - 0.02];
};
const boxMid = (G.box.x0 + G.box.x1) / 2;
const LABELS = {
  overview: (on, s) => [
    ['Eight-legged pick-up robot', 'Jansen linkage, 4 legs a side', on(knee(s, 2)), {side: 'right', row: 'bottom'}], // clear of the tray
    ['Three-axis arm', 'lead-screw lift, turntable, rack', on([G.axis[0], 0.66, 0]), {row: 'top'}],
    ['EV3 transport robot', 'one light sensor, one ultrasonic', on([0.02, 0.13, 0], 'ev3'), {row: 'top'}],
  ],
  gripper: (on, s) => [['Geared gripper', '360° servo A4, jaws mirror each other', on([clawLocal(s)[0], s.lift - G.hangDrop - 0.01, clawLocal(s)[2]])]],
  electronics: (on) => [
    ['Arduino UNO, Sensor Shield V5', 'acts on single characters', on([-0.005, G.deck1 + 0.02, 0])],
    ['L298N #1', 'left and right leg motors', on([-0.075, G.deck1 + 0.03, -0.06])],
    ['L298N #2', 'lift screw, arm rotation', on([-0.075, G.deck1 + 0.03, 0.06])],
    ['HC-05 Bluetooth', '9600 baud', on([0.085, G.deck1 + 0.012, 0.065])],
  ],
  arm: (on, s) => [
    ['Lead-screw lift', 'motor on D11', on([G.axis[0], Math.min(s.lift + 0.06, 0.7), 0]), {row: 'top'}],
    ['Turntable', 'motor on D3', on([G.axis[0] + G.turnR * 0.67, G.deck2 + 0.03, -G.turnR * 0.74]), {row: 'top'}], // the rim on the right of the mast
  ],
  box: (on) => [
    ['Sloped buffer box', 'floor tilted 18° (est.) to the gate', on([G.box.x1, G.box.yHi, (G.box.z0 + G.box.z1) / 2])],
    ['Outlet gate', '360° servo A5', on([boxMid, G.box.yLo + 0.02, G.box.z1])],
  ],
  legs: (on, s) => [['Jansen linkage', 'one crank per leg', on(knee(s))]],
  handoff: (on) => [['Gate', 'the nut slides out onto the EV3 tray', on([boxMid, G.box.yLo, G.box.z1 + 0.04])]],
  button: (on) => [['EV3 button', 'a touch from the gripper starts it', on([EV.button[0], EV.buttonTop, EV.button[1]], 'ev3')]],
  ev3: (on) => [
    ['Light sensor', 'reflected light sets the steering', on([EV.sensorX, 0.03, 0], 'ev3')],
    ['Unloading platform', 'found by the side ultrasonic', [0.71, 0.085, 0.5]],
  ],
};
function labels(s) {
  const on = (p, robot) => toWorld(robot === 'ev3' ? {x: s.ex, z: s.ez, yaw: s.eh} : s, p);
  return LABELS[st.view](on, s).map(([name, sub, at, place]) => ({id: st.view + name, name, sub, at, ...place}));
}

// ------------------------------------------------------------ the 3D view
const canvas = $('#view canvas');
const stage = withWebGL(() => createStage(canvas, {size: 0.5, floorY: 0, shadowArea: 0.95, shadow: 0.24}));
const model = stage && buildCell(cell.s.sx, cell.s.sz);
if (stage) stage.scene.add(model.root);
const label = stage && createLabels($('.labels'), stage);
const camera = createCamera(goal, st.view, {elMin: 2, zoomMin: 0.35, zoomMax: 4, seconds: 1.5});

// ------------------------------------------------------------ the pad
const XBOX = {F: 'Left stick ↑', B: 'Left stick ↓', L: 'Left stick ←', R: 'Left stick →', U: 'RT', D: 'LT', E: 'Right stick →', Q: 'Right stick ←', A: 'RB', Z: 'LB', O: 'Back', C: 'Start', M: 'Guide', G: 'L3', K: 'R3', X: 'LB + RB'};
const REPEATS = 'FBLRUDEQAZOGK';
const keys = new Map($$('[data-key]').map((b) => [b.dataset.key, b]));
const press = (ch) => {
  hand(() => {
    if (st.paused) act.pause();
    cell.press(ch);
    say(!cell.link ? `The link is cut: '${ch}' does not reach the UNO.` : `${XBOX[ch]} sends '${ch}'${REPEATS.includes(ch) ? ', again every 0.25 s while held; letting go sends the stop.' : ch === 'C' ? ' and locks the gripper closed until O, M or X.' : '.'}`);
  });
};
const letGo = () => [...cell.held.keys()].forEach(cell.release);
for (const [ch, b] of keys) {
  b.title = `Xbox pad: ${XBOX[ch]}`;
  b.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    b.setPointerCapture(e.pointerId);
    press(ch);
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(end, () => cell.release(ch));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('keydown', (e) => {
    if (e.code !== 'Space' && e.code !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) press(ch);
  });
  b.addEventListener('keyup', (e) => (e.code === 'Space' || e.code === 'Enter') && cell.release(ch));
  b.addEventListener('blur', () => cell.release(ch));
}
// the arrow keys walk once the view has been clicked; elsewhere they scroll the page
const ARROWS = {ArrowUp: 'F', ArrowDown: 'B', ArrowLeft: 'L', ArrowRight: 'R'};
const letter = (e) => (document.activeElement === canvas && ARROWS[e.code]) || (/^Key[A-Z]$/.test(e.code) && keys.has(e.code[3]) ? e.code[3] : null);
addEventListener('keydown', (e) => {
  const ch = e.ctrlKey || e.metaKey || e.altKey ? null : letter(e);
  if (!ch) return;
  e.preventDefault();
  if (!e.repeat) press(ch);
});
addEventListener('keyup', (e) => {
  const ch = letter(e);
  if (ch) cell.release(ch);
});
addEventListener('blur', letGo);

// ------------------------------------------------------------ the other controls
const act = {
  view: (v) => {
    st.view = v;
    camera.go(v, still);
  },
  xray: (on = !st.xray) => (st.xray = on),
  trail: (on = !st.trail) => (st.trail = on),
  link: (on = !cell.link) => {
    cell.link = on;
    say(on ? 'Link restored.' : 'Bluetooth cut: nothing reaches the UNO, so whatever is moving stops after 500 ms.');
  },
  pause: () => (st.paused = !st.paused),
  reset: () => {
    cell.reset();
    st.paused = false;
    say(`Back at the start: the nut is on the tray. ${HOLD}`);
  },
};
const show = {
  view: choice('#views', (v) => hand(() => act.view(v))),
  xray: toggle('#xray', () => hand(act.xray)),
  trail: toggle('#trail', () => hand(act.trail)),
  cut: toggle('#cut', () => hand(act.link)),
};
$('#pause').addEventListener('click', () => hand(act.pause));
$('#reset').addEventListener('click', () => {
  hand(act.reset);
  act.view('overview');
});
for (const b of $$('[data-trim]')) {
  b.addEventListener('click', () => {
    cell.press(b.dataset.trim);
    cell.release(b.dataset.trim);
  });
}

const steps = [
  ...HELD.flatMap(([ch, from, to]) => [
    [from, () => cell.press(ch)],
    [to, () => cell.release(ch)],
  ]),
  ...LOOK.map(([t, view, also = {}]) => [
    t,
    () => {
      if (view) act.view(view);
      for (const k in also) act[k](also[k]);
    },
  ]),
  ...SAY.map(([t, text]) => [t, () => say(text)]),
].sort((a, b) => a[0] - b[0]);
const tour = createTour('#tour', steps, LENGTH, {
  begin: () => {
    act.reset();
    Object.assign(st, {xray: false, trail: false});
    act.view('overview');
  },
  end: letGo,
});
/** the visitor did something: the tour hands the pad over where it stands */
function hand(fn) {
  if (tour.on) {
    tour.stop();
    letGo();
  }
  fn();
}
handle(canvas, {
  turn: (az, el) => camera.turn(az, el, {s: cell.s, size: stage.size}),
  zoom: (f) => camera.zoom(f),
  touched: () => hand(() => {}),
});
shortcuts({Space: () => hand(act.pause)});

// ------------------------------------------------------------ the data column
const css = (name) => `var(--${name})`;

/** a row's bar from a to b (0..1 of its width), orange while driven */
const bars = (table) =>
  $$('tr', $(table)).map((row) => {
    const bar = $('.bar', row);
    return (a, b, on) => {
      row.classList.toggle('on', !!on);
      bar.style.setProperty('--from', `${(100 * clamp(a, 0, 1)).toFixed(1)}%`);
      bar.style.setProperty('--to', `${(100 * clamp(b, 0, 1)).toFixed(1)}%`);
    };
  });
const armBars = bars('#arm');
const pinBars = bars('#pins');

const leg = (() => {
  const g = $('#leg');
  const k = 1.06;
  const at = ([x, y]) => [122 + x * k, 42 - y * k];
  const path = Array.from({length: 96}, (_, i) => at(legAt(LEGS[0], (i / 96) * 2 * Math.PI).F));
  const floor = Math.max(...path.map((p) => p[1])) + 2;
  add(g, 'line', {x1: 0, x2: 150, y1: floor, y2: floor, stroke: css('muted')});
  add(g, 'path', {d: pathOf(path, true), fill: 'none', stroke: css('hot'), 'stroke-dasharray': '4 3'});
  add(g, 'circle', {cx: 122, cy: 42, r: 15 * k, fill: 'none', stroke: css('line')});
  const plates = ['PBD', 'CEF'].map((names) => [names, add(g, 'path', {fill: 'color-mix(in srgb, var(--partA) 26%, transparent)', stroke: css('fg'), 'stroke-width': 1.5, 'stroke-linejoin': 'round'})]);
  const bars = ['AB', 'AC', 'PC', 'DE'].map((names) => [names, add(g, 'line', {stroke: css('fg'), 'stroke-width': 1.5})]);
  const crank = add(g, 'line', {stroke: css('hot'), 'stroke-width': 3, 'stroke-linecap': 'round'});
  for (const p of [[0, 0], legAt(LEGS[0], 0).P]) add(g, 'circle', {cx: at(p)[0], cy: at(p)[1], r: 3.2, fill: css('fg')});
  const foot = add(g, 'circle', {r: 4.5, fill: css('hot')});
  return (phi) => {
    const J = legAt(LEGS[0], phi);
    const line = (node, [a, b]) => {
      const [[x1, y1], [x2, y2]] = [at(J[a]), at(J[b])];
      set(node, {x1, y1, x2, y2});
    };
    for (const [names, node] of plates) set(node, {d: pathOf([...names].map((n) => at(J[n])), true)});
    for (const [names, node] of bars) line(node, names);
    line(crank, 'OA');
    set(foot, {cx: at(J.F)[0], cy: at(J.F)[1]});
  };
})();

const follow = (() => {
  const g = $('#follow');
  const y = (v) => 6 + 112 * (1 - v / 100);
  for (const v of [0, 50, 100]) {
    add(g, 'line', {x1: 30, x2: 372, y1: y(v), y2: y(v), stroke: css(v ? 'line' : 'muted')});
    add(g, 'text', {x: 24, y: y(v) + 4, 'text-anchor': 'end', text: String(v)});
  }
  add(g, 'line', {x1: 30, x2: 372, y1: y(EV.target), y2: y(EV.target), stroke: css('fg'), 'stroke-dasharray': '5 4'});
  add(g, 'text', {x: 372, y: y(EV.target) - 5, 'text-anchor': 'end', class: 'strong', text: `target ${EV.target}`});
  const line = (color, width) => add(g, 'path', {fill: 'none', stroke: css(color), 'stroke-width': width, 'stroke-linejoin': 'round'});
  const right = line('partB', 2);
  const left = line('partA', 2);
  const light = line('hot', 2.5);
  return (past) => {
    if (!past.length) return;
    const end = past.at(-1).t;
    const draw = (node, key) => set(node, {d: pathOf(past.map((p) => [372 - ((end - p.t) / 8) * 342, y(clamp(p[key], 0, 100))]))});
    draw(right, 'right');
    draw(left, 'left');
    draw(light, 'light');
  };
})();

const route = $$('#route li');
const log = $('#log');
const chain = $('#chain');
const timers = ['F', 'A', 'U', 'E', 'O', 'G'].map((ch) => keys.get(ch).parentElement.querySelector('i')); // in the firmware's group order
const NUT = {0: 'on the tray', 1: 'held by the gripper', 2: 'falling', 3: 'in the buffer box', 4: 'sliding past the gate', 5: 'on the EV3 tray', 6: 'on the platform', 7: 'on the floor', 8: 'on the deck'};
const NEXT = ['over the nut, lowered: C locks the jaws', 'over the box: O opens the jaws', 'walk to the EV3, open the gate', "press the EV3's button", 'done'];
const EV3 = ['waiting for its button', 'following the line', 'at the platform, unloading', 'following the line back', 'back at its start'];
const UNDER = {board: 'the floor', box: 'the buffer box', deck: 'the deck', tray: 'the tray', rim: 'the tray rim', block: 'the platform', ev3: 'the EV3 tray', button: "the EV3's button", nut: 'a nut'};
const mm = (m) => `${Math.round(m * 1000)} mm`;
let printed = '';
function numbers() {
  const {s} = cell;
  const at = TRIP[s.pm] ?? -1;
  route.forEach((li, i) => {
    li.classList.toggle('here', i === at);
    li.classList.toggle('past', i !== at && i <= cell.reached && cell.reached > 0);
  });
  put('nut', NUT[s.pm]);
  put('next', s.pm === 7 || s.pm === 8 ? 'Reset puts it back on the tray' : at === 3 && s.em ? 'the EV3 unloads it' : NEXT[at < 0 ? cell.reached : at]);

  const text = cell.rows.slice(-5).map((r) => `${r.kind}|${r.ch ?? ''}|${r.text}|${r.n}`).join('\n');
  if (text !== printed) {
    printed = text;
    log.replaceChildren(
      ...cell.rows.slice(-5).map((r) => {
        const row = document.createElement('div');
        row.className = r.kind;
        const count = document.createElement('em');
        if (r.n > 1) count.textContent = ` ×${r.n}`;
        row.append(r.ch ? `[ESP32] ${r.ch} ${r.text}` : r.text, count);
        return row;
      }),
    );
  }
  chain.classList.toggle('cut', !cell.link);
  chain.firstElementChild.classList.toggle('lit', cell.held.size > 0);
  chain.lastElementChild.classList.toggle('lit', !!cell.last && s.t - cell.last.t < 0.15);

  const travel = G.liftMax - G.liftMin;
  const deg = ((((s.rot * 180) / Math.PI) % 360) + 360) % 360;
  armBars[0](0, (s.lift - G.liftMin) / travel, s.pwmV);
  armBars[1](0, deg / 360, s.pwmT);
  armBars[2](0, s.ext / G.extMax, s.s2 !== 90);
  armBars[3](0, jawGap(s.jaw) / jawGap(G.jawMax), s.s4 !== 90);
  put('lift', mm(s.lift - G.liftMin));
  put('rot', `${Math.round(deg)}°`);
  put('ext', mm(s.ext));
  put('jaw', mm(jawGap(s.jaw)));
  put('tip', mm(s.lift - tipDrop(s.jaw)));
  let stall = '';
  if (s.liftStall === 3) {
    const [x, , z] = toWorld(s, clawLocal(s));
    stall = `The gripper is on ${UNDER[supportAt(s, x, z, {press: true, nut: s.pm !== 1, gap: jawGap(s.jaw)}).what]}: the lift stops there.`;
  } else if (s.liftStall) stall = `The lift is at the ${s.liftStall === 1 ? 'top' : 'bottom'} of its travel.`;
  else if (s.extStall) stall = 'The rack is at the end of its travel.';
  put('stall', stall || 'No limit switches: an axis stops on release or timeout.');
  $('.note').classList.toggle('on', !!stall);

  [['pwmL', s.dirL], ['pwmR', s.dirR], ['pwmV', s.dirV], ['pwmT', s.dirT]].forEach(([k, dir], i) => {
    pinBars[i](0, s[k] / 255, s[k]);
    put(k, s[k] ? `${s[k]} ${dir > 0 ? 'fwd' : 'rev'}` : '0');
  });
  ['s2', 's3', 's4', 's5'].forEach((k, i) => {
    const off = clamp((s[k] - 90) / 40, -1, 1) / 2;
    const here = off ? 0 : 0.012; // a tick at the middle: stopped
    pinBars[4 + i](0.5 + Math.min(0, off) - here, 0.5 + Math.max(0, off) + here, off);
    put(k, String(s[k]));
  });

  const rpm = (w) => `${Math.round(Math.abs(w * 30) / Math.PI)} rpm`;
  put('rpmL', rpm(s.wL));
  put('rpmR', rpm(s.wR));
  put('speed', `${Math.round((Math.abs(s.wL + s.wR) / (4 * Math.PI)) * STRIDE * 1000)} mm/s`);
  put('walked', mm(Math.hypot(s.x - s.x0, s.z)));
  put('walkL', String(s.walkL));
  put('walkR', String(s.walkR));

  follow(cell.past);
  put('ev3', EV3[s.em]);
  put('light', String(Math.round(s.eref)));
  put('power', `${Math.round(s.epl)} / ${Math.round(s.epr)} %`);
  put('sonar', s.eus >= 2.5 ? 'nothing near' : `${Math.round(s.eus * 100)} cm`);
}
put('stride', mm(STRIDE));

// ------------------------------------------------------------ every frame
function controls() {
  const {s} = cell;
  show.view(camera.moved ? null : st.view);
  show.xray(st.xray);
  show.trail(st.trail);
  show.cut(!cell.link);
  put('pause', st.paused ? 'Run' : 'Pause');
  put('say', st.say);
  for (const [ch, b] of keys) b.classList.toggle('down', cell.held.has(ch) || (ch === 'C' && cell.locked));
  // how long each group still runs without another command
  timers.forEach((bar, g) => bar.style.setProperty('--left', `${(s[`a${g}`] ? 100 * clamp(1 - (s.t - s[`l${g}`]) / 0.5, 0, 1) : 0).toFixed(0)}%`));
}
let owed = 0;
let sinceNumbers = 1; // the first frame writes them
function move(dt) {
  owed = st.paused ? 0 : owed + dt;
  for (; owed >= DT; owed -= DT) {
    tour.step(DT);
    cell.step();
  }
  st.x = toward(st.x, st.xray ? 1 : 0, dt, 0.5);
  controls();
  leg(cell.s.phiL);
  sinceNumbers += dt;
  if (sinceNumbers > 0.066) {
    sinceNumbers = 0;
    numbers();
  }
}
/** what the UNO is driving right now turns orange */
function driven(s) {
  const flash = cell.last ? clamp(1 - (s.t - cell.last.t) / 0.16, 0, 1) : 0;
  return {walkL: +(s.pwmL > 0), walkR: +(s.pwmR > 0), lift: +(s.pwmV > 0), rot: +(s.pwmT > 0), h2: +(s.s2 !== 90), h3: +(s.s3 !== 90), claw: +(s.s4 !== 90), gate: +(s.s5 !== 90), uno: flash, hc: flash, l298a: +(s.pwmL + s.pwmR > 0), l298b: +(s.pwmV + s.pwmT > 0)};
}
if (stage) {
  start($('#view'), stage, (dt, ms) => {
    move(dt);
    const {s} = cell;
    model.pose(s, driven(s), {xray: st.x, trail: st.trail});
    stage.setCamera(camera.step(dt, {s, size: stage.size}));
    label(labels(s), dt);
    stage.render(ms);
  });
} else everyFrame((dt) => move(dt));
