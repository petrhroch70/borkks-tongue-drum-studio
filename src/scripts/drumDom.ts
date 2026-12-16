/** Sdílené DOM pomůcky pro SVG buben (trenažér i editor skladeb). */

export const findNode = (root: ParentNode, token: string): SVGGElement | null =>
  root.querySelector<SVGGElement>(`.tongue-node[data-token="${CSS.escape(token)}"]`);

export function spawnRipple(node: SVGGElement): void {
  const layer = node.ownerSVGElement?.querySelector('.ripple-layer');
  if (!layer) return;
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  c.setAttribute('cx', node.getAttribute('data-cx') || '250');
  c.setAttribute('cy', node.getAttribute('data-cy') || '250');
  c.setAttribute('r', '14');
  c.setAttribute('class', 'ripple-ring');
  layer.appendChild(c);
  window.setTimeout(() => c.remove(), 620);
}

const activeTimers = new WeakMap<Element, number>();

/** Krátce rozsvítí jazýček `token` uvnitř `root` (jeden konkrétní buben). */
export function flashTongue(root: ParentNode, token: string, ms = 420): void {
  const el = findNode(root, token);
  if (!el) return;
  const prev = activeTimers.get(el);
  if (prev !== undefined) window.clearTimeout(prev);
  el.classList.add('is-active');
  spawnRipple(el);
  activeTimers.set(
    el,
    window.setTimeout(() => el.classList.remove('is-active'), ms)
  );
}
