// The pick-up robot's geometry and the leg math, no three.js. Metres, robot frame: +x forward, +y up, +z to the
// robot's right. Every pose and readout on the page comes from these numbers.
//
// Sources: the project's final report (CAD side view of the leg module, three-view drawing), the result photos, the
// poster, control.ino and xbox_hc05_bridge.py. They give the mechanism, the parts and the control logic but almost no
// dimensions; every length that is not in them is marked EST and was scaled from the photos and CAD views.

// ------------------------------------------------------------ Jansen leg
// One crank, two rigid triangles, eleven links in Theo Jansen's own proportions. The originals give no link lengths,
// so the leg uses these ratios scaled to the leg module in the CAD side view. EST
const LINK = {a: 38, b: 41.5, c: 39.3, d: 40.1, e: 55.8, f: 39.4, g: 36.7, h: 65.7, i: 49, j: 50, k: 61.9, l: 7.8, m: 15};
/** The joint where a link of length p from P meets a link of length q from Q; bend says on which side of P-Q it lies.
 *  With d the distance P-Q, the foot of the height sits at (p^2 - q^2 + d^2) / 2d along it (law of cosines). */
const joint = ([px, py], p, [qx, qy], q, bend) => {
  const d = Math.hypot(qx - px, qy - py);
  const along = (p * p - q * q + d * d) / (2 * d);
  const across = bend * Math.sqrt(p * p - along * along);
  const [ex, ey] = [(qx - px) / d, (qy - py) / d];
  return [px + along * ex - across * ey, py + along * ey + across * ex];
};
/** All joints for crank angle th: O crank axle, P fixed pivot, A crank pin, B-P-D upper triangle, C-E-F foot triangle. */
export function solveLeg(th) {
  const O = [0, 0];
  const P = [-LINK.a, -LINK.l];
  const A = [LINK.m * Math.cos(th), LINK.m * Math.sin(th)];
  const B = joint(A, LINK.j, P, LINK.b, -1);
  const C = joint(A, LINK.k, P, LINK.c, 1);
  const D = joint(B, LINK.e, P, LINK.d, -1);
  const E = joint(D, LINK.f, C, LINK.g, -1);
  const F = joint(E, LINK.h, C, LINK.i, -1);
  return {O, P, A, B, C, D, E, F};
}
const mirrored = (th) => Object.fromEntries(Object.entries(solveLeg(Math.PI - th)).map(([name, [x, y]]) => [name, [-x, y]]));
export const PATH = Array.from({length: 720}, (_, n) => solveLeg((n / 720) * 2 * Math.PI).F);
export const FOOT_MIN = Math.min(...PATH.map(([, y]) => y));

// metres per Jansen unit: the crank-to-floor height of the CAD leg module (~12.6 cm at a 24 cm side plate). EST
export const LS = 0.00135; // keeps the whole robot, legs included, under the 40 cm rule
export const PAD = 1.5; // the foot tip's rounding, units

// ------------------------------------------------------------ the leg module (one per side)
// A drive gear in the middle meshes with two crank gears (CAD side view: three gears in a row). Both crank gears turn
// the same way. Each crank gear carries a leg on the plate's outer face and one on its inner face; the rear crank's
// legs reach back, the front crank's legs are mirrored and reach forward: 4 feet a side, 8 in all.
export const CR = 0.048; // crank gear centre to drive gear centre. EST
export const GEAR_TEETH = 20; // all three gears drawn alike, 1 : 1. EST
export const LEGS = [
  {u0: -CR, mir: 0, ph: 0, face: 1},
  {u0: -CR, mir: 0, ph: Math.PI, face: -1},
  {u0: CR, mir: 1, ph: Math.PI / 2, face: 1},
  {u0: CR, mir: 1, ph: (3 * Math.PI) / 2, face: -1},
]; // the 90° and 180° phases between the four cranks pins are EST
const legRaw = (L, th) => (L.mir ? mirrored : solveLeg)(th + L.ph);

