import * as THREE from 'three';
import { WORLD } from '../config/worldConfig';

export interface VectorRecordMeta {
  speciesId: number;
  colony: string;
  role: string;
  state: string;
  carrying: string;
  energy: number;
  reward: number;
  x: number;
  y: number;
  z: number;
  ts: number;
}

export interface VectorRecord {
  id: string;
  values: Float32Array;
  metadata: VectorRecordMeta;
}

export interface VectorQueryMatch {
  id: string;
  score: number;
  metadata: VectorRecordMeta;
}

export interface VectorMemoryStats {
  totalVectors: number;
  perColony: [number, number, number, number];
  queriesTotal: number;
  upsertsTotal: number;
  avgCosineScore: number;
  remoteEnabled: boolean;
  remoteSyncedBatches: number;
}

const DIM = WORLD.VECTOR_DIM; // 64-dim cosine embedding
const MAX_PER_COLONY = 900;

export function encodeAntEmbedding(
  pos: THREE.Vector3,
  vel: THREE.Vector3,
  speciesId: number,
  roleIdx: number,
  stateIdx: number,
  energy: number,
  carrying: boolean,
  pheromoneLevel: number,
  reward: number
): Float32Array {
  const vec = new Float32Array(DIM);

  // Normalized 3D position & velocity
  const nx = pos.x / 6.0;
  const ny = (pos.y - 3.6) / 11.0;
  const nz = pos.z / 6.0;
  const speed = vel.length() || 1;
  const vx = vel.x / speed;
  const vy = vel.y / speed;
  const vz = vel.z / speed;

  vec[0] = nx;
  vec[1] = ny;
  vec[2] = nz;
  vec[3] = vx;
  vec[4] = vy;
  vec[5] = vz;
  vec[6] = energy;
  vec[7] = carrying ? 1.0 : 0.0;
  vec[8] = Math.min(1, pheromoneLevel);
  vec[9] = reward;

  // Species one-hot (10..13)
  if (speciesId >= 0 && speciesId < 4) vec[10 + speciesId] = 1.0;

  // Role one-hot (14..16)
  if (roleIdx >= 0 && roleIdx < 3) vec[14 + roleIdx] = 1.0;

  // FSM state one-hot (17..26)
  if (stateIdx >= 0 && stateIdx < 10) vec[17 + stateIdx] = 1.0;

  // Multi-frequency Fourier positional encodings (27..63) for rich cosine locality
  let k = 27;
  const freqs = [1.0, 2.0, 4.0, 8.0];
  for (let f = 0; f < freqs.length && k + 5 < DIM; f++) {
    const w = freqs[f] * Math.PI;
    vec[k++] = Math.sin(nx * w) * 0.5;
    vec[k++] = Math.cos(nx * w) * 0.5;
    vec[k++] = Math.sin(ny * w) * 0.5;
    vec[k++] = Math.cos(ny * w) * 0.5;
    vec[k++] = Math.sin(nz * w) * 0.5;
    vec[k++] = Math.cos(nz * w) * 0.5;
  }

  // Heading & radial features for remaining slots
  const heading = Math.atan2(vz, vx);
  const rad = Math.hypot(nx, nz);
  if (k < DIM) vec[k++] = Math.sin(heading);
  if (k < DIM) vec[k++] = Math.cos(heading);
  if (k < DIM) vec[k++] = rad;
  if (k < DIM) vec[k++] = reward * (carrying ? 1.2 : 0.5);

  // L2 normalize for exact cosine similarity via dot product
  let normSq = 0;
  for (let i = 0; i < DIM; i++) normSq += vec[i] * vec[i];
  const invNorm = normSq > 1e-8 ? 1 / Math.sqrt(normSq) : 1;
  for (let i = 0; i < DIM; i++) vec[i] *= invNorm;

  return vec;
}

export class VectorMemoryEngine {
  private namespaces: VectorRecord[][] = [[], [], [], []];
  private idIndex: Map<string, { ns: number; idx: number }> = new Map();
  private pendingRemoteBatch: Array<{
    id: string;
    namespace: string;
    values: number[];
    metadata: VectorRecordMeta;
  }> = [];

  private queriesTotal = 0;
  private upsertsTotal = 0;
  private scoreSum = 0;
  private scoreSamples = 0;
  private remoteEndpoint: string | null = null;
  private remoteSyncedBatches = 0;
  private flushInFlight = false;

  setRemoteEndpoint(url: string | null): void {
    this.remoteEndpoint = url;
  }

