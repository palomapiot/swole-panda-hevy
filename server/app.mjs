import './port.mjs'; // default-port
import { fileURLToPath } from 'node:url';
import { createApp, fail, text } from './core.mjs'; import { store } from './db.mjs'; import { seed } from './mock.mjs'; import { publicKey, cleanSub, notify } from './push.mjs';
import { SICK, nextEvent, holds, note, prs, zone, dayStart } from '../public/buddy.js';
import { bamboo, left, item, START, HEADSTART } from '../public/room.js';
const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/, ALL = { time: true, bed: true, done: true, hi: true };
// Sends a random message and remembers the last few, so they do not repeat.
const say = async (id, kind) => { const u = store.user(id), m = note(kind, u.buddy.name, u.said); const sent = await notify(id, m); store.patchUser(id, { said: [...(u.said ?? []), m.body].slice(-20) }); return sent; };
// Works out the next notification and keeps only its moment and kind.
const plan = (id, from = Date.now()) => { const u = store.user(id), e = u?.buddy && u.push?.length && !u.demo ? nextEvent(store.workouts(id), { ...u.buddy, notify: { ...ALL, ...u.notify } }, from) : null; if (u) store.patchUser(id, { next: e, nextAt: e?.at ?? null }); };
export const app = createApp({ name: 'Swole Panda', seed, conf: { push: publicKey }, extra: (u) => ({ buddy: u.buddy ?? null, notify: { ...ALL, ...u.notify }, units: u.units ?? {}, room: { owned: u.room?.owned ?? [], on: u.room?.on ?? {}, since: u.since ?? START } }),
  onDue: async (id) => { const u = store.user(id), e = u.next, now = Date.now(); if (e && now - e.at < 45 * 6e4 && holds(e, store.workouts(id))) await say(id, e.kind); plan(id, Math.max(now, e?.at ?? 0)); },
  // Only for a workout that has just ended, not for old ones added or read later.
  onWorkout: async (id, w, seen) => { const u = store.user(id); if (!seen && u.buddy && u.push?.length && { ...ALL, ...u.notify }.done && Date.now() - new Date(w.end_time) < 6 * 36e5) await say(id, prs(store.workouts(id), u.templates ?? {}).some((p) => p.w === w.id) ? 'pr' : 'done'); plan(id); },
  routes: {
    // What we keep from the person: the panda's name, when they usually train, and which notifications they want.
    'POST /api/buddy': (u, b) => {
      const days = [...new Set(Array.isArray(b.days) ? b.days : [])].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6).sort(), name = text(b.name, 16);
      if (!name) throw fail(400, 'Give your panda a name.'); if (!days.length) throw fail(400, 'Choose at least one day.');
      const own = b.times && typeof b.times === 'object' ? Object.fromEntries(days.filter((d) => Object.hasOwn(b.times, d)).map((d) => [d, b.times[d]])) : {}; if (![b.time, ...Object.values(own)].every((t) => typeof t === 'string' && CLOCK.test(t))) throw fail(400, 'Choose a time.');
      const tz = zone(b.tz) ?? u.buddy?.tz ?? 'UTC', since = u.since ?? (u.buddy ? START : dayStart(Date.now() - HEADSTART, tz));
      store.patchUser(u.id, { since, buddy: { name, days, time: b.time, ...(Object.keys(own).length && { times: own }), sick: SICK.includes(b.sick) ? b.sick : 10, tz } }); plan(u.id); },
    // Buys something for the room, or puts it up or away if it is already ours. The price is checked here, against the log.
    'POST /api/room': (u, b) => { const x = item(b.item); if (!x || !u.buddy) throw fail(400, 'That is not in the shop.'); const owned = u.room?.owned ?? [], on = { ...u.room?.on }, mine = owned.includes(x.id);
      if (!mine && left(bamboo(store.workouts(u.id), u.templates ?? {}, u.since ?? START, u.buddy.tz).earned, owned) < x.price) throw fail(400, 'Not enough bamboo yet.');
      if (mine && on[x.slot] === x.id) delete on[x.slot]; else on[x.slot] = x.id; store.patchUser(u.id, { room: { owned: mine ? owned : [...owned, x.id], on } }); },
    'POST /api/notify': (u, b) => { store.patchUser(u.id, { notify: Object.fromEntries(Object.keys(ALL).map((k) => [k, b[k] !== false])) }); plan(u.id); },
    'POST /api/push': (u, b) => { const s = cleanSub(b); if (!s) throw fail(400, 'This browser’s notifications are not supported.'); const l = (u.push ?? []).filter((x) => x.endpoint !== s.endpoint); if (l.length >= 5) throw fail(400, 'Too many devices. Turn notifications off on one of them first.'); store.patchUser(u.id, { push: [...l, s], ...(u.buddy && zone(b.tz) && { buddy: { ...u.buddy, tz: zone(b.tz) } }) }); plan(u.id); },
    'DELETE /api/push': (u, b) => { store.patchUser(u.id, { push: (u.push ?? []).filter((x) => x.endpoint !== String(b.endpoint)) }); plan(u.id); },
    'POST /api/push/test': async (u) => { if (!u.buddy) throw fail(400, 'Name your panda first.'); if (!(await say(u.id, 'hi'))) throw fail(502, 'The test did not go through. Turn notifications off and on again.'); },
  } });
export const server = app.server;
if (process.argv[1] === fileURLToPath(import.meta.url)) app.listen();
