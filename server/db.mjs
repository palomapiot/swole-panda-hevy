// Two places to keep data, with the same encryption: a local SQLite file, or a Redis database for hosts without a disk, such as Vercel.
const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
if (process.env.VERCEL && !url) throw new Error('No database. Connect an Upstash Redis database to this Vercel project, then deploy again.');
export const { store, cloud = null } = await import(url ? './redis.mjs' : './sqlite.mjs');
