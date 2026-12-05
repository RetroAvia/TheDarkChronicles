// The illustrated map as an interface control: the picture is a canvas
// (render/MapPainter.js), and over each island sits a real button, so the
// map works with a mouse, a finger, the keyboard (← → move along the route)
// and a screen reader (each island says its name, stars and record).
import { el } from './dom.js';
import { MapPainter, MAP_W, MAP_H, MAP_NODES } from '../render/MapPainter.js';
import { GFX } from '../core/quality.js';
import { t } from '../i18n/index.js';

let shared = null;

/**
 * @param {object} p
 * @param {import('../render/ScenePainter.js').ScenePainter} p.painter
 * @param {Array<{key:string, unlocked:boolean, done:boolean, stars:number, boss:boolean, reward:boolean, label:string}>} p.nodes
 * @param {number} p.current   index the player is up to
 * @param {number} p.selected
 * @param {object} p.skin
 * @param {(i:number) => void} p.onSelect
 */
export function WorldMap({ painter, nodes, current, selected, skin, onSelect }) {
  if (!shared || shared.painter !== painter) shared = new MapPainter(painter);
  const mp = shared;
  let sel = selected;

  const canvas = el('canvas', { class: 'ra-worldmap-canvas', width: String(MAP_W), height: String(MAP_H), 'aria-hidden': 'true' });
  const ctx = canvas.getContext('2d');

  const buttons = nodes.map((n, i) => {
    const [x, y] = MAP_NODES[i];
    const b = el('button', {
      class: `ra-worldmap-node ${n.unlocked ? '' : 'locked'}`.trim(),
      type: 'button',
      'data-arrows': 'own',
      'aria-label': n.label,
      'aria-disabled': n.unlocked ? null : 'true',
      style: `left:${((x - 18) / MAP_W * 100).toFixed(2)}%;top:${((y - 30) / MAP_H * 100).toFixed(2)}%;width:${(36 / MAP_W * 100).toFixed(2)}%;height:${(70 / MAP_H * 100).toFixed(2)}%;`,
      onclick: () => { if (n.unlocked) choose(i, true); }
    });
    b.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      e.stopPropagation();
      let j = sel + step;
      while (j >= 0 && j < nodes.length && !nodes[j].unlocked) j += step;
      if (j >= 0 && j < nodes.length) choose(j, true);
      // at the ends, the arrows leave the map for the rest of the page
      else if (step > 0) b.closest('.ra-menu-page')?.querySelector('.ra-card-actions button')?.focus();
    });
    return b;
  });

  function syncTabs() {
    buttons.forEach((b, i) => {
      b.tabIndex = i === sel ? 0 : -1;
      b.setAttribute('aria-current', i === sel ? 'true' : 'false');
    });
  }

  function choose(i, focus) {
    sel = i;
    syncTabs();
    if (focus) buttons[i].focus();
    onSelect?.(i);
    if (GFX.reduceMotion) draw(0);
  }

  const start = performance.now();
  function draw(time) {
    mp.draw(ctx, { nodes, current, selected: sel, skin, time });
  }
  function loop(now) {
    if (!canvas.isConnected) return;
    draw(GFX.reduceMotion ? 0 : (now - start) / 1000);
    if (!GFX.reduceMotion) requestAnimationFrame(loop);
  }
  syncTabs();
  requestAnimationFrame((now) => { draw(0); loop(now); });

  const node = el('div', { class: 'ra-worldmap', role: 'group', 'aria-label': t('map.label') }, [
    canvas,
    el('div', { class: 'ra-worldmap-nodes' }, buttons)
  ]);
  return { node, focus: () => buttons[sel]?.focus(), select: (i) => choose(i, false) };
}
