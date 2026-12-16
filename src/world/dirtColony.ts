import * as THREE from 'three';
import { SPECIES, ColonySide } from '../config/species';
import { WORLD } from '../config/worldConfig';
import { ProceduralTexturePack } from '../textures/pbrTextures';

export interface TunnelNode {
  id: number;
  u: number;          // Horizontal coordinate along cutaway face (-5.4..+5.4)
  v: number;          // Vertical coordinate (0.35..3.60)
  radius: number;     // Tunnel or chamber radius
  kind: 'tunnel' | 'queen' | 'specialty' | 'brood' | 'exit' | 'carved';
  neighbors: number[];
  worldPos: THREE.Vector3; // 3D world position inside the carved cutaway cavity
}

export interface TunnelEdge {
  a: number;
  b: number;
  width: number;
}

export interface ColonyUnderground {
  speciesId: number;
  side: ColonySide;
  nodes: TunnelNode[];
  edges: TunnelEdge[];
  exitNodeIds: number[];
  queenNodeId: number;
  specialtyNodeId: number;
  broodNodeId: number;
  carvedCount: number;
  excavatedVolume: number;
  surfaceNormal: THREE.Vector3;
  // Mutable displaced face geometry for real-time digging!
  faceMesh: THREE.Mesh;
  faceGeo: THREE.PlaneGeometry;
  basePositions: Float32Array;
  queenGroup: THREE.Group;
  broodGroup: THREE.Group;
  granaryMesh: THREE.Mesh;
  foodStoredVisual: number;
}

export interface DirtColonyWorld {
  group: THREE.Group;
  colonies: ColonyUnderground[];
  exitPortals: { speciesId: number; worldPos: THREE.Vector3; nodeId: number }[];
  carveNewTunnel(speciesId: number, fromNodeId?: number): THREE.Vector3 | null;
  updateVisuals(time: number, foodStores: number[]): void;
  resetTunnels(): void;
}

const SEG_U = 84;
const SEG_V = 28;
const FACE_HALF_W = WORLD.BASE_SIZE / 2 - 0.04; // 5.96
const FACE_H = WORLD.DIRT_HEIGHT;                // 3.60

function localUVToWorld(side: ColonySide, u: number, v: number, depthInset: number): THREE.Vector3 {
  const outer = FACE_HALF_W - depthInset;
  switch (side) {
    case 'north':
      return new THREE.Vector3(-u, v, -outer);
    case 'south':
      return new THREE.Vector3(u, v, outer);
    case 'west':
      return new THREE.Vector3(-outer, v, u);
    case 'east':
      return new THREE.Vector3(outer, v, -u);
  }
}

function getSideNormal(side: ColonySide): THREE.Vector3 {
  switch (side) {
    case 'north': return new THREE.Vector3(0, 0, -1);
    case 'south': return new THREE.Vector3(0, 0, 1);
    case 'west': return new THREE.Vector3(-1, 0, 0);
    case 'east': return new THREE.Vector3(1, 0, 0);
  }
}

function getSideRotationY(side: ColonySide): number {
  switch (side) {
    case 'north': return Math.PI;
    case 'south': return 0;
    case 'west': return -Math.PI / 2;
    case 'east': return Math.PI / 2;
  }
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return dx * dx + dy * dy;
}

