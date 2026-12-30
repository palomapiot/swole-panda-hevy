// Bamboo: earned with training, spent on the panda's room. Fixed rules, worked out from the log, so nothing can be earned by pressing buttons.
import { DAY, marks, PR, wall } from './buddy.js';
import { lifted } from './muscles.js';
export const EARN = { day: 10, pr: 15, week: 20, perDay: 3, perWeek: 5, steady: 3 };
// People who were here before the room existed count from this day. Everybody else, from four weeks before they met their panda.
export const START = Date.UTC(2026, 11, 3), HEADSTART = 28 * DAY;
export const SLOTS = { wall: 'Wall', floor: 'Floor', view: 'Window view', top: 'Ceiling', rug: 'Rug', left: 'Left corner', right: 'Right corner', friend: 'Friends', band: 'Headband' };
export const ITEMS = [
  ['mint', 'wall', 'Mint wall', 40], ['sky', 'wall', 'Sky wall', 40], ['lilac', 'wall', 'Lilac wall', 40],
  ['rubber', 'floor', 'Gym floor', 60], ['checks', 'floor', 'Checked floor', 80],
  ['peaks', 'view', 'Mountains', 90], ['sea', 'view', 'The sea', 90],
  ['flags', 'top', 'Paper flags', 50], ['lights', 'top', 'Fairy lights', 80], ['disco', 'top', 'Disco ball', 200],
  ['round', 'rug', 'Round rug', 50], ['leaf', 'rug', 'Leaf rug', 70],
  ['plant', 'left', 'Bamboo plant', 40], ['bells', 'left', 'Kettlebells', 90],
  ['speaker', 'right', 'Loud speaker', 90], ['fridge', 'right', 'Snack fridge', 130], ['trophy', 'right', 'Golden panda', 400],
  ['pigeon', 'friend', 'The pigeon', 120], ['duck', 'friend', 'Gym duck', 150],
  ['red', 'band', 'Red headband', 30], ['green', 'band', 'Green headband', 30], ['gold', 'band', 'Gold headband', 150],
].map(([id, slot, name, price]) => ({ id, slot, name, price }));
export const item = (id) => ITEMS.find((x) => x.id === id);
export function bamboo(list, T, since = START, tz = 'UTC', now = Date.now()) {
  const best = {}, days = new Map(), weeks = new Map();
  for (const w of [...list].sort((a, b) => a.start_time.localeCompare(b.start_time))) {
    const at = +new Date(w.start_time); if (at > now) continue; let prs = 0, real = false;
    for (const e of w.ex) { const got = {}; for (const s of lifted(e)) { real = true; for (const [k, [v]] of Object.entries(marks(T[e.id]?.k, s, {}))) got[k] = Math.max(got[k] ?? -Infinity, v); }
      const old = (best[e.id] ??= {}); if (Object.keys(PR).some((k) => k in got && k in old && got[k] > old[k] + 1e-6)) prs++; for (const k in got) old[k] = Math.max(old[k] ?? -Infinity, got[k]); }
    if (!real || at < since) continue; const d = Math.floor(wall(at, tz) / DAY), x = days.get(d) ?? { day: d * DAY, at, prs: 0 }; x.prs += prs; days.set(d, x);
  }
  // Five days a week count, so rest days cost nothing. The third day of a week brings a bonus.
  const log = [...days.entries()].sort((a, b) => a[0] - b[0]).map(([d, x]) => { const k = Math.floor((d + 3) / 7), n = (weeks.get(k) ?? 0) + 1; weeks.set(k, n); const pr = Math.min(EARN.perDay, x.prs); return { ...x, train: n <= EARN.perWeek ? EARN.day : 0, prs: pr, bonus: pr * EARN.pr, week: n === EARN.steady ? EARN.week : 0 }; });
  return { earned: log.reduce((a, x) => a + x.train + x.bonus + x.week, 0), log: log.reverse() };
}
export const spent = (owned = []) => owned.reduce((a, id) => a + (item(id)?.price ?? 0), 0);
// Never below zero, for example after deleting a workout in Hevy. What was bought stays.
export const left = (earned, owned) => Math.max(0, earned - spent(owned));
