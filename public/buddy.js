// How the panda grows and when it sleeps. Plain rules, no AI. Muscles come from the past 7 days, moods from the usual training time.
import { MUSCLES, lifted, mains, helpers, about } from './muscles.js';
export const DAY = 864e5, FULL = 12, WAIT = 120;
// Days without a workout before the panda gets sick. 0 means never.
export const SICK = [7, 10, 14, 21, 0], sickAfter = (b) => (SICK.includes(b?.sick) ? b.sick : 10);
// Body parts as shown to the person.
export const PARTS = { arms: ['Arms', ['biceps', 'triceps', 'forearms']], shoulders: ['Shoulders', ['shoulders', 'traps', 'neck']], chest: ['Chest', ['chest']], back: ['Back', ['lats', 'upper_back', 'lower_back']], core: ['Abs', ['abdominals']], glutes: ['Glutes', ['glutes', 'abductors']], thighs: ['Thighs', ['quadriceps', 'hamstrings', 'adductors']], calves: ['Calves', ['calves']] };
export function week(list, T, now = Date.now()) {
  const c = Object.fromEntries(MUSCLES.map((m) => [m, { sets: 0, help: 0, first: null }])); let minutes = 0, workouts = 0;
  for (const w of list) { const at = +new Date(w.start_time); if (at > now || now - at >= 7 * DAY) continue; workouts++;
    for (const e of w.ex) { const t = about(T, e), s = lifted(e); if (!s.length) continue; if (t.m === 'cardio') { minutes += s.reduce((a, x) => a + (x.s ?? 0), 0) / 60; c.cardio.sets++; continue; }
      for (const m of mains(t)) { c[m].sets += s.length; c[m].first = Math.min(c[m].first ?? at, at); } for (const m of helpers(t)) if (c[m]) c[m].help += s.length; } }
  return { c, minutes: Math.round(minutes), workouts };
}
// From 0 (all fluff) to 1 (as big as it gets). Helper sets count half. The first sets show the most.
export const size = (x) => Math.min(1, (x.sets + x.help / 2) / FULL) ** 0.75;
export const body = (w) => Object.fromEntries(MUSCLES.map((m) => [m, m === 'cardio' ? Math.min(1, w.minutes / 90) : size(w.c[m])]));
export const parts = (w) => Object.entries(PARTS).map(([id, [name, ms]]) => { const firsts = ms.map((m) => w.c[m].first).filter(Boolean), sets = ms.reduce((a, m) => a + w.c[m].sets, 0), help = Math.max(...ms.map((m) => w.c[m].help)); return { id, name, sets, help, g: Math.max(...ms.map((m) => size(w.c[m]))), fades: firsts.length ? Math.min(...firsts) + 7 * DAY : null }; });
export const level = (g) => (g === 0 ? 'Pure fluff' : g < 0.35 ? 'Waking up' : g < 0.65 ? 'Firm' : g < 1 ? 'Strong' : 'Swole');