function buildInitialGraph(speciesId: number, side: ColonySide): {
  nodes: TunnelNode[];
  edges: TunnelEdge[];
  exitNodeIds: number[];
  queenNodeId: number;
  specialtyNodeId: number;
  broodNodeId: number;
} {
  // Subtle species-specific organic variations so all 4 cutaway sides feel unique & alive
  const mirror = speciesId % 2 === 0 ? 1 : -1;
  const shift = (speciesId - 1.5) * 0.22;

  const rawNodes: Array<{ u: number; v: number; radius: number; kind: TunnelNode['kind'] }> = [
    // 0: Main central hub junction
    { u: 0.0 + shift, v: 2.15, radius: 0.34, kind: 'tunnel' },
    // 1: Queen's Royal Chamber (large vaulted cavern)
    { u: -2.4 * mirror, v: 0.92, radius: 0.68, kind: 'queen' },
    // 2: Brood Nursery Chamber
    { u: 0.35 * mirror, v: 1.05, radius: 0.56, kind: 'brood' },
    // 3: Specialty Chamber (Fungus Garden / Granary / Carved Gallery / Warm Nest)
    { u: 2.85 * mirror, v: 1.28, radius: 0.66, kind: 'specialty' },
    // 4: Left mid junction
    { u: -2.85 * mirror, v: 2.25, radius: 0.30, kind: 'tunnel' },
    // 5: Right mid junction
    { u: 2.65 * mirror, v: 2.38, radius: 0.30, kind: 'tunnel' },
    // 6: Deep outer side chamber (left)
    { u: -4.45 * mirror, v: 1.55, radius: 0.44, kind: 'tunnel' },
    // 7: Deep outer side chamber (right)
    { u: 4.35 * mirror, v: 1.85, radius: 0.42, kind: 'tunnel' },
    // 8: Left exit shaft opening onto terrace
    { u: -3.25 * mirror, v: FACE_H, radius: 0.26, kind: 'exit' },
    // 9: Center exit shaft opening toward mansion entrance
    { u: 0.15 * mirror, v: FACE_H, radius: 0.28, kind: 'exit' },
    // 10: Right exit shaft opening onto terrace
    { u: 3.15 * mirror, v: FACE_H, radius: 0.26, kind: 'exit' },
    // 11: Mid-left connecting elbow
    { u: -1.35 * mirror, v: 1.65, radius: 0.28, kind: 'tunnel' },
    // 12: Mid-right connecting elbow
    { u: 1.55 * mirror, v: 1.82, radius: 0.28, kind: 'tunnel' },
  ];

  const rawEdges: Array<[number, number, number]> = [
    [1, 11, 0.24],
    [11, 0, 0.24],
    [11, 2, 0.24],
    [2, 12, 0.24],
    [12, 0, 0.24],
    [12, 3, 0.26],
    [1, 4, 0.24],
    [4, 6, 0.24],
    [4, 0, 0.23],
    [4, 8, 0.23],
    [0, 9, 0.25],
    [0, 5, 0.23],
    [5, 3, 0.25],
    [5, 7, 0.23],
    [5, 10, 0.23],
  ];

  const nodes: TunnelNode[] = rawNodes.map((n, idx) => ({
    id: idx,
    u: n.u,
    v: n.v,
    radius: n.radius,
    kind: n.kind,
    neighbors: [],
    worldPos: localUVToWorld(side, n.u, n.v, n.kind === 'exit' ? 0.24 : 0.34),
  }));

  const edges: TunnelEdge[] = rawEdges.map(([a, b, width]) => {
    nodes[a].neighbors.push(b);
    nodes[b].neighbors.push(a);
    return { a, b, width };
  });

  return {
    nodes,
    edges,
    exitNodeIds: [8, 9, 10],
    queenNodeId: 1,
    broodNodeId: 2,
    specialtyNodeId: 3,
  };
}

function carveFaceGeometry(colony: ColonyUnderground): void {
  const pos = colony.faceGeo.attributes.position as THREE.BufferAttribute;
  let colorAttr = colony.faceGeo.attributes.color as THREE.BufferAttribute | undefined;
  if (!colorAttr) {
    colorAttr = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
    colony.faceGeo.setAttribute('color', colorAttr);
  }

  const base = colony.basePositions;
  const nodes = colony.nodes;
  const edges = colony.edges;
  const cOuter = new THREE.Color(0xffffff);
  const cRim = new THREE.Color(0xb68a62);
  const cCavity = new THREE.Color(0x462b17);
  const cChamber = new THREE.Color(0x3a2212);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const u = base[i * 3];           // -FACE_HALF_W .. +FACE_HALF_W
    const yLocal = base[i * 3 + 1];  // -FACE_H/2 .. +FACE_H/2
    const v = yLocal + FACE_H / 2;   // 0 .. FACE_H

    let carve = 0;
    let isChamber = false;

    for (let nIdx = 0; nIdx < nodes.length; nIdx++) {
      const n = nodes[nIdx];
      const du = u - n.u;
      const dv = (v - n.v) * (n.kind === 'queen' || n.kind === 'specialty' || n.kind === 'brood' ? 1.25 : 1.0);
      const dSq = du * du + dv * dv;
      const rOuter = n.radius + 0.16;
      if (dSq < rOuter * rOuter) {
        const d = Math.sqrt(dSq);
        const factor = Math.max(0, 1 - d / rOuter);
        const smooth = factor * factor * (3 - 2 * factor);
        const depth = (n.kind === 'queen' || n.kind === 'specialty' || n.kind === 'brood') ? 0.88 : 0.62;
        if (smooth * depth > carve) {
          carve = smooth * depth;
          isChamber = n.kind === 'queen' || n.kind === 'specialty' || n.kind === 'brood';
        }
      }
    }

    for (let eIdx = 0; eIdx < edges.length; eIdx++) {
      const e = edges[eIdx];
      const a = nodes[e.a];
      const b = nodes[e.b];
      const dSq = pointToSegmentDistSq(u, v, a.u, a.v, b.u, b.v);
      const rOuter = e.width + 0.13;
      if (dSq < rOuter * rOuter) {
        const d = Math.sqrt(dSq);
        const factor = Math.max(0, 1 - d / rOuter);
        const smooth = factor * factor * (3 - 2 * factor);
        const depth = 0.56;
        if (smooth * depth > carve) {
          carve = smooth * depth;
        }
      }
    }

    // Subtle natural soil roughness ripple along uncut surface
    const noise =
      Math.sin(u * 3.1 + colony.speciesId * 1.7) * Math.cos(v * 4.3) * 0.014 +
      Math.sin(u * 9.3 + v * 7.1) * 0.006;

    // Push vertices inward (-Z in plane local space) to carve 3D cavities behind the acrylic glass
    pos.setZ(i, -carve + noise);

    if (carve > 0.08) {
      const t = Math.min(1, carve / 0.65);
      tmp.copy(cRim).lerp(isChamber ? cChamber : cCavity, t);
    } else {
      tmp.copy(cOuter);
    }
    colorAttr.setXYZ(i, tmp.r, tmp.g, tmp.b);
  }

  pos.needsUpdate = true;
  colorAttr.needsUpdate = true;
  colony.faceGeo.computeVertexNormals();
}