  upsert(id: string, values: Float32Array, metadata: VectorRecordMeta): void {
    const ns = metadata.speciesId;
    if (ns < 0 || ns > 3) return;
    const bucket = this.namespaces[ns];

    const existing = this.idIndex.get(id);
    if (existing && existing.ns === ns && bucket[existing.idx]?.id === id) {
      bucket[existing.idx].values = values;
      bucket[existing.idx].metadata = metadata;
    } else {
      if (bucket.length >= MAX_PER_COLONY) {
        const evicted = bucket.shift();
        if (evicted) this.idIndex.delete(evicted.id);
        // Rebuild indices lazily for that small bucket
        for (let i = 0; i < bucket.length; i++) {
          this.idIndex.set(bucket[i].id, { ns, idx: i });
        }
      }
      const idx = bucket.length;
      bucket.push({ id, values, metadata });
      this.idIndex.set(id, { ns, idx });
    }

    this.upsertsTotal++;

    if (this.remoteEndpoint && this.pendingRemoteBatch.length < 48) {
      this.pendingRemoteBatch.push({
        id,
        namespace: metadata.colony,
        values: Array.from(values),
        metadata,
      });
    }
  }

  queryNearestSuccessful(
    speciesId: number,
    queryVec: Float32Array,
    topK = 4,
    minReward = 0.55
  ): VectorQueryMatch[] {
    const bucket = this.namespaces[speciesId];
    if (!bucket || bucket.length === 0) return [];
    this.queriesTotal++;

    const best: VectorQueryMatch[] = [];
    // Sample up to 160 recent vectors in the colony namespace for ultra-fast <0.05ms retrieval
    const stride = bucket.length > 160 ? Math.floor(bucket.length / 160) : 1;

    for (let i = 0; i < bucket.length; i += stride) {
      const rec = bucket[i];
      if (rec.metadata.reward < minReward) continue;
      const v = rec.values;
      let dot = 0;
      for (let d = 0; d < DIM; d++) {
        dot += queryVec[d] * v[d];
      }
      // Bias slightly toward higher-reward successful food finds
      const weighted = dot * 0.78 + rec.metadata.reward * 0.22;

      if (best.length < topK) {
        best.push({ id: rec.id, score: weighted, metadata: rec.metadata });
        if (best.length === topK) best.sort((a, b) => b.score - a.score);
      } else if (weighted > best[best.length - 1].score) {
        best[best.length - 1] = { id: rec.id, score: weighted, metadata: rec.metadata };
        best.sort((a, b) => b.score - a.score);
      }
    }

    if (best.length > 0) {
      this.scoreSum += best[0].score;
      this.scoreSamples++;
    }

    return best;
  }

  async flushRemoteBatch(): Promise<void> {
    if (!this.remoteEndpoint || this.flushInFlight || this.pendingRemoteBatch.length < 16) {
      return;
    }
    const batch = this.pendingRemoteBatch.splice(0, 32);
    this.flushInFlight = true;
    try {
      const res = await fetch(`${this.remoteEndpoint}/api/vectorize/upsert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vectors: batch }),
      });
      if (res.ok) {
        this.remoteSyncedBatches++;
      }
    } catch {
      // Silently stay resilient in local-first mode
    } finally {
      this.flushInFlight = false;
    }
  }

  getStats(): VectorMemoryStats {
    const perColony: [number, number, number, number] = [
      this.namespaces[0].length,
      this.namespaces[1].length,
      this.namespaces[2].length,
      this.namespaces[3].length,
    ];
    return {
      totalVectors: perColony[0] + perColony[1] + perColony[2] + perColony[3],
      perColony,
      queriesTotal: this.queriesTotal,
      upsertsTotal: this.upsertsTotal,
      avgCosineScore: this.scoreSamples > 0 ? this.scoreSum / this.scoreSamples : 0,
      remoteEnabled: Boolean(this.remoteEndpoint),
      remoteSyncedBatches: this.remoteSyncedBatches,
    };
  }

  exportJson(): string {
    const exported = {
      schema: 'cloudflare-vectorize-v2',
      dimensions: DIM,
      metric: 'cosine',
      exportedAt: new Date().toISOString(),
      stats: this.getStats(),
      namespaces: {
        leafcutter: this.namespaces[0].slice(-120).map((r) => ({ id: r.id, metadata: r.metadata, values: Array.from(r.values) })),
        fire: this.namespaces[1].slice(-120).map((r) => ({ id: r.id, metadata: r.metadata, values: Array.from(r.values) })),
        carpenter: this.namespaces[2].slice(-120).map((r) => ({ id: r.id, metadata: r.metadata, values: Array.from(r.values) })),
        harvester: this.namespaces[3].slice(-120).map((r) => ({ id: r.id, metadata: r.metadata, values: Array.from(r.values) })),
      },
    };
    return JSON.stringify(exported, null, 2);
  }

  clear(): void {
    for (let i = 0; i < 4; i++) this.namespaces[i].length = 0;
    this.idIndex.clear();
    this.pendingRemoteBatch.length = 0;
    this.queriesTotal = 0;
    this.upsertsTotal = 0;
    this.scoreSum = 0;
    this.scoreSamples = 0;
  }
}
