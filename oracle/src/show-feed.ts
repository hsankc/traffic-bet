import { createServer, type ServerResponse } from 'node:http';

export type ShowEvent =
  | { type: 'round'; id: string; camera: string; lo: number; hi: number; createdAt: number; betsCloseAt: number; windowEndAt: number }
  | { type: 'count'; id: string; camera: string; count: number; t: number }
  | { type: 'result'; id: string; camera: string; count: number; outcome: string; t: number };

/** Counts are plain `data:` messages {round, camera, count, t}; round and result are named SSE events. */
function frame(event: ShowEvent) {
  if (event.type === 'count') {
    return `data: ${JSON.stringify({ round: event.id, camera: event.camera, count: event.count, t: event.t })}\n\n`;
  }
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

export function createShowFeed(port: number) {
  const clients = new Set<ServerResponse>();
  const lastEvent: Partial<Record<ShowEvent['type'], ShowEvent>> = {};

  function emit(event: ShowEvent) {
    lastEvent[event.type] = event;
    for (const client of clients) client.write(frame(event));
  }

  function startFeed() {
    const server = createServer((request, response) => {
      const headers = { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' };
      const path = request.url?.split('?')[0] ?? '';
      if (request.method !== 'GET' || !['/events', '/state'].includes(path)) {
        response.writeHead(404, headers).end();
        return;
      }
      if (path === '/state') {
        response.writeHead(200, { ...headers, 'Content-Type': 'application/json' }).end(JSON.stringify(lastEvent));
        return;
      }
      response.writeHead(200, { ...headers, 'Content-Type': 'text/event-stream', Connection: 'keep-alive' });
      response.write('retry: 2000\n\n');
      for (const event of Object.values(lastEvent)) response.write(frame(event));
      clients.add(response);
      request.on('close', () => clients.delete(response));
    });
    const keepalive = setInterval(() => { for (const client of clients) client.write(': keepalive\n\n'); }, 15_000).unref();
    server.once('close', () => clearInterval(keepalive));
    server.listen(port, '127.0.0.1');
    return server;
  }

  return { emit, startFeed };
}
