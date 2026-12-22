// The cell with somebody at the controls, no three.js: the simulated world plus the Xbox pad and the Python bridge behind
// it (xbox_hc05_bridge.py). A held button sends its character at once and again every 0.25 s, letting go sends the
// group's stop; Start locks the claw closed and C keeps coming until O, M or X. With the link cut nothing arrives, and
// the firmware's own 500 ms timeout stops whatever is moving.
import {createWorld} from './world.js';

export const DT = 1 / 240;
const REPEAT = 0.25;
const STOP_OF = {F: 'P', B: 'P', L: 'P', R: 'P', A: 'Y', Z: 'Y', U: 'V', D: 'V', E: 'I', Q: 'I', O: 'M', G: 'N', K: 'N'};
const STOPS = new Set(Object.values(STOP_OF));
/** the stage of the nut's trip for each place it can be in (world.js: pm) */
export const TRIP = {0: 0, 1: 1, 3: 2, 4: 2, 5: 3, 6: 4};
/** where the robot starts so that the tour's walk ends beside the EV3 (tour.js) */
const START_X = -0.84232;
const BOOT = ['Robot Uno Sensor Shield V5 ready.', 'Limit switches: disabled / not connected.', 'Walk speed setting: LEFT=220 RIGHT=220'];

export function createCell({event = () => {}, timeout = () => {}} = {}) {
  let world;
  let rows;
  let past;
  let lock;
  const held = new Map(); // command -> when it is sent again, on the world's clock
  const cell = {
    link: true,
    held,
    get s() {
      return world.s;
    },
    get rows() {
      return rows;
    },
    /** the last 8 s of the EV3's light reading and motor powers, 12 a second */
    get past() {
      return past;
    },
    get locked() {
      return lock !== null;
    },
    get last() {
      return last;
    },
  };
  let last;
  // one printed line; the same line again within 0.6 s only raises its count
  const print = (t, ch, text, kind) => {
    const same = rows.findLast((r) => r.ch === ch && r.text === text);
    if (same && t - same.t <= 0.6) {
      same.n++;
      same.t = t;
      return;
    }
    rows.push({ch, text, kind, t, n: 1});
    if (rows.length > 40) rows.shift();
  };
  const heard = (t, ch, lines, what) => {
    if (typeof what === 'string') return event(what);
    for (const text of lines) print(t, ch, text, ch === null ? 'timeout' : STOPS.has(ch) ? 'stop' : 'command');
    if (ch === null) timeout(what);
  };
  const send = (ch) => {
    if (!cell.link) return;
    last = {ch, t: world.s.t};
    world.send(ch);
  };
  cell.reset = (x0 = START_X) => {
    world = createWorld(x0, heard);
    rows = BOOT.map((text) => ({ch: null, text, kind: 'boot', t: 0, n: 1}));
    past = [];
    lock = null;
    last = null;
    held.clear();
    cell.reached = 0;
    cell.link = true;
  };
  cell.press = (ch) => {
    if (held.has(ch)) return;
    if (ch === 'C') lock = world.s.t;
    else if ('OMX'.includes(ch)) lock = null;
    if (STOP_OF[ch]) held.set(ch, world.s.t);
    else {
      if (ch !== 'C') send(ch);
      held.set(ch, Infinity);
    }
  };
  cell.release = (ch) => {
    if (held.delete(ch) && STOP_OF[ch]) send(STOP_OF[ch]);
  };
  cell.step = () => {
    const now = world.s.t + 1e-9;
    for (const [ch, due] of held) {
      if (due > now) continue;
      send(ch);
      held.set(ch, due + REPEAT);
    }
    if (lock !== null && lock <= now) {
      send('C');
      lock += REPEAT;
    }
    world.step(DT);
    const {t, pm, eref, epl, epr} = world.s;
    cell.reached = Math.max(cell.reached, TRIP[pm] ?? 0);
    if (!past.length || t - past.at(-1).t >= 1 / 12 - 1e-6) {
      past.push({t, light: eref, left: epl, right: epr});
      if (past.length > 97) past.shift();
    }
  };
  cell.reset();
  return cell;
}
