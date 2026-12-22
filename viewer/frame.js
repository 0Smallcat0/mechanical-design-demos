// The page around the 3D view: buttons, sliders, turning and zooming by hand, the labels with their leaders, the frame
// loop. The markup itself is plain HTML in each page; nothing here draws a panel.
import {clamp} from './ease.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ------------------------------------------------------------ readouts: every element with data-v="name"
const slots = new Map();
const shown = new Map();
export function put(name, text) {
  if (shown.get(name) === text) return;
  shown.set(name, text);
  if (!slots.has(name)) slots.set(name, $$(`[data-v="${name}"]`));
  for (const el of slots.get(name)) el.textContent = text;
}

// ------------------------------------------------------------ controls
/** one of several: buttons with data-pick inside the group; choose(value) runs on a click */
export function choice(group, choose) {
  const buttons = $$('[data-pick]', $(group));
  for (const b of buttons) b.addEventListener('click', () => choose(b.dataset.pick));
  let now;
  return (value) => {
    if (value === now) return;
    now = value;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.pick === value));
  };
}
/** a button that stays on or off */
export function toggle(sel, flip) {
  const b = $(sel);
  b.addEventListener('click', () => flip());
  let now;
  return (on) => {
    if (on === now) return;
    now = on;
    b.setAttribute('aria-pressed', String(!!on));
  };
}
/** a labelled range input with its value written out beside it */
export function slider(sel, write, input) {
  const el = $(sel);
  const out = $(`output[for="${el.id}"]`);
  const span = el.max - el.min;
  let now;
  const show = (value) => {
    if (value === now) return;
    now = value;
    if (Math.abs(el.value - value) > span / 1e4) el.value = value;
    const text = write(value);
    out.textContent = text;
    el.setAttribute('aria-valuetext', text);
    el.style.setProperty('--at', `${(100 * (value - el.min)) / span}%`);
  };
  el.addEventListener('input', () => {
    now = undefined;
    input(Number(el.value));
    show(Number(el.value));
  });
  return show;
}
/** keys: {KeyE: fn, Space: fn}; keys that a focused control needs itself are left to it */
export function shortcuts(keys) {
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !keys[e.code]) return;
    const t = e.target;
    if (t.matches('input, select, textarea')) return;
    if (t.matches('button, a, summary') && /^(Space|Enter)$/.test(e.code)) return;
    e.preventDefault();
    if (!e.repeat || /^Arrow/.test(e.code)) keys[e.code](e);
  });
}

// ------------------------------------------------------------ turning and zooming the model
/** drag turns, two fingers or the + and - buttons zoom; the wheel zooms once the view has been clicked, so that a page
 *  scroll which passes over the model stays a page scroll */
export function handle(canvas, {turn, zoom, touched}) {
  const down = new Map();
  let spread = 0;
  const gap = () => {
    const [a, b] = [...down.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    down.set(e.pointerId, {x: e.clientX, y: e.clientY});
    if (down.size === 2) spread = gap();
    canvas.classList.add('held');
    touched();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = down.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (down.size === 1) turn(-dx * 0.32, dy * 0.26);
    else if (down.size === 2) {
      const g = gap();
      if (spread) zoom(g / spread);
      spread = g;
    }
  });
  const up = (e) => {
    down.delete(e.pointerId);
    spread = 0;
    if (!down.size) canvas.classList.remove('held');
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (document.activeElement !== canvas && !e.ctrlKey) return;
      e.preventDefault();
      touched();
      zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0016));
    },
    {passive: false},
  );
  for (const b of $$('[data-zoom]')) {
    b.addEventListener('click', () => {
      touched();
      zoom(Number(b.dataset.zoom));
    });
  }
}

// ------------------------------------------------------------ labels on the model
const GAP = 12;
const SVG = 'http://www.w3.org/2000/svg';
/**
 * Labels stand in the margins, never on fixed spots: each frame the points are projected, the labels are dealt to the
 * left and right margin (or to a row above and one below for a long exploded assembly and on a narrow screen), sorted,
 * pushed apart, and joined to their point by a thin leader.
 */
