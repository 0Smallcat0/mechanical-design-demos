// The whole cell as one deterministic simulation, no three.js: the UNO firmware (a line-for-line port of
// control/control.ino: six motion groups, single-character commands, the 500 ms command timeout), the actuators it
// drives, the hex nut, and the team's EV3 transport robot (single light sensor P control, ultrasonic stop at the platform,
// tilting tray). step(dt) advances it; send(ch) is one character arriving on the UNO's D2 serial pin.
import {BLOCK, clawLocal, EV, G, GRIP_A, jawGap, RATE, servoRadS, sideDisp, STAND, tipDrop, toLocal, toWorld, TRACK} from './kin.js';

export const GROUPS = ['WALK', 'HORIZONTAL', 'VERTICAL', 'ROTATE', 'CLAW', 'GATE'];
export const RIGHT_PHASE = Math.PI; // the right module's cranks half a turn from the left's (same feet sequence, so it walks straight). EST
const GRAV = 9.81;
const MU = 0.2; // nut on acrylic / board. EST
const TIMEOUT = 0.5; // COMMAND_TIMEOUT_MS
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ------------------------------------------------------------ the black line
const T = TRACK;
const SEG = [T.xb - T.xa, Math.PI * T.R, T.xb - T.xa, Math.PI * T.R];
export const LAP = SEG.reduce((a, b) => a + b, 0);
/** Distance (m) from a floor point to the line's centre. */
export function lineDist(x, z) {
  const zc = T.zl + T.R;
  if (x >= T.xa && x <= T.xb) return Math.min(Math.abs(z - T.zl), Math.abs(z - (T.zl + 2 * T.R)), Math.abs(Math.hypot(x - (x < (T.xa + T.xb) / 2 ? T.xa : T.xb), z - zc) - T.R));
  const cx = x > T.xb ? T.xb : T.xa;
  return Math.abs(Math.hypot(x - cx, z - zc) - T.R);
}
/** Point on the line at arc length s from the EV3's start corner (T.xa, T.zl), for drawing. */
export function linePoint(s) {
  s = ((s % LAP) + LAP) % LAP;
  const zc = T.zl + T.R;
  if (s < SEG[0]) return [T.xa + s, T.zl];
  s -= SEG[0];
  if (s < SEG[1]) {
    const a = -Math.PI / 2 + s / T.R;
    return [T.xb + T.R * Math.cos(a), zc + T.R * Math.sin(a)];
  }
  s -= SEG[1];
  if (s < SEG[2]) return [T.xb - s, T.zl + 2 * T.R];
  s -= SEG[2];
  const a = Math.PI / 2 + s / T.R;
  return [T.xa + T.R * Math.cos(a), zc + T.R * Math.sin(a)];
}
const smooth = (a, b, x) => {
  const u = clamp((x - a) / (b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
export const reflectAt = (x, z) => EV.black + (EV.white - EV.black) * smooth(EV.lineW / 2 - EV.blur / 2, EV.lineW / 2 + EV.blur / 2, lineDist(x, z));
// the EV3 starts with its light sensor on the line's inner edge, where the reading is the 58 it steers to
const EV_START_Z = (() => {
  let lo = T.zl;
  let hi = T.zl + 0.03;
  for (let i = 0; i < 50; i++) {
    const m = (lo + hi) / 2;
    if (reflectAt(0.2, m) < EV.target) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
})();

// ------------------------------------------------------------ the layout
// robot's handoff pose is the origin; it starts further back beside the nut tray (set by the caller)
export const EV_HOME = {x: 0.15, z: EV_START_Z, h: 0};
export const NUTS_DECOR = [
  [0.07, 0.07],
  [-0.06, 0.08],
  [0.06, -0.02],
  [-0.07, -0.03],
  [0.0, 0.04],
]; // the other nuts in the tray, offsets from the tray centre; they stay put
export const standAt = (x0) => ({cx: x0 + G.axis[0], cz: 0.19 + STAND.d / 2});

/** A fresh world. x0: the robot's start x (beside the tray). */
export function initState(x0) {
  const st = standAt(x0);
  const s = {
    t: 0,
    // UNO
    walkL: 220,
    walkR: 220,
    a0: 0, a1: 0, a2: 0, a3: 0, a4: 0, a5: 0, // activeMotion per group
    l0: 0, l1: 0, l2: 0, l3: 0, l4: 0, l5: 0, // lastMotionCommandMs per group (s)
    // outputs (derived)
    pwmL: 0, pwmR: 0, dirL: 0, dirR: 0, pwmV: 0, dirV: 0, pwmT: 0, dirT: 0,
    s2: 90, s3: 90, s4: 90, s5: 90,
    // the robot
    wL: 0, wR: 0, phiL: 0, phiR: 0, x: x0, z: 0, yaw: 0,
    lift: 0.47, rot: Math.PI / 2, ext: 0.06, jaw: 0.42, gate: 0,
    liftStall: 0, extStall: 0, hold: 0, pops: 0,
    // the nut: 0 tray, 1 held, 2 falling, 3 box, 4 gate chute, 5 EV3 tray, 6 platform, 7 floor, 8 deck
    pm: 0, px: st.cx, py: STAND.floor + G.nutH / 2, pz: 0.245, pvx: 0, pvy: 0, pvz: 0, pyaw: 0.3,
    pu: 0, pv: 0, plx: 0, plz: 0, ptilt: 0, land: -9, landKind: 0,
    // EV3: 0 waiting for the button, 1 following the line, 2 unloading, 3 back along the line, 4 home
    em: 0, ex: EV_HOME.x, ez: EV_HOME.z, eh: 0, evl: 0, evr: 0, ewl: 0, ewr: 0, etilt: 0, etm: 0, edist: 0,
    eref: 0, eus: 2.55, epl: 0, epr: 0, btn: 0, btnT: -9, goT: -9, stopT: -9,
  };
  s.eref = reflectAt(s.ex + EV.sensorX, s.ez);
  return s;
}
export const FIELDS = Object.keys(initState(0));

// ------------------------------------------------------------ the firmware
const MSG = {
  F: (s) => `Walk forward. L=${s.walkL} R=${s.walkR}`,
  B: (s) => `Walk backward. L=${s.walkL} R=${s.walkR}`,
  L: (s) => `Pivot left. L=0 R=${s.walkR}`,
  R: (s) => `Pivot right. L=${s.walkL} R=0`,
  A: () => 'Horizontal extend.',
  Z: () => 'Horizontal retract.',
  U: () => 'Vertical up.',
  D: () => 'Vertical down.',
  E: () => 'Rotate CW.',
  Q: () => 'Rotate CCW.',
  O: () => 'Claw open.',
  C: () => 'Claw close.',
  G: () => 'Gate open.',
  K: () => 'Gate close.',
};
const START = {F: [0, 1], B: [0, 2], L: [0, 3], R: [0, 4], A: [1, 1], Z: [1, 2], U: [2, 1], D: [2, 2], E: [3, 1], Q: [3, 2], O: [4, 1], C: [4, 2], G: [5, 1], K: [5, 2]};
const STOPS = {M: [4, 'Claw stopped.'], N: [5, 'Gate stopped.'], P: [0, 'Walk stopped.'], Y: [1, 'Horizontal stopped.'], V: [2, 'Vertical stopped.'], I: [3, 'Rotate stopped.']};
const walkMsg = (s) => `Walk speed setting: LEFT=${s.walkL} RIGHT=${s.walkR}`;
const WALK_REAPPLY = {1: 'F', 2: 'B', 3: 'L', 4: 'R'};

/** One character on D2. Returns the firmware's printed lines. */
export function handleCommand(s, raw) {
  const c = raw >= 'a' && raw <= 'z' ? raw.toUpperCase() : raw;
  const out = [];
  if (START[c]) {
    const [g, m] = START[c];
    s['a' + g] = m;
    s['l' + g] = s.t;
    out.push(MSG[c](s));
  } else if (STOPS[c]) {
    const [g, txt] = STOPS[c];
    s['a' + g] = 0;
    s['l' + g] = 0;
    out.push(txt);
  } else if (c >= '1' && c <= '4') {
    const left = c === '1' || c === '2';
    const d = c === '1' || c === '3' ? -5 : 5;
    if (left) s.walkL = clamp(s.walkL + d, 80, 255);
    else s.walkR = clamp(s.walkR + d, 80, 255);
    out.push(walkMsg(s));
    const re = WALK_REAPPLY[s.a0];
    if (re) out.push(MSG[re](s));
  } else if (c === '5') out.push(walkMsg(s));
  else if (c === '0' || c === 'S' || c === 'X' || c === '!') {
    for (let g = 0; g < 6; g++) {
      s['a' + g] = 0;
      s['l' + g] = 0;
    }
    out.push(c === 'X' || c === '!' ? 'Emergency stop.' : 'All stopped.');
  } else if (c === '?') out.push('Commands:');
  else out.push('Unknown command.');
  outputs(s);
  return out;
}
/** checkTimeout(): every group still moving with no command for 500 ms stops. */
function checkTimeout(s, log) {
  for (let g = 0; g < 6; g++) {
    if (!s['a' + g]) continue;
    if (s.t - s['l' + g] >= TIMEOUT - 1e-9) {
      s['a' + g] = 0;
      s['l' + g] = 0;
      log?.(s.t, null, ['Command timeout stop.'], g);
    }
  }
  outputs(s);
}
/** The pins as control.ino leaves them for the active motions. */
function outputs(s) {
  const w = s.a0;
  s.dirL = w === 1 || w === 4 ? 1 : w === 2 ? -1 : 0;
  s.dirR = w === 1 || w === 3 ? 1 : w === 2 ? -1 : 0;
  s.pwmL = s.dirL ? s.walkL : 0;
  s.pwmR = s.dirR ? s.walkR : 0;
  s.dirV = s.a2 === 1 ? 1 : s.a2 === 2 ? -1 : 0;
  s.pwmV = s.dirV ? 255 : 0;
  s.dirT = s.a3 === 1 ? 1 : s.a3 === 2 ? -1 : 0;
  s.pwmT = s.dirT ? 180 : 0;
  const h = s.a1 === 1 ? 1 : s.a1 === 2 ? -1 : 0;
  s.s2 = 90 + h * 10; // H_LEFT_EXTEND_SIGN +1
  s.s3 = 90 - h * 10; // H_RIGHT_EXTEND_SIGN -1
  s.s4 = s.a4 === 1 ? 90 + 12 : s.a4 === 2 ? 90 - 30 : 90; // CLAW_OPEN_SPEED 12, CLAW_CLOSE_SPEED 30
  s.s5 = s.a5 === 1 ? 90 + 10 : s.a5 === 2 ? 90 - 10 : 90;
}

// ------------------------------------------------------------ what is under a point
const pose = (s) => ({x: s.x, z: s.z, yaw: s.yaw});
const evPose = (s) => ({x: s.ex, z: s.ez, yaw: s.eh});
/** Height of whatever the jaw tips would come down on at world (x, z), and what it is. */
export function supportAt(s, x, z, opts = {}) {
  let h = 0.003;
  let what = 'board';
  const up = (v, w) => {
    if (v > h) {
      h = v;
      what = w;
    }
  };
  const L = toLocal(pose(s), [x, 0, z]);
  const B = G.box;
  if (L[0] > B.x0 - 0.004 && L[0] < B.x1 + 0.004 && L[2] > B.z0 - 0.004 && L[2] < B.z1 + 0.004) up(B.top, 'box');
  else if (Math.abs(L[0]) < G.deckL / 2 && Math.abs(L[2]) < G.deckW / 2) up(G.deck2 + G.deckT, 'deck');
  if (Math.abs(x - s.sx) < STAND.w / 2 && Math.abs(z - s.sz) < STAND.d / 2) {
    const rim = Math.abs(x - s.sx) > STAND.w / 2 - 0.015 || Math.abs(z - s.sz) > STAND.d / 2 - 0.015;
    up(rim ? STAND.rim : STAND.floor, rim ? 'rim' : 'tray');
  }
  if (x > BLOCK.x0 && x < BLOCK.x1 && z > BLOCK.z0 && z < BLOCK.z1) up(BLOCK.h, 'block');
  const E = toLocal(evPose(s), [x, 0, z]);
  if (E[0] > EV.trayX[0] && E[0] < EV.trayX[1] && Math.abs(E[2]) < EV.trayHalf) up(EV.trayY + 0.004, 'ev3');
  if (Math.hypot(E[0] - EV.button[0], E[2] - EV.button[1]) < 0.013) up(EV.buttonTop - (opts.press ? 0.004 : 0), 'button');
  if (opts.nut && s.pm !== 1 && s.pm !== 2 && opts.gap < G.nutAF && Math.hypot(x - s.px, z - s.pz) < G.nutAF / 2) up(s.py + G.nutH / 2, 'nut');
  return {h, what};
}

// ------------------------------------------------------------ what the robot runs into: a push against something solid stops it
const ROOM = {x0: -1.1, x1: 1.9, z0: -0.55, z1: 1.5};
const slab = (x, z, yaw, hx, hz) => ({x, z, u: [Math.cos(yaw), -Math.sin(yaw)], v: [Math.sin(yaw), Math.cos(yaw)], hx, hz});
/** separating axes: two turned rectangles touch unless one of their four side directions keeps them apart */
const touching = (a, b) =>
  [a.u, a.v, b.u, b.v].every(([nx, nz]) => {
    const reach = (r) => r.hx * Math.abs(r.u[0] * nx + r.u[1] * nz) + r.hz * Math.abs(r.v[0] * nx + r.v[1] * nz);
    return Math.abs((a.x - b.x) * nx + (a.z - b.z) * nz) <= reach(a) + reach(b);
  });
const PLATFORM = slab((BLOCK.x0 + BLOCK.x1) / 2, (BLOCK.z0 + BLOCK.z1) / 2, 0, (BLOCK.x1 - BLOCK.x0) / 2, (BLOCK.z1 - BLOCK.z0) / 2);
function blocked(s, p) {
  const [hx, hz] = G.bodyHalf;
  const c = Math.abs(Math.cos(p.yaw));
  const n = Math.abs(Math.sin(p.yaw));
  const wide = hx * c + hz * n;
  const deep = hx * n + hz * c;
  if (p.x - wide < ROOM.x0 || p.x + wide > ROOM.x1 || p.z - deep < ROOM.z0 || p.z + deep > ROOM.z1) return true;
  const body = slab(p.x, p.z, p.yaw, hx, hz);
  return [slab(s.ex, s.ez, s.eh, EV.len[1] + 0.005, EV.trayHalf + 0.005), slab(s.sx, s.sz, 0, STAND.w / 2, STAND.d / 2), PLATFORM].some((o) => touching(body, o));
}
/** after a walking step: slide along what it hit, or stay */
function keepOut(s, was) {
  if (!blocked(s, s) || blocked(s, was)) return;
  const {x, z, yaw} = s;
  for (const p of [{x, z: was.z, yaw}, {x: was.x, z, yaw}, {x: was.x, z: was.z, yaw}, was]) {
    Object.assign(s, p);
    if (!blocked(s, s)) return;
  }
}

// ------------------------------------------------------------ the plant
export function step(s, dt, log) {
  s.t += dt;
  checkTimeout(s, log);
  const P0 = pose(s);

  // walking: each side's motor turns its leg module's crank gears; the body follows the feet on the ground
  const wTarget = (dir, pwm) => (dir * (pwm / 255) * RATE.walkRpm * Math.PI * 2) / 60;
  const k = 1 - Math.exp(-dt / 0.08);
  s.wL += (wTarget(s.dirL, s.pwmL) - s.wL) * k;
  s.wR += (wTarget(s.dirR, s.pwmR) - s.wR) * k;
  const dL = sideDisp(s.phiL + s.wL * dt) - sideDisp(s.phiL);
  const dR = sideDisp(s.phiR + RIGHT_PHASE + s.wR * dt) - sideDisp(s.phiR + RIGHT_PHASE);
  s.phiL += s.wL * dt;
  s.phiR += s.wR * dt;
  const ds = (dL + dR) / 2;
  const dyaw = (dR - dL) / G.track;
  const ym = s.yaw + dyaw / 2;
  s.x += ds * Math.cos(ym);
  s.z -= ds * Math.sin(ym);
  s.yaw += dyaw;
  keepOut(s, P0);

  // turntable, rack slider, gripper, gate
  const rot0 = s.rot;
  const ext0 = s.ext;
  s.rot += ((s.dirT * (s.pwmT / 255) * RATE.rotDegS * Math.PI) / 180) * dt;
  const ev = s.ext + servoRadS(s.s2 - 90) * RATE.pinionR * dt;
  s.extStall = ev > G.extMax ? 1 : ev < 0 ? -1 : 0;
  s.ext = clamp(ev, 0, G.extMax);
  let jaw = s.jaw + servoRadS(s.s4 - 90) * RATE.jawPerServo * dt;
  s.gate = clamp(s.gate + servoRadS(s.s5 - 90) * dt, 0, G.gateMax);

  // the nut between closing jaws
  const C = toWorld(pose(s), clawLocal(s));
  const tip = s.lift - tipDrop(s.jaw);
  if (s.pm === 1) {
    if (jaw > GRIP_A + 0.04) {
      s.pm = 2;
      s.pvx = s.pvy = s.pvz = 0;
      log?.(s.t, null, null, 'release');
    } else jaw = Math.max(jaw, GRIP_A);
  } else if (s.pm !== 2 && s.pm !== 4 && jaw < s.jaw && jaw <= GRIP_A + 0.002 && s.jaw > GRIP_A - 0.01) {
    const near = Math.hypot(C[0] - s.px, C[2] - s.pz) < 0.012 && s.py > tip - 0.004 && s.py < tip + 0.05;
    if (near) {
      s.pm = 1;
      jaw = GRIP_A;
      log?.(s.t, null, null, 'grip');
    }
  }
  s.hold = s.pm === 1 ? 1 : 0;
  s.jaw = clamp(jaw, 0, G.jawMax);

  // lift: the lead screw runs until something stops the jaw tips (no limit switches: the ends are hard stops)
  let lift = s.lift + s.dirV * (s.pwmV / 255) * RATE.liftMS * dt;
  const under = () => {
    const [x, , z] = toWorld(pose(s), clawLocal({...s, lift}));
    const it = supportAt(s, x, z, {press: true, nut: s.pm !== 1, gap: jawGap(s.jaw)});
    return {...it, lift: it.h + tipDrop(s.jaw)};
  };
  let sup = under();
  // a gripper that would be pushed sideways into something higher than its tips stops the walk, then the arm
  const buried = (it) => lift < Math.max(G.liftMin, it.lift) - 0.003;
  const undo = (old, stopped) => {
    if (!buried(sup) || !Object.keys(old).some((k) => s[k] !== old[k])) return;
    const now = Object.fromEntries(Object.keys(old).map((k) => [k, s[k]]));
    Object.assign(s, old);
    const back = under();
    if (buried(back)) Object.assign(s, now);
    else {
      sup = back;
      stopped?.(now);
    }
  };
  undo(P0);
  undo({ext: ext0, rot: rot0}, (now) => {
    if (now.ext !== ext0) s.extStall = now.ext < ext0 ? -1 : 1;
  });
  s.liftStall = 0;
  if (lift > G.liftMax) {
    lift = G.liftMax;
    if (s.dirV > 0) s.liftStall = 1;
  }
  const lo = Math.max(G.liftMin, sup.lift);
  if (lift < lo) {
    if (lo - lift > 0.003 && s.dirV >= 0) s.pops++;
    lift = lo;
    if (s.dirV < 0) s.liftStall = lo === G.liftMin ? 2 : 3;
  }
  s.lift = lift;

  // the EV3's button: pressed while the jaw tips sit on it
  const tipNow = s.lift - tipDrop(s.jaw);
  const pressed = sup.what === 'button' && tipNow <= EV.buttonTop - 0.002 ? 1 : 0;
  if (pressed && !s.btn) s.btnT = s.t;
  if (!pressed && s.btn && s.em === 0) {
    s.em = 1;
    s.goT = s.t;
    log?.(s.t, null, null, 'ev3go');
  }
  s.btn = pressed;

  stepNut(s, dt, log);
  stepEv3(s, dt, log);
}

function stepNut(s, dt, log) {
  const P = pose(s);
  const B = G.box;
  const tan = Math.tan(G.slope);
  const boxY = (lz) => B.yHi - (lz - B.z0) * tan + G.nutH / 2;
  if (s.pm === 1) {
    const C = toWorld(P, clawLocal(s));
    const tip = s.lift - tipDrop(s.jaw);
    s.px = C[0];
    s.pz = C[2];
    s.py = tip + G.nutH / 2;
    s.pyaw = s.yaw - s.rot;
    s.ptilt = 0;
  } else if (s.pm === 2) {
    s.pvy -= GRAV * dt;
    s.px += s.pvx * dt;
    s.py += s.pvy * dt;
    s.pz += s.pvz * dt;
    s.ptilt *= Math.exp(-dt / 0.2);
    const sup = supportAt(s, s.px, s.pz);
    const L = toLocal(P, [s.px, 0, s.pz]);
    const inBox = L[0] > B.x0 && L[0] < B.x1 && L[2] > B.z0 && L[2] < B.z1;
    const floor = inBox ? boxY(L[2]) - G.nutH / 2 : sup.what === 'ev3' ? EV.trayY : sup.what === 'rim' ? STAND.floor : sup.h;
    if (s.py - G.nutH / 2 <= floor) {
      s.py = floor + G.nutH / 2;
      const vy = s.pvy;
      s.pvx = s.pvy = s.pvz = 0;
      s.ptilt = 0;
      s.land = s.t;
      if (inBox) {
        s.pm = 3;
        s.plx = L[0];
        s.plz = L[2];
        s.pv = 0;
        s.landKind = 3;
      } else if (sup.what === 'ev3') {
        const E = toLocal(evPose(s), [s.px, 0, s.pz]);
        s.pm = 5;
        s.plx = E[0];
        s.plz = E[2];
        s.pv = 0;
        s.landKind = 5;
      } else if (sup.what === 'block') {
        s.pm = 6;
        s.landKind = 6;
      } else if (sup.what === 'tray' || sup.what === 'rim') {
        s.pm = 0;
        s.landKind = 0;
      } else if (sup.what === 'deck') {
        s.pm = 8;
        s.plx = L[0];
        s.plz = L[2];
        s.landKind = 8;
      } else {
        s.pm = 7;
        s.landKind = 7;
      }
      log?.(s.t, null, null, 'land', -vy);
    }
  } else if (s.pm === 3) {
    // slides down the slanted floor toward the gate; the gate panel holds it until it swings past ~70°
    const a = GRAV * (Math.sin(G.slope) - MU * Math.cos(G.slope));
    s.pv = Math.max(0, s.pv + a * dt);
    let lz = s.plz + s.pv * Math.cos(G.slope) * dt;
    const hc = G.nutH / 2;
    const lim = B.z1 - G.nutAF / 2 + hc * Math.tan(Math.min(s.gate, 1.45)) + (s.gate > 1.25 ? 1 : 0);
    if (lz >= lim) {
      lz = lim;
      s.pv = 0;
    }
    if (s.gate > 1.25 && lz > B.z1) {
      s.pm = 4;
      s.pu = 0;
      s.pv = 0.05;
    }
    s.plz = Math.max(B.z0 + G.nutAF / 2, lz);
    const w = toWorld(P, [s.plx, boxY(s.plz), s.plz]);
    [s.px, s.py, s.pz] = w;
    s.pyaw = s.yaw;
    s.ptilt = G.slope;
  } else if (s.pm === 4) {
    // on the open gate: a chute at (gate - 90°) below level
    const g = s.gate;
    const a = GRAV * (-Math.cos(g) - MU * Math.sin(g));
    s.pv += a * dt;
    s.pu += s.pv * dt;
    if (s.pu < 0) {
      s.pm = 3;
      s.plz = B.z1;
      s.pv = 0;
    }
    const dz = Math.sin(g);
    const dy = Math.cos(g);
    const nz = -Math.cos(g);
    const ny = Math.sin(g);
    const lz = B.z1 + s.pu * dz + (G.nutH / 2) * nz;
    const ly = B.yLo + s.pu * dy + (G.nutH / 2) * ny;
    const w = toWorld(P, [s.plx, ly, lz]);
    [s.px, s.py, s.pz] = w;
    s.ptilt = g - Math.PI / 2;
    if (s.pu > G.gateLen) {
      // off the lip: falls with the chute's velocity, turned into the world
      const v = s.pv;
      const c = Math.cos(s.yaw);
      const sn = Math.sin(s.yaw);
      s.pvx = v * dz * sn;
      s.pvz = v * dz * c;
      s.pvy = v * dy;
      s.pm = 2;
    }
  } else if (s.pm === 5) {
    // in the EV3's tray: rides along; slides off the +z edge once the tray tips far enough
    const tau = s.etilt;
    if (Math.tan(tau) > 0.36) {
      const a = GRAV * (Math.sin(tau) - MU * Math.cos(tau));
      s.pv += a * dt;
    } else s.pv = 0;
    // u: distance from the hinge on the +z edge, toward -z
    let u = EV.trayHalf - s.plz;
    u -= s.pv * dt;
    s.plz = EV.trayHalf - u;
    const ly = EV.trayY + u * Math.sin(tau) + (G.nutH / 2) * Math.cos(tau);
    const lz = EV.trayHalf - u * Math.cos(tau) + (G.nutH / 2) * Math.sin(tau);
    const w = toWorld(evPose(s), [s.plx, ly, lz]);
    [s.px, s.py, s.pz] = w;
    s.pyaw = s.eh;
    s.ptilt = tau;
    if (u < 0) {
      const v = s.pv;
      const c = Math.cos(s.eh);
      const sn = Math.sin(s.eh);
      const vz = v * Math.cos(tau);
      s.pvx = vz * sn + evVel(s)[0];
      s.pvz = vz * c + evVel(s)[1];
      s.pvy = -v * Math.sin(tau);
      s.pm = 2;
    }
  } else if (s.pm === 8) {
    const w = toWorld(P, [s.plx, G.deck2 + G.deckT + G.nutH / 2, s.plz]);
    [s.px, s.py, s.pz] = w;
  }
}
const evVel = (s) => {
  const v = (s.evl + s.evr) / 2;
  return [v * Math.cos(s.eh), -v * Math.sin(s.eh)];
};

function stepEv3(s, dt, log) {
  const sx = s.ex + EV.sensorX * Math.cos(s.eh);
  const sz = s.ez - EV.sensorX * Math.sin(s.eh);
  s.eref = reflectAt(sx, sz);
  // ultrasonic on the +z side, at the tray's rear: the distance to the platform's near face when it is alongside
  {
    const u = toWorld(evPose(s), [EV.usX, 0, EV.halfW]);
    const inX = u[0] > BLOCK.x0 && u[0] < BLOCK.x1;
    const d = inX && u[2] < BLOCK.z0 + 0.01 ? BLOCK.z0 - u[2] : 2.55;
    s.eus = Math.max(EV.usMin, Math.min(2.55, d));
  }
  let pl = 0;
  let pr = 0;
  const follow = () => {
    const turn = (s.eref - EV.target) * EV.gain;
    pl = EV.base - turn;
    pr = EV.base + turn;
  };
  if (s.em === 1) {
    follow();
    if (s.eus < EV.usStop) {
      s.em = 2;
      s.etm = 0;
      s.stopT = s.t;
      pl = pr = 0;
      log?.(s.t, null, null, 'ev3stop');
    }
  } else if (s.em === 2) {
    s.etm += dt;
    const up = smooth(0.3, 1.5, s.etm);
    const down = smooth(2.6, 3.8, s.etm);
    s.etilt = EV.tiltMax * (up - down);
    if (s.etm > 4.0) {
      s.em = 3;
      s.etilt = 0;
      log?.(s.t, null, null, 'ev3back');
    }
  } else if (s.em === 3) {
    follow();
    if (s.edist >= LAP - 0.01) {
      s.em = 4;
      log?.(s.t, null, null, 'ev3home');
    }
  }
  s.epl = clamp(pl, -100, 100);
  s.epr = clamp(pr, -100, 100);
  const k = 1 - Math.exp(-dt / 0.06);
  s.evl += ((s.epl / 100) * EV.maxSpeed - s.evl) * k;
  s.evr += ((s.epr / 100) * EV.maxSpeed - s.evr) * k;
  const v = (s.evl + s.evr) / 2;
  const w = (s.evr - s.evl) / (2 * EV.halfTrack);
  const hm = s.eh + (w * dt) / 2;
  s.ex += v * Math.cos(hm) * dt;
  s.ez -= v * Math.sin(hm) * dt;
  s.eh += w * dt;
  s.edist += Math.abs(v) * dt;
  s.ewl += (s.evl / EV.wheelR) * dt;
  s.ewr += (s.evr / EV.wheelR) * dt;
}

/** Make a world: state plus the stand's place, a log, and send/step. */
export function createWorld(x0, logCb) {
  const s = initState(x0);
  const st = standAt(x0);
  s.sx = st.cx;
  s.sz = st.cz;
  s.x0 = x0;
  const send = (ch) => {
    const lines = handleCommand(s, ch);
    logCb?.(s.t, ch, lines);
  };
  return {s, send, step: (dt) => step(s, dt, logCb)};
}