function createQueenMesh(chitinHex: number, accentHex: number): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: chitinHex,
    roughness: 0.28,
    metalness: 0.22,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    roughness: 0.32,
    metalness: 0.18,
  });

  // Prominent royal gaster (abdomen)
  const gaster = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), mat);
  gaster.scale.set(0.95, 0.85, 1.55);
  gaster.position.set(0, 0, -0.22);
  g.add(gaster);

  // Subtle gaster accent band
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 6, 16), accMat);
  band.position.set(0, 0, -0.21);
  g.add(band);

  // Enlarged arched thorax
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 10), mat);
  thorax.scale.set(0.9, 0.95, 1.3);
  thorax.position.set(0, 0.03, 0.08);
  g.add(thorax);

  // Head + antennae
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), mat);
  head.position.set(0, 0.01, 0.27);
  g.add(head);

  const antGeo = new THREE.CylinderGeometry(0.008, 0.006, 0.16, 5);
  for (const s of [-1, 1]) {
    const ant = new THREE.Mesh(antGeo, accMat);
    ant.position.set(s * 0.055, 0.05, 0.36);
    ant.rotation.set(0.75, 0, -s * 0.45);
    g.add(ant);
  }

  return g;
}

function createBroodCluster(): THREE.Group {
  const g = new THREE.Group();
  const eggMat = new THREE.MeshStandardMaterial({
    color: 0xfff5dc,
    roughness: 0.35,
    metalness: 0.05,
    emissive: 0x3b2a14,
    emissiveIntensity: 0.25,
  });
  const eggGeo = new THREE.SphereGeometry(0.055, 8, 6);
  for (let i = 0; i < 11; i++) {
    const egg = new THREE.Mesh(eggGeo, eggMat);
    const a = (i / 11) * Math.PI * 2;
    const r = (i % 3) * 0.085;
    egg.position.set(Math.cos(a) * r, (i % 2) * 0.045 - 0.08, Math.sin(a) * r * 0.5);
    egg.scale.set(1.4, 0.85, 0.85);
    egg.rotation.z = a * 0.5;
    g.add(egg);
  }
  return g;
}

