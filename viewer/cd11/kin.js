// CD-11 single-stage cycloidal reducer: the one model every part, panel and sound reads. Millimetres, the input axis
// on +z (input end z < 0, output end z > 0), crank angle 0 with the eccentric toward +x (reducer.py's frame).
// One input: the crank angle th (degrees). Disc A's centre sits at e(cos th, sin th) and turns -th/(N-1); disc B sits
// opposite at -e and its profile carries an extra 180/(N-1) degrees; the output flange turns with the discs.
// Loads: the ring-pin table in data.json is written by analysis.py (ring_pin_forces) every crank degree and repeats each
// crank turn. The output pins ride on the flange, so their forces repeat only with the output; they and the bearing
// balance are analysis.py's formulas written out below, and the cycle's extremes are its own numbers.
import DATA from './data.json';

export const P = DATA.params;
export const S = DATA.stack;
export const M = DATA.model;
export const SUM = DATA.summary;
export const PROFILE = DATA.profile;
export const N = P.pins; // 12 ring pins
export const Z = N - 1; // 11 lobes, the ratio
export const R = P.pin_circle_radius;
export const r = P.pin_radius;
export const e = P.eccentricity;
export const T = P.disc_thickness;
export const RW = P.output_pin_pcd / 2;
export const NW = P.output_pin_count;
export const RATED_T = P.input_torque_Nm;
export const RPM_IN = P.input_rpm;
export const RPM_OUT = RPM_IN / Z;
export const T_OUT = RATED_T * Z * P.efficiency;
export const SHARE_A = M.SHARE;
export const SHARE_B = 1 - M.SHARE;
const D2R = Math.PI / 180;
const mod = (a, m) => ((a % m) + m) % m;

/** poses for crank angle th: disc centres (mm), disc rotations and the flange rotation (degrees) */
export function pose(th) {
  const a = th * D2R;
  const rot = -th / Z;
  return {
    cA: [e * Math.cos(a), e * Math.sin(a)],
    cB: [-e * Math.cos(a), -e * Math.sin(a)],
    rotA: rot,
    rotB: rot + 180 / Z,
    flange: rot,
    crank: th,
  };
}

// ------------------------------------------------------------ loads: analysis.py's numbers per crank degree
const PF = DATA.pins.F10;
const PN = DATA.pins.n1000;
const PR = DATA.pins.Req1000;
const lerp = (a, b, k) => a + (b - a) * k;
const angLerp = (a, b, k) => a + (mod(b - a + Math.PI, 2 * Math.PI) - Math.PI) * k;
/** pin k of disc A at crank angle th (rated load): force N, normal angle (rad, world, from disc toward pin), R_eq mm */
function pinA(th, k) {
  const u = mod(th, 360);
  const i = Math.floor(u);
  const j = (i + 1) % 360;
  const f = u - i;
  return {
    F: lerp(PF[i][k], PF[j][k], f) / 10,
    n: angLerp(PN[i][k] / 1000, PN[j][k] / 1000, f),
    Req: lerp(PR[i][k], PR[j][k], f) / 1000,
  };
}
/** Hertz line contact, analysis.py's formula: p = sqrt(F E* / (pi L R_eq)), MPa */
export const hertz = (F, Req) => (F > 0 ? Math.sqrt((F * M.E_STAR) / (Math.PI * M.L * Req)) : 0);

/**
 * Every ring pin's load on both discs at crank angle th and input torque tin (N m). Forces scale linearly with the
 * torque (analysis.py's model is linear in T); disc B is disc A half a crank turn later (identical geometry, one lobe
 * on) at the 45 % share. Contact point = pin centre - r * normal, in the housing frame.
 */
export function pinLoads(th, tin = RATED_T) {
  const kA = tin / RATED_T;
  const kB = kA * (SHARE_B / SHARE_A);
  const out = [];
  for (let k = 0; k < N; k++) {
    const a = pinA(th, k);
    const b = pinA(th + 180, k);
    const pa = (2 * Math.PI * k) / N;
    const px = R * Math.cos(pa);
    const py = R * Math.sin(pa);
    out.push({
      k,
      FA: a.F * kA,
      FB: b.F * kB,
      pA: hertz(a.F * kA, a.Req),
      pB: hertz(b.F * kB, b.Req),
      nA: a.n,
      nB: b.n,
      cA: [px - r * Math.cos(a.n), py - r * Math.sin(a.n)],
      cB: [px - r * Math.cos(b.n), py - r * Math.sin(b.n)],
    });
  }
  return out;
}
/**
 * Output pin forces on disc A (N), per pin: analysis.py's output_pin_forces. A pin in its hole (2e larger) can push the
 * disc only along the line of eccentricity, so its moment arm about the disc centre is RW sin(pin angle - th); the pins
 * ride on the flange, which has turned -th/Z.
 */
export function outPinLoads(th, tin = RATED_T) {
  const TA = tin * Z * P.efficiency * SHARE_A * 1000; // disc A's share of the output torque, N mm
  const arm = Array.from({length: NW}, (_, k) => Math.max(0, RW * Math.sin((2 * Math.PI * k) / NW - (th + th / Z) * D2R)));
  const sum = arm.reduce((a, m) => a + m * m, 0);
  return arm.map((m) => (TA * m) / sum);
}
/** disc A bearing radial load (N): what is left of the pin forces when the disc is in balance (analysis.py's bearing_force) */
export function bearingLoad(th, tin = RATED_T) {
  const out = outPinLoads(th, tin).reduce((a, f) => a + f, 0);
  let x = out * Math.cos(th * D2R);
  let y = out * Math.sin(th * D2R);
  for (let k = 0; k < N; k++) {
    const {F, n} = pinA(th, k);
    x += F * (tin / RATED_T) * Math.cos(n);
    y += F * (tin / RATED_T) * Math.sin(n);
  }
  return Math.hypot(x, y);
}
const BMAX = SUM.bearing_load_max_N;
const BMIN = SUM.bearing_load_min_N;
export const BEARING_RANGE = [BMIN, BMAX];
/** L10h of the 6804 at input torque tin and input speed rpm, analysis.py's formula on the cycle's peak load */
export function l10h(tin = RATED_T, rpm = RPM_IN) {
  const Fb = BMAX * (tin / RATED_T);
  return ((M.BEARING_C / Fb) ** 3 * 1e6) / (60 * (rpm + rpm / Z));
}
/** output pin bending stress (MPa) for a pin force F, analysis.py's cantilever */
export const pinBending = (F) => (F * M.out_pin_arm_mm * 32) / (Math.PI * P.output_pin_diameter ** 3);
// the cycle's extremes at the rated load, read off the same tables
export const CYCLE = (() => {
  let fMax = 0;
  let fMin = 1e9;
  let pMax = 0;
  let nMin = 99;
  let nMax = 0;
  for (let d = 0; d < 360; d++) {
    const L = pinLoads(d);
    const m = Math.max(...L.map((x) => x.FA));
    fMax = Math.max(fMax, m);
    fMin = Math.min(fMin, m);
    pMax = Math.max(pMax, ...L.map((x) => x.pA));
    const n = L.filter((x) => x.FA > 0).length;
    nMin = Math.min(nMin, n);
    nMax = Math.max(nMax, n);
  }
  const oMax = SUM.F_out_pin_max_N;
  return {fMax, fMin, pMax, nMin, nMax, oMax, bMin: BMIN, bMax: BMAX};
})();
