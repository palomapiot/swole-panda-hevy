// Creates the timer that sends the reminders: Upstash QStash calls /api/tick every 10 minutes.
// Run it once with `npm run timer`. What you paste is not shown or saved. Running it again updates the same timer.
import { createInterface } from 'node:readline'; import { Writable } from 'node:stream';
let hide = false; const screen = new Writable({ write(c, _e, ok) { if (!hide) process.stdout.write(c); ok(); } });
const rl = createInterface({ input: process.stdin, output: screen, terminal: process.stdin.isTTY }), lines = rl[Symbol.asyncIterator]();
const ask = async (q, secret) => { process.stdout.write(q); hide = !!secret; const { value } = await lines.next(); hide = false; if (secret) process.stdout.write('\n'); return (value ?? '').trim(); };
const stop = (m) => { console.error(m); process.exit(1); };
const site = ((await ask('Address of your app [https://swole-panda-hevy.vercel.app]: ')) || 'https://swole-panda-hevy.vercel.app').replace(/\/$/, '');
if (!/^https:\/\/[a-z0-9.-]+$/i.test(site) && !process.env.TIMER_TEST) stop('The address must start with https:// and have nothing after the domain.');
const qstash = ((await ask('QSTASH_URL from the Upstash page [https://qstash.upstash.io]: ')) || 'https://qstash.upstash.io').replace(/\/$/, '');
if (!/^https:\/\/([a-z0-9-]+\.)*upstash\.io$/i.test(qstash) && !process.env.TIMER_TEST) stop('That is not an Upstash address.');
const token = await ask('QSTASH_TOKEN (hidden): ', true), secret = await ask('CRON_SECRET, the same as in Vercel (hidden): ', true); rl.close();
if (!token || !secret) stop('Both are needed. Nothing was changed.');
// First check that the app accepts the secret, so a typing mistake shows up now.
const t = await fetch(`${site}/api/tick`, { headers: { Authorization: `Bearer ${secret}` } }).catch(() => null);
if (!t) stop('The app did not answer. Is it online?'); if (t.status === 401) stop('The app did not accept that CRON_SECRET. Check it in Vercel, and redeploy if you just added it.'); if (!t.ok) stop(`The app answered ${t.status}. Look at Logs in Vercel.`);
const r = await fetch(`${qstash}/v2/schedules/${site}/api/tick`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Upstash-Cron': '*/10 * * * *', 'Upstash-Method': 'GET', 'Upstash-Schedule-Id': 'swole-panda', 'Upstash-Retries': '1', 'Upstash-Timeout': '60s', 'Upstash-Forward-Authorization': `Bearer ${secret}` } }).catch(() => null);
if (!r?.ok) stop(`Upstash did not create the timer${r ? ` (it answered ${r.status})` : ''}. Check the token and the address.`);
console.log('Done. Reminders are checked every 10 minutes. You can see the timer in Upstash, under QStash, Schedules.');
