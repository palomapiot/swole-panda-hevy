// Shared by the companion apps: sign-in with Hevy, sync, webhook, storage, limits and static files. Each app adds its own routes in app.mjs.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { store, cloud } from './db.mjs';
import { cfg, clientFor, HevyError, token } from './hevy.mjs';
import { sync, keep, isSyncing, keepNotes } from './sync.mjs';

const PUB = fileURLToPath(new URL('../public', import.meta.url)), SECURE = cfg.base.startsWith('https:');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY', ...(SECURE && { 'Strict-Transport-Security': 'max-age=31536000' }),
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
export const fail = (status, message) => Object.assign(new Error(message), { status, expose: true });
const raw = async (req) => { const c = []; let n = 0; for await (const b of req) { n += b.length; if (n > 2e5) throw fail(413, 'Too large'); c.push(b); } return Buffer.concat(c); };
export const json = async (req) => { let v; try { v = JSON.parse(await raw(req)); } catch (e) { if (e.expose) throw e; throw fail(400, 'Invalid request'); } if (!v || typeof v !== 'object') throw fail(400, 'Invalid request'); return v; };
const cookies = (req) => Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).filter((c) => c[1]));
const cookie = (k, v, age, path = '/') => `${k}=${v}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${age}${SECURE ? '; Secure' : ''}`;
export const send = (res, status, body, headers = {}) => { res.writeHead(status, { ...HEAD, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers }); res.end(body === undefined ? '' : JSON.stringify(body)); };
const go = (res, to, set) => { res.writeHead(302, { ...HEAD, Location: to, ...(set && { 'Set-Cookie': set }) }); res.end(); };
export const range = (v, lo, hi) => (v === null || v === undefined || v === '' ? null : Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : (() => { throw fail(400, 'One of the values is out of range.'); })());
export const text = (v, n) => String(v ?? '').trim().slice(0, n);
const ipOf = (req) => (process.env.BEHIND_CLOUDFLARE === '1' && req.headers['cf-connecting-ip']) || req.socket.remoteAddress;