// PRs from the past 7 days: a set that beats everything logged before them. A new exercise has nothing to beat, so it gets no medal. One medal per exercise.
const num = (v) => String(Math.round(v * 100) / 100), clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export const PR = { heavy: 'Heaviest weight', low: 'Least assistance', reps: 'Most reps', far: 'Longest distance', count: 'Highest count', long: 'Longest time', orm: 'Best estimated 1RM' };
export function marks(k, s, u) { const kg = (v) => (u.lbs ? `${Math.round(v * 22.04623) / 10} lbs` : `${num(v)} kg`), far = (m) => (u.miles ? `${num(m / 1609.344)} mi` : m < 1000 ? `${num(m)} m` : `${num(m / 1000)} km`);
  if (/assist/.test(k ?? '')) return s.r > 0 && s.kg > 0 ? { low: [-s.kg, `${kg(s.kg)} of help x ${s.r}`] } : {};
  if (s.kg > 0) { const t = `${kg(s.kg)}${s.r > 0 ? ` x ${s.r}` : ''}`; return { heavy: [s.kg, t], ...(s.r > 0 && s.r <= 12 && { orm: [s.r === 1 ? s.kg : s.kg * (1 + s.r / 30), t] }) }; }
  if (s.r > 0) return { reps: [s.r, `${s.r} reps`] }; if (s.m > 0) return { far: [s.m, far(s.m)] }; if (s.c > 0) return { count: [s.c, num(s.c)] }; return s.s > 0 ? { long: [s.s, clock(s.s)] } : {};
}
export function prs(list, T, now = Date.now(), units = {}) {
  const old = {}, cur = {};
  for (const w of list) { const at = +new Date(w.start_time); if (at > now) continue; const to = now - at < 7 * DAY ? cur : old;
    for (const e of w.ex) for (const s of lifted(e)) for (const [m, [v, text]] of Object.entries(marks(T[e.id]?.k, s, units))) { const x = ((to[e.id] ??= {})[m]); if (!x || v > x.v) to[e.id][m] = { v, text, at, w: w.id, name: about(T, e).t || e.t }; } }
  return Object.entries(cur).flatMap(([id, c]) => { const m = Object.keys(PR).find((k) => c[k] && old[id]?.[k] && c[k].v > old[id][k].v + 1e-6); return m ? [{ id, kind: m, metal: m === 'orm' ? 'silver' : 'gold', ...c[m], before: old[id][m].text }] : []; }).sort((a, b) => (a.metal === b.metal ? b.at - a.at : a.metal === 'gold' ? -1 : 1));
}

export const same = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
export const timeOn = (b, d) => b.times?.[d] ?? b.time;
export const mins = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export function mood(list, b, now = Date.now()) {
  const d = new Date(now), t = d.getHours() * 60 + d.getMinutes(), at = mins(timeOn(b, d.getDay())), today = list.filter((w) => +new Date(w.start_time) <= now && (same(w.start_time, now) || same(w.end, now))), last = list.reduce((a, w) => Math.max(a, +new Date(w.start_time)), 0), away = last ? Math.floor((now - last) / DAY) : null, night = t >= 23 * 60 || t < Math.min(7 * 60, b.days.includes(d.getDay()) ? Math.max(0, at - 60) : 1440);
  const say = (kind, asleep = false) => ({ kind, asleep, away });
  if (today.length) return now - Math.max(...today.map((w) => +new Date(w.end))) < 3 * 36e5 ? say('pumped') : night ? say('night', true) : say('proud');
  if (sickAfter(b) && away !== null && away >= sickAfter(b)) return say('sick');
  if (b.days.includes(d.getDay())) { if (t >= at + WAIT) return say('missed', true); if (t >= at) return say('waiting'); if (night) return say('night', true); return say(t >= at - 60 ? 'warmup' : 'ready'); }
  if (night) return say('night', true); return away === null || away >= 7 ? say('long', true) : say('rest');
}
// Days and time taken from the log of the past eight weeks, as a first suggestion.
export function habits(list, now = Date.now()) {
  const l = list.filter((w) => now - new Date(w.start_time) < 56 * DAY); if (l.length < 4) return { days: [1, 3, 5], time: '18:00', known: false };
  const n = Array(7).fill(0), seen = new Set(); for (const w of l) { const d = new Date(w.start_time), k = d.toDateString(); if (!seen.has(k)) { seen.add(k); n[d.getDay()]++; } }
  let days = n.map((x, i) => (x >= 4 ? i : -1)).filter((i) => i >= 0); if (!days.length) days = [n.indexOf(Math.max(...n))];
  const t = l.map((w) => { const d = new Date(w.start_time); return d.getHours() * 60 + d.getMinutes(); }).sort((a, b) => a - b), m = Math.round(t[t.length >> 1] / 30) * 30 % 1440; return { days, time: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, known: true };
}
// The panda as it was at the end of each of the past weeks.
export const album = (list, T, now = Date.now(), n = 12) => Array.from({ length: n }, (_, i) => { const end = now - i * 7 * DAY, w = week(list, T, end); return { end, ...w, prs: prs(list, T, end), g: body(w), parts: parts(w) }; });