export function createDirtColonyWorld(textures: ProceduralTexturePack): DirtColonyWorld {
  const group = new THREE.Group();
  group.name = 'DirtColonyTerrarium';

  // 1. Museum Dark Walnut Display Plinth (13.4 × 0.55 × 13.4 below y=0)
  const plinthMat = new THREE.MeshStandardMaterial({
    map: textures.walnutMap,
    roughness: 0.42,
    metalness: 0.08,
  });
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD.BASE_SIZE + 1.35, WORLD.PLINTH_HEIGHT, WORLD.BASE_SIZE + 1.35),
    plinthMat
  );
  plinth.position.y = -WORLD.PLINTH_HEIGHT / 2;
  plinth.receiveShadow = true;
  plinth.castShadow = true;
  group.add(plinth);

  // Subtle brass bevel trim collar around plinth top
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0x9b7a44,
    roughness: 0.32,
    metalness: 0.78,
  });
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD.BASE_SIZE + 0.36, 0.1, WORLD.BASE_SIZE + 0.36),
    brassMat
  );
  collar.position.y = 0.04;
  collar.receiveShadow = true;
  group.add(collar);

  // 2. Inner Solid Core Soil Block (kept behind the deepest 0.9" carved chambers so it never pokes through!)
  const innerCoreMat = new THREE.MeshStandardMaterial({
    color: 0x2e1a0d,
    roughness: 0.96,
    metalness: 0.0,
  });
  const innerCore = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD.BASE_SIZE - 2.45, WORLD.DIRT_HEIGHT - 0.04, WORLD.BASE_SIZE - 2.45),
    innerCoreMat
  );
  innerCore.position.y = WORLD.DIRT_HEIGHT / 2;
  innerCore.receiveShadow = true;
  group.add(innerCore);

  // 3. Top Soil Terrace Deck (y = 3.60) where the Gingerbread Mansion rests
  const topSoilMat = new THREE.MeshStandardMaterial({
    map: textures.soilTopMap,
    bumpMap: textures.soilBump,
    bumpScale: 0.05,
    roughness: 0.9,
    metalness: 0.02,
  });
  const terrace = new THREE.Mesh(
    new THREE.BoxGeometry(WORLD.BASE_SIZE - 0.06, 0.12, WORLD.BASE_SIZE - 0.06),
    topSoilMat
  );
  terrace.position.y = WORLD.DIRT_HEIGHT - 0.06;
  terrace.receiveShadow = true;
  terrace.castShadow = true;
  group.add(terrace);

  // 4. Four-Sided Sculpted 3D Cutaway Dirt Faces + Specialty Chambers + Queens + Brood
  const faceMat = new THREE.MeshStandardMaterial({
    map: textures.soilMap,
    bumpMap: textures.soilBump,
    bumpScale: 0.09,
    roughness: 0.92,
    metalness: 0.02,
    vertexColors: true,
  });

  const colonies: ColonyUnderground[] = [];
  const exitPortals: DirtColonyWorld['exitPortals'] = [];

  for (const sp of SPECIES) {
    const graph = buildInitialGraph(sp.id, sp.side);
    const faceGeo = new THREE.PlaneGeometry(FACE_HALF_W * 2, FACE_H, SEG_U, SEG_V);
    const basePositions = new Float32Array((faceGeo.attributes.position as THREE.BufferAttribute).array);

    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.receiveShadow = true;
    faceMesh.castShadow = false;
    const rotY = getSideRotationY(sp.side);
    const normal = getSideNormal(sp.side);
    faceMesh.position.set(
      normal.x * FACE_HALF_W,
      FACE_H / 2,
      normal.z * FACE_HALF_W
    );
    faceMesh.rotation.y = rotY;
    group.add(faceMesh);

    // Queen inside royal chamber
    const queenNode = graph.nodes[graph.queenNodeId];
    const queenGroup = createQueenMesh(sp.chitinHex, sp.chitinAccentHex);
    queenGroup.position.copy(localUVToWorld(sp.side, queenNode.u, queenNode.v - 0.12, 0.44));
    queenGroup.rotation.y = rotY + Math.PI / 2;
    group.add(queenGroup);

    // Brood cluster inside nursery chamber
    const broodNode = graph.nodes[graph.broodNodeId];
    const broodGroup = createBroodCluster();
    broodGroup.position.copy(localUVToWorld(sp.side, broodNode.u, broodNode.v - 0.16, 0.42));
    broodGroup.rotation.y = rotY;
    group.add(broodGroup);

    // Specialty chamber visual (Fungus Garden / Granary / Wood Gallery / Warm Brood)
    const specNode = graph.nodes[graph.specialtyNodeId];
    const specMat = new THREE.MeshStandardMaterial({
      color: sp.chamberTintHex,
      roughness: sp.key === 'leafcutter' ? 0.72 : 0.45,
      metalness: sp.key === 'harvester' ? 0.18 : 0.04,
      emissive: sp.chamberTintHex,
      emissiveIntensity: sp.key === 'leafcutter' ? 0.24 : 0.1,
    });
    const granaryMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), specMat);
    granaryMesh.scale.set(1.25, 0.72, 0.52);
    granaryMesh.position.copy(localUVToWorld(sp.side, specNode.u, specNode.v - 0.14, 0.45));
    granaryMesh.rotation.y = rotY;
    group.add(granaryMesh);

    // Topsoil anthill entrance craters around each exit portal
    const moundMat = new THREE.MeshStandardMaterial({
      color: 0x624022,
      roughness: 0.94,
    });
    const holeMat = new THREE.MeshBasicMaterial({ color: 0x120904 });
    for (const exitId of graph.exitNodeIds) {
      const ex = graph.nodes[exitId];
      // Shift portal slightly inward onto the terrace surface so ants emerge cleanly
      const portalPos = localUVToWorld(sp.side, ex.u, WORLD.TERRACE_Y + 0.02, 0.42);
      exitPortals.push({ speciesId: sp.id, worldPos: portalPos, nodeId: exitId });

      const mound = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.085, 7, 16), moundMat);
      mound.rotation.x = Math.PI / 2;
      mound.position.set(portalPos.x, WORLD.TERRACE_Y + 0.03, portalPos.z);
      mound.receiveShadow = true;
      group.add(mound);

      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), holeMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(portalPos.x, WORLD.TERRACE_Y + 0.04, portalPos.z);
      group.add(hole);
    }

    const colony: ColonyUnderground = {
      speciesId: sp.id,
      side: sp.side,
      nodes: graph.nodes,
      edges: graph.edges,
      exitNodeIds: graph.exitNodeIds,
      queenNodeId: graph.queenNodeId,
      specialtyNodeId: graph.specialtyNodeId,
      broodNodeId: graph.broodNodeId,
      carvedCount: 0,
      excavatedVolume: 2.4,
      surfaceNormal: normal,
      faceMesh,
      faceGeo,
      basePositions,
      queenGroup,
      broodGroup,
      granaryMesh,
      foodStoredVisual: 0,
    };

    carveFaceGeometry(colony);
    colonies.push(colony);
  }

  // 5. Ultra-Clear Cutaway Glass Terrarium Walls + Slim Bronze Corner Frame
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf6ff,
    transparent: true,
    opacity: 0.11,
    roughness: 0.05,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.9,
    depthWrite: false,
  });

  const glassOffset = WORLD.BASE_SIZE / 2 + 0.02;
  const glassPlaneGeo = new THREE.PlaneGeometry(WORLD.BASE_SIZE + 0.04, WORLD.DIRT_HEIGHT + 0.06);
  const sides: ColonySide[] = ['north', 'south', 'west', 'east'];
  for (const s of sides) {
    const pane = new THREE.Mesh(glassPlaneGeo, glassMat);
    const n = getSideNormal(s);
    pane.position.set(n.x * glassOffset, WORLD.DIRT_HEIGHT / 2 + 0.02, n.z * glassOffset);
    pane.rotation.y = getSideRotationY(s);
    group.add(pane);
  }

  // Four slim architectural bronze corner posts + subtle top lip
  const postGeo = new THREE.BoxGeometry(0.14, WORLD.DIRT_HEIGHT + 0.14, 0.14);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, brassMat);
      post.position.set(sx * (WORLD.BASE_SIZE / 2 + 0.02), WORLD.DIRT_HEIGHT / 2 + 0.04, sz * (WORLD.BASE_SIZE / 2 + 0.02));
      post.castShadow = true;
      group.add(post);
    }
  }

  // Top rim trim frame (4 thin rails keeping the cutaway glass neat)
  const railH = 0.08;
  const railW = 0.1;
  const railGeoX = new THREE.BoxGeometry(WORLD.BASE_SIZE + 0.16, railH, railW);
  const railGeoZ = new THREE.BoxGeometry(railW, railH, WORLD.BASE_SIZE + 0.16);
  for (const sz of [-1, 1]) {
    const r = new THREE.Mesh(railGeoX, brassMat);
    r.position.set(0, WORLD.DIRT_HEIGHT + 0.05, sz * (WORLD.BASE_SIZE / 2 + 0.02));
    group.add(r);
  }
  for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(railGeoZ, brassMat);
    r.position.set(sx * (WORLD.BASE_SIZE / 2 + 0.02), WORLD.DIRT_HEIGHT + 0.05, 0);
    group.add(r);
  }

  // Subtle colored species corner badge dots on the brass base rim (zero text, pure visual cue!)
  for (const sp of SPECIES) {
    const n = getSideNormal(sp.side);
    const gem = new THREE.Mesh(
      new THREE.BoxGeometry(sp.side === 'north' || sp.side === 'south' ? 1.4 : 0.06, 0.06, sp.side === 'west' || sp.side === 'east' ? 1.4 : 0.06),
      new THREE.MeshStandardMaterial({
        color: sp.pheromoneHex,
        emissive: sp.pheromoneHex,
        emissiveIntensity: 0.45,
        roughness: 0.3,
      })
    );
    gem.position.set(n.x * (WORLD.BASE_SIZE / 2 + 0.17), 0.05, n.z * (WORLD.BASE_SIZE / 2 + 0.17));
    group.add(gem);
  }

  function carveNewTunnel(speciesId: number, fromNodeId?: number): THREE.Vector3 | null {
    const col = colonies[speciesId];
    if (!col || col.nodes.length >= 34) return null; // Cap so dirt wall stays structurally legible

    const candidateIds = col.nodes
      .filter((n) => n.kind !== 'exit' && n.neighbors.length < 4)
      .map((n) => n.id);
    if (candidateIds.length === 0) return null;

    const parentId =
      fromNodeId !== undefined && col.nodes[fromNodeId] && col.nodes[fromNodeId].kind !== 'exit'
        ? fromNodeId
        : candidateIds[Math.floor(Math.random() * candidateIds.length)];
    const parent = col.nodes[parentId];

    // Pick a clean organic excavation direction away from borders
    let bestU = parent.u;
    let bestV = parent.v;
    let found = false;

    for (let attempt = 0; attempt < 12; attempt++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = 0.72 + Math.random() * 0.58;
      const nu = parent.u + Math.cos(ang) * dist;
      const nv = parent.v + Math.sin(ang) * dist;
      if (nu < -5.15 || nu > 5.15 || nv < 0.42 || nv > FACE_H - 0.52) continue;

      let tooClose = false;
      for (const other of col.nodes) {
        const d = Math.hypot(other.u - nu, other.v - nv);
        if (d < 0.58) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        bestU = nu;
        bestV = nv;
        found = true;
        break;
      }
    }

    if (!found) return null;

    const newId = col.nodes.length;
    const isMiniChamber = Math.random() < 0.35;
    const radius = isMiniChamber ? 0.36 + Math.random() * 0.14 : 0.24 + Math.random() * 0.06;
    const worldPos = localUVToWorld(col.side, bestU, bestV, 0.36);

    col.nodes.push({
      id: newId,
      u: bestU,
      v: bestV,
      radius,
      kind: 'carved',
      neighbors: [parentId],
      worldPos,
    });
    parent.neighbors.push(newId);
    col.edges.push({ a: parentId, b: newId, width: 0.21 });
    col.carvedCount += 1;
    col.excavatedVolume += radius * 0.85;

    carveFaceGeometry(col);
    return worldPos;
  }

  function updateVisuals(time: number, foodStores: number[]): void {
    for (let i = 0; i < colonies.length; i++) {
      const col = colonies[i];
      // Subtle living breath animation on the Queen and brood cluster
      col.queenGroup.position.y += Math.sin(time * 2.2 + i * 1.5) * 0.00035;
      col.queenGroup.rotation.z = Math.sin(time * 1.4 + i) * 0.04;

      const pulse = 1 + Math.sin(time * 2.8 + i) * 0.035;
      col.broodGroup.scale.setScalar(pulse);

      // Specialty chamber visibly grows slightly as ants haul back sugar/frosting/candy
      const targetGrowth = Math.min(1.55, 0.88 + (foodStores[i] || 0) * 0.0045);
      col.foodStoredVisual += (targetGrowth - col.foodStoredVisual) * 0.04;
      col.granaryMesh.scale.set(
        1.25 * col.foodStoredVisual,
        0.72 * col.foodStoredVisual,
        0.52 * col.foodStoredVisual
      );
    }
  }

  function resetTunnels(): void {
    for (const col of colonies) {
      const fresh = buildInitialGraph(col.speciesId, col.side);
      col.nodes = fresh.nodes;
      col.edges = fresh.edges;
      col.carvedCount = 0;
      col.excavatedVolume = 2.4;
      col.foodStoredVisual = 0.88;
      carveFaceGeometry(col);
    }
  }

  return {
    group,
    colonies,
    exitPortals,
    carveNewTunnel,
    updateVisuals,
    resetTunnels,
  };
}
