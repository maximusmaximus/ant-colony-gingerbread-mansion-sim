// Cloudflare Worker entrypoint: Static Assets + Vectorize 64-dim cosine API + Durable Object WebSocket
export { SimRoom } from './simRoom';

interface VectorizeIndexLike {
  upsert(
    vectors: Array<{
      id: string;
      values: number[];
      namespace?: string;
      metadata?: Record<string, string | number | boolean>;
    }>
  ): Promise<{ mutationId?: string }>;
  query(
    vector: number[],
    options?: { topK?: number; namespace?: string; returnMetadata?: 'all' | 'indexed' | 'none' }
  ): Promise<{ matches: Array<{ id: string; score: number; metadata?: Record<string, unknown> }> }>;
}

interface DurableObjectNamespaceLike {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(req: Request): Promise<Response> };
}

interface Env {
  ASSETS?: { fetch(req: Request): Promise<Response> };
  VECTORIZE?: VectorizeIndexLike;
  SIM_ROOM?: DurableObjectNamespaceLike;
}

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...CORS_HEADERS,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    if (url.pathname === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'ant-colony-gingerbread-mansion-sim',
        vectorize: Boolean(env.VECTORIZE),
        durableObjects: Boolean(env.SIM_ROOM),
        ts: Date.now(),
      });
    }

    if (url.pathname === '/api/ws' && env.SIM_ROOM) {
      const roomName = url.searchParams.get('room') || 'mansion-main';
      const id = env.SIM_ROOM.idFromName(roomName);
      const stub = env.SIM_ROOM.get(id);
      return stub.fetch(request);
    }

    if (url.pathname === '/api/vectorize/upsert' && request.method === 'POST') {
      if (!env.VECTORIZE) {
        return jsonResponse({ ok: false, error: 'VECTORIZE binding not configured' }, 503);
      }
      try {
        const body = (await request.json()) as {
          vectors?: Array<{
            id: string;
            namespace?: string;
            values: number[];
            metadata?: Record<string, string | number | boolean>;
          }>;
        };
        const vectors = (body.vectors || []).slice(0, 100);
        if (vectors.length === 0) {
          return jsonResponse({ ok: true, upserted: 0 });
        }
        const res = await env.VECTORIZE.upsert(vectors);
        console.log(JSON.stringify({ event: 'vectorize_upsert', count: vectors.length }));
        return jsonResponse({ ok: true, upserted: vectors.length, mutationId: res.mutationId });
      } catch (err) {
        console.error(JSON.stringify({ event: 'vectorize_upsert_error', message: String(err) }));
        return jsonResponse({ ok: false, error: 'Invalid upsert payload' }, 400);
      }
    }

    if (url.pathname === '/api/vectorize/query' && request.method === 'POST') {
      if (!env.VECTORIZE) {
        return jsonResponse({ ok: false, error: 'VECTORIZE binding not configured' }, 503);
      }
      try {
        const body = (await request.json()) as {
          vector: number[];
          namespace?: string;
          topK?: number;
        };
        const result = await env.VECTORIZE.query(body.vector, {
          namespace: body.namespace,
          topK: Math.min(20, Math.max(1, body.topK || 5)),
          returnMetadata: 'all',
        });
        return jsonResponse({ ok: true, matches: result.matches });
      } catch (err) {
        console.error(JSON.stringify({ event: 'vectorize_query_error', message: String(err) }));
        return jsonResponse({ ok: false, error: 'Invalid query payload' }, 400);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
