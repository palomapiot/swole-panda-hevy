// Web Push without dependencies: RFC 8291 (encryption) and RFC 8292 (VAPID).
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { store } from './db.mjs';
import { cfg } from './hevy.mjs';
const b64 = (b) => Buffer.from(b).toString('base64url'), un = (s) => Buffer.from(s, 'base64url');

// On a host without a disk the key comes from DATA_KEY, so there is no extra secret to set up. It must stay the same, or phones stop accepting our messages.
function vapid() {
  let priv = process.env.VAPID_PRIVATE_KEY; const f = join(process.env.DATA_DIR ?? './data', 'vapid');
  if (!priv && process.env.DATA_KEY) priv = b64(Buffer.from(hkdfSync('sha256', Buffer.from(process.env.DATA_KEY, 'hex'), Buffer.alloc(0), 'swole-panda vapid', 32)));
  if (!priv) { if (!existsSync(f)) { const e = createECDH('prime256v1'); e.generateKeys(); writeFileSync(f, b64(e.getPrivateKey()).padStart(43, 'A'), { mode: 0o600 }); } priv = readFileSync(f, 'utf8').trim(); }
  const e = createECDH('prime256v1'); e.setPrivateKey(un(priv)); const pub = e.getPublicKey();
  return { pub: b64(pub), key: createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', d: priv, x: b64(pub.subarray(1, 33)), y: b64(pub.subarray(33)) } }) };
}
const V = vapid(); export const publicKey = V.pub;

export function encrypt(text, keys, test = {}) {
  const e = createECDH('prime256v1'); if (test.priv) e.setPrivateKey(un(test.priv)); else e.generateKeys();
  const ua = un(keys.p256dh), as = e.getPublicKey(), salt = test.salt ? un(test.salt) : randomBytes(16);
  const h = (ikm, s, info, n) => Buffer.from(hkdfSync('sha256', ikm, s, info, n));
  const ikm = h(e.computeSecret(ua), un(keys.auth), Buffer.concat([Buffer.from('WebPush: info\0'), ua, as]), 32);
  const c = createCipheriv('aes-128-gcm', h(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), h(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const head = Buffer.alloc(21); salt.copy(head); head.writeUInt32BE(4096, 16); head[20] = as.length;
  return Buffer.concat([head, as, c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
}
// Only real push services, so nobody can make this server call an address of their choice.
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
export function cleanSub(s) {
  let u; try { u = new URL(s.endpoint); } catch { return null; }
  if (s.endpoint.length > 1000 || !((u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname)) || (process.env.PUSH_TEST_ORIGIN && u.origin === process.env.PUSH_TEST_ORIGIN))) return null;
  const { p256dh, auth } = s.keys ?? {}; if (typeof p256dh !== 'string' || typeof auth !== 'string' || un(p256dh).length !== 65 || un(p256dh)[0] !== 4 || un(auth).length !== 16) return null;
  return { endpoint: s.endpoint, keys: { p256dh, auth } };
}
export async function notify(userId, msg) {
  let sent = 0;
  await Promise.all((store.user(userId)?.push ?? []).map(async (s) => {
    try {
      const part = (o) => b64(JSON.stringify(o)), body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(s.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: cfg.base.startsWith('https:') ? cfg.base : 'https://example.com' })}`;
      const jwt = `${body}.${b64(sign('sha256', Buffer.from(body), { key: V.key, dsaEncoding: 'ieee-p1363' }))}`;
      const r = await fetch(s.endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000), body: encrypt(JSON.stringify(msg), s.keys), headers: { Authorization: `vapid t=${jwt}, k=${V.pub}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '5400', Urgency: 'normal' } });
      if (r.status === 404 || r.status === 410) store.patchUser(userId, { push: store.user(userId).push.filter((x) => x.endpoint !== s.endpoint) }); else if (r.ok) sent++; else console.error('push', r.status);
    } catch (e) { console.error('push', e.message); }
  }));
  return sent;
}