// How far a side walks. A foot carries weight only while it is close to the floor: its share falls to nothing over the
// first FADE units of lift. In each small crank step the body goes the other way by the mean slide of the carrying
// feet, and the steps add up to one crank turn, which then repeats.
const FADE = 1.2;
const STEPS = 1440;
const TURN = 2 * Math.PI;
const feet = Array.from({length: STEPS + 2}, (_, i) => LEGS.map((L) => legRaw(L, ((i - 0.5) / STEPS) * TURN).F));
const walk = {travel: [0], low: []};
for (let i = 0; i <= STEPS; i++) {
  const step = LEGS.map((_, leg) => {
    const [from, to] = [feet[i][leg], feet[i + 1][leg]];
    const lift = (from[1] + to[1]) / 2 - FOOT_MIN;
    return {slide: to[0] - from[0], lift, share: Math.max(0, 1 - lift / FADE)};
  });
  const carried = step.reduce((sum, foot) => sum + foot.share, 0);
  walk.low.push(Math.min(...step.map((foot) => foot.lift)));
  walk.travel.push(walk.travel[i] - step.reduce((sum, foot) => sum + foot.share * foot.slide, 0) / carried);
}
const perTurn = walk.travel[STEPS];
/** The table's value at crank angle th, plus `gain` for every full turn. */
const lookUp = (list, th, gain) => {
  const turns = Math.floor(th / TURN);
  const at = (th / TURN - turns) * STEPS;
  const i = Math.min(Math.floor(at), STEPS - 1);
  return turns * gain + list[i] + (list[i + 1] - list[i]) * (at - i);
};
// which way the crank turns when the motor drives the robot forward
export const DIR = Math.sign(perTurn);
export const STRIDE = Math.abs(perTurn) * LS; // metres per crank turn
/** Forward travel (m) of one side's feet for motor angle phi (rad, any number of turns). */
export const sideDisp = (phi) => lookUp(walk.travel, DIR * phi, perTurn) * LS;
/** How high the lowest foot of a side is above the floor (m) at motor angle phi. */
export const sideLow = (phi) => lookUp(walk.low, DIR * phi, 0) * LS;
/** One leg's joints in leg-plane units for motor angle phi. */
export const legAt = (L, phi) => legRaw(L, DIR * phi);
/** Foot lift above its lowest point (m). */
export const footLift = (L, phi) => (legAt(L, phi).F[1] - FOOT_MIN) * LS;

// ------------------------------------------------------------ the body
export const YC = (-FOOT_MIN + PAD) * LS; // crank axle height over the floor with a foot planted
// Everything below the photos only show (no drawing with numbers exists): EST, scaled from the result photos, the CAD
// overview and the team's demo video.
export const G = {
  plateZ: 0.135, // side plate planes at z = ±plateZ. EST
  plateLen: 0.24,
  plateTop: 0.08, // side plate above / below the crank axle (CAD side view). EST
  plateBot: -0.024,
  face: 0.014, // leg layers off the plate
  track: 0.27, // left feet to right feet
  deck1: YC + 0.08, // lower acrylic deck, on top of the side plates
  deck2: YC + 0.08 + 0.085, // upper deck (electronics between). EST
  deckT: 0.005,
  deckL: 0.3,
  deckW: 0.28,
  axis: [-0.05, 0], // turntable centre on the upper deck (x, z). EST
  turnR: 0.065, // black turntable (3D print). EST
  turnH: 0.035,
  rodOff: 0.045, // two guide rods either side of the lead screw (photo 3)
  colTop: 0.74, // top disk carrying the lift motor. EST
  liftMin: 0.345, // lift carriage height range; no limit switches, so these ends are where it stalls. EST
  liftMax: 0.66,
  R0: 0.135, // gripper centre's radius from the axis at zero extension. EST
  extMax: 0.15, // horizontal rack slider stroke (the acrylic rack in the photos is ~25 cm long). EST
  hangDrop: 0.156, // white C-frame: carriage to gripper housing (demo video). EST
  jawL: 0.065, // jaw length. EST
  jawMax: 0.55, // jaw opening limit (rad). EST
  // the part: a hex nut as in the demo video's trays (M16 size: 24 mm across flats, 13 mm thick). EST
  nutAF: 0.024,
  nutH: 0.013,
  // storage box on the upper deck: slanted floor falling toward the gate on the robot's right side. EST
  box: {x0: 0.04, x1: 0.13, z0: 0.06, z1: 0.15, yLo: 0, yHi: 0, top: 0},
  gateLen: 0.064, // gate panel, hinged at its bottom edge; opens outward and down into a chute. EST
  gateMax: (110 * Math.PI) / 180,
};
G.box.yLo = G.deck2 + G.deckT + 0.002;
G.box.yHi = G.box.yLo + 0.03;
G.box.top = G.box.yLo + 0.062;
G.slope = Math.atan2(G.box.yHi - G.box.yLo, G.box.z1 - G.box.z0);
G.bodyHalf = [Math.max(G.deckL / 2, CR + 107.3 * LS), G.deckW / 2 + 0.01]; // footprint half sizes, legs included

