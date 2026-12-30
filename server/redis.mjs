// Storage for hosts without a disk. Each request loads one person, works on that copy, and saves it before the answer goes out.
// Requests that change something hold a lock, so two of them can never overwrite each other or use the same Hevy refresh token twice.
import { AsyncLocalStorage } from 'node:async_hooks'; import { randomBytes } from 'node:crypto'; import { gzipSync, gunzipSync } from 'node:zlib';
import { sha, readKey, box } from './seal.mjs';
const env = process.env, URL_ = (env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL).replace(/\/$/, ''), TOKEN = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
if (!env.DATA_KEY) throw new Error('Set DATA_KEY: 64 hex characters, from `openssl rand -hex 32`.');
const { seal, open } = box(readKey(env.DATA_KEY)), DAY = 864e5;
async function redis(cmds, path = '/pipeline') {
  if (!cmds.length) return []; const r = await fetch(URL_ + path, { method: 'POST', headers: { Authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(cmds), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(`Database answered ${r.status}`); const l = await r.json(); for (const x of l) if (x.error) throw new Error('Database refused a command'); return l.map((x) => x.result);
}
const als = new AsyncLocalStorage(), ctx = () => als.getStore() ?? (() => { throw new Error('Storage used outside a request'); })();
let P = 'app:'; const kU = (id) => `${P}u:${id}`, kS = (h) => `${P}s:${h}`, kL = (id) => `${P}l:${id}`;
const entry = (id) => { const c = ctx(); if (!c.people.has(id)) throw new Error('Person was not loaded'); return c.people.get(id); };
export const store = {
  user(id) { const e = entry(id); return e && { ...e.u, id, demo: e.demo }; },
  saveUser({ id, demo, ...u }) { const c = ctx(), e = c.people.get(id); c.people.set(id, { created: e?.created ?? Date.now(), demo: !!demo, w: e?.w ?? {}, u }); c.dirty.add(id); },
  patchUser(id, patch) { const u = this.user(id); if (!u) return null; const n = { ...u, ...patch }; this.saveUser(n); return n; },
  deleteUser(id) { const c = ctx(); c.people.set(id, null); c.dirty.add(id); },
  startSession(userId, days) { const t = randomBytes(32).toString('base64url'); ctx().later.push(['SET', kS(sha(t)), userId, 'EX', days * 86400]); return t; },
  sessionUser() { return ctx().session; },
  endSession(t) { if (t) ctx().later.push(['DEL', kS(sha(t))]); },
  saveWorkout(id, w) { const e = entry(id); if (e) { e.w[w.id] = w; ctx().dirty.add(id); } }, deleteWorkout(id, w) { const e = entry(id); if (e) { delete e.w[w]; ctx().dirty.add(id); } },
  workouts(id) { return Object.values(entry(id)?.w ?? {}).sort((a, b) => b.start_time.localeCompare(a.start_time)); }, workout(id, w) { return entry(id)?.w[w] ?? null; },
  liveUsers: () => [], cleanup() {}, // sample accounts and sessions expire inside Redis
};
export const cloud = {
  setName(n) { P = `${n}:`; },
  run: (f) => als.run({ people: new Map(), dirty: new Set(), later: [], locks: new Map(), session: null }, async () => { try { const r = await f(); await cloud.save(); return r; } finally { await cloud.unlock().catch(() => {}); } }),
  async load(id) { const [b] = await redis([['GET', kU(id)]]); ctx().people.set(id, b ? JSON.parse(gunzipSync(open(Buffer.from(b, 'base64')))) : null); },
  // Tokens are saved at once after a refresh, because the old one no longer works.
  async save() {
    const c = ctx(), out = c.later.splice(0), ids = [...c.dirty]; c.dirty.clear();
    for (const id of ids) { const e = c.people.get(id); if (!e) { out.push(['DEL', kU(id)], ['SREM', `${P}people`, id], ['ZREM', `${P}due`, id]); continue; }
      const v = seal(gzipSync(JSON.stringify(e))).toString('base64'); if (e.demo) out.push(['SET', kU(id), v, 'EX', Math.max(60, Math.round((e.created + DAY - Date.now()) / 1000))]); else out.push(['SET', kU(id), v], ['SADD', `${P}people`, id]); }
    for (const id of ids) { const e = c.people.get(id); if (e) out.push(e.u.nextAt ? ['ZADD', `${P}due`, e.u.nextAt, id] : ['ZREM', `${P}due`, id]); }
    await redis(out, '/multi-exec');
  },
  async lock(id, wait = 0) { const c = ctx(), mine = randomBytes(9).toString('hex'), until = Date.now() + wait; if (c.locks.has(id)) return true;
    for (;;) { const [r] = await redis([['SET', kL(id), mine, 'NX', 'EX', 90]]); if (r) { c.locks.set(id, mine); return true; } if (Date.now() >= until) return false; await new Promise((f) => setTimeout(f, 200)); } },
  async unlock() { const c = ctx(), l = [...c.locks]; c.locks.clear(); await redis(l.map(([id, m]) => ['EVAL', "if redis.call('get',KEYS[1])==ARGV[1] then return redis.call('del',KEYS[1]) else return 0 end", 1, kL(id), m])); },
  async begin(token, change) { const c = ctx(); if (!token) return true; const [id] = await redis([['GET', kS(sha(token))]]); c.session = id; if (!id) return true; if (change && !(await cloud.lock(id, 12000))) return false; await cloud.load(id); return true; },
  due: async (now) => (await redis([['ZRANGE', `${P}due`, 0, now, 'BYSCORE', 'LIMIT', 0, 200]]))[0] ?? [],
  people: async () => (await redis([['SMEMBERS', `${P}people`]]))[0] ?? [],
};
