/**
 * The platform handler (Vercel's `api/index.ts`): the same server as `main.ts`, without listening. The settings come
 * from the environment the platform sets. A wrong setting answers every request `config_invalid` as JSON, since a
 * serverless entry cannot refuse to start.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { STATUS } from './errors';
import type { EnvLike } from './env';
import { readSettings } from './env';
import { createServer } from './http/server';
import { createLog } from './log';
import { clientFor, speechFor } from './providers/client';

/** A Node request handler a platform calls for every request. */
export type NodeHandler = (req: IncomingMessage, res: ServerResponse) => void;

export function makeHandler(env: EnvLike): NodeHandler {
  const log = createLog(process.stdout, Date.now);
  const settings = readSettings(env);
  if (!settings.ok) {
    const body = JSON.stringify(settings);
    return (_req, res) => {
      res.statusCode = STATUS.config_invalid;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(body);
    };
  }
  const client = clientFor(settings.value);
  const speech = speechFor(settings.value);
  const server = createServer({ settings: settings.value, ...(client !== undefined ? { client } : {}), ...(speech !== undefined ? { speech } : {}), log });
  return (req, res) => {
    void server.handle(req, res);
  };
}
