import * as THREE from 'three';

export interface SyncStatus {
  mode: 'local' | 'cloudflare';
  workerUrl: string | null;
  connected: boolean;
  viewers: number;
}

export interface RemoteEventHandlers {
  onRemoteTreatDrop?: (pos: THREE.Vector3) => void;
}

const DEFAULT_WORKER_URL = 'https://ant-colony-gingerbread-mansion-sim.maxinfeld-artshow.workers.dev';

/**
 * Connects to the live Cloudflare Worker + Vectorize + Durable Objects backend.
 * Supports override via ?worker=https://... or ?worker=local (for offline-only mode).
 */
export class CloudflareSyncClient {
  private ws: WebSocket | null = null;
  private status: SyncStatus = {
    mode: 'local',
    workerUrl: null,
    connected: false,
    viewers: 1,
  };
  private handlers: RemoteEventHandlers;

  constructor(handlers: RemoteEventHandlers = {}) {
    this.handlers = handlers;
  }

  getStatus(): SyncStatus {
    return { ...this.status };
  }

  resolveConfiguredWorkerUrl(): string | null {
    const params = new URLSearchParams(window.location.search);
    const paramUrl = params.get('worker');
    if (paramUrl === 'local' || paramUrl === 'off') {
      return null;
    }
    if (paramUrl && /^https?:\/\//i.test(paramUrl)) {
      return paramUrl.replace(/\/$/, '');
    }
    const envUrl = import.meta.env.VITE_WORKER_URL as string | undefined;
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/$/, '');
    }
    if (window.location.hostname.endsWith('.workers.dev')) {
      return window.location.origin;
    }
    return DEFAULT_WORKER_URL;
  }

  async init(): Promise<SyncStatus> {
    const url = this.resolveConfiguredWorkerUrl();
    if (!url) {
      return this.getStatus();
    }

    try {
      const res = await fetch(`${url}/api/health`, { method: 'GET' });
      if (!res.ok) return this.getStatus();

      this.status.mode = 'cloudflare';
      this.status.workerUrl = url;
      this.connectWebSocket(url);
    } catch {
      this.status.mode = 'local';
      this.status.connected = false;
    }
    return this.getStatus();
  }

  private connectWebSocket(baseUrl: string): void {
    try {
      const wsUrl = baseUrl.replace(/^http/, 'ws') + '/api/ws?room=mansion-main';
      this.ws = new WebSocket(wsUrl);
      this.ws.onopen = () => {
        this.status.connected = true;
      };
      this.ws.onclose = () => {
        this.status.connected = false;
      };
      this.ws.onerror = () => {
        this.status.connected = false;
      };
      this.ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type: string;
            viewers?: number;
            pos?: [number, number, number];
          };
          if (msg.type === 'presence' && typeof msg.viewers === 'number') {
            this.status.viewers = msg.viewers;
          } else if (msg.type === 'drop_treat' && Array.isArray(msg.pos)) {
            this.handlers.onRemoteTreatDrop?.(
              new THREE.Vector3(msg.pos[0], msg.pos[1], msg.pos[2])
            );
          }
        } catch {
          // Ignore malformed event
        }
      };
    } catch {
      this.status.connected = false;
    }
  }

  broadcastTreatDrop(pos: THREE.Vector3): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          type: 'drop_treat',
          pos: [Number(pos.x.toFixed(2)), Number(pos.y.toFixed(2)), Number(pos.z.toFixed(2))],
        })
      );
    }
  }
}
