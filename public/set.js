// Plays one set. It draws every frame itself, so the hands stay on the bar whatever the size of the arms.
import { html, useEffect, useRef, useState } from './ui.js';
import { scene, svg, doing, BOX } from './art.js'; import { MOVES, plan, moment } from './moves.js';
const FROM = BOX.split(' ').map(Number), TO = [-235, -134, 470, 544.2];
export function Set1({ k, g, at, medals, room, onDone }) {
  const el = useRef(), [inner] = useState(() => `${scene(g, 'none', at, medals, room)}<g class="mover"></g>`), [say, setSay] = useState('Watch this.');
  useEffect(() => {
    const s = plan(k, g), pic = el.current.querySelector('svg'), mover = pic.querySelector('.mover'), ceil = pic.querySelector('.ceil'); let t = 0, last = performance.now(), id, words = '';
    const frame = (now) => { t += Math.min(0.05, (now - last) / 1000); last = now; if (t >= s.end) { const l = MOVES[k][s.fail ? 'bad' : 'good']; return onDone(l[Math.floor(Math.random() * l.length)]); }
      const m = moment(s, t); pic.setAttribute('viewBox', FROM.map((v, i) => (v + (TO[i] - v) * m.z).toFixed(1)).join(' ')); ceil?.setAttribute('transform', `translate(0 ${(-104 * m.z).toFixed(1)})`); mover.innerHTML = doing(g, k, m, s.v, medals, room.band);
      const w = m.done ? (s.fail ? 'That still counts.' : `${s.reps} reps!`) : m.stuck ? 'One more… no.' : m.rep ? String(m.rep) : 'Watch this.'; if (w !== words) setSay((words = w)); id = requestAnimationFrame(frame); };
    id = requestAnimationFrame(frame); return () => cancelAnimationFrame(id); }, []);
  return html`<div class="stage"><div ref=${el} class="draw room" role="img" aria-label=${`Your panda doing ${MOVES[k].name.toLowerCase()}`} dangerouslySetInnerHTML=${{ __html: svg(inner) }}></div><span class="bubble num">${say}</span></div>`;
}
