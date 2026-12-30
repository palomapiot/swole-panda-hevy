import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { sha, readKey, box } from './seal.mjs';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.env.DATA_DIR ?? './data';
mkdirSync(DIR, { recursive: true });
function loadKey() {
  if (process.env.DATA_KEY) return readKey(process.env.DATA_KEY);
  const f = join(DIR, 'key'); if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 });
  return Buffer.from(readFileSync(f, 'utf8').trim(), 'hex');
}
const lock = box(loadKey());
// Everything about a person is encrypted at rest: tokens, workouts, settings.
const seal = (o) => lock.seal(JSON.stringify(o));
const open = (b) => JSON.parse(lock.open(b).toString('utf8'));

const db = new DatabaseSync(join(DIR, 'app.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, demo INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, data BLOB NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS workouts(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, start TEXT NOT NULL, data BLOB NOT NULL, PRIMARY KEY(user_id,id));`);
const q = (s) => db.prepare(s);
const S = {
  getU: q('SELECT * FROM users WHERE id=?'), putU: q('INSERT INTO users(id,demo,created,data) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data'), delU: q('DELETE FROM users WHERE id=?'),
  putS: q('INSERT INTO sessions VALUES(?,?,?)'), getS: q('SELECT user_id FROM sessions WHERE token=? AND expires>?'), delS: q('DELETE FROM sessions WHERE token=?'),
  putW: q('INSERT INTO workouts VALUES(?,?,?,?) ON CONFLICT(user_id,id) DO UPDATE SET start=excluded.start,data=excluded.data'), delW: q('DELETE FROM workouts WHERE user_id=? AND id=?'),
  allW: q('SELECT data FROM workouts WHERE user_id=? ORDER BY start DESC'), oneW: q('SELECT data FROM workouts WHERE user_id=? AND id=?'),
};
export const store = {
  user(id) { const r = S.getU.get(id); return r ? { id, demo: !!r.demo, ...open(r.data) } : null; },
  saveUser({ id, demo, ...rest }) { S.putU.run(id, demo ? 1 : 0, Date.now(), seal(rest)); },
  patchUser(id, patch) { const u = this.user(id); if (!u) return null; const n = { ...u, ...patch }; this.saveUser(n); return n; },
  deleteUser(id) { S.delU.run(id); },
  startSession(userId, days) { const t = randomBytes(32).toString('base64url'); S.putS.run(sha(t), userId, Date.now() + days * 864e5); return t; },
  sessionUser(t) { return t ? S.getS.get(sha(t), Date.now())?.user_id ?? null : null; },
  endSession(t) { S.delS.run(sha(t)); },
  saveWorkout(u, w) { S.putW.run(u, w.id, w.start_time, seal(w)); }, deleteWorkout(u, id) { S.delW.run(u, id); },
  workouts(u) { return S.allW.all(u).map((r) => open(r.data)); }, workout(u, id) { const r = S.oneW.get(u, id); return r ? open(r.data) : null; },
  liveUsers() { return db.prepare('SELECT id FROM users WHERE demo=0').all().map((r) => r.id); },
  cleanup() { db.prepare('DELETE FROM users WHERE demo=1 AND created<?').run(Date.now() - 864e5); db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now()); },
};
