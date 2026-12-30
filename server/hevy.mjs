import { store, cloud } from './db.mjs';
import { mockClient } from './mock.mjs';
export const cfg = {
  clientId: process.env.HEVY_CLIENT_ID, clientSecret: process.env.HEVY_CLIENT_SECRET,
  base: (process.env.BASE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`) || `http://localhost:${process.env.PORT ?? 4173}`).replace(/\/$/, ''),
  api: process.env.HEVY_API ?? 'https://api.hevyapp.com', web: process.env.HEVY_WEB ?? 'https://hevy.com',
};
export class HevyError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

export async function token(params) {
  const r = await fetch(`${cfg.web}/api/token`, { method: 'POST', body: new URLSearchParams({ ...params, client_id: cfg.clientId, client_secret: cfg.clientSecret }), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new HevyError(r.status, 'token');
  const t = await r.json(); return { ...t, expiresAt: Date.now() + (t.expires_in - 60) * 1000 };
}
// Refresh tokens work once, so refreshes for one person must never overlap.
const refreshing = new Map();
async function accessToken(userId, force) {
  const u = store.user(userId); if (!u?.tokens) throw new HevyError(401, 'disconnected');
  if (!force && u.tokens.expiresAt > Date.now()) return u.tokens.access;
  if (!refreshing.has(userId)) refreshing.set(userId, (async () => {
    try {
      const t = await token({ grant_type: 'refresh_token', refresh_token: u.tokens.refresh });
      store.patchUser(userId, { tokens: { access: t.access_token, refresh: t.refresh_token, expiresAt: t.expiresAt } }); await cloud?.save(); return t.access_token;
    } catch (e) {
      // Access was revoked in Hevy: the terms require deleting what we hold.
      if (e instanceof HevyError && (e.status === 400 || e.status === 401)) { store.deleteUser(userId); throw new HevyError(401, 'disconnected'); }
      throw e;
    } finally { refreshing.delete(userId); }
  })());
  return refreshing.get(userId);
}
async function call(userId, path, { method = 'GET', body } = {}, retry = true) {
  const r = await fetch(cfg.api + path, { method, headers: { Authorization: `Bearer ${await accessToken(userId)}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  if (r.status === 401 && retry) { await accessToken(userId, true); return call(userId, path, { method, body }, false); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new HevyError(r.status, typeof j.error === 'string' ? j.error : `Hevy answered ${r.status}`); }
  return r.status === 204 ? null : r.json().catch(() => null);
}
const liveClient = (id) => ({
  workouts: (page) => call(id, `/v1/workouts?page=${page}&pageSize=10`),
  events: (since, page) => call(id, `/v1/workouts/events?page=${page}&pageSize=10&since=${encodeURIComponent(since)}`),
  workout: async (w) => { const r = await call(id, `/v1/workouts/${encodeURIComponent(w)}`); return r.workout ?? r; },
  me: () => call(id, '/v1/user/info'),
  template: async (t) => { const r = await call(id, `/v1/exercise_templates/${encodeURIComponent(t)}`); return r?.exercise_template ?? r; },
  templates: (page) => call(id, `/v1/exercise_templates?page=${page}&pageSize=100`),
});
export const clientFor = (user) => (user.demo ? mockClient(user.id) : liveClient(user.id));
