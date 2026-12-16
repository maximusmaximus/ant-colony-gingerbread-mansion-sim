import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SPECIES, SpeciesConfig } from '../config/species';
import { QualityPreset, WORLD } from '../config/worldConfig';
import { DirtColonyWorld } from '../world/dirtColony';
import { EdibleTarget, GingerbreadMansionWorld } from '../world/gingerbreadMansion';
import { PheromoneField } from './pheromoneField';
import { CrumbPhysicsSystem } from './crumbPhysics';
import { encodeAntEmbedding, VectorMemoryEngine } from './vectorMemory';

export type AntRole = 'forager' | 'excavator' | 'soldier';

export type AntFSMState =
  | 'TUNNEL_ASCEND'
  | 'FORAGE_WANDER'
  | 'TRAIL_FOLLOW'
  | 'CLIMB_TARGET'
  | 'DEVOUR'
  | 'CARRY_RETURN'
  | 'TUNNEL_DESCEND'
  | 'EXCAVATE'
  | 'SKIRMISH'
  | 'REST';

const STATE_LIST: AntFSMState[] = [
  'TUNNEL_ASCEND',
  'FORAGE_WANDER',
  'TRAIL_FOLLOW',
  'CLIMB_TARGET',
  'DEVOUR',
  'CARRY_RETURN',
  'TUNNEL_DESCEND',
  'EXCAVATE',
  'SKIRMISH',
  'REST',
];

const ROLE_LIST: AntRole[] = ['forager', 'excavator', 'soldier'];

export interface AntAgent {
  id: number;
  speciesId: number;
  role: AntRole;
  casteScale: number;
  state: AntFSMState;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  up: THREE.Vector3;
  heading: number;
  energy: number;
  age: number;
  stridePhase: number;
  stateTimer: number;

  // Underground graph navigation
  underground: boolean;
  fromNodeId: number;
  toNodeId: number;
  edgeT: number;

  // Target & carrying
  targetEdible: EdibleTarget | null;
  climbStage: 0 | 1 | 2; // 0 = direct, 1 = approach wall base, 2 = climb to candy
  climbAnchor: THREE.Vector3;
  homePortalPos: THREE.Vector3;
  homeExitNodeId: number;
  carryingCategory: string | null;
  carryingColorHex: number;
  carryingNutrition: number;

  // Brain telemetry for inspector & Vectorize
  sensorLeft: number;
  sensorCenter: number;
  sensorRight: number;
  vectorHits: number;
  lastVectorTarget: THREE.Vector3 | null;
  lastVectorScore: number;
  upsertCooldown: number;
  queryCooldown: number;
  rewardSignal: number;
}

export interface ColonyMetrics {
  speciesId: number;
  name: string;
  population: number;
  foodStored: number;
  bitesTaken: number;
  tunnelsCarved: number;
  skirmishes: number;
  births: number;
  evolvedTrailSens: number;
  evolvedVectorReliance: number;
  pheromoneTotal: number;
}

export interface EnvironmentState {
  temperatureC: number;
  humidityPct: number;
  activityFactor: number;
}

function buildAntBodyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry) => {
    const clean = g.index ? g.toNonIndexed() : g;
    clean.deleteAttribute('uv');
    parts.push(clean);
  };

  // Gaster (abdomen)
  const gaster = new THREE.SphereGeometry(0.16, 10, 8);
  gaster.scale(0.88, 0.82, 1.48);
  gaster.translate(0, 0.13, -0.34);
  push(gaster);

  // Petiole waist node
  const waist = new THREE.SphereGeometry(0.06, 7, 6);
  waist.translate(0, 0.11, -0.10);
  push(waist);

  // Thorax
  const thorax = new THREE.SphereGeometry(0.115, 10, 8);
  thorax.scale(0.78, 0.85, 1.38);
  thorax.translate(0, 0.145, 0.10);
  push(thorax);

  // Head
  const head = new THREE.SphereGeometry(0.105, 9, 8);
  head.scale(0.95, 0.85, 1.08);
  head.translate(0, 0.14, 0.31);
  push(head);

  // Twin curved mandibles
  for (const s of [-1, 1]) {
    const mand = new THREE.ConeGeometry(0.025, 0.11, 5);
    mand.rotateX(Math.PI / 2);
    mand.rotateY(-s * 0.34);
    mand.translate(s * 0.045, 0.105, 0.43);
    push(mand);

    // Swept antennae
    const ant = new THREE.CylinderGeometry(0.009, 0.012, 0.24, 5);
    ant.rotateX(0.92);
    ant.rotateY(s * 0.45);
    ant.translate(s * 0.085, 0.22, 0.43);
    push(ant);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge ant body geometry');
  merged.computeVertexNormals();
  return merged;
}

function buildAntLegsGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry) => {
    const clean = g.index ? g.toNonIndexed() : g;
    clean.deleteAttribute('uv');
    parts.push(clean);
  };

  const legOffsets = [
    { z: 0.19, sweep: 0.38 },
    { z: 0.09, sweep: 0.04 },
    { z: -0.02, sweep: -0.42 },
  ];

  for (const s of [-1, 1]) {
    for (const cfg of legOffsets) {
      // Femur (angled up-out)
      const femur = new THREE.CylinderGeometry(0.011, 0.013, 0.22, 4);
      femur.rotateZ(s * 1.05);
      femur.rotateY(s * cfg.sweep);
      femur.translate(s * 0.14, 0.13, cfg.z);
      push(femur);

      // Tibia (angled down to ground)
      const tibia = new THREE.CylinderGeometry(0.008, 0.01, 0.24, 4);
      tibia.rotateZ(s * 0.35);
      tibia.rotateY(s * cfg.sweep);
      tibia.translate(s * 0.25, 0.06, cfg.z + cfg.sweep * 0.08);
      push(tibia);
    }
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('Failed to merge ant legs geometry');
  merged.computeVertexNormals();
  return merged;
}

