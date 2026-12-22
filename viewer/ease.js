export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
/** 0..1 with zero speed and acceleration at both ends */
export const ease = (x) => {
  const u = clamp(x, 0, 1);
  return u ** 3 * (10 - 15 * u + 6 * u * u);
};
/** move v toward goal, covering the full 0..1 range in `seconds` */
export const toward = (v, goal, dt, seconds) => (v < goal ? Math.min(goal, v + dt / seconds) : Math.max(goal, v - dt / seconds));
