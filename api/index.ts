/**
 * Vercel's entry for the server (docs/features/server/design.md 8): every request is the same HTTP server that
 * `npm run server` starts, answered without listening. `vercel.json` sends `/v1/*` here and builds `handler.js` first.
 */
import { makeHandler } from '../packages/server/dist/handler.js';

export default makeHandler(process.env);