export class AntColonySimulation {
  readonly group = new THREE.Group();
  readonly bodyMesh: THREE.InstancedMesh;
  readonly legsMesh: THREE.InstancedMesh;
  readonly carryMesh: THREE.InstancedMesh;

  private readonly maxTotalAnts: number;
  readonly ants: AntAgent[] = [];
  private dirtWorld: DirtColonyWorld;
  private mansion: GingerbreadMansionWorld;
  private pheromones: PheromoneField;
  private crumbs: CrumbPhysicsSystem;
  private vectorMemory: VectorMemoryEngine;

  // Colony state & evolutionary parameters
  private foodStores = [0, 0, 0, 0];
  private bitesTaken = [0, 0, 0, 0];
  private skirmishes = [0, 0, 0, 0];
  private births = [0, 0, 0, 0];
  private evolvedTrailSens = SPECIES.map((s) => s.trailSensitivity);
  private evolvedVectorRel = SPECIES.map((s) => s.vectorReliance);
  private birthThreshold = [10, 10, 10, 10];
  private maxPerColony: number;

  // Live audio event counters consumed by spatial audio engine
  recentChews = 0;
  recentDigs = 0;

  // Environmental dynamics
  env: EnvironmentState = {
    temperatureC: 23.5,
    humidityPct: 58,
    activityFactor: 1.0,
  };

  // Selection & Per-Ant Brain Sensor Visualization
  selectedAntId: number | null = null;
  showSensorRays = true;
  private selectionGroup = new THREE.Group();
  private selectionRing: THREE.Mesh;
  private leftRayLine: THREE.Line;
  private rightRayLine: THREE.Line;
  private vectorTetherLine: THREE.Line;

  // Reusable math scratch objects (zero per-frame GC churn!)
  private dummy = new THREE.Object3D();
  private legDummy = new THREE.Object3D();
  private carryDummy = new THREE.Object3D();
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpFwd = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpMat4 = new THREE.Matrix4();
  private tmpQuat = new THREE.Quaternion();
  private tmpColor = new THREE.Color();
  private zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  private simTime = 0;
  private skirmishCheckTimer = 0;