/** Height of the jaw tips below the carriage for jaw angle a (rad). */
export const tipDrop = (a) => G.hangDrop + 0.02 + G.jawL * Math.cos(a);
/** Gap between the jaw tips for jaw angle a. */
export const jawGap = (a) => 2 * G.jawL * Math.sin(a);
export const GRIP_A = Math.asin(G.nutAF / (2 * G.jawL));

/** Robot-local position of the gripper centre (at the housing) for arm state {lift, rot, ext}. */
export const clawLocal = (s) => {
  const r = G.R0 + s.ext;
  return [G.axis[0] + r * Math.cos(s.rot), s.lift - G.hangDrop, G.axis[1] + r * Math.sin(s.rot)];
};
/** Robot-local -> world for pose {x, z, yaw} (yaw about +y; positive turns +x toward -z, i.e. left). */
export const toWorld = (p, v) => {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  return [p.x + v[0] * c + v[2] * s, v[1], p.z - v[0] * s + v[2] * c];
};
export const toLocal = (p, w) => {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const dx = w[0] - p.x;
  const dz = w[2] - p.z;
  return [dx * c - dz * s, w[1], dx * s + dz * c];
};

// ------------------------------------------------------------ rates: the originals give the commands, not the speeds
export const RATE = {
  walkRpm: 90, // final report: walking motor changed to 90 rpm; drive : crank gears 1 : 1; speed linear in PWM. EST
  liftMS: 0.05, // lead screw at PWM 255 (T8, 8 mm lead, ~375 rpm gear motor). EST
  rotDegS: 45, // turntable at PWM 255. EST
  servoRpm: 60, // a continuous servo's full speed, reached at |write - 90| >= 40. EST
  pinionR: 0.015, // rack pinion radius on the horizontal slider. EST
  jawPerServo: 0.5, // jaw angle per servo turn through the synchronising gears. EST
};
export const servoRadS = (offset) => (RATE.servoRpm * Math.min(1, Math.abs(offset) / 40) * Math.sign(offset) * Math.PI * 2) / 60;

// ------------------------------------------------------------ the EV3 transport robot and its track
// EV3 frame: +x forward, +z right. P control numbers from the final report; the sizes and placements are EST.
export const EV = {
  wheelR: 0.028, // EV3 56 mm wheel
  halfTrack: 0.065,
  len: [-0.1, 0.1],
  halfW: 0.075,
  maxSpeed: 0.5, // m/s at 100 % power (EV3 large motor ~170 rpm on a 56 mm wheel)
  base: 35, // base power %. EST
  target: 58, // final report: threshold about 58
  gain: 0.6, // final report: gain about 0.6
  black: 8, // reflected light over the tape and over the white board. EST
  white: 85,
  lineW: 0.02, // black tape. EST
  blur: 0.008,
  sensorX: 0.1, // light sensor ahead of the axle
  trayY: 0.15, // tilting tray (beige board, pink back wall: demo video)
  trayX: [-0.1, 0.1],
  trayHalf: 0.09,
  wallH: 0.06,
  tiltMax: (35 * Math.PI) / 180,
  button: [-0.1, -0.065], // the start button at the tray's rear corner on the robot-facing side
  buttonTop: 0.185,
  usX: -0.1, // ultrasonic at the rear of the +z side, looking sideways at the platform
  usStop: 0.1,
  usMin: 0.03, // the sensor's shortest reading
};
// the black line: a rounded rectangle on the white boards; from the EV3's start it runs +x and turns right
export const TRACK = {xa: -0.3, xb: 1.05, zl: 0.3, R: 0.28};
// the unloading platform: a wooden block beside the first straight, on the side away from the robot. EST
export const BLOCK = {x0: 0.6, x1: 0.72, z0: 0.392, z1: 0.512, h: 0.085};
// the nut tray: green tray on an aluminium-extrusion stand (demo video), right of the robot's start. EST
export const STAND = {w: 0.3, d: 0.24, h: 0.1, floor: 0.105, rim: 0.125};
