// Shared by the companion apps: Hevy-style parts, server calls, tabs, pages and the account screen.
import { html, render, useState, useEffect, useMemo, useRef } from './vendor/preact.js';
export { html, useState, useEffect, useMemo, useRef };
export const DAY = 864e5;
export const day = (d, o = { day: 'numeric', month: 'short' }) => new Date(d).toLocaleDateString('en-GB', o);
export const r1 = (v) => (Math.round(v * 10) / 10).toString(), r0 = (v) => Math.round(v).toLocaleString('en-GB'), plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export async function api(path, method = 'GET', body) {
  let r; try { r = await fetch(path, { method, headers: { 'x-app': '1', ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) }); } catch { throw new Error('You seem to be offline. Try again in a moment.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error ?? 'Something went wrong. Try again.'), { status: r.status }); return j;
}
export const I = (d) => html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d=${d}/></svg>`;
export const ICON = { home: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z', profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6', back: 'M15 5l-7 7 7 7', check: 'M5 12l5 5 9-11', next: 'M9 5l7 7-7 7', list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', gavel: 'M13 4l7 7M10 7l7 7M12 5l-6 6 5 5 6-6M8 14l-5 5M12 21h9', hill: 'M3 20 10 7l4 7 2-3 5 9z', flask: 'M9 3h6M10 3v6L4 20h16L14 9V3M7 15h10', receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', share: 'M12 15V3M7 8l5-5 5 5M5 13v7h14v-7', plan: 'M5 4h14v17H5zM9 2v4M15 2v4M5 10h14M9 15l2 2 4-4' };
export const Pick = ({ value, options, onPick, label }) => html`<div class="segc" role="group" aria-label=${label}>${options.map(([v, t]) => html`<button aria-pressed=${value === v} onClick=${() => onPick(v)}>${t}</button>`)}</div>`;
export const Top = ({ title, onBack, children }) => html`<div class="top"><div><button class="icon" aria-label="Back" onClick=${onBack}>${I(ICON.back)}</button><h2>${title}</h2>${children}</div></div>`;
export const Select = ({ id, value, onChange, options, label }) => html`<span class="sel"><select id=${id} aria-label=${label} value=${value} onChange=${(e) => onChange(e.target.value)}>${options.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select>${I('M6 9l6 6 6-6')}</span>`;
export const Stat = ({ k, v, s }) => html`<div class="stat"><span>${k}</span><b>${v}${s && html` <small>${s}</small>`}</b></div>`;
export const Refs = ({ list }) => html`<ul>${list.map(([t, u]) => html`<li><a href=${u} target="_blank" rel="noopener">${t}</a></li>`)}</ul>`;
export const Dialog = ({ onClose, title, children }) => { const ref = useRef(); useEffect(() => { const was = document.activeElement; ref.current.focus(); const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => { removeEventListener('keydown', k); was?.focus?.(); }; }, []);
  return html`<div class="dlg" onClick=${(e) => e.target === e.currentTarget && onClose()}><div role="dialog" aria-modal="true" aria-label=${title} tabindex="-1" ref=${ref}><h2>${title}</h2>${children}</div></div>`; };
export function NumIn({ id, value, onValue, label, placeholder }) { const [t, setT] = useState(value ?? ''); useEffect(() => { if (parseFloat(String(t).replace(',', '.')) !== value) setT(value ?? ''); }, [value]);
  return html`<input id=${id} inputmode="decimal" aria-label=${label} placeholder=${placeholder} value=${t} onInput=${(e) => { setT(e.target.value); const v = parseFloat(e.target.value.replace(',', '.')); onValue(Number.isFinite(v) ? v : null); }}/>`; }
// Shares an image where the phone allows it, otherwise downloads it.
export async function shareImage(canvas, name, text) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png')), file = new File([blob], `${name}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text }); return 'Shared'; } catch (e) { if (e.name === 'AbortError') return null; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return 'Image saved';
}
export function wrapText(c, text, x, y, width, line) { let row = ''; for (const w of text.split(' ')) { if (c.measureText(`${row}${w}`).width > width && row) { c.fillText(row.trim(), x, y); y += line; row = ''; } row += `${w} `; } c.fillText(row.trim(), x, y); return y + line; }