  constructor(
    preset: QualityPreset,
    dirtWorld: DirtColonyWorld,
    mansion: GingerbreadMansionWorld,
    pheromones: PheromoneField,
    crumbs: CrumbPhysicsSystem,
    vectorMemory: VectorMemoryEngine
  ) {
    this.group.name = 'AntColonies';
    this.dirtWorld = dirtWorld;
    this.mansion = mansion;
    this.pheromones = pheromones;
    this.crumbs = crumbs;
    this.vectorMemory = vectorMemory;
    this.maxPerColony = preset.maxAntsPerColony;
    this.maxTotalAnts = preset.maxAntsPerColony * 4;

    const bodyGeo = buildAntBodyGeometry();
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.28,
      metalness: 0.16,
      clearcoat: 0.72,
      clearcoatRoughness: 0.18,
    });
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, this.maxTotalAnts);
    this.bodyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bodyMesh.castShadow = true;
    this.bodyMesh.receiveShadow = false;
    this.bodyMesh.frustumCulled = false;

    const legsGeo = buildAntLegsGeometry();
    const legsMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.12,
    });
    this.legsMesh = new THREE.InstancedMesh(legsGeo, legsMat, this.maxTotalAnts);
    this.legsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.legsMesh.frustumCulled = false;

    const carryGeo = new THREE.DodecahedronGeometry(0.068, 0);
    const carryMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.05,
    });
    this.carryMesh = new THREE.InstancedMesh(carryGeo, carryMat, this.maxTotalAnts);
    this.carryMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.carryMesh.frustumCulled = false;

    for (let i = 0; i < this.maxTotalAnts; i++) {
      this.bodyMesh.setMatrixAt(i, this.zeroMat);
      this.legsMesh.setMatrixAt(i, this.zeroMat);
      this.carryMesh.setMatrixAt(i, this.zeroMat);
      this.bodyMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
      this.legsMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
      this.carryMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
    }

    this.group.add(this.bodyMesh, this.legsMesh, this.carryMesh);

    // Selection ring + Braitenberg antenna sensor rays + Vectorize tether line
    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.24, 0.31, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd166,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      })
    );
    this.selectionRing.rotation.x = -Math.PI / 2;

    const makeLine = (hex: number) => {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(0, 0, 1),
      ]);
      const mat = new THREE.LineBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
      });
      return new THREE.Line(geo, mat);
    };

    this.leftRayLine = makeLine(0x63f5a4);
    this.rightRayLine = makeLine(0x63f5a4);
    this.vectorTetherLine = makeLine(0x52d6ff);

    this.selectionGroup.add(
      this.selectionRing,
      this.leftRayLine,
      this.rightRayLine,
      this.vectorTetherLine
    );
    this.selectionGroup.visible = false;
    this.group.add(this.selectionGroup);

    // Initial spawn across all 4 colonies
    this.spawnInitialColonies(preset.antsPerColony);
  }

  private pickRole(sp: SpeciesConfig): AntRole {
    const r = Math.random();
    if (r < sp.casteWeights.forager) return 'forager';
    if (r < sp.casteWeights.forager + sp.casteWeights.excavator) return 'excavator';
    return 'soldier';
  }

  private createAnt(speciesId: number, startUnderground: boolean, spawnNodeId?: number): AntAgent {
    const sp = SPECIES[speciesId];
    const col = this.dirtWorld.colonies[speciesId];
    const role = this.pickRole(sp);
    const casteScale = role === 'soldier' ? 1.24 : role === 'excavator' ? 1.1 : 0.96 + Math.random() * 0.12;

    const portals = this.dirtWorld.exitPortals.filter((p) => p.speciesId === speciesId);
    const portal = portals[Math.floor(Math.random() * portals.length)];

    let pos: THREE.Vector3;
    let state: AntFSMState;
    let fromNodeId = spawnNodeId ?? col.broodNodeId;
    let toNodeId = col.nodes[fromNodeId]?.neighbors[0] ?? 0;

    if (startUnderground) {
      const n = col.nodes[fromNodeId];
      pos = n.worldPos.clone();
      state = role === 'excavator' && Math.random() < 0.45 ? 'TUNNEL_DESCEND' : 'TUNNEL_ASCEND';
    } else {
      // Spawn distributed across yard & near mansion entrance for instant bustling scene!
      const jitterR = 0.25 + Math.random() * 2.4;
      const jitterA = Math.random() * Math.PI * 2;
      pos = new THREE.Vector3(
        THREE.MathUtils.clamp(portal.worldPos.x * 0.72 + Math.cos(jitterA) * jitterR, -5.4, 5.4),
        WORLD.TERRACE_Y + 0.04,
        THREE.MathUtils.clamp(portal.worldPos.z * 0.72 + Math.sin(jitterA) * jitterR, -5.4, 5.4)
      );
      state = 'FORAGE_WANDER';
    }

    const heading = Math.atan2(-pos.x, -pos.z) + (Math.random() - 0.5) * 1.4;
    const ant: AntAgent = {
      id: this.ants.length,
      speciesId,
      role,
      casteScale,
      state,
      pos,
      vel: new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(sp.speed),
      up: startUnderground ? col.surfaceNormal.clone() : new THREE.Vector3(0, 1, 0),
      heading,
      energy: 0.65 + Math.random() * 0.35,
      age: Math.random() * 400,
      stridePhase: Math.random() * Math.PI * 2,
      stateTimer: 0,
      underground: startUnderground,
      fromNodeId,
      toNodeId,
      edgeT: Math.random(),
      targetEdible: null,
      climbStage: 0,
      climbAnchor: new THREE.Vector3(),
      homePortalPos: portal.worldPos.clone(),
      homeExitNodeId: portal.nodeId,
      carryingCategory: null,
      carryingColorHex: 0xffffff,
      carryingNutrition: 0,
      sensorLeft: 0,
      sensorCenter: 0,
      sensorRight: 0,
      vectorHits: 0,
      lastVectorTarget: null,
      lastVectorScore: 0,
      upsertCooldown: Math.random() * WORLD.VECTOR_UPSERT_INTERVAL_S,
      queryCooldown: 0.6 + Math.random() * 2.2,
      rewardSignal: 0,
    };

    const idx = this.ants.length;
    this.ants.push(ant);

    // Color chitin slightly differently per caste (soldiers gleam brighter accent)
    this.tmpColor.setHex(sp.chitinHex);
    if (role === 'soldier') {
      this.tmpColor.lerp(new THREE.Color(sp.chitinAccentHex), 0.35);
    } else if (role === 'excavator') {
      this.tmpColor.multiplyScalar(0.86);
    }
    this.bodyMesh.setColorAt(idx, this.tmpColor);
    this.legsMesh.setColorAt(idx, this.tmpColor.clone().multiplyScalar(0.75));
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
    if (this.legsMesh.instanceColor) this.legsMesh.instanceColor.needsUpdate = true;

    return ant;
  }

  private spawnInitialColonies(antsPerColony: number): void {
    this.ants.length = 0;
    for (let s = 0; s < 4; s++) {
      const col = this.dirtWorld.colonies[s];
      for (let i = 0; i < antsPerColony; i++) {
        // ~38% active inside the 4 glass cutaway tunnels right away, ~62% swarming mansion & yard!
        const startUnder = i < Math.floor(antsPerColony * 0.38);
        const startNode = col.nodes[i % col.nodes.length].id;
        this.createAnt(s, startUnder, startNode);
      }
    }
    this.bodyMesh.count = this.ants.length;
    this.legsMesh.count = this.ants.length;
    this.carryMesh.count = this.ants.length;
  }

  private pickBestEdibleForAnt(ant: AntAgent, preferredNear?: THREE.Vector3): EdibleTarget | null {
    const sp = SPECIES[ant.speciesId];
    const edibles = this.mansion.edibles;
    let best: EdibleTarget | null = null;
    let bestScore = -Infinity;

    // Sample up to 24 edibles cleanly so O(1) per ant even at 2,000 ants!
    const len = edibles.length;
    if (len === 0) return null;
    const samples = Math.min(26, len);
    const refPos = preferredNear ?? ant.pos;

    for (let k = 0; k < samples; k++) {
      const e = edibles[Math.floor(Math.random() * len)];
      if (e.destroyed) continue;
      const d = refPos.distanceTo(e.worldPos);
      let score = 8.0 / (d + 1.1);

      // Species dietary preference boost
      const prefIdx = sp.preferredFood.indexOf(e.category);
      if (prefIdx === 0) score *= 1.65;
      else if (prefIdx === 1) score *= 1.3;
      else if (prefIdx === 2) score *= 1.1;

      // Dynamic user-dropped treats have massive sugar aroma lure!
      if (e.dynamicDrop) score *= 2.8;

      // Carpenters love gingerbread structural panels; others focus on candies/frosting first
      if (e.structural && sp.key !== 'carpenter') {
        score *= 0.32;
      }

      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }

    return best;
  }

  private computeClimbAnchor(target: EdibleTarget): THREE.Vector3 {
    // Surface point on the ground terrace closest to the elevated candy so ants climb walls naturally!
    const p = target.worldPos;
    const hw = WORLD.GROUND_W / 2 + 0.16;
    const hd = WORLD.GROUND_D / 2 + 0.16;

    if (target.zone === 'interior_g' || target.zone === 'terrace') {
      return new THREE.Vector3(p.x, WORLD.TERRACE_Y + 0.24, p.z);
    }
    if (target.zone === 'interior_u') {
      // Head up via the interior Foyer wafer staircase!
      return new THREE.Vector3(2.35, WORLD.TERRACE_Y + 0.28, 2.35);
    }

    // Clamp onto the nearest exterior gingerbread wall foot
    const ax = THREE.MathUtils.clamp(p.x, -hw, hw);
    const az = THREE.MathUtils.clamp(p.z, -hd, hd);
    const dx = Math.abs(Math.abs(ax) - hw);
    const dz = Math.abs(Math.abs(az) - hd);
    if (dx < dz) {
      return new THREE.Vector3(Math.sign(ax || 1) * hw, WORLD.TERRACE_Y + 0.24, az);
    }
    return new THREE.Vector3(ax, WORLD.TERRACE_Y + 0.24, Math.sign(az || 1) * hd);
  }

  private chooseNextUndergroundNode(ant: AntAgent, ascending: boolean): number {
    const col = this.dirtWorld.colonies[ant.speciesId];
    const current = col.nodes[ant.toNodeId];
    if (!current || current.neighbors.length === 0) return 0;

    const targetGoalId = ascending
      ? ant.homeExitNodeId
      : ant.carryingCategory
      ? col.specialtyNodeId
      : col.queenNodeId;
    const goalNode = col.nodes[targetGoalId] ?? col.nodes[0];

    let bestId = current.neighbors[0];
    let bestScore = Infinity;

    for (const nId of current.neighbors) {
      const nb = col.nodes[nId];
      if (!nb) continue;
      const dist = Math.hypot(nb.u - goalNode.u, nb.v - goalNode.v);
      const backPenalty = nId === ant.fromNodeId && current.neighbors.length > 1 ? 2.6 : 0;
      const noise = Math.random() * 0.65;
      const score = dist + backPenalty + noise;
      if (score < bestScore) {
        bestScore = score;
        bestId = nId;
      }
    }
    return bestId;
  }

  private getFloorHeightAt(x: number, z: number): number {
    const insideGround =
      Math.abs(x) < WORLD.GROUND_W / 2 + 0.28 &&
      Math.abs(z) < WORLD.GROUND_D / 2 + 0.28;
    return insideGround ? WORLD.TERRACE_Y + 0.27 : WORLD.TERRACE_Y + 0.04;
  }

  private stepUnderground(ant: AntAgent, sp: SpeciesConfig, dt: number): void {
    const col = this.dirtWorld.colonies[ant.speciesId];
    const fromN = col.nodes[ant.fromNodeId] ?? col.nodes[0];
    const toN = col.nodes[ant.toNodeId] ?? col.nodes[0];

    if (ant.state === 'EXCAVATE') {
      ant.stateTimer -= dt;
      ant.stridePhase += dt * 16;
      if (ant.stateTimer <= 0) {
        const carvedPos = this.dirtWorld.carveNewTunnel(ant.speciesId, ant.toNodeId);
        if (carvedPos) {
          this.crumbs.emitBurst(carvedPos, 0x5c3c20, 5, true);
          this.recentDigs++;
        }
        ant.state = 'TUNNEL_ASCEND';
      }
      return;
    }

    if (ant.state === 'REST') {
      ant.stateTimer -= dt;
      ant.energy = Math.min(1, ant.energy + dt * 0.25);
      if (ant.stateTimer <= 0 || ant.energy > 0.92) {
        ant.state = 'TUNNEL_ASCEND';
      }
      return;
    }

    const segDist = Math.max(0.25, fromN.worldPos.distanceTo(toN.worldPos));
    const speed = sp.speed * 0.78 * this.env.activityFactor;
    ant.edgeT += (speed * dt) / segDist;
    ant.stridePhase += dt * speed * 14;

    if (ant.edgeT >= 1.0) {
      ant.edgeT = 0;
      ant.pos.copy(toN.worldPos);

      // Reached an exit shaft while ascending -> emerge onto terrace!
      if (ant.state === 'TUNNEL_ASCEND' && toN.kind === 'exit') {
        ant.underground = false;
        const portal = this.dirtWorld.exitPortals.find(
          (p) => p.speciesId === ant.speciesId && p.nodeId === toN.id
        );
        if (portal) {
          ant.pos.copy(portal.worldPos);
          ant.homePortalPos.copy(portal.worldPos);
        } else {
          ant.pos.y = WORLD.TERRACE_Y + 0.04;
        }
        ant.up.set(0, 1, 0);
        ant.heading = Math.atan2(-ant.pos.x, -ant.pos.z) + (Math.random() - 0.5) * 0.9;
        ant.state = 'FORAGE_WANDER';
        return;
      }

      // Reached specialty chamber or queen chamber while descending -> deliver food!
      if (
        ant.state === 'TUNNEL_DESCEND' &&
        (toN.kind === 'specialty' || toN.kind === 'queen' || toN.kind === 'brood')
      ) {
        if (ant.carryingCategory) {
          this.foodStores[ant.speciesId] += ant.carryingNutrition * sp.loadCapacity;
          ant.carryingCategory = null;
          ant.carryingNutrition = 0;
          ant.energy = Math.min(1, ant.energy + 0.35);

          // Evolutionary reinforcement: successful haul nudges colony trail & vector weights!
          this.evolvedTrailSens[ant.speciesId] = THREE.MathUtils.clamp(
            this.evolvedTrailSens[ant.speciesId] + 0.004,
            0.7,
            2.2
          );
          if (ant.vectorHits > 0) {
            this.evolvedVectorRel[ant.speciesId] = THREE.MathUtils.clamp(
              this.evolvedVectorRel[ant.speciesId] + 0.003,
              0.2,
              0.92
            );
          }

          // Check Queen brood hatching milestone!
          this.maybeHatchNewWorker(ant.speciesId);
        }

        // Excavators occasionally dig a brand-new visible cutaway tunnel branch!
        if (
          (ant.role === 'excavator' || sp.key === 'carpenter') &&
          Math.random() < 0.24 * sp.digRate &&
          col.nodes.length < 34
        ) {
          ant.state = 'EXCAVATE';
          ant.stateTimer = 1.1 + Math.random() * 1.1;
          return;
        }

        if (ant.energy < 0.55) {
          ant.state = 'REST';
          ant.stateTimer = 1.2 + Math.random() * 1.5;
          return;
        }

        ant.state = 'TUNNEL_ASCEND';
      }

      // Pick next node along underground graph
      const nextId = this.chooseNextUndergroundNode(ant, ant.state === 'TUNNEL_ASCEND');
      ant.fromNodeId = ant.toNodeId;
      ant.toNodeId = nextId;
    }

    const a = col.nodes[ant.fromNodeId] ?? col.nodes[0];
    const b = col.nodes[ant.toNodeId] ?? col.nodes[0];
    ant.pos.lerpVectors(a.worldPos, b.worldPos, Math.min(1, ant.edgeT));
    ant.vel.subVectors(b.worldPos, a.worldPos).normalize().multiplyScalar(speed);
    ant.up.copy(col.surfaceNormal);
  }

  private maybeHatchNewWorker(speciesId: number): void {
    const pop = this.ants.filter((a) => a.speciesId === speciesId).length;
    if (pop >= this.maxPerColony) return;
    if (this.foodStores[speciesId] < this.birthThreshold[speciesId]) return;

    this.birthThreshold[speciesId] += 14 + pop * 0.06;
    const col = this.dirtWorld.colonies[speciesId];
    this.createAnt(speciesId, true, col.broodNodeId);
    this.births[speciesId]++;
    this.bodyMesh.count = this.ants.length;
    this.legsMesh.count = this.ants.length;
    this.carryMesh.count = this.ants.length;
  }

  private stepSurfaceAndMansion(ant: AntAgent, sp: SpeciesConfig, dt: number): void {
    const speed = sp.speed * this.env.activityFactor * (ant.carryingCategory ? 0.86 : 1.0);
    ant.energy = Math.max(0.15, ant.energy - dt * 0.008);

    // SKIRMISH state (brief rival encounter)
    if (ant.state === 'SKIRMISH') {
      ant.stateTimer -= dt;
      ant.heading += dt * 9.5;
      ant.stridePhase += dt * 24;
      ant.pos.x += Math.sin(ant.heading) * speed * 0.25 * dt;
      ant.pos.z += Math.cos(ant.heading) * speed * 0.25 * dt;
      this.pheromones.depositAlarm(ant.pos.x, ant.pos.z, dt * 0.6);
      if (ant.stateTimer <= 0) {
        ant.state = ant.carryingCategory ? 'CARRY_RETURN' : 'FORAGE_WANDER';
      }
      return;
    }

    // DEVOUR state: chew candy / frosting / gingerbread, spawn crumbs!
    if (ant.state === 'DEVOUR') {
      ant.stateTimer -= dt;
      ant.stridePhase += dt * 18;
      const target = ant.targetEdible;
      if (!target || target.destroyed) {
        ant.targetEdible = null;
        ant.state = 'FORAGE_WANDER';
        return;
      }

      // Slight chewing wiggle on target surface
      ant.heading += Math.sin(this.simTime * 22 + ant.id) * 0.08;

      if (ant.stateTimer <= 0) {
        const biteDmg = 0.022 * sp.biteRate * (target.structural ? (sp.key === 'carpenter' ? 1.4 : 0.35) : 1.0);
        const destroyed = this.mansion.damageEdible(target, biteDmg);
        this.bitesTaken[ant.speciesId]++;
        this.recentChews++;

        // Spawn matching colorful falling crumbs!
        this.crumbs.emitBurst(target.worldPos, target.crumbColorHex, destroyed ? 8 : 2, false);

        // Ant clamps crumb in its mandibles!
        ant.carryingCategory = target.category;
        ant.carryingColorHex = target.crumbColorHex;
        ant.carryingNutrition = target.nutrition;
        ant.rewardSignal = 0.96;

        // Immediately record high-reward discovery in 64-dim Vectorize memory!
        const emb = encodeAntEmbedding(
          target.worldPos,
          ant.vel,
          ant.speciesId,
          ROLE_LIST.indexOf(ant.role),
          STATE_LIST.indexOf('DEVOUR'),
          ant.energy,
          true,
          1.0,
          0.98
        );
        this.vectorMemory.upsert(`find-${ant.speciesId}-${target.id}-${ant.id % 12}`, emb, {
          speciesId: ant.speciesId,
          colony: sp.key,
          role: ant.role,
          state: 'DEVOUR',
          carrying: target.category,
          energy: ant.energy,
          reward: 0.98,
          x: target.worldPos.x,
          y: target.worldPos.y,
          z: target.worldPos.z,
          ts: Date.now(),
        });

        // Switch to CARRY_RETURN (climb down first if elevated!)
        ant.climbStage = ant.pos.y > WORLD.TERRACE_Y + 0.65 ? 1 : 0;
        ant.state = 'CARRY_RETURN';
      }
      return;
    }

    // CLIMB_TARGET state: approach wall/stair foot, then climb seamlessly to candy!
    if (ant.state === 'CLIMB_TARGET') {
      const target = ant.targetEdible;
      if (!target || target.destroyed) {
        ant.targetEdible = null;
        ant.state = 'FORAGE_WANDER';
        return;
      }

      const dest = ant.climbStage === 1 ? ant.climbAnchor : target.worldPos;
      this.tmpVecA.subVectors(dest, ant.pos);
      const dist = this.tmpVecA.length();

      if (dist < 0.28) {
        if (ant.climbStage === 1) {
          ant.climbStage = 2;
        } else {
          // Arrived right on the candy/frosting/wall!
          ant.state = 'DEVOUR';
          ant.stateTimer = 0.85 + Math.random() * 0.95;
          ant.up.copy(target.normal);
          return;
        }
      } else {
        this.tmpVecA.divideScalar(dist);
        const climbSpeed = ant.climbStage === 2 ? speed * 0.82 : speed * 1.05;
        ant.vel.copy(this.tmpVecA).multiplyScalar(climbSpeed);
        ant.pos.addScaledVector(ant.vel, dt);
        ant.stridePhase += dt * climbSpeed * 15;
        ant.heading = Math.atan2(ant.vel.x, ant.vel.z);

        // Smoothly tilt ant's up vector onto vertical walls / roof slopes!
        if (ant.climbStage === 2 && ant.pos.y > WORLD.TERRACE_Y + 0.45) {
          ant.up.lerp(target.normal, Math.min(1, dt * 8)).normalize();
        } else {
          ant.up.lerp(this.tmpVecB.set(0, 1, 0), Math.min(1, dt * 8)).normalize();
          ant.pos.y = this.getFloorHeightAt(ant.pos.x, ant.pos.z);
        }
      }
      return;
    }

    // CARRY_RETURN state: haul candy crumb down to home portal while laying glowing pheromone trail!
    if (ant.state === 'CARRY_RETURN') {
      // Lay strong species pheromone trail on the terrace/mansion floor
      this.pheromones.depositFood(
        ant.speciesId,
        ant.pos.x,
        ant.pos.z,
        dt * 0.48 * sp.trailStrength
      );

      const dest = ant.climbStage === 1 ? ant.climbAnchor : ant.homePortalPos;
      this.tmpVecA.subVectors(dest, ant.pos);
      const dist = this.tmpVecA.length();

      if (dist < 0.34) {
        if (ant.climbStage === 1) {
          ant.climbStage = 0;
          ant.up.set(0, 1, 0);
        } else {
          // Re-enter colony's underground cutaway shaft!
          const col = this.dirtWorld.colonies[ant.speciesId];
          ant.underground = true;
          ant.fromNodeId = ant.homeExitNodeId;
          ant.toNodeId = col.nodes[ant.homeExitNodeId]?.neighbors[0] ?? 0;
          ant.edgeT = 0;
          ant.state = 'TUNNEL_DESCEND';
          return;
        }
      } else {
        this.tmpVecA.divideScalar(dist);
        ant.vel.copy(this.tmpVecA).multiplyScalar(speed);
        ant.pos.addScaledVector(ant.vel, dt);
        ant.stridePhase += dt * speed * 15;
        ant.heading = Math.atan2(ant.vel.x, ant.vel.z);

        if (ant.climbStage === 0) {
          ant.pos.y = this.getFloorHeightAt(ant.pos.x, ant.pos.z);
          ant.up.lerp(this.tmpVecB.set(0, 1, 0), Math.min(1, dt * 10)).normalize();
        }
      }
      return;
    }

    // FORAGE_WANDER & TRAIL_FOLLOW states (Hybrid Braitenberg + Vectorize Retrieval Brain!)
    const reading = this.pheromones.sampleBraitenberg(
      ant.speciesId,
      ant.pos.x,
      ant.pos.z,
      ant.heading
    );
    ant.sensorLeft = reading.left;
    ant.sensorCenter = reading.center;
    ant.sensorRight = reading.right;

    const sens = this.evolvedTrailSens[ant.speciesId];
    const trailMag = reading.left + reading.center + reading.right;

    if (trailMag > 0.04) {
      ant.state = 'TRAIL_FOLLOW';
      const steer = (reading.left - reading.right) * 4.4 * sens;
      ant.heading += steer * dt + (Math.random() - 0.5) * 0.9 * dt;
    } else {
      ant.state = 'FORAGE_WANDER';
      // Gently bias toward the mansion center & open rooms so ants actively swarm inside!
      const toCenterAngle = Math.atan2(-ant.pos.x, -ant.pos.z);
      let angleDiff = toCenterAngle - ant.heading;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      ant.heading += angleDiff * 0.55 * dt + (Math.random() - 0.5) * 2.8 * dt;
    }

    // Retrieval-Augmented Brain: periodically query 64-dim Vectorize memory for high-reward candy coords!
    ant.queryCooldown -= dt;
    if (ant.queryCooldown <= 0) {
      ant.queryCooldown = 1.6 + Math.random() * 2.4;
      const vectorRel = this.evolvedVectorRel[ant.speciesId];

      let recalledPos: THREE.Vector3 | undefined;
      if (Math.random() < vectorRel) {
        const qVec = encodeAntEmbedding(
          ant.pos,
          ant.vel,
          ant.speciesId,
          ROLE_LIST.indexOf(ant.role),
          STATE_LIST.indexOf(ant.state),
          ant.energy,
          false,
          trailMag,
          0.95
        );
        const matches = this.vectorMemory.queryNearestSuccessful(ant.speciesId, qVec, 3, 0.7);
        if (matches.length > 0) {
          const best = matches[0];
          ant.vectorHits++;
          ant.lastVectorScore = best.score;
          recalledPos = new THREE.Vector3(best.metadata.x, best.metadata.y, best.metadata.z);
          ant.lastVectorTarget = recalledPos.clone();
        }
      }

      // Lock onto a nearby edible candy / frosting / room treat!
      const chosen = this.pickBestEdibleForAnt(ant, recalledPos);
      if (chosen) {
        ant.targetEdible = chosen;
        ant.climbAnchor.copy(this.computeClimbAnchor(chosen));
        ant.climbStage = chosen.worldPos.y > WORLD.TERRACE_Y + 0.65 ? 1 : 0;
        ant.state = 'CLIMB_TARGET';
        return;
      }
    }

    // Advance smoothly across terrace & interior rooms
    ant.vel.set(Math.sin(ant.heading) * speed, 0, Math.cos(ant.heading) * speed);
    ant.pos.addScaledVector(ant.vel, dt);
    ant.stridePhase += dt * speed * 15;

    // Soft containment inside the 12x12 glass-rimmed terrace
    const bound = WORLD.BASE_SIZE / 2 - 0.28;
    if (Math.abs(ant.pos.x) > bound) {
      ant.pos.x = Math.sign(ant.pos.x) * bound;
      ant.heading = Math.atan2(-ant.pos.x, -ant.pos.z);
    }
    if (Math.abs(ant.pos.z) > bound) {
      ant.pos.z = Math.sign(ant.pos.z) * bound;
      ant.heading = Math.atan2(-ant.pos.x, -ant.pos.z);
    }

    ant.pos.y = this.getFloorHeightAt(ant.pos.x, ant.pos.z);
    ant.up.lerp(this.tmpVecB.set(0, 1, 0), Math.min(1, dt * 10)).normalize();

    // Low energy -> return home
    if (ant.energy < 0.24) {
      ant.climbStage = 0;
      ant.state = 'CARRY_RETURN';
    }
  }

  private checkInterSpeciesSkirmishes(): void {
    // Fast random-pair check among active surface ants to keep O(1) cost!
    const total = this.ants.length;
    if (total < 16) return;
    for (let k = 0; k < 28; k++) {
      const a = this.ants[Math.floor(Math.random() * total)];
      if (a.underground || a.state === 'SKIRMISH' || a.state === 'DEVOUR') continue;
      const b = this.ants[Math.floor(Math.random() * total)];
      if (b.underground || b.speciesId === a.speciesId || b.state === 'SKIRMISH') continue;
      if (a.pos.distanceToSquared(b.pos) < 0.24) {
        const aggro = Math.max(SPECIES[a.speciesId].aggression, SPECIES[b.speciesId].aggression);
        if (Math.random() < aggro * 0.65) {
          a.state = 'SKIRMISH';
          a.stateTimer = 0.65 + Math.random() * 0.55;
          b.state = 'SKIRMISH';
          b.stateTimer = 0.65 + Math.random() * 0.55;
          this.skirmishes[a.speciesId]++;
          this.skirmishes[b.speciesId]++;
        }
      }
    }
  }

  private writeInstanceMatrices(ant: AntAgent, index: number): void {
    const sp = SPECIES[ant.speciesId];
    const scale = sp.size * ant.casteScale * 1.42;

    // Build orthonormal surface-aligned basis (so ants walk cleanly up vertical walls & roof slopes!)
    this.tmpUp.copy(ant.up).normalize();
    if (ant.vel.lengthSq() > 1e-5) {
      this.tmpFwd.copy(ant.vel).normalize();
    } else {
      this.tmpFwd.set(Math.sin(ant.heading), 0, Math.cos(ant.heading));
    }

    // Orthogonalize forward against surface up normal
    this.tmpRight.crossVectors(this.tmpUp, this.tmpFwd);
    if (this.tmpRight.lengthSq() < 1e-5) {
      this.tmpRight.set(1, 0, 0).crossVectors(this.tmpUp, this.tmpRight);
    }
    this.tmpRight.normalize();
    this.tmpFwd.crossVectors(this.tmpRight, this.tmpUp).normalize();

    this.tmpMat4.makeBasis(this.tmpRight, this.tmpUp, this.tmpFwd);
    this.tmpQuat.setFromRotationMatrix(this.tmpMat4);

    // Body matrix
    this.dummy.position.copy(ant.pos);
    this.dummy.quaternion.copy(this.tmpQuat);
    this.dummy.scale.setScalar(scale);
    this.dummy.updateMatrix();
    this.bodyMesh.setMatrixAt(index, this.dummy.matrix);

    // Articulated scurrying legs matrix (subtle tripod stride pitch & roll oscillation!)
    const legBob = Math.sin(ant.stridePhase) * 0.14;
    this.legDummy.position.copy(ant.pos);
    this.legDummy.quaternion.copy(this.tmpQuat);
    this.legDummy.rotateZ(legBob);
    this.legDummy.rotateX(Math.cos(ant.stridePhase) * 0.08);
    this.legDummy.scale.setScalar(scale);
    this.legDummy.updateMatrix();
    this.legsMesh.setMatrixAt(index, this.legDummy.matrix);

    // Carried candy/frosting crumb right between mandibles
    if (ant.carryingCategory) {
      this.carryDummy.position
        .copy(ant.pos)
        .addScaledVector(this.tmpFwd, scale * 0.5)
        .addScaledVector(this.tmpUp, scale * 0.15);
      this.carryDummy.quaternion.copy(this.tmpQuat);
      this.carryDummy.scale.setScalar(scale * 2.15 * sp.loadCapacity);
      this.carryDummy.updateMatrix();
      this.carryMesh.setMatrixAt(index, this.carryDummy.matrix);
      this.tmpColor.setHex(ant.carryingColorHex);
      this.carryMesh.setColorAt(index, this.tmpColor);
    } else {
      this.carryMesh.setMatrixAt(index, this.zeroMat);
    }
  }

  private updateSelectionOverlay(): void {
    if (this.selectedAntId === null) {
      this.selectionGroup.visible = false;
      return;
    }
    const ant = this.ants[this.selectedAntId];
    if (!ant) {
      this.selectionGroup.visible = false;
      return;
    }

    this.selectionGroup.visible = true;
    const sp = SPECIES[ant.speciesId];
    (this.selectionRing.material as THREE.MeshBasicMaterial).color.setHex(sp.pheromoneHex);
    this.selectionRing.position.copy(ant.pos).addScaledVector(ant.up, 0.03);
    this.selectionRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ant.up);

    // Sensor rays + Vectorize tether
    const showRays = this.showSensorRays;
    this.leftRayLine.visible = showRays && !ant.underground;
    this.rightRayLine.visible = showRays && !ant.underground;

    if (this.leftRayLine.visible) {
      const origin = ant.pos.clone().add(new THREE.Vector3(0, 0.08, 0));
      const len = 0.72;
      const spread = 0.48;
      const lEnd = origin
        .clone()
        .add(new THREE.Vector3(Math.sin(ant.heading + spread) * len, 0.02, Math.cos(ant.heading + spread) * len));
      const rEnd = origin
        .clone()
        .add(new THREE.Vector3(Math.sin(ant.heading - spread) * len, 0.02, Math.cos(ant.heading - spread) * len));

      this.leftRayLine.geometry.setFromPoints([origin, lEnd]);
      this.rightRayLine.geometry.setFromPoints([origin, rEnd]);
      (this.leftRayLine.material as THREE.LineBasicMaterial).color.setHex(
        ant.sensorLeft > 0.06 ? 0x52ff98 : 0xffc163
      );
      (this.rightRayLine.material as THREE.LineBasicMaterial).color.setHex(
        ant.sensorRight > 0.06 ? 0x52ff98 : 0xffc163
      );
    }

    if (ant.lastVectorTarget && !ant.underground) {
      this.vectorTetherLine.visible = true;
      this.vectorTetherLine.geometry.setFromPoints([
        ant.pos.clone().add(new THREE.Vector3(0, 0.12, 0)),
        ant.lastVectorTarget,
      ]);
    } else {
      this.vectorTetherLine.visible = false;
    }
  }

  update(dt: number, simSpeed: number): void {
    const stepDt = Math.min(dt * simSpeed, 0.14);
    this.simTime += stepDt;
    this.recentChews = 0;
    this.recentDigs = 0;

    // Gentle environmental micro-climate drift
    this.env.temperatureC = 23.2 + Math.sin(this.simTime * 0.03) * 2.1;
    this.env.humidityPct = 58 + Math.cos(this.simTime * 0.022) * 8;
    this.env.activityFactor = 0.92 + ((this.env.temperatureC - 21) / 10) * 0.22;

    for (let i = 0; i < this.ants.length; i++) {
      const ant = this.ants[i];
      const sp = SPECIES[ant.speciesId];
      ant.age += stepDt * 6;

      if (ant.underground) {
        this.stepUnderground(ant, sp, stepDt);
      } else {
        this.stepSurfaceAndMansion(ant, sp, stepDt);
      }

      // Periodic Vectorize state upsert (~every 1.8s per ant)
      ant.upsertCooldown -= stepDt;
      if (ant.upsertCooldown <= 0) {
        ant.upsertCooldown = WORLD.VECTOR_UPSERT_INTERVAL_S + Math.random() * 1.4;
        const pLevel = ant.underground ? 0 : this.pheromones.sample(ant.speciesId, ant.pos.x, ant.pos.z);
        const reward = ant.carryingCategory ? 0.9 : ant.state === 'DEVOUR' ? 0.95 : Math.min(0.6, pLevel);
        const emb = encodeAntEmbedding(
          ant.pos,
          ant.vel,
          ant.speciesId,
          ROLE_LIST.indexOf(ant.role),
          STATE_LIST.indexOf(ant.state),
          ant.energy,
          Boolean(ant.carryingCategory),
          pLevel,
          reward
        );
        this.vectorMemory.upsert(`ant-${ant.speciesId}-${ant.id}`, emb, {
          speciesId: ant.speciesId,
          colony: sp.key,
          role: ant.role,
          state: ant.state,
          carrying: ant.carryingCategory || '',
          energy: Number(ant.energy.toFixed(2)),
          reward: Number(reward.toFixed(2)),
          x: Number(ant.pos.x.toFixed(2)),
          y: Number(ant.pos.y.toFixed(2)),
          z: Number(ant.pos.z.toFixed(2)),
          ts: Date.now(),
        });
      }

      this.writeInstanceMatrices(ant, i);
    }

    this.bodyMesh.instanceMatrix.needsUpdate = true;
    this.legsMesh.instanceMatrix.needsUpdate = true;
    this.carryMesh.instanceMatrix.needsUpdate = true;
    if (this.carryMesh.instanceColor) this.carryMesh.instanceColor.needsUpdate = true;

    this.skirmishCheckTimer += stepDt;
    if (this.skirmishCheckTimer > 0.35) {
      this.skirmishCheckTimer = 0;
      this.checkInterSpeciesSkirmishes();
    }

    this.dirtWorld.updateVisuals(this.simTime, this.foodStores);
    this.updateSelectionOverlay();
    void this.vectorMemory.flushRemoteBatch();
  }

  getSelectedAnt(): AntAgent | null {
    if (this.selectedAntId === null) return null;
    return this.ants[this.selectedAntId] ?? null;
  }

  getColonyMetrics(): ColonyMetrics[] {
    const pops = [0, 0, 0, 0];
    for (const a of this.ants) pops[a.speciesId]++;
    const pheroTotals = this.pheromones.getColonyStrengths();

    return SPECIES.map((sp, i) => ({
      speciesId: i,
      name: sp.name,
      population: pops[i],
      foodStored: this.foodStores[i],
      bitesTaken: this.bitesTaken[i],
      tunnelsCarved: this.dirtWorld.colonies[i].carvedCount,
      skirmishes: this.skirmishes[i],
      births: this.births[i],
      evolvedTrailSens: this.evolvedTrailSens[i],
      evolvedVectorReliance: this.evolvedVectorRel[i],
      pheromoneTotal: pheroTotals[i],
    }));
  }

  resetSimulation(antsPerColony: number): void {
    this.foodStores = [0, 0, 0, 0];
    this.bitesTaken = [0, 0, 0, 0];
    this.skirmishes = [0, 0, 0, 0];
    this.births = [0, 0, 0, 0];
    this.birthThreshold = [10, 10, 10, 10];
    this.selectedAntId = null;
    this.dirtWorld.resetTunnels();
    this.mansion.rebuild();
    this.pheromones.clear();
    this.crumbs.clear();
    this.vectorMemory.clear();
    for (let i = 0; i < this.maxTotalAnts; i++) {
      this.bodyMesh.setMatrixAt(i, this.zeroMat);
      this.legsMesh.setMatrixAt(i, this.zeroMat);
      this.carryMesh.setMatrixAt(i, this.zeroMat);
    }
    this.spawnInitialColonies(antsPerColony);
  }
}
