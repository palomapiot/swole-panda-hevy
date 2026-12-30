// Entry point on Vercel. On your own computer, use `npm start` instead.
import { app } from '../server/app.mjs';
export default { fetch: (request) => app.web(request) };
