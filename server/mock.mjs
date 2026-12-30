// A small stand-in for Hevy, used by sample accounts. Same shapes as the real API, with an invented lifter who has some bad habits.
import { randomUUID } from 'node:crypto';
import { store } from './db.mjs';
const T = (id, title, m, o = [], type = 'weight_reps') => ({ id, title, primary_muscle_group: m, secondary_muscle_groups: o, type, is_custom: false });
export const TEMPLATES = [
  T('BENCH', 'Bench Press (Barbell)', 'chest', ['triceps', 'shoulders']), T('INCL', 'Incline Bench Press (Dumbbell)', 'chest', ['shoulders', 'triceps']), T('FLY', 'Chest Fly (Machine)', 'chest'), T('PUSHUP', 'Push Up', 'chest', ['triceps'], 'reps_only'),
  T('OHP', 'Overhead Press (Barbell)', 'shoulders', ['triceps']), T('LATR', 'Lateral Raise (Dumbbell)', 'shoulders'), T('REAR', 'Rear Delt Reverse Fly (Machine)', 'shoulders', ['upper_back']), T('PDOWN', 'Triceps Pushdown', 'triceps'), T('CURL', 'Bicep Curl (Dumbbell)', 'biceps', ['forearms']), T('HAMC', 'Hammer Curl (Dumbbell)', 'biceps', ['forearms']), T('WRIST', 'Seated Palms Up Wrist Curl', 'forearms'),
  T('LATP', 'Lat Pulldown (Cable)', 'lats', ['biceps', 'upper_back']), T('PULLUP', 'Pull Up', 'lats', ['biceps', 'upper_back'], 'reps_only'), T('ROWC', 'Seated Cable Row', 'upper_back', ['lats', 'biceps']), T('BROW', 'Bent Over Row (Barbell)', 'upper_back', ['lats', 'biceps']), T('SHRUG', 'Shrug (Dumbbell)', 'traps'), T('BEXT', 'Back Extension (Machine)', 'lower_back', ['glutes', 'hamstrings']), T('DEAD', 'Deadlift (Barbell)', 'glutes', ['hamstrings', 'lower_back', 'traps']),
  T('SQUAT', 'Squat (Barbell)', 'quadriceps', ['glutes', 'hamstrings']), T('LEGP', 'Leg Press (Machine)', 'quadriceps', ['glutes', 'hamstrings']), T('LEXT', 'Leg Extension (Machine)', 'quadriceps'), T('BULG', 'Bulgarian Split Squat', 'quadriceps', ['glutes']), T('STEP', 'Dumbbell Step Up', 'quadriceps', ['glutes', 'hamstrings']), T('LUNGE', 'Lunge (Dumbbell)', 'quadriceps', ['glutes', 'hamstrings']),
  T('RDL', 'Romanian Deadlift (Barbell)', 'hamstrings', ['glutes', 'lower_back']), T('LCURL', 'Lying Leg Curl (Machine)', 'hamstrings'), T('HIPT', 'Hip Thrust (Barbell)', 'glutes', ['hamstrings']), T('CALF', 'Standing Calf Raise (Machine)', 'calves'), T('SCALF', 'Seated Calf Raise', 'calves'), T('ABD', 'Hip Abduction (Machine)', 'abductors'), T('ADD', 'Hip Adduction (Machine)', 'adductors'),
  T('PLANK', 'Plank', 'abdominals', [], 'duration'), T('CRUNCH', 'Cable Crunch', 'abdominals'), T('TREAD', 'Treadmill', 'cardio', [], 'distance_duration'), T('STAIR', 'Stair Machine (Floors)', 'cardio', [], 'floors_duration'), T('HIKE', 'Hiking', 'cardio', [], 'distance_duration'), T('WALK', 'Walking', 'cardio', [], 'distance_duration')];
