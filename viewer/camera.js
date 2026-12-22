// Which way the view looks. goal(name, state) gives the pose of a named view; dragging and zooming are kept as offsets
// from it, so an exploded or moving model keeps its framing while the visitor turns it. Choosing a view eases there.
import {clamp, ease} from './ease.js';

const shortest = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

export function createCamera(goal, first, {elMin = -10, elMax = 80, zoomMin = 0.4, zoomMax = 3.2, seconds = 1.2} = {}) {
  let view = first;
  let off = {az: 0, el: 0, zoom: 1};
  let now = null;
  let from = null;
  let k = 1;
  const target = (state) => {
    const g = goal(view, state);
    return {...g, az: g.az + off.az, el: clamp(g.el + off.el, elMin, elMax), w: g.w / off.zoom, h: g.h / off.zoom};
  };
  return {
    get view() {
      return view;
    },
    /** true once the visitor has turned or zoomed away from the named view */
    get moved() {
      return Math.abs(off.az) > 0.5 || Math.abs(off.el) > 0.5 || Math.abs(off.zoom - 1) > 0.02;
    },
    go(name, still) {
      from = now;
      view = name;
      off = {az: 0, el: 0, zoom: 1};
      k = still || !now ? 1 : 0;
    },
    turn(dAz, dEl, state) {
      const g = goal(view, state);
      off.az += dAz;
      off.el = clamp(g.el + off.el + dEl, elMin, elMax) - g.el;
    },
    zoom(f) {
      off.zoom = clamp(off.zoom * f, zoomMin, zoomMax);
    },
    step(dt, state) {
      const t = target(state);
      if (k >= 1) return (now = t);
      k = Math.min(1, k + dt / seconds);
      const u = ease(k);
      const o = {};
      for (const key in t) o[key] = from[key] + (t[key] - from[key]) * u;
      const swing = shortest(from.az, t.az);
      o.az = from.az + swing * u;
      // a long swing steps back a little on the way, so nothing near the lens sweeps through the picture
      const wide = 1 + 0.25 * Math.min(1, Math.abs(swing) / 120) * Math.sin(Math.PI * u);
      o.w *= wide;
      o.h *= wide;
      return (now = o);
    },
  };
}