// Builds a routine only from exercises that exist in this person's own library, with every number checked.
export async function saveRoutine(u, { title, notes, exercises }) {
  if (!Array.isArray(exercises) || !exercises.length || exercises.length > 30) throw fail(400, 'Invalid routine');
  const T = u.templates ?? {};
  await clientFor(u).postRoutine({ routine: { title: text(title, 80) || 'Routine', folder_id: null, notes: text(notes, 1000), exercises: exercises.map((e) => {
    if (!Object.hasOwn(T, e.id)) throw fail(400, 'One exercise is not in your Hevy library.'); if (!Array.isArray(e.sets) || !e.sets.length || e.sets.length > 20) throw fail(400, 'Invalid routine');
    return { exercise_template_id: e.id, superset_id: null, rest_seconds: range(e.rest, 0, 600), pinned_notes: e.note ? [{ content: text(e.note, 400) }] : [], sets: e.sets.map((s) => ({ type: s.t === 'w' ? 'warmup' : 'normal', weight_kg: range(s.kg, 0, 500), reps: range(s.r, 1, 100), distance_meters: range(s.m, 0, 1e5), duration_seconds: range(s.s, 5, 86400), custom_metric: null })) }; }) } });
}
const same = (a, b) => { a = Buffer.from(String(a ?? '')); b = Buffer.from(String(b ?? '')); return a.length === b.length && timingSafeEqual(a, b); };
export function createApp({ name, seed, extra = () => ({}), routes: mine = {}, notes = false, demo = () => ({}), onWorkout = async () => {}, onDue = null, conf = {} }) {
  if (notes) keepNotes(notes);
  // Browsers share cookies between ports, so apps on the same computer need different names.
  const SID = `${name.toLowerCase().replace(/\W+/g, '-')}-sid`, STATE = SID.replace(/sid$/, 'state'); cloud?.setName(SID.slice(0, -4));
  const state = (u, full = true) => ({ user: { name: u.name, username: u.username, demo: u.demo }, syncing: isSyncing(u.id) || !!(cloud && !u.demo && !u.syncedAt && !u.syncError), syncedAt: u.syncedAt ?? null, syncError: u.syncError ?? null, ...(full && { templates: u.templates ?? {}, workouts: store.workouts(u.id) }), ...extra(u) });
  const ok = (res, id, full = false) => send(res, 200, state(store.user(id), full)); // after a small change the browser already has the workouts
  const hits = new Map(), demoHits = new Map(); setInterval(() => hits.clear(), 6e4).unref(); setInterval(() => demoHits.clear(), 36e5).unref();
  const tooMany = (req) => { const ip = ipOf(req), n = (hits.get(ip) ?? 0) + 1; hits.set(ip, n); return n > +(process.env.MAX_PER_MINUTE ?? 300); };
  const routes = {
    'GET /api/config': (_r, res) => send(res, 200, { hevy: !!(cfg.clientId && cfg.clientSecret), ...conf }),
    'POST /auth/demo': async (req, res) => {
      const ip = ipOf(req), n = (demoHits.get(ip) ?? 0) + 1; if (n > 30) throw fail(429, 'Too many sample accounts. Try again in an hour.'); demoHits.set(ip, n);
      const id = `demo-${randomUUID()}`; store.saveUser({ id, demo: true, name: 'Sample lifter', username: 'sample', ...demo() }); seed(id); await sync(id);
      send(res, 200, { ok: true }, { 'Set-Cookie': cookie(SID, store.startSession(id, 1), 86400) });
    },
    'GET /auth/login': (_r, res) => {
      if (!cfg.clientId) return go(res, '/?error=setup'); const s = randomBytes(24).toString('base64url');
      go(res, `${cfg.web}/oauth/authorize?${new URLSearchParams({ client_id: cfg.clientId, redirect_uri: `${cfg.base}/oauth/callback`, state: s })}`, cookie(STATE, s, 600, '/oauth'));
    },
    'GET /oauth/callback': async (req, res, url) => {
      const want = cookies(req)[STATE], clear = cookie(STATE, '', 0, '/oauth'), p = url.searchParams;
      if (p.get('error')) return go(res, '/?error=declined', clear); if (!want || want !== p.get('state') || !p.get('code')) return go(res, '/?error=state', clear);
      let t; try { t = await token({ grant_type: 'authorization_code', code: p.get('code'), redirect_uri: `${cfg.base}/oauth/callback` }); } catch { return go(res, '/?error=token', clear); }
      if (cloud) { if (!(await cloud.lock(t.user_id, 12000))) return go(res, '/?error=token', clear); await cloud.load(t.user_id); } const old = store.user(t.user_id); store.saveUser({ ...old, id: t.user_id, demo: false, username: t.username, name: old?.name ?? t.username, tokens: { access: t.access_token, refresh: t.refresh_token, expiresAt: t.expiresAt } });
      if (!cloud) sync(t.user_id).catch(() => {}); go(res, '/', [clear, cookie(SID, store.startSession(t.user_id, 60), 60 * 86400)]);
    },
    'POST /hevy-webhook': async (req, res) => {
      const body = await raw(req), got = Buffer.from(String(req.headers['hevy-signature'] ?? '')), want = Buffer.from('sha256=' + createHmac('sha256', cfg.clientSecret ?? randomBytes(16)).update(body).digest('hex'));
      if (got.length !== want.length || !timingSafeEqual(got, want)) return send(res, 401, { error: 'signature' });
      send(res, 200, { ok: true }); let e; try { e = JSON.parse(body); } catch { return; } if (e.type !== 'workout.created') return; const who = String(e.userId);
      if (cloud) { if (!(await cloud.lock(who, 5000))) return; await cloud.load(who); } // a missed one arrives with the next visit
      const u = store.user(who), job = u && clientFor(u).workout(e.workoutId).then(async (w) => { const seen = !!store.workout(u.id, w.id); await keep(u.id, [w]); if (store.user(u.id)) await onWorkout(u.id, w, seen); }).catch(() => {}); if (cloud) await job;
    },
  };
  const authed = {
    'GET /api/state': async (u, _q, res) => {
      if (cloud) { if (!u.demo && Date.now() - Date.parse(u.syncedAt ?? 0) > 6e4 || !u.demo && !u.syncedAt) { if (await cloud.lock(u.id)) { await cloud.load(u.id); if (store.user(u.id)) await sync(u.id, Date.now() + 6000).catch(() => {}); } } const now = store.user(u.id); if (!now) throw fail(401, 'Signed out'); return send(res, 200, state(now)); }
      if (!u.demo && !isSyncing(u.id) && Date.now() - Date.parse(u.syncedAt ?? 0) > 6e4) sync(u.id).catch(() => {}); send(res, 200, state(u)); },
    'POST /api/sync': async (u, _q, res) => { await sync(u.id, cloud ? Date.now() + 2e4 : undefined, true); ok(res, u.id, true); },
    'DELETE /api/account': (u, _q, res) => { store.deleteUser(u.id); send(res, 200, { ok: true }, { 'Set-Cookie': cookie(SID, '', 0) }); },
    'POST /auth/logout': (_u, req, res) => { store.endSession(cookies(req)[SID]); send(res, 200, { ok: true }, { 'Set-Cookie': cookie(SID, '', 0) }); },
    ...Object.fromEntries(Object.entries(mine).map(([k, f]) => [k, async (u, req, res) => { await f(u, req.method === 'GET' ? {} : await json(req)); ok(res, u.id); }])),
  };
  async function file(res, path) {
    const p = normalize(path === '/' ? '/index.html' : path === '/privacy' ? '/privacy.html' : path); if (p.includes('..')) throw fail(404, 'Not found');
    let b; try { b = await readFile(join(PUB, p)); } catch { throw fail(404, 'Not found'); }
    res.writeHead(200, { ...HEAD, 'Content-Type': MIME[extname(p)] ?? 'application/octet-stream', 'Cache-Control': p.endsWith('.woff2') ? 'public, max-age=31536000' : 'no-cache' }); res.end(b);
  }
  const handle = async (req, res) => {
    try {
      const url = new URL(req.url, 'http://x'), key = `${req.method} ${url.pathname}`;
      if (tooMany(req)) throw fail(429, 'Too many requests. Wait a minute and try again.');
      // A custom header cannot be sent cross-site without permission, which blocks forged requests.
      if (req.method !== 'GET' && key !== 'POST /hevy-webhook' && req.headers['x-app'] !== '1') throw fail(403, 'Blocked');
      if (Object.hasOwn(routes, key)) return await routes[key](req, res, url);
      if (Object.hasOwn(authed, key)) { if (cloud && !(await cloud.begin(cookies(req)[SID], key !== 'GET /api/state'))) throw fail(409, 'Still busy with your last request. Try again in a moment.'); const id = store.sessionUser(cookies(req)[SID]), u = id && store.user(id); if (!u) throw fail(401, 'Signed out'); return await authed[key](u, req, res); }
      if (req.method !== 'GET') throw fail(404, 'Not found'); await file(res, decodeURIComponent(url.pathname));
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e instanceof HevyError) return send(res, e.status === 401 ? 401 : 502, { error: e.status === 401 ? 'Hevy access has ended. Connect again.' : e.status === 429 ? 'Hevy is busy. Try again in a few minutes.' : `Hevy did not accept that: ${e.message}` });
      if (!e.expose) console.error(req.method, req.url.split('?')[0], e.message); // never log tokens or workout data
      send(res, e.expose ? e.status : 500, { error: e.expose ? e.message : 'Something went wrong. Try again.' });
    }
  };
  const server = createServer(cloud ? (q, r) => bridge(q, r) : handle);
  // Access can be ended inside Hevy at any time. Checking daily means the data goes without waiting for a visit.
  const daily = async () => { for (const id of store.liveUsers()) { const u = store.user(id); if (!u || Date.now() - Date.parse(u.syncedAt ?? 0) < 864e5) continue; await sync(id).catch(() => {}); await new Promise((r) => setTimeout(r, 2000)); } };
  if (!cloud) { store.cleanup(); setInterval(() => { store.cleanup(); if (cfg.clientId) daily().catch(() => {}); }, 36e5).unref(); }
  // Every minute here, and every few minutes on Vercel, where a scheduler calls /api/tick.
  const dueNow = async (id) => { const u = store.user(id); if (u?.nextAt && u.nextAt <= Date.now()) { await sync(id, Date.now() + 8000).catch(() => {}); if (store.user(id)) await onDue(id); return 1; } return 0; };
  async function tick() { let n = 0; if (!cloud) { for (const id of store.liveUsers()) n += await dueNow(id).catch(() => 0); return n; }
    const end = Date.now() + 4e4, ids = await cloud.run(() => cloud.due(Date.now())), work = async () => { while (ids.length && Date.now() < end) { const id = ids.shift(); await cloud.run(async () => { if (await cloud.lock(id)) { await cloud.load(id); n += await dueNow(id); } }).catch(() => {}); } }; await Promise.all([1, 2, 3, 4].map(work)); return n; }
  if (!cloud && onDue) { let busy = false; setInterval(async () => { if (busy) return; busy = true; try { await tick(); } catch {} busy = false; }, 6e4).unref(); }
  server.headersTimeout = 15000; server.requestTimeout = 30000; server.maxConnections = 500;
  // Vercel calls this with a web request. The answer is held back until the data is saved.
  async function web(request) {
    const url = new URL(request.url), path = url.searchParams.get('__path') ?? url.pathname; url.searchParams.delete('__path'); const headers = Object.fromEntries(request.headers), out = { status: 200, headers: {}, body: '' };
    if (path === '/api/cron') { if (!process.env.CRON_SECRET || !same(headers.authorization, `Bearer ${process.env.CRON_SECRET}`)) return new Response('', { status: 401 }); return Response.json({ checked: await checkAll() }); }
    if (path === '/api/tick') { if (!onDue || !process.env.CRON_SECRET || !same(headers.authorization, `Bearer ${process.env.CRON_SECRET}`)) return new Response('', { status: 401 }); return Response.json({ sent: await tick() }); }
    const body = request.method === 'GET' ? null : Buffer.from(await request.arrayBuffer()), req = { method: request.method, url: path + (url.searchParams.size ? `?${url.searchParams}` : ''), headers, socket: { remoteAddress: headers['x-real-ip'] ?? 'local' }, async *[Symbol.asyncIterator]() { if (body?.length) yield body; } };
    const res = { headersSent: false, writeHead(s, h) { this.headersSent = true; out.status = s; out.headers = h; }, end(b) { if (b) out.body = b; } };
    try { await cloud.run(() => handle(req, res)); } catch (e) { console.error(request.method, path, e.message); Object.assign(out, { status: 500, headers: { ...HEAD, 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Something went wrong. Try again.' }) }); }
    const h = new Headers(); for (const [k, v] of Object.entries(out.headers)) for (const x of [v].flat()) h.append(k, x);
    if (out.body.length > 2000 && /gzip/.test(headers['accept-encoding'] ?? '')) { out.body = gzipSync(out.body); h.set('Content-Encoding', 'gzip'); h.set('Vary', 'Accept-Encoding'); }
    return new Response(out.body || null, { status: out.status, headers: h });
  }
  // Once a day: read new workouts, and delete everyone who ended access inside Hevy.
  async function checkAll() { const end = Date.now() + 4e4; let n = 0; for (const id of (await cloud.run(() => cloud.people())).sort(() => Math.random() - 0.5)) { if (Date.now() > end) break; await cloud.run(async () => { if (await cloud.lock(id)) { await cloud.load(id); if (store.user(id)) await sync(id, Date.now() + 8000).catch(() => {}); } }).catch(() => {}); n++; } return n; }
  // The same path as on Vercel, on this computer. Used by the tests.
  async function bridge(q, r) { const c = []; for await (const b of q) c.push(b); const a = await web(new Request(`http://x${q.url}`, { method: q.method, headers: Object.entries(q.headers).filter(([k]) => !['host', 'connection', 'content-length'].includes(k)), ...(q.method !== 'GET' && { body: Buffer.concat(c) }) })); const h = Object.fromEntries(a.headers); if (a.headers.getSetCookie().length) h['set-cookie'] = a.headers.getSetCookie(); r.writeHead(a.status, h); r.end(Buffer.from(await a.arrayBuffer())); }
  return { server, web, tick, listen: () => server.listen(process.env.PORT ?? 4173, process.env.HOST ?? '127.0.0.1', () => console.log(`${name} on ${cfg.base}${cfg.clientId ? '' : ' (sample data only: no Hevy app configured)'}`)) };
}