const LINES = {
  pumped: ['Did you see that? I felt that in my whiskers.', 'My arms no longer fit in my arms.', 'I need a snack and a bigger mirror.'],
  proud: ['We trained today. I have told everybody.', 'I am still flexing. I cannot find the off button.', 'Do I look taller? I feel taller.'],
  ready: ['Training day! I have already stretched one ear.', 'I packed the bag. It is only bamboo, but it is packed.', 'Later we lift. For now, I supervise.'],
  warmup: ['Less than an hour. I am warming up my tail.', 'Shoes? Water? Panda? Good, we have a panda.'],
  waiting: ['It is time. I am at the door. This is my door face.', 'I will wait a bit longer. Pandas are patient. Mostly.', 'If you are already training, I will see it when you save it in Hevy.'],
  rest: ['Rest day. I take this part very seriously.', 'Muscles grow while we do nothing. I am excellent at nothing.', 'I stood on the scale. It says panda.', 'I tried yoga. I am stuck. No rush.'],
  missed: ['Zzz. It got late, so I went to bed. No hard feelings.', 'Zzz. Five more reps. Zzz.'],
  night: ['Zzz. Zzz. Leg day. Zzz.', 'Zzz. Growing. Do not disturb.'],
  sick: ['Achoo. The doctor says I need one workout. Any workout.', 'I have a fever and no biceps. One session and I will be fine.', 'My temperature is high. My step count is not.', 'Soup helps. Squats would help more.'],
  long: ['Zzz. Wake me up when we lift something.', 'Zzz. I went a bit fluffy. It is very comfortable.'] };
const MEDAL = ['Have you seen the medal? I can bring it closer.', 'We got a medal. Yes, I am saying we.'];
export const lines = (kind, medals = 0) => (medals && ['pumped', 'proud', 'rest', 'ready'].includes(kind) ? [MEDAL[0], LINES[kind][0], MEDAL[1], ...LINES[kind].slice(1)] : LINES[kind]);
export const STATUS = { pumped: 'Freshly pumped', proud: 'Proud of you', ready: 'Ready for later', warmup: 'Warming up', waiting: 'Waiting at the door', rest: 'Rest day', missed: 'Fell asleep waiting', night: 'Asleep', long: 'Taking a long nap', sick: 'Home sick' };

