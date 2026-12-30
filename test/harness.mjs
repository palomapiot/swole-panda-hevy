// Runs the real server against a fake Hevy: sign-in, one-use refresh tokens, webhooks and routines.
import { createServer } from 'node:http'; import { mkdtempSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const body = async (r) => { let s = ''; for await (const c of r) s += c; return s; };
export async function start({ workouts, templates }) {
  const H = { templates, workouts, access: 'a1', refresh: 'r1', refreshes: 0, revoked: false, routines: [], status: 200, dir: mkdtempSync(join(tmpdir(), 'hevyapp-')) };
  const hevy = createServer(async (q, r) => {
    const b = await body(q), j = (o, c = 200) => { r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); }, p = q.url.split('?')[0];
    if (p === '/api/token') { const f = new URLSearchParams(b); if (f.get('grant_type') === 'refresh_token') { H.refreshes++; if (H.revoked || f.get('refresh_token') !== H.refresh) return j({}, 400); H.refresh += 'x'; H.access += 'x'; } return j({ access_token: H.access, refresh_token: H.refresh, expires_in: 3600, user_id: 'u1', username: 'jane' }); }
    if (q.headers.authorization !== `Bearer ${H.access}` || H.revoked) return j({}, 401);
    if (p === '/v1/workouts') { const n = +new URL(q.url, h).searchParams.get('page'), k = H.pageSize ?? 1000; return j({ page: n, page_count: Math.ceil(workouts.length / k), workouts: workouts.slice((n - 1) * k, n * k) }); } if (p === '/v1/workouts/events') return j({ page: 1, page_count: 1, events: H.events ?? [] });
    if (p === '/v1/user/info') return H.profile ? j({ data: H.profile }) : j({}, 403);
    if (p === '/v1/exercise_templates') return j({ page: 1, page_count: 1, exercise_templates: templates }); if (p === '/v1/routines' && q.method === 'POST') { if (H.status !== 200) return j({ error: 'no' }, H.status); H.routines.push(JSON.parse(b).routine); return j({ ok: 1 }); }
    const w = workouts.find((x) => x.id === p.split('/').pop()); return w ? j(w) : j({}, 404);
  }); await new Promise((r) => hevy.listen(0, r)); const h = `http://localhost:${hevy.address().port}`;
  Object.assign(process.env, { DATA_DIR: H.dir, HEVY_CLIENT_ID: 'cid', HEVY_CLIENT_SECRET: 'sec', HEVY_API: h, HEVY_WEB: h, BASE_URL: 'http://localhost:1' });
  // TEST_CLOUD=1 runs the same tests on the Redis storage, with a small stand-in for Upstash.
  let kv; if (process.env.TEST_CLOUD) { const M = (H.kv = new Map()); kv = createServer(async (q, r) => { if (q.headers.authorization !== 'Bearer kt') { r.writeHead(401); return r.end(); }
    const run = ([c, k, ...a]) => { const live = () => { const e = M.get(k); if (e?.x && e.x < Date.now()) M.delete(k); return M.get(k); }; if (c === 'GET') return live()?.v ?? null; if (c === 'SET') { if (a.includes('NX') && live()) return null; const i = a.indexOf('EX'); M.set(k, { v: String(a[0]), x: i > 0 ? Date.now() + a[i + 1] * 1000 : 0 }); return 'OK'; } if (c === 'DEL') return +M.delete(k); if (c === 'SADD') { const e = M.get(k) ?? { v: new Set() }; e.v.add(a[0]); M.set(k, e); return 1; } if (c === 'SREM') return +!!M.get(k)?.v.delete(a[0]); if (c === 'SMEMBERS') return [...(M.get(k)?.v ?? [])]; if (c === 'ZADD') { const e = M.get(k) ?? { z: new Map() }; e.z.set(a[1], +a[0]); M.set(k, e); return 1; } if (c === 'ZREM') return +!!M.get(k)?.z.delete(a[0]); if (c === 'ZRANGE') return [...(M.get(k)?.z ?? [])].filter(([, v]) => v <= a[1]).map(([i]) => i); if (c === 'EVAL') { if (M.get(a[1])?.v === a[2]) M.delete(a[1]); return 1; } throw new Error(c); };
    const l = JSON.parse(await body(q)); r.end(JSON.stringify(l.map((c) => ({ result: run(c) })))); }); await new Promise((r) => kv.listen(0, r)); Object.assign(process.env, { KV_REST_API_URL: `http://localhost:${kv.address().port}`, KV_REST_API_TOKEN: 'kt', DATA_KEY: 'ab'.repeat(32), CRON_SECRET: 'cron-secret-for-tests' }); }
  const { server } = await import('../server/app.mjs'); await new Promise((r) => server.listen(0, r)); const base = `http://localhost:${server.address().port}`;
  H.api = (path, method = 'GET', b, x = {}) => fetch(base + path, { method, redirect: 'manual', headers: { cookie: H.sid ?? '', 'x-app': '1', ...x }, body: b && (typeof b === 'string' ? b : JSON.stringify(b)) }); H.base = base;
  H.login = async () => { const l = await H.api('/auth/login'), st = l.headers.get('set-cookie').split(';')[0], s = new URL(l.headers.get('location')).searchParams.get('state'), r = await fetch(`${base}/oauth/callback?code=c&state=${s}`, { redirect: 'manual', headers: { cookie: st } }); H.sid = r.headers.getSetCookie().find((c) => /-sid=./.test(c)).split(';')[0];
    for (let i = 0; i < 80; i++) { const v = await (await H.api('/api/state')).json(); if (!v.syncing && v.workouts?.length) return v; await new Promise((r) => setTimeout(r, 25)); } throw new Error('no sync'); };
  H.stop = () => { for (const s of [server, hevy, kv].filter(Boolean)) { s.close(); s.closeAllConnections(); } }; return H;
}
