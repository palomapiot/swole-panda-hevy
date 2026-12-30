// The pictures people can share: a tall one for stories, and a shorter one for posts and chats.
import { scene, svg } from './art.js';
export const SIZES = { story: [1080, 1920], post: [1080, 1350] };
const FONT = 'Figtree, sans-serif', DARK = ['missed', 'night', 'long'];
async function draw(x, inner, box, w, h) { const img = new Image(), src = svg(inner, box).replace('<svg ', `<svg width="${w}" height="${h}" `); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}`; }); x.drawImage(img, 0, 0, w, h); }
// One line that gets smaller until it fits.
function fit(x, t, size, weight, at, y, width, color) { let s = size; do x.font = `${weight} ${s}px ${FONT}`; while (x.measureText(t).width > width && (s -= 2) > 20); x.fillStyle = color; x.fillText(t, at, y); }
function rows(x, t, width) { const out = ['']; for (const w of t.split(' ')) { const next = `${out.at(-1)} ${w}`.trim(); if (x.measureText(next).width > width && out.at(-1)) out.push(w); else out[out.length - 1] = next; } return out; }
export const facts = ({ ps, won }) => { const top = ps.filter((p) => p.sets).sort((a, b) => b.sets - a.sets).slice(0, 3); return [top.length ? `Sets in 7 days: ${top.map((p) => `${p.name.toLowerCase()} ${p.sets}`).join(', ')}` : 'My past 7 days: pure fluff', won.length ? `${won.length} ${won.length === 1 ? 'PR' : 'PRs'}. ${won[0].name.length > 30 ? `${won[0].name.slice(0, 28).trim()}…` : won[0].name}: ${won[0].text}` : '']; };
export async function poster(size, card, numbers, site) {
  const [W, H] = SIZES[size], c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); await Promise.all([800, 600].map((v) => document.fonts.load(`${v} 60px Figtree`)));
  const inner = scene(card.g, card.mood, card.at, card.won.map((p) => p.metal), { ...card.room, lift: size === 'story' ? -150 : 0 }), [sets, pr] = numbers ? facts(card) : ['', ''], by = 'Swole Panda, with data from my Hevy log';
  if (size === 'story') { // Text stays clear of the top and bottom, where the apps put their own buttons.
    await draw(x, inner, '-215 -185 430 764.44', W, H); const ink = DARK.includes(card.mood) ? '#fff' : '#3a1d14'; x.textAlign = 'center'; fit(x, card.name, 104, 800, W / 2, 268, 900, ink);
    x.font = `600 44px ${FONT}`; rows(x, card.says, 860).slice(0, 2).forEach((t, i) => x.fillText(t, W / 2, 338 + i * 54));
    const l = [[sets, 42, 800, '#0f1114'], [pr, 36, 600, '#5e656d'], [by, 32, 600, '#5e656d'], [site, 34, 800, '#0070d1']].filter(([t]) => t), h = 44 + l.length * 54; x.fillStyle = '#fff'; x.beginPath(); x.roundRect(80, 1500, W - 160, h, 36); x.fill(); l.forEach(([t, s, w, col], i) => fit(x, t, s, w, W / 2, 1564 + i * 54, W - 240, col)); return c;
  }
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); await draw(x, inner, '-215 -26 430 432', W, 1085);
  fit(x, card.name, 76, 800, 64, 1170, 950, '#0f1114'); fit(x, sets || card.says, 38, 600, 64, 1226, 950, '#3d434a'); if (pr) fit(x, pr, 34, 600, 64, 1272, 950, '#5e656d'); fit(x, `${by}. ${site}`, 28, 600, 64, 1320, 950, '#0070d1'); return c;
}