const title = (id) => TEMPLATES.find((t) => t.id === id).title;
const set = (o) => ({ index: 0, type: 'normal', weight_kg: null, reps: null, distance_meters: null, duration_seconds: null, rpe: null, custom_metric: null, ...o });
const ex = (id, sets, note) => ({ title: title(id), exercise_template_id: id, superset_id: null, notes: note ?? null, pinned_notes: note ? [{ id: randomUUID(), content: note }] : [], sets: sets.map((s, index) => ({ ...s, index })) });
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function sampleWorkouts(now = Date.now()) {
  const R = rng(11), out = [], n = (m, s = 1) => m + (R() + R() + R() - 1.5) * 1.6 * s, half = (v, u = 2.5) => Math.round(v / u) * u;
  const add = (d, hour, name, exercises, min) => { const s = new Date(now); s.setDate(s.getDate() - d); s.setHours(hour, 10, 0, 0); let t = +s; if (t + min * 6e4 > now) t = now - min * 6e4 - 6e5; out.push({ id: `s${out.length}-${d}`, title: name, description: '', start_time: new Date(t).toISOString(), end_time: new Date(t + min * 6e4).toISOString(), updated_at: new Date(t).toISOString(), media: [], exercises: exercises.map((e, index) => ({ ...e, index })) }); };
  // Reps drop from set to set, and by `cost` on a day with something in the way.
  const work = (id, kg, reps, sets, cost = 0, rpe = 8) => ex(id, Array.from({ length: sets }, (_, i) => set({ weight_kg: kg, reps: Math.max(1, Math.round(n(reps, 0.7) - cost - i * 0.7)), rpe: rpe && Math.min(10, rpe + i * 0.5) })));
  for (let w = 39; w >= 0; w--) {
    const up = 39 - w, late = R() < 0.55, pb = w === 0 ? 1 : 0, /* a good last week, so there are medals to see */ h = () => (late ? 18 : 7), base = w * 7;
    if (w === 17 || w === 18) continue; // two weeks away
    const pressFirst = R() < 0.45, bench = work('BENCH', half(50 + up * 0.35) + pb * 2.5, 8.6, 3, pressFirst ? 2.1 : 0), press = work('OHP', half(30 + up * 0.18), 8.2, 3, pressFirst ? 0 : 0.7);
    add(base + 5, h(), 'Push', [...(pressFirst ? [press, bench] : [bench, press]), work('FLY', 40, 12, 3), work('LATR', 8, 12, 3), work('PDOWN', half(22 + up * 0.1), 11, 3)], 62);
    const curlFirst = R() < 0.4, pull = work('LATP', half(47.5 + up * 0.25) + pb * 2.5, 9.5, 3, curlFirst ? 1.3 : 0), curl = work('CURL', 12 + pb * 2, 10.5, 4);
    add(base + 3, R() < 0.5 ? 7 : 19, 'Pull', [...(curlFirst ? [curl, pull] : [pull, curl]), work('ROWC', half(42 + up * 0.2), 10, 3), work('HAMC', 12, 10, 3)], 58);
    const tired = R() < 0.5; add(base + (tired ? 4 : 1), 18, 'Chest and arms', [work('INCL', half(18 + up * 0.08, 2), 9.4, 3, tired ? 1.4 : 0), work('FLY', 40, 12, 3), work('CURL', 12, 10, 3), work('PDOWN', half(22 + up * 0.1), 11, 3)], 50);
    if (w % 3 === 1) { const q = half(60 + up * 0.4); add(base + 2, 10, 'Legs', [ex('SQUAT', [set({ weight_kg: q, reps: 6, rpe: 8 }), set({ weight_kg: q, reps: 6, rpe: 10 }), set({ weight_kg: q, reps: 7, rpe: 9 })]), work('LEGP', 110, 10, 3), work('LCURL', 32.5, 11, 2), ...(w > 13 ? [work('CALF', 40, 12, 3)] : []), ...(w > 22 ? [work('BULG', 10, 9, 3)] : [])], 66); }
    if (w % 2 === 0) add(base + 6, 9, 'Incline walk', [ex('TREAD', [set({ duration_seconds: 2100, distance_meters: Math.round(n(2800, 60)) })], `incline ${w > 20 ? 5 : 8}%`)], 36);
    if (w % 4 === 0) add(base + 1, 8, 'Stairs', [ex('STAIR', [set({ duration_seconds: 1080, custom_metric: Math.round(n(48 + up * 0.4, 3)) })])], 19);
  }
  return out.sort((a, b) => b.start_time.localeCompare(a.start_time));
}
export const seed = (id) => store.patchUser(id, { mock: sampleWorkouts() });
export const mockClient = (id) => ({
  workouts: async (page) => ({ page, page_count: 1, workouts: store.user(id).mock }), events: async (_s, page) => ({ page, page_count: 1, events: [] }), workout: async (w) => store.user(id).mock.find((x) => x.id === w),
  templates: async (page) => ({ page, page_count: 1, exercise_templates: TEMPLATES })  });
