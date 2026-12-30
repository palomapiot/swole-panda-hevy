// The picture people can share: the panda as it is now, with its biggest muscles.
import { scene, svg } from './art.js';
export async function postcard(name, g, kind, ps, w, at, won = []) {
  const c = document.createElement('canvas'); c.width = 1080; c.height = 1450; const x = c.getContext('2d'); await Promise.all([800, 600].map((v) => document.fonts.load(`${v} 60px Figtree`)));
  const img = new Image(), src = svg(scene(g, kind, at, won.map((p) => p.metal)), '-190 -10 380 415').replace('<svg ', '<svg width="1080" height="1180" preserveAspectRatio="xMidYMid slice" '); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(src)}`; });
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1080, 1450); x.drawImage(img, 0, 0, 1080, 1180);
  const fit = (t, size, weight, y, color) => { let s = size; do x.font = `${weight} ${s}px Figtree, sans-serif`; while (x.measureText(t).width > 920 && (s -= 2) > 20); x.fillStyle = color; x.fillText(t, 80, y); };
  const top = ps.filter((p) => p.sets).sort((a, b) => b.sets - a.sets).slice(0, 3); fit(name, 92, 800, 1284, '#0f1114'); fit(top.length ? `This week: ${top.map((p) => `${p.name.toLowerCase()} ${p.sets}`).join(', ')} sets${won.length ? `, ${won.length} ${won.length === 1 ? 'PR' : 'PRs'}` : ''}` : 'This week: pure fluff', 44, 600, 1350, '#5e656d'); fit('Swole Panda, with data from my Hevy log', 32, 600, 1410, '#0070d1'); return c;
}