export function createLabels(layer, stage) {
  const svg = document.createElementNS(SVG, 'svg');
  layer.append(svg);
  const all = new Map();
  const make = (c) => {
    const box = document.createElement('div');
    box.className = 'label';
    const name = document.createElement('b');
    name.textContent = c.name;
    box.append(name);
    if (c.sub) {
      const sub = document.createElement('small');
      sub.textContent = c.sub;
      box.append(sub);
    }
    layer.append(box);
    const line = document.createElementNS(SVG, 'polyline');
    const dot = document.createElementNS(SVG, 'circle');
    dot.setAttribute('r', '2.5');
    svg.append(line, dot);
    return {box, line, dot, w: 0, h: 0, x: null, y: null, on: false, side: null};
  };
  /** spread n boxes along one axis: starts wanted, sizes, kept inside [lo, hi] with GAP between */
  const spreadOut = (items, key, len, lo, hi, gap) => {
    let at = lo;
    for (const i of items) {
      i[key] = Math.max(i[key], at);
      at = i[key] + i[len] + gap;
    }
    at = hi;
    for (const i of [...items].reverse()) {
      i[key] = Math.min(i[key], at - i[len]);
      at = i[key] - gap;
    }
  };

  /** list: [{id, name, sub, at: [x, y, z], row, side}] in world units, or null for none; side and row fix a label's place; rows: labels above and below */
  return (list, dt, rows = false) => {
    const [W, H] = stage.size;
    const narrow = W < 620;
    layer.classList.toggle('narrow', narrow);
    const live = [];
    for (const c of list ?? []) {
      const at = stage.project(...c.at);
      if (!at || at[0] < 4 || at[0] > W - 4 || at[1] < 4 || at[1] > H - 4) continue;
      if (!all.has(c.id)) all.set(c.id, make(c));
      const L = all.get(c.id);
      if (!L.on || L.narrow !== narrow) {
        L.narrow = narrow;
        L.w = L.box.offsetWidth;
        L.h = L.box.offsetHeight;
        L.x = null;
      }
      L.px = at[0];
      L.py = at[1];
      L.row = c.row;
      L.fixed = c.side;
      live.push(L);
    }
    const k = 1 - Math.exp(-dt * 9);
    if (rows || narrow) {
      const space = narrow ? 8 : 20;
      const upper = live.filter((L) => (L.row ? L.row === 'top' : L.py < H * 0.5)).sort((a, b) => a.py - b.py);
      // a row too long for the view passes its lowest label to the row below
      while (upper.length > 1 && upper.reduce((sum, L) => sum + L.w + space, 0) > W - 24 + space) upper.pop();
      for (const top of [true, false]) {
        const row = live.filter((L) => upper.includes(L) === top).sort((a, b) => a.px - b.px);
        for (const L of row) L.tx = L.px - L.w / 2;
        spreadOut(row, 'tx', 'w', 12, W - 12, space);
        for (const L of row) {
          L.ty = top ? (narrow ? 12 : 18) : H - L.h - (narrow ? 46 : 54);
          L.join = () => [L.x + clamp(L.px - L.x, 10, L.w - 10), top ? L.y + L.h + 5 : L.y - 5];
        }
      }
    } else {
      for (const L of live) {
        // a label changes margin only once its point is clearly on the other side
        const right = L.px > W / 2 + (L.side === 'left' ? 40 : L.side === 'right' ? -40 : 0);
        L.side = L.fixed ?? (right ? 'right' : 'left');
      }
      for (const side of ['left', 'right']) {
        const col = live.filter((L) => L.side === side).sort((a, b) => a.py - b.py);
        for (const L of col) {
          L.ty = L.py - L.h / 2;
          L.tx = side === 'left' ? 20 : W - 20 - L.w;
          L.join = () => [side === 'left' ? L.x + L.w + 8 : L.x - 8, L.y + 11];
        }
        spreadOut(col, 'ty', 'h', 20, H - 56, GAP);
      }
    }
    for (const L of live) {
      if (L.x === null) [L.x, L.y] = [L.tx, L.ty];
      L.x += (L.tx - L.x) * k;
      L.y += (L.ty - L.y) * k;
      L.box.style.transform = `translate(${L.x.toFixed(1)}px, ${L.y.toFixed(1)}px)`;
      const [jx, jy] = L.join();
      L.line.setAttribute('points', `${jx.toFixed(1)},${jy.toFixed(1)} ${L.px.toFixed(1)},${L.py.toFixed(1)}`);
      L.dot.setAttribute('cx', L.px.toFixed(1));
      L.dot.setAttribute('cy', L.py.toFixed(1));
    }
    for (const L of all.values()) {
      const on = live.includes(L);
      if (on === L.on) continue;
      L.on = on;
      for (const el of [L.box, L.line, L.dot]) el.classList.toggle('on', on);
    }
  };
}

// ------------------------------------------------------------ the loop, the size, the notice
/** run draw(dt, ms) every frame while the card is on screen; keep the canvas at the card's size */
export function start(card, stage, draw) {
  const fit = () => stage.resize(card.clientWidth, card.clientHeight);
  new ResizeObserver(fit).observe(card);
  fit();
  let seen = true;
  new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(card);
  everyFrame((dt, ms) => seen && draw(dt, ms));
}
/** step(dt, ms) once per frame; the first step is 0 long, because a frame's time stamp can lie before the script ran */
export function everyFrame(step) {
  let last = null;
  const tick = (now) => {
    requestAnimationFrame(tick);
    const ms = last === null ? 0 : now - last;
    last = now;
    step(Math.min(0.1, ms / 1000), ms);
  };
  requestAnimationFrame(tick);
}
/** build the stage, or say plainly why there is none */
export function withWebGL(make) {
  try {
    return make();
  } catch (err) {
    $('#view').classList.add('empty');
    $('#nogl').hidden = false;
    console.warn(err);
    return null;
  }
}

/** a guided run through the page's own controls: steps [[second, fn], ...]. It presses what a visitor would press, so it
 *  can be left at any moment with everything where it is. */
export function createTour(sel, steps, length, {begin, end}) {
  const b = $(sel);
  const label = b.textContent;
  let t = -1;
  let next = 0;
  const stop = () => {
    if (t < 0) return;
    t = -1;
    b.textContent = label;
    b.style.removeProperty('--done');
    b.classList.remove('running');
  };
  b.addEventListener('click', () => {
    if (t >= 0) {
      stop();
      end();
      return;
    }
    b.style.minWidth = `${Math.ceil(b.getBoundingClientRect().width)}px`; // the row of buttons must not move when the text changes
    begin();
    t = 0;
    next = 0;
    b.classList.add('running');
  });
  return {
    stop,
    get on() {
      return t >= 0;
    },
    step(dt) {
      if (t < 0) return;
      t += dt;
      while (next < steps.length && steps[next][0] <= t) steps[next++][1]();
      if (t >= length) {
        stop();
        end();
        return;
      }
      const left = `Stop · ${Math.ceil(length - t)} s left`;
      if (b.textContent !== left) b.textContent = left;
      b.style.setProperty('--done', `${((100 * t) / length).toFixed(1)}%`);
    },
  };
}