/* ---------- notifications: the server works these out, so times are read in the person's own time zone ---------- */
const FMT = {}; export const zone = (z) => { if (typeof z !== 'string' || !z) return null; try { new Intl.DateTimeFormat('en-GB', { timeZone: z }); return z; } catch { return null; } };
export function wall(ts, tz) { FMT[tz] ??= new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }); const p = Object.fromEntries(FMT[tz].formatToParts(ts).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
// The moment when the clock in this time zone shows this date and time. Asked twice, because of summer time.
const moment = (w, tz) => { let t = w - (wall(w, tz) - w); t = w - (wall(t, tz) - t); return t; };
export const dayStart = (ts, tz) => moment(Math.floor(wall(ts, tz) / DAY) * DAY, tz);
const lastOf = (list) => list.reduce((a, w) => Math.max(a, +new Date(w.start_time)), 0);
const scramble = (day, name) => { let h = 2166136261; for (const c of `${name} ${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
// The next notification after a moment. Once the panda is sick it sends no more, until the next workout.
export function nextEvent(list, b, from) {
  const tz = b.tz ?? 'UTC', on = b.notify ?? {}, n = sickAfter(b), last = lastOf(list), ill = n && last ? last + n * DAY : Infinity, out = [], base = Math.floor(wall(from, tz) / DAY) * DAY;
  if (on.bed && ill !== Infinity && ill > from) out.push({ at: ill, kind: 'sick', last });
  for (let i = -1; i < 8; i++) { const d = base + i * DAY, dow = new Date(d).getUTCDay(); if (!b.days.includes(dow)) continue; const at = moment(d + mins(timeOn(b, dow)) * 6e4, tz), day = moment(d, tz); if (on.time) out.push({ at, kind: 'time', day }); if (on.bed) out.push({ at: at + WAIT * 6e4, kind: 'bed', day }); }
  // A random thought: about one day in four, at a different time each day, and never close to training. The day decides, so asking again gives the same answer.
  if (on.hi) for (let i = 0; i < 60; i++) { const d = base + i * DAY, dow = new Date(d).getUTCDay(), r = scramble(d / DAY, b.name); if (r % 4) continue; const m = 10 * 60 + ((r >>> 3) % (10 * 60)); if (b.days.includes(dow) && Math.abs(m - mins(timeOn(b, dow)) - 60) < 180) continue; out.push({ at: moment(d + m * 6e4, tz), kind: 'hi' }); }
  return out.filter((e) => e.at > from && (e.kind === 'sick' || e.at < ill)).sort((x, y) => x.at - y.at)[0] ?? null;
}
// Is it still true when the moment comes? A workout that day cancels it.
export const holds = (e, list) => (e.kind === 'hi' ? true : e.kind === 'sick' ? lastOf(list) <= e.last : !list.some((w) => +new Date(w.end ?? w.start_time) >= e.day));
// Written as messages from the panda. They never name an exercise or a number, because they show on a locked screen.
const NOTE = {
  time: ['It is time. I am at the door. This is my door face.', 'I packed the bag. It is only bamboo, but it is packed.', 'Gym? Gym. Gym! Sorry. Gym?', 'My left bicep asked about you. The right one is too proud.', 'I did one squat without you. It was awful.', 'The barbell will not pick itself up. I have been watching it.', 'You told me this time. I wrote it on the wall. Sorry about the wall.', 'I cannot read clocks, but it feels like now.', 'I am wearing the headband. We cannot waste the headband.', 'Shoes on. I will carry the water. Some of it.'],
  bed: ['I waited two hours. I ate the before-gym bamboo and the after-gym bamboo.', 'I am in bed. The dumbbell is here too. It is cold.', 'Good night. I told the squat rack you had a meeting.', 'Zzz. This message was sent by a sleeping panda.', 'I went to bed. No hard feelings. Two soft ones.', 'I am sleeping with my shoes on, in case you change your mind.'],
  sick: ['I have a fever and no biceps. One workout cures me.', 'Achoo. That was my ab training this week.', 'The doctor prescribed three sets of anything.', 'I am sick in bed. Please tell the dumbbells I love them.'],
  done: ['I felt that. Come and see what grew.', 'Something grew. Come and look before I put a shirt on.', 'Good session. I did the breathing.', 'I am at the mirror and I cannot stop flexing. Send help.', 'You lift, I grow. I like this deal.', 'We earned bamboo. I am looking at curtains.', 'My shirt is gone. I never had a shirt. Come and look.'],
  pr: ['There is a new medal on the wall. I have polished it twice.', 'A PR! I told the neighbours. They asked me to stop shouting.', 'We got a medal. Yes, I am saying we.', 'You broke a record. I broke a lamp, celebrating.'],
  hi: ['Remember, I do exist.', 'Just checking that you still have arms.', 'I did nothing today, and I did it with good form.', 'Somebody left a protein bar here. There is no protein bar here now.', 'Do you think the dumbbells talk when we are out?', 'I stood on the scale. It says panda.', 'I have named your calves. I will tell you when you are ready.', 'Is bamboo a protein? My biceps want to know.', 'I tried yoga. I am stuck. No rush.', 'I flexed at a pigeon. The pigeon left. I count that as a win.', 'This is not about training. I just found the send button.', 'The fridge light does go off. I am in the fridge.'] };
// A random message that was not among the last ones sent.
export function note(kind, name, said = [], rnd = Math.random) { const all = NOTE[kind], l = all.filter((x) => !said.slice(-Math.min(8, all.length - 1)).includes(x)), body = l[Math.floor(rnd() * l.length)]; return { title: name, body, tag: { done: 'done', pr: 'done', hi: 'hi' }[kind] ?? 'panda', url: '/' }; }
