import { store } from './db.mjs';
import { clientFor } from './hevy.mjs';
const running = new Map();
export const isSyncing = (id) => running.has(id);
// The exercise list, custom ones included. It is read again now and then, because people add exercises and change their muscles in Hevy.
const LIST_AGE = 6 * 36e5, row = (t) => ({ t: t.title, m: t.primary_muscle_group ?? null, o: t.secondary_muscle_groups ?? [], k: t.type ?? null, c: !!t.is_custom });
export async function templates(userId, need = [], force = false) {
  const old = store.user(userId).templates ?? null;
  if (old && !force && need.every((id) => old[id])) return old;
  const known = {}, client = clientFor(store.user(userId));
  for (let p = 1, n = 1; p <= n; p++) { const r = await client.templates(p); n = r.page_count ?? 1; for (const t of r.exercise_templates) known[t.id] = row(t); }
  // An exercise that was deleted in Hevy keeps its muscles for the old workouts, but is not offered any more.
  const used = new Set([...need, ...store.workouts(userId).flatMap((w) => w.ex.map((e) => e.id))]); let asks = 10;
  for (const id of used) { if (known[id]) continue; if (old?.[id]?.t) { known[id] = { ...old[id], gone: true }; continue; }
    const one = client.template && asks-- > 0 ? await client.template(id).catch((e) => { if (e.status === 401) throw e; return null; }) : null; known[id] = one?.title ? { ...row(one), gone: true } : { t: '', m: null, o: [], k: null, c: true }; }
  if (store.user(userId)) store.patchUser(userId, { templates: known, templatesAt: Date.now() }); return known;
}
// Keeps only what the app counts: names, times and numbers. Descriptions, photos and private notes are dropped here, before anything is stored.
export const slim = (w, notes = false) => ({ id: w.id, title: w.title ?? '', start_time: w.start_time, end: w.end_time,
  ex: (w.exercises ?? []).map((e) => ({ id: e.exercise_template_id, t: e.title, ...(notes && { n: notes(e) }), s: (e.sets ?? []).map((s) => ({ t: s.type === 'warmup' ? 'w' : s.type === 'dropset' ? 'd' : s.type === 'failure' ? 'f' : 'n', kg: s.weight_kg ?? null, r: s.reps ?? null, s: s.duration_seconds ?? null, m: s.distance_meters ?? null, e: s.rpe ?? null, c: s.custom_metric ?? null })) })) });
let pickNotes = false; export const keepNotes = (f) => { pickNotes = f; };
export async function keep(userId, workouts) {
  if (!workouts.length || !store.user(userId)) return;
  await templates(userId, [...new Set(workouts.flatMap((w) => (w.exercises ?? []).map((e) => e.exercise_template_id)))]);
  if (store.user(userId)) for (const w of workouts) store.saveWorkout(userId, slim(w, pickNotes));
}
// Kilos or pounds, as chosen in Hevy. Without permission for the profile, or if it fails, we show kilos.
async function units(userId) { const r = await clientFor(store.user(userId)).me?.().catch(() => null), d = r?.data ?? r; if (d && store.user(userId)) store.patchUser(userId, { units: { lbs: d.weight_unit === 'lbs', miles: d.distance_unit === 'miles' } }); }
// The first read can be long. It remembers its page, so it can stop at `until` and go on in the next request.
export function sync(userId, until = Infinity, fresh = false) {
  if (running.has(userId)) return running.get(userId);
  const job = (async () => {
    const u = store.user(userId), client = clientFor(u), began = new Date().toISOString();
    if (!u.syncedAt) {
      const first = u.syncStart ?? began; if (!u.units) await units(userId);
      for (let p = u.syncPage ?? 1, n = p; p <= n; p++) { if (p > (u.syncPage ?? 1) && Date.now() > until) return; const r = await client.workouts(p); n = r.page_count ?? 1; await keep(userId, r.workouts ?? []); store.patchUser(userId, { syncStart: first, syncPage: p + 1, syncError: null }); }
      store.patchUser(userId, { syncedAt: first, syncPage: null, syncStart: null, syncError: null }); return;
    } else {
      const seen = new Set(), updated = [];
      for (let p = 1, n = 1; p <= n; p++) {
        const r = await client.events(u.syncedAt, p); n = r.page_count ?? 1;
        for (const e of r.events ?? []) { const id = e.workout?.id ?? e.id; if (seen.has(id)) continue; seen.add(id); if (e.type === 'deleted') store.deleteWorkout(userId, id); else updated.push(e.workout); }
      }
      await keep(userId, updated);
      const now = store.user(userId); if (now && (fresh || Date.now() - (now.templatesAt ?? 0) > LIST_AGE)) { await units(userId); await templates(userId, [], true).catch((e) => { if (e.status === 401) throw e; }); } // the old list still works
    }
    store.patchUser(userId, { syncedAt: began, syncError: null });
  })().catch((e) => { if (store.user(userId)) store.patchUser(userId, { syncError: e.status === 429 ? 'Hevy is busy. We will try again in a few minutes.' : 'We could not reach Hevy just now.' }); throw e; }).finally(() => running.delete(userId));
  running.set(userId, job); return job;
}