const ERR = { declined: 'You did not grant access, so nothing was connected.', state: 'That sign-in link had expired. Try again.', token: 'Hevy could not finish the sign-in. Try again.', setup: 'Connecting Hevy is not set up on this server yet. You can try the sample data.' };
function Profile({ app, about }) { // signing out also stops this device's notifications
  const [ask, setAsk] = useState(false), { user, syncedAt, syncError } = app.st, out = async (path, m) => { try { await app.leave?.().catch(() => {}); await api(path, m, {}); app.reset(); } catch (e) { app.toast(e.message); } };
  return html`<div class="wrap"><h1>Profile</h1><div class="card"><h2>${user.name}</h2><p class="soft">${user.demo ? 'Sample data. It is deleted after a day.' : `Connected to Hevy as ${user.username}.`}</p>${syncError && html`<p class="warn">${syncError}</p>`}${!user.demo && html`<p class="soft small">Last update from Hevy: ${syncedAt ? day(syncedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'not yet'}</p><button class="btn" onClick=${async () => { try { app.setSt(await api('/api/sync', 'POST', {})); app.toast('Up to date'); } catch (e) { app.toast(e.message); } }}>Update now</button>`}</div>
    ${about}<div class="card"><h2>Your data</h2><p class="soft">We only read your workouts. This app cannot change anything in Hevy.</p><a href="/privacy">Privacy</a>${user.demo ? html`<button class="btn" onClick=${() => out('/api/account', 'DELETE')}>Leave sample data</button>` : html`<button class="btn" onClick=${() => out('/auth/logout', 'POST')}>Sign out</button><button class="btn danger" onClick=${() => setAsk(true)}>Disconnect and delete my data</button>`}</div><p class="soft small">Independent app. Not made or endorsed by Hevy.</p></div>
    ${ask && html`<${Dialog} title="Delete your data?" onClose=${() => setAsk(false)}><p>Everything we stored is removed at once. Your workouts in Hevy stay as they are.</p><button class="btn danger" onClick=${() => out('/api/account', 'DELETE')}>Delete my data</button><button class="btn" onClick=${() => setAsk(false)}>Keep it</button><//>`}`;
}
// Shown when something was deleted, or belongs to an account you have left.
export const Gone = ({ app, title }) => html`<${Top} title=${title} onBack=${app.close}/><div class="wrap page"><div class="card"><h2>This is no longer here</h2><p class="soft">It was removed, or your log has changed since.</p><button class="btn" onClick=${app.home}>Go to the start</button></div></div>`;
export function mount({ tabs, views, Landing, about, leave }) {
  function App() {
    const [st, setRaw] = useState(undefined), [cfg, setCfg] = useState({}), [tab, setTab] = useState(Object.keys(tabs)[0]), [view, setView] = useState(() => history.state?.view ?? null), [msg, setMsg] = useState(null), [off, setOff] = useState(''), timer = useRef(), pos = useRef(0);
    const setSt = (n) => setRaw((o) => (n && o ? { ...o, ...n } : n)), reload = () => api('/api/state').then((s) => { setOff(''); setRaw(s); }).catch((e) => { if (e.status === 401) setRaw(null); else setOff(e.status ? 'The app has a problem on its side. Your connection is fine. Try again in a moment.' : e.message); });
    const toast = (m) => { if (!m) return; clearTimeout(timer.current); setMsg(m); timer.current = setTimeout(() => setMsg(null), 4000); };
    useEffect(() => { reload(); api('/api/config').then(setCfg).catch(() => {}); const er = new URLSearchParams(location.search).get('error'); if (er) { toast(ERR[er] ?? 'Something went wrong. Try again.'); history.replaceState(null, '', '/'); } const pop = (e) => setView(e.state?.view ?? null), vis = () => document.visibilityState === 'visible' && reload(); addEventListener('popstate', pop); document.addEventListener('visibilitychange', vis); return () => { removeEventListener('popstate', pop); document.removeEventListener('visibilitychange', vis); }; }, []);
    useEffect(() => { if (!st?.syncing) return; const t = setTimeout(reload, 2500); return () => clearTimeout(t); }, [st]);
    useEffect(() => scrollTo(0, view ? 0 : pos.current), [view?.kind, view?.id]);
    const app = { leave, st, setSt, toast, reload, tab: (t) => { pos.current = 0; setView(null); setTab(t); scrollTo(0, 0); }, open: (v) => { if (!view) pos.current = scrollY; history.pushState({ view: v }, ''); setView(v); }, close: () => history.back(), home: () => { history.replaceState(null, ''); app.tab(Object.keys(tabs)[0]); }, reset: () => { history.replaceState(null, ''); setRaw(null); setView(null); setTab(Object.keys(tabs)[0]); },
      run: async (f, m) => { try { const s = await f(); if (s) setSt(s); toast(m); return true; } catch (e) { if (e.status === 401) setRaw(null); toast(e.message); return false; } } };
    const T = msg && html`<div class="toast" role="status">${msg}</div>`;
    if (st === undefined) return html`<div class="wrap"><p class="soft">${off || 'Loading…'}</p>${off && html`<button class="btn" onClick=${reload}>Try again</button>`}</div>${T}`;
    if (!st) return html`<${Landing} buttons=${html`<div style="display:flex;flex-direction:column;gap:10px">${cfg.hevy && html`<a class="btn main big-btn" href="/auth/login">Connect Hevy</a>`}<button class=${`btn big-btn ${cfg.hevy ? '' : 'main'}`} onClick=${async () => { try { await api('/auth/demo', 'POST', {}); history.replaceState(null, '', '/'); setView(null); await reload(); } catch (e) { toast(e.message); } }}>Try it with sample data</button></div><p class="small soft">Independent app. Not made or endorsed by Hevy. <a href="/privacy">Privacy</a></p>`}/>${T}`;
    const View = view && views[view.kind], Tab = tab === 'profile' ? Profile : tabs[tab][2];
    const demo = st.user.demo && !view && tab !== 'profile' && cfg.hevy && html`<div class="tip row between" style="margin:14px 14px 0"><span>You are looking at sample data.</span><button class="link" onClick=${() => app.tab('profile')}>Use my own</button></div>`;
    return html`<div key=${view ? view.kind : tab}>${View ? html`<${View} app=${app} ...${view}/>` : html`${demo}${st.syncing && !st.syncedAt ? html`<div class="wrap"><h1>Reading your workouts</h1><p class="soft">The first time can take a minute.${st.workouts?.length > 0 && ` ${st.workouts.length} so far.`}</p></div>` : html`<${Tab} app=${app} about=${about}/>`}<nav class="tabs" aria-label="Main"><div>${[...Object.entries(tabs), ['profile', ['Profile', ICON.profile]]].map(([k, [t, i]]) => html`<button aria-current=${tab === k ? 'page' : undefined} onClick=${() => app.tab(k)}>${I(i)}${t}</button>`)}</div></nav>`}</div>${T}`;
  }
  render(html`<${App}/>`, document.getElementById('app'));
}
