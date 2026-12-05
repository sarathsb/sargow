import { randomUUID } from 'crypto';
import type { IncomingMessage, ServerResponse } from 'http';
import type { Options } from 'pino-http';

const SAFE_ID = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Structured request logs. Learners include children (DPDP), so only the
 * method, path and status are kept: no headers, bodies, queries or addresses.
 */
export function loggerOptions(): Options {
  return {
    level: process.env.LOG_LEVEL ?? 'info',
    genReqId: (req: IncomingMessage, res: ServerResponse) => {
      const sent = req.headers['x-request-id'];
      const id =
        typeof sent === 'string' && SAFE_ID.test(sent) ? sent : randomUUID();
      // Read by the response interceptor and the exception filter.
      (req as IncomingMessage & { requestId?: string }).requestId = id;
      res.setHeader('x-request-id', id);
      return id;
    },
    serializers: {
      req: (req: { id: unknown; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        path: req.url.split('?')[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
    customLogLevel: (_req, res, err) =>
      err || res.statusCode >= 500
        ? 'error'
        : res.statusCode >= 400
          ? 'warn'
          : 'info',
    autoLogging: {
      ignore: (req) => /\/health(\/ready)?$/.test(req.url ?? ''),
    },
  };
}
