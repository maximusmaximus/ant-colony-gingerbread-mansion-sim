// Cloudflare Durable Object using WebSocket Hibernation API for multi-user shared observation

export interface SimRoomMessage {
  type: 'presence' | 'drop_treat' | 'ping';
  viewers?: number;
  pos?: [number, number, number];
}

export class SimRoom {
  private ctx: {
    acceptWebSocket(ws: WebSocket): void;
    getWebSockets(): WebSocket[];
  };

  constructor(ctx: {
    acceptWebSocket(ws: WebSocket): void;
    getWebSockets(): WebSocket[];
  }) {
    this.ctx = ctx;
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const pair = new (globalThis as unknown as { WebSocketPair: new () => { 0: WebSocket; 1: WebSocket } }).WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    this.ctx.acceptWebSocket(server);
    this.broadcastPresence();

    return new Response(null, {
      status: 101,
      // @ts-expect-error Cloudflare Workers WebSocket ResponseInit property
      webSocket: client,
    });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    if (typeof message !== 'string') return;
    try {
      const parsed = JSON.parse(message) as SimRoomMessage;
      if (parsed.type === 'drop_treat' && Array.isArray(parsed.pos) && parsed.pos.length === 3) {
        const payload = JSON.stringify({
          type: 'drop_treat',
          pos: parsed.pos.map((n) => Number(n) || 0),
        });
        for (const peer of this.ctx.getWebSockets()) {
          if (peer !== ws) {
            try {
              peer.send(payload);
            } catch {
              // Skip closed sockets
            }
          }
        }
      }
    } catch {
      // Ignore invalid client messages
    }
  }

  webSocketClose(): void {
    this.broadcastPresence();
  }

  webSocketError(): void {
    this.broadcastPresence();
  }

  private broadcastPresence(): void {
    const sockets = this.ctx.getWebSockets();
    const payload = JSON.stringify({
      type: 'presence',
      viewers: sockets.length,
    });
    for (const sock of sockets) {
      try {
        sock.send(payload);
      } catch {
        // Ignore stale sockets
      }
    }
  }
}
