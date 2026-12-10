import { createApiRouter } from '../../server/apiRouter';
import express from 'express';

// Netlify Functions v2 compatible request adapter wrapping Express router logic
const expressApp = express();
expressApp.use(express.json({ limit: '1mb' }));
expressApp.use('/api', createApiRouter());

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const normalizedPath = url.pathname.replace(/^\/\.netlify\/functions\/api/, '/api');

  return new Promise<Response>((resolve) => {
    const headersObj: Record<string, string> = {};
    req.headers.forEach((v, k) => {
      headersObj[k.toLowerCase()] = v;
    });

    req.text().then((bodyText) => {
      let parsedBody: unknown = undefined;
      if (bodyText && headersObj['content-type']?.includes('application/json')) {
        try {
          parsedBody = JSON.parse(bodyText);
        } catch {
          parsedBody = undefined;
        }
      }

      const mockReq = {
        method: req.method,
        url: normalizedPath + url.search,
        originalUrl: normalizedPath + url.search,
        path: normalizedPath,
        headers: headersObj,
        query: Object.fromEntries(url.searchParams.entries()),
        body: parsedBody,
        protocol: url.protocol.replace(':', ''),
      } as unknown as express.Request;

      const resHeaders = new Headers();
      let statusCode = 200;
      const chunks: string[] = [];

      const mockRes = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        setHeader(name: string, value: string | string[]) {
          if (Array.isArray(value)) {
            value.forEach((v) => resHeaders.append(name, v));
          } else {
            resHeaders.set(name, value);
          }
          return this;
        },
        cookie(name: string, val: string, opts?: { maxAge?: number; path?: string }) {
          const parts = [`${name}=${encodeURIComponent(val)}`, `Path=${opts?.path || '/'}`, 'HttpOnly', 'Secure', 'SameSite=None', 'Partitioned'];
          if (opts?.maxAge) parts.push(`Max-Age=${Math.floor(opts.maxAge / 1000)}`);
          resHeaders.append('Set-Cookie', parts.join('; '));
          return this;
        },
        clearCookie(name: string) {
          resHeaders.append('Set-Cookie', `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`);
          return this;
        },
        json(data: unknown) {
          resHeaders.set('Content-Type', 'application/json');
          resolve(new Response(JSON.stringify(data), { status: statusCode, headers: resHeaders }));
          return this;
        },
        redirect(target: string) {
          resHeaders.set('Location', target);
          resolve(new Response(null, { status: 302, headers: resHeaders }));
          return this;
        },
        send(data: unknown) {
          chunks.push(typeof data === 'string' ? data : JSON.stringify(data));
          resolve(new Response(chunks.join(''), { status: statusCode, headers: resHeaders }));
          return this;
        },
      } as unknown as express.Response;

      (expressApp as unknown as (r: express.Request, s: express.Response, n: () => void) => void)(
        mockReq,
        mockRes,
        () => {
          resolve(new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } }));
        },
      );
    });
  });
}
