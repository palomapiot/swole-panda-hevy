import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';
export const sha = (s) => createHash('sha256').update(s).digest('hex');
export const readKey = (hex) => { const k = Buffer.from(hex, 'hex'); if (k.length !== 32 || hex.length !== 64) throw new Error('DATA_KEY must be 64 hex characters'); return k; };
export const box = (KEY) => ({
  seal: (b) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', KEY, iv), d = Buffer.concat([c.update(b), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]); },
  open: (b) => { b = Buffer.from(b); const d = createDecipheriv('aes-256-gcm', KEY, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]); },
});
