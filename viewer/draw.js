// Small SVG drawings in the data column: nodes are made once and only their attributes change.
const NS = 'http://www.w3.org/2000/svg';
export function set(node, attrs) {
  for (const k in attrs) {
    const v = typeof attrs[k] === 'number' ? +attrs[k].toFixed(2) : attrs[k];
    if (k === 'text') {
      if (node.textContent !== v) node.textContent = v;
    } else node.setAttribute(k, v);
  }
  return node;
}
export const add = (parent, tag, attrs = {}) => parent.appendChild(set(document.createElementNS(NS, tag), attrs));
export const pathOf = (pts, close) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + (close ? 'Z' : '');

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** the load scale of arrows and bars: amber at nothing, the site's orange at full */
export const COLD = '#f2b632';
export const HOT = '#c2410c';
const [c0, c1] = [rgb(COLD), rgb(HOT)];
export const heat = (k) => `rgb(${c0.map((v, i) => Math.round(v + (c1[i] - v) * Math.min(1, Math.max(0, k)))).join(',')})`;
