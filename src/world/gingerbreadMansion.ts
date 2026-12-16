import * as THREE from 'three';
import { WORLD } from '../config/worldConfig';
import { ProceduralTexturePack } from '../textures/pbrTextures';

export type EdibleCategory =
  | 'mm'
  | 'gumdrop'
  | 'peppermint'
  | 'candycane'
  | 'frosting'
  | 'gingerbread';

export type MansionZone = 'terrace' | 'interior_g' | 'wall' | 'interior_u' | 'roof';

export type CollapseStage = 'intact' | 'sagging' | 'turret_fallen' | 'collapsed';

export interface EdibleTarget {
  id: number;
  mesh: THREE.Object3D;
  category: EdibleCategory;
  zone: MansionZone;
  worldPos: THREE.Vector3;
  normal: THREE.Vector3;
  baseScale: THREE.Vector3;
  health: number;      // 1.0 -> 0.0
  maxHealth: number;
  nutrition: number;
  crumbColorHex: number;
  structural: boolean;
  destroyed: boolean;
  dynamicDrop?: boolean;
  attachedToCollapse?: boolean;
}

export interface DebrisBurstCallback {
  (origin: THREE.Vector3, colorHex: number, count: number): void;
}

export interface GingerbreadMansionWorld {
  group: THREE.Group;
  edibles: EdibleTarget[];
  interiorLight: THREE.PointLight;
  setInteriorXray(enabled: boolean): void;
  damageEdible(target: EdibleTarget, amount: number): boolean;
  spawnDroppedTreat(pos: THREE.Vector3): EdibleTarget;
  updateCollapsePhysics(dt: number, onDebrisBurst?: DebrisBurstCallback, onCollapseSound?: () => void): void;
  triggerCollapseDemo(): void;
  getCollapseStage(): CollapseStage;
  getStructuralIntegrity(): number;
  getRemainingIntegrity(): number;
  getActiveEdibleCount(): number;
  rebuild(): void;
}

interface RigidFallState {
  active: boolean;
  settled: boolean;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  floorY: number;
  bounces: number;
}

const Y0 = WORLD.TERRACE_Y; // 3.60

function createCandyCaneGeometry(): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    pts.push(new THREE.Vector3(0, (i / 8) * 1.35, 0));
  }
  for (let i = 1; i <= 10; i++) {
    const a = (i / 10) * Math.PI;
    pts.push(new THREE.Vector3(0.24 - Math.cos(a) * 0.24, 1.35 + Math.sin(a) * 0.26, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 24, 0.085, 10, false);
}

export function createGingerbreadMansion(
  textures: ProceduralTexturePack
): GingerbreadMansionWorld {
  const group = new THREE.Group();
  group.name = 'GingerbreadMansion';

  const gingerWallMat = new THREE.MeshStandardMaterial({
    map: textures.gingerbreadMap,
    bumpMap: textures.gingerbreadBump,
    bumpScale: 0.06,
    roughnessMap: textures.gingerbreadRough,
    roughness: 0.72,
    metalness: 0.02,
  });

  const gingerXrayMat = new THREE.MeshStandardMaterial({
    map: textures.gingerbreadMap,
    bumpMap: textures.gingerbreadBump,
    bumpScale: 0.06,
    roughness: 0.72,
    metalness: 0.02,
    transparent: false,
    opacity: 1.0,
  });

  const frostingMat = new THREE.MeshPhysicalMaterial({
    color: 0xfffaf2,
    bumpMap: textures.frostingBump,
    bumpScale: 0.035,
    roughness: 0.28,
    metalness: 0.0,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    sheen: 0.45,
    sheenColor: new THREE.Color(0xfff1dc),
  });

  const roofShingleMat = new THREE.MeshStandardMaterial({
    map: textures.waferShingleMap,
    bumpMap: textures.waferShingleBump,
    bumpScale: 0.075,
    roughness: 0.58,
    metalness: 0.05,
    transparent: false,
    opacity: 1.0,
  });

  const interiorFloorMat = new THREE.MeshStandardMaterial({
    map: textures.interiorFloorMap,
    roughness: 0.52,
    metalness: 0.04,
  });

  const sugarGlassMat = new THREE.MeshPhysicalMaterial({
    map: textures.sugarGlassMap,
    emissive: 0xffb347,
    emissiveIntensity: 0.52,
    roughness: 0.14,
    metalness: 0.02,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.84,
  });

  const candyCaneMat = new THREE.MeshPhysicalMaterial({
    map: textures.candyCaneMap,
    roughness: 0.16,
    metalness: 0.02,
    clearcoat: 0.95,
    clearcoatRoughness: 0.08,
  });

  const peppermintRedMat = new THREE.MeshPhysicalMaterial({
    map: textures.peppermintRedMap,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });

  const peppermintGreenMat = new THREE.MeshPhysicalMaterial({
    map: textures.peppermintGreenMap,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.1,
  });

  const mmKeys = Object.keys(textures.mmMaps);
  const mmColorHex: Record<string, number> = {
    red: 0xe1252c,
    blue: 0x1678d8,
    green: 0x27a844,
    yellow: 0xf6c915,
    orange: 0xf26a1b,
    brown: 0x5b331b,
  };
  const mmMats: Record<string, THREE.MeshPhysicalMaterial> = {};
  for (const k of mmKeys) {
    mmMats[k] = new THREE.MeshPhysicalMaterial({
      map: textures.mmMaps[k],
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
  }

  const gumdropPalette = [
    { name: 'ruby', hex: 0xe82552 },
    { name: 'emerald', hex: 0x22c465 },
    { name: 'lemon', hex: 0xffcf24 },
    { name: 'amethyst', hex: 0x9b44e8 },
    { name: 'tangerine', hex: 0xff7b24 },
  ];
  const gumdropMats = gumdropPalette.map(
    (g) =>
      new THREE.MeshPhysicalMaterial({
        color: g.hex,
        bumpMap: textures.sugarCrystalBump,
        bumpScale: 0.045,
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.45,
        sheen: 0.7,
        sheenColor: new THREE.Color(0xffffff),
        emissive: g.hex,
        emissiveIntensity: 0.08,
      })
  );

  const mmGeo = new THREE.SphereGeometry(0.22, 16, 12);
  mmGeo.scale(1.0, 1.0, 0.52);

  const gumdropGeo = new THREE.ConeGeometry(0.22, 0.36, 12);
  gumdropGeo.translate(0, 0.18, 0);

  const peppermintGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.11, 20);
  peppermintGeo.rotateX(Math.PI / 2);

  const candyCaneGeo = createCandyCaneGeometry();
  const icicleGeo = new THREE.ConeGeometry(0.11, 0.38, 8);
  icicleGeo.rotateX(Math.PI);

  const xrayMaterials: THREE.MeshStandardMaterial[] = [gingerXrayMat, roofShingleMat];
  const edibles: EdibleTarget[] = [];
  let nextEdibleId = 1;
  const dynamicDropsGroup = new THREE.Group();
  dynamicDropsGroup.name = 'DroppedTreats';

  // Articulated structural collapse groups
  let roofAssembly = new THREE.Group();
  let turretSpireAssembly = new THREE.Group();
  let roofBasePos = new THREE.Vector3();
  let turretBasePos = new THREE.Vector3();
  let collapseStage: CollapseStage = 'intact';
  let creakTimer = 0;

  let turretFall: RigidFallState = {
    active: false,
    settled: false,
    vel: new THREE.Vector3(),
    rotVel: new THREE.Vector3(),
    floorY: Y0 + 0.85,
    bounces: 0,
  };
  let roofFall: RigidFallState = {
    active: false,
    settled: false,
    vel: new THREE.Vector3(),
    rotVel: new THREE.Vector3(),
    floorY: Y0 + 4.9,
    bounces: 0,
  };

  const interiorLight = new THREE.PointLight(0xffb45c, 2.2, 14, 1.4);
  interiorLight.position.set(0, Y0 + 2.4, 0);
  group.add(interiorLight);

  function registerEdible(
    mesh: THREE.Object3D,
    category: EdibleCategory,
    zone: MansionZone,
    normal: THREE.Vector3,
    maxHealth: number,
    nutrition: number,
    crumbColorHex: number,
    structural = false,
    dynamicDrop = false,
    attachedToCollapse = false
  ): EdibleTarget {
    mesh.updateMatrixWorld(true);
    const wp = new THREE.Vector3();
    mesh.getWorldPosition(wp);
    const target: EdibleTarget = {
      id: nextEdibleId++,
      mesh,
      category,
      zone,
      worldPos: wp,
      normal: normal.clone().normalize(),
      baseScale: mesh.scale.clone(),
      health: maxHealth,
      maxHealth,
      nutrition,
      crumbColorHex,
      structural,
      destroyed: false,
      dynamicDrop,
      attachedToCollapse,
    };
    edibles.push(target);
    return target;
  }

  function addMM(
    x: number,
    y: number,
    z: number,
    normal: THREE.Vector3,
    zone: MansionZone,
    colorIdx: number,
    scale = 1.0,
    parent: THREE.Object3D = group,
    attachedToCollapse = false
  ): void {
    const key = mmKeys[colorIdx % mmKeys.length];
    const mesh = new THREE.Mesh(mmGeo, mmMats[key]);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    const lookTarget = new THREE.Vector3(x, y, z).add(normal);
    mesh.lookAt(lookTarget);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    registerEdible(mesh, 'mm', zone, normal, 1.0, 1.4, mmColorHex[key], false, false, attachedToCollapse);
  }

  function addGumdrop(
    x: number,
    y: number,
    z: number,
    zone: MansionZone,
    colorIdx: number,
    scale = 1.0,
    parent: THREE.Object3D = group,
    attachedToCollapse = false
  ): void {
    const idx = colorIdx % gumdropPalette.length;
    const mesh = new THREE.Mesh(gumdropGeo, gumdropMats[idx]);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    registerEdible(
      mesh,
      'gumdrop',
      zone,
      new THREE.Vector3(0, 1, 0),
      1.15,
      1.5,
      gumdropPalette[idx].hex,
      false,
      false,
      attachedToCollapse
    );
  }

  function addPeppermint(
    x: number,
    y: number,
    z: number,
    normal: THREE.Vector3,
    zone: MansionZone,
    green = false,
    scale = 1.0,
    parent: THREE.Object3D = group,
    attachedToCollapse = false
  ): void {
    const mesh = new THREE.Mesh(peppermintGeo, green ? peppermintGreenMat : peppermintRedMat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(scale);
    const lookTarget = new THREE.Vector3(x, y, z).add(normal);
    mesh.lookAt(lookTarget);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    registerEdible(
      mesh,
      'peppermint',
      zone,
      normal,
      1.35,
      1.7,
      green ? 0x26b868 : 0xe32436,
      false,
      false,
      attachedToCollapse
    );
  }

  function addCandyCane(
    x: number,
    y: number,
    z: number,
    rotY: number,
    zone: MansionZone,
    scale = 1.0
  ): void {
    const mesh = new THREE.Mesh(candyCaneGeo, candyCaneMat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotY;
    mesh.scale.setScalar(scale);
    mesh.castShadow = true;
    group.add(mesh);
    registerEdible(
      mesh,
      'candycane',
      zone,
      new THREE.Vector3(Math.sin(rotY), 0.3, Math.cos(rotY)),
      1.6,
      1.9,
      0xee3344,
      false
    );
  }

  function addFrostingGlob(
    x: number,
    y: number,
    z: number,
    radius: number,
    zone: MansionZone,
    isIcicle = false,
    parent: THREE.Object3D = group,
    attachedToCollapse = false
  ): void {
    const mesh = isIcicle
      ? new THREE.Mesh(icicleGeo, frostingMat)
      : new THREE.Mesh(new THREE.SphereGeometry(radius, 10, 8), frostingMat);
    mesh.position.set(x, y, z);
    if (isIcicle) {
      mesh.scale.setScalar(radius * 4.5);
    } else {
      mesh.scale.set(1.2, 0.72, 1.2);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    registerEdible(
      mesh,
      'frosting',
      zone,
      new THREE.Vector3(0, 1, 0),
      0.95,
      1.2,
      0xfff6e8,
      false,
      false,
      attachedToCollapse
    );
  }

  function buildWallWithOpenings(
    w: number,
    h: number,
    thickness: number,
    pos: THREE.Vector3,
    rotY: number,
    openDoor: boolean,
    mat: THREE.Material,
    normal: THREE.Vector3,
    registerStructural = true
  ): void {
    const wallGroup = new THREE.Group();
    wallGroup.position.copy(pos);
    wallGroup.rotation.y = rotY;

    if (openDoor) {
      const doorW = 1.65;
      const doorH = 2.15;
      const sideW = (w - doorW) / 2;

      const leftSeg = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, thickness), mat);
      leftSeg.position.set(-(doorW / 2 + sideW / 2), h / 2, 0);
      leftSeg.castShadow = true;
      leftSeg.receiveShadow = true;
      wallGroup.add(leftSeg);

      const rightSeg = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, thickness), mat);
      rightSeg.position.set(doorW / 2 + sideW / 2, h / 2, 0);
      rightSeg.castShadow = true;
      rightSeg.receiveShadow = true;
      wallGroup.add(rightSeg);

      const headerH = h - doorH;
      const header = new THREE.Mesh(new THREE.BoxGeometry(doorW, headerH, thickness), mat);
      header.position.set(0, doorH + headerH / 2, 0);
      header.castShadow = true;
      header.receiveShadow = true;
      wallGroup.add(header);

      const archTrim = new THREE.Mesh(
        new THREE.TorusGeometry(doorW / 2 + 0.04, 0.1, 8, 18, Math.PI),
        frostingMat
      );
      archTrim.position.set(0, doorH - 0.18, thickness * 0.55);
      wallGroup.add(archTrim);

      for (const sx of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, doorH - 0.18, 8), frostingMat);
        jamb.position.set(sx * (doorW / 2 + 0.04), (doorH - 0.18) / 2, thickness * 0.55);
        wallGroup.add(jamb);
      }

      group.add(wallGroup);
      if (registerStructural) {
        registerEdible(leftSeg, 'gingerbread', 'wall', normal, 4.5, 2.2, 0xb86d2e, true);
        registerEdible(rightSeg, 'gingerbread', 'wall', normal, 4.5, 2.2, 0xb86d2e, true);
      }
    } else {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, thickness), mat);
      panel.position.y = h / 2;
      panel.castShadow = true;
      panel.receiveShadow = true;
      wallGroup.add(panel);
      group.add(wallGroup);
      if (registerStructural) {
        registerEdible(panel, 'gingerbread', 'wall', normal, 5.2, 2.4, 0xb86d2e, true);
      }
    }
  }

  function addSugarWindow(
    x: number,
    y: number,
    z: number,
    rotY: number,
    w = 1.15,
    h = 1.38
  ): void {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;

    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(w + 0.24, 0.14, 0.18), frostingMat);
    frameTop.position.y = h / 2 + 0.04;
    wg.add(frameTop);

    const frameBot = new THREE.Mesh(new THREE.BoxGeometry(w + 0.34, 0.16, 0.26), frostingMat);
    frameBot.position.set(0, -h / 2 - 0.04, 0.04);
    wg.add(frameBot);

    for (const sx of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.16), frostingMat);
      jamb.position.x = sx * (w / 2 + 0.04);
      wg.add(jamb);
    }

    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), sugarGlassMat);
    wg.add(pane);

    group.add(wg);
  }

  function buildMansionGeometry(): void {
    group.clear();
    group.add(interiorLight);
    dynamicDropsGroup.clear();
    group.add(dynamicDropsGroup);
    edibles.length = 0;

    // Reset collapse physics state cleanly
    collapseStage = 'intact';
    creakTimer = 0;
    turretFall = {
      active: false,
      settled: false,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      floorY: Y0 + 0.65,
      bounces: 0,
    };
    roofFall = {
      active: false,
      settled: false,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(),
      floorY: Y0 + 5.15,
      bounces: 0,
    };

    const gw = WORLD.GROUND_W;
    const gd = WORLD.GROUND_D;
    const gh = WORLD.GROUND_H;
    const uw = WORLD.UPPER_W;
    const ud = WORLD.UPPER_D;
    const uh = WORLD.UPPER_H;
    const wallT = 0.28;

    // 1. FROSTED BASE SLAB & INTERIOR FLOOR
    const baseFrosting = new THREE.Mesh(
      new THREE.BoxGeometry(gw + 0.65, 0.22, gd + 0.65),
      frostingMat
    );
    baseFrosting.position.set(0, Y0 + 0.11, 0);
    baseFrosting.receiveShadow = true;
    baseFrosting.castShadow = true;
    group.add(baseFrosting);

    const floorY = Y0 + 0.23;
    const gFloor = new THREE.Mesh(new THREE.BoxGeometry(gw - 0.15, 0.08, gd - 0.15), interiorFloorMat);
    gFloor.position.set(0, floorY, 0);
    gFloor.receiveShadow = true;
    group.add(gFloor);

    // 2. GROUND FLOOR EXTERIOR WALLS
    buildWallWithOpenings(gw, gh, wallT, new THREE.Vector3(0, floorY, gd / 2), 0, true, gingerXrayMat, new THREE.Vector3(0, 0, 1));
    buildWallWithOpenings(gw, gh, wallT, new THREE.Vector3(0, floorY, -gd / 2), Math.PI, true, gingerWallMat, new THREE.Vector3(0, 0, -1));
    buildWallWithOpenings(gd, gh, wallT, new THREE.Vector3(-gw / 2, floorY, 0), -Math.PI / 2, true, gingerWallMat, new THREE.Vector3(-1, 0, 0));
    buildWallWithOpenings(gd, gh, wallT, new THREE.Vector3(gw / 2, floorY, 0), Math.PI / 2, true, gingerXrayMat, new THREE.Vector3(1, 0, 0));

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cornerIcing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, gh + 0.15, 10), frostingMat);
        cornerIcing.position.set(sx * (gw / 2 + 0.04), floorY + gh / 2, sz * (gd / 2 + 0.04));
        cornerIcing.castShadow = true;
        group.add(cornerIcing);
      }
    }

    // 3. GROUND FLOOR INTERIOR PARTITIONS & FURNITURE
    const partH = gh - 0.18;
    for (const sx of [-1, 1]) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(2.8, partH, 0.18), gingerWallMat);
      part.position.set(sx * 2.75, floorY + partH / 2, 0);
      part.receiveShadow = true;
      group.add(part);
    }
    for (const sz of [-1, 1]) {
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.18, partH, 2.2), gingerWallMat);
      part.position.set(0, floorY + partH / 2, sz * 2.55);
      part.receiveShadow = true;
      group.add(part);
    }

    // Parlor hearth & ottomans
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.65), gingerWallMat);
    hearth.position.set(-3.4, floorY + 0.68, 2.2);
    group.add(hearth);
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff7b29 }));
    ember.position.set(-3.0, floorY + 0.34, 2.2);
    group.add(ember);
    addGumdrop(-2.0, floorY + 0.04, 2.1, 'interior_g', 0, 1.15);
    addGumdrop(-2.2, floorY + 0.04, 1.25, 'interior_g', 3, 1.1);

    // Banquet table
    const tableTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 1.25), roofShingleMat);
    tableTop.position.set(-2.35, floorY + 0.72, -1.95);
    tableTop.castShadow = true;
    group.add(tableTop);
    for (const sx of [-0.85, 0.85]) {
      for (const sz of [-0.45, 0.45]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6), frostingMat);
        leg.position.set(-2.35 + sx, floorY + 0.36, -1.95 + sz);
        group.add(leg);
      }
    }
    addGumdrop(-2.35, floorY + 0.79, -1.95, 'interior_g', 2, 1.15);
    addMM(-2.95, floorY + 0.83, -1.95, new THREE.Vector3(0, 1, 0), 'interior_g', 0, 0.95);
    addMM(-1.75, floorY + 0.83, -1.95, new THREE.Vector3(0, 1, 0), 'interior_g', 1, 0.95);
    addPeppermint(-2.35, floorY + 0.84, -1.55, new THREE.Vector3(0, 1, 0), 'interior_g', false, 0.65);

    // Kitchen counter
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.78, 0.85), frostingMat);
    counter.position.set(2.35, floorY + 0.39, -2.95);
    group.add(counter);
    addFrostingGlob(1.85, floorY + 0.88, -2.95, 0.24, 'interior_g');
    addGumdrop(2.45, floorY + 0.78, -2.95, 'interior_g', 1, 1.0);
    addMM(2.95, floorY + 0.82, -2.95, new THREE.Vector3(0, 1, 0), 'interior_g', 4, 1.0);

    // Foyer staircase
    const stairSteps = 9;
    for (let s = 0; s < stairSteps; s++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.36), gingerWallMat);
      step.position.set(2.35, floorY + 0.2 + s * (gh / stairSteps), 2.5 - s * 0.36);
      step.receiveShadow = true;
      group.add(step);
      if (s % 2 === 0) {
        addFrostingGlob(2.9, floorY + 0.38 + s * (gh / stairSteps), 2.5 - s * 0.36, 0.13, 'interior_g');
      }
    }
    addMM(0.5, floorY + 0.08, 1.5, new THREE.Vector3(0, 1, 0), 'interior_g', 2, 0.9);
    addMM(-0.7, floorY + 0.08, -0.5, new THREE.Vector3(0, 1, 0), 'interior_g', 3, 0.9);
    addGumdrop(1.2, floorY + 0.04, -0.8, 'interior_g', 4, 0.95);

    // 4. GROUND FLOOR WINDOWS
    addSugarWindow(-2.65, floorY + 1.95, gd / 2 + 0.15, 0);
    addSugarWindow(2.65, floorY + 1.95, gd / 2 + 0.15, 0);
    addSugarWindow(-2.65, floorY + 1.95, -gd / 2 - 0.15, Math.PI);
    addSugarWindow(2.65, floorY + 1.95, -gd / 2 - 0.15, Math.PI);
    addSugarWindow(-gw / 2 - 0.15, floorY + 1.95, -2.15, -Math.PI / 2);
    addSugarWindow(-gw / 2 - 0.15, floorY + 1.95, 2.15, -Math.PI / 2);
    addSugarWindow(gw / 2 + 0.15, floorY + 1.95, -2.15, Math.PI / 2);
    addSugarWindow(gw / 2 + 0.15, floorY + 1.95, 2.15, Math.PI / 2);

    // 5. FRONT VERANDA PORCH & CANDY CANES
    const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 1.35), frostingMat);
    porchDeck.position.set(0, Y0 + 0.11, gd / 2 + 0.72);
    porchDeck.receiveShadow = true;
    group.add(porchDeck);

    addCandyCane(-1.35, floorY, gd / 2 + 1.15, -0.35, 'terrace', 1.25);
    addCandyCane(1.35, floorY, gd / 2 + 1.15, Math.PI + 0.35, 'terrace', 1.25);
    addCandyCane(-1.18, floorY, -gd / 2 - 0.55, 0.2, 'terrace', 1.15);
    addCandyCane(1.18, floorY, -gd / 2 - 0.55, Math.PI - 0.2, 'terrace', 1.15);

    // 6. SECOND FLOOR SLAB, BALCONY & WALLS
    const floor2Y = floorY + gh;
    const upperSlab = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.45, 0.24, gd + 0.45), frostingMat);
    upperSlab.position.set(0, floor2Y + 0.08, 0);
    upperSlab.castShadow = true;
    upperSlab.receiveShadow = true;
    group.add(upperSlab);

    const balcony = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.2, 1.45), frostingMat);
    balcony.position.set(0, floor2Y + 0.08, gd / 2 + 0.65);
    balcony.castShadow = true;
    group.add(balcony);

    for (const bx of [-1.45, -0.5, 0.5, 1.45]) {
      addGumdrop(bx, floor2Y + 0.18, gd / 2 + 1.22, 'interior_u', Math.abs(Math.round(bx * 2)), 0.85);
    }
    addPeppermint(-1.0, floor2Y + 0.48, gd / 2 + 1.32, new THREE.Vector3(0, 0, 1), 'wall', false, 0.82);
    addPeppermint(0.0, floor2Y + 0.48, gd / 2 + 1.32, new THREE.Vector3(0, 0, 1), 'wall', true, 0.88);
    addPeppermint(1.0, floor2Y + 0.48, gd / 2 + 1.32, new THREE.Vector3(0, 0, 1), 'wall', false, 0.82);

    const uFloor = new THREE.Mesh(new THREE.BoxGeometry(uw - 0.15, 0.06, ud - 0.15), interiorFloorMat);
    uFloor.position.set(0, floor2Y + 0.22, 0);
    group.add(uFloor);

    addGumdrop(-2.0, floor2Y + 0.25, 0.6, 'interior_u', 0, 1.0);
    addMM(-1.2, floor2Y + 0.29, -1.1, new THREE.Vector3(0, 1, 0), 'interior_u', 5, 0.95);
    addMM(1.4, floor2Y + 0.29, 0.8, new THREE.Vector3(0, 1, 0), 'interior_u', 1, 0.95);
    addFrostingGlob(0.2, floor2Y + 0.34, -1.4, 0.26, 'interior_u');

    const uBaseY = floor2Y + 0.2;
    buildWallWithOpenings(uw, uh, wallT, new THREE.Vector3(0, uBaseY, ud / 2), 0, true, gingerXrayMat, new THREE.Vector3(0, 0, 1));
    buildWallWithOpenings(uw, uh, wallT, new THREE.Vector3(0, uBaseY, -ud / 2), Math.PI, false, gingerWallMat, new THREE.Vector3(0, 0, -1));
    buildWallWithOpenings(ud, uh, wallT, new THREE.Vector3(-uw / 2, uBaseY, 0), -Math.PI / 2, false, gingerWallMat, new THREE.Vector3(-1, 0, 0));
    buildWallWithOpenings(ud, uh, wallT, new THREE.Vector3(uw / 2, uBaseY, 0), Math.PI / 2, false, gingerXrayMat, new THREE.Vector3(1, 0, 0));

    addSugarWindow(-2.25, uBaseY + 1.6, ud / 2 + 0.15, 0, 1.0, 1.2);
    addSugarWindow(2.25, uBaseY + 1.6, ud / 2 + 0.15, 0, 1.0, 1.2);
    addSugarWindow(-2.1, uBaseY + 1.6, -ud / 2 - 0.15, Math.PI, 1.0, 1.2);
    addSugarWindow(2.1, uBaseY + 1.6, -ud / 2 - 0.15, Math.PI, 1.0, 1.2);
    addSugarWindow(-uw / 2 - 0.15, uBaseY + 1.6, 0, -Math.PI / 2, 1.15, 1.25);
    addSugarWindow(uw / 2 + 0.15, uBaseY + 1.6, 0, Math.PI / 2, 1.15, 1.25);

    // 7. ARTICULATED GABLE ROOF ASSEMBLY (supports progressive sag + dramatic cave-in!)
    const roofBaseY = uBaseY + uh;
    const roofH = WORLD.ROOF_H;
    const roofHalfSpan = ud / 2 + 0.72;
    const slopeLen = Math.hypot(roofHalfSpan, roofH);
    const slopeAngle = Math.atan2(roofH, roofHalfSpan);
    const roofLenX = uw + 1.15;

    roofAssembly = new THREE.Group();
    roofAssembly.name = 'RoofCollapseAssembly';
    roofBasePos.set(0, roofBaseY, 0);
    roofAssembly.position.copy(roofBasePos);
    group.add(roofAssembly);

    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(roofLenX, 0.22, slopeLen), roofShingleMat);
      panel.position.set(0, roofH / 2, side * (roofHalfSpan / 2));
      panel.rotation.x = side * slopeAngle;
      panel.castShadow = true;
      panel.receiveShadow = true;
      roofAssembly.add(panel);
      registerEdible(
        panel,
        'gingerbread',
        'roof',
        new THREE.Vector3(0, Math.cos(slopeAngle), side * Math.sin(slopeAngle)),
        6.0,
        2.5,
        0x5a3018,
        true,
        false,
        true
      );
    }

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-ud / 2, 0);
    gableShape.lineTo(ud / 2, 0);
    gableShape.lineTo(0, roofH - 0.1);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 0.24, bevelEnabled: false });
    gableGeo.rotateY(Math.PI / 2);
    gableGeo.translate(-0.12, 0, 0);
    for (const sx of [-1, 1]) {
      const gMesh = new THREE.Mesh(gableGeo, sx === 1 ? gingerXrayMat : gingerWallMat);
      gMesh.position.set(sx * (uw / 2), 0, 0);
      gMesh.castShadow = true;
      roofAssembly.add(gMesh);
    }

    const ridgeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, roofLenX + 0.2, 12), frostingMat);
    ridgeCap.rotation.z = Math.PI / 2;
    ridgeCap.position.set(0, roofH + 0.04, 0);
    ridgeCap.castShadow = true;
    roofAssembly.add(ridgeCap);

    for (const sz of [-1, 1]) {
      const dorm = new THREE.Group();
      dorm.position.set(0, 1.25, sz * 2.18);
      if (sz === -1) dorm.rotation.y = Math.PI;
      const dBody = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.35, 1.3), gingerWallMat);
      dorm.add(dBody);
      const dRoof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.95, 4), frostingMat);
      dRoof.rotation.y = Math.PI / 4;
      dRoof.position.y = 1.12;
      dorm.add(dRoof);
      const dPane = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.86, 0.08), sugarGlassMat);
      dPane.position.set(0, 0.02, 0.66);
      dorm.add(dPane);
      roofAssembly.add(dorm);
    }

    // Chimney + marshmallow puffs mounted on roofAssembly
    const chim = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.25, 1.05), gingerWallMat);
    chim.position.set(-2.3, 2.55, -1.35);
    chim.castShadow = true;
    roofAssembly.add(chim);

    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.24, 1.25), frostingMat);
    chimCap.position.set(-2.3, 3.72, -1.35);
    roofAssembly.add(chimCap);

    addFrostingGlob(-2.3, 4.12, -1.35, 0.3, 'roof', false, roofAssembly, true);
    addFrostingGlob(-2.05, 4.55, -1.48, 0.24, 'roof', false, roofAssembly, true);

    // 8. VICTORIAN OCTAGONAL TURRET TOWER + ARTICULATED COLLAPSIBLE SPIRE
    const tx = gw / 2 - 0.35;
    const tz = -gd / 2 + 0.35;
    const turretH = gh + uh + 1.35;
    const turretBody = new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.28, turretH, 8), gingerWallMat);
    turretBody.position.set(tx, floorY + turretH / 2, tz);
    turretBody.castShadow = true;
    turretBody.receiveShadow = true;
    group.add(turretBody);

    turretSpireAssembly = new THREE.Group();
    turretSpireAssembly.name = 'TurretSpireCollapseAssembly';
    turretBasePos.set(tx, floorY + turretH, tz);
    turretSpireAssembly.position.copy(turretBasePos);
    group.add(turretSpireAssembly);

    const turretTrim = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.14, 8, 16), frostingMat);
    turretTrim.rotation.x = Math.PI / 2;
    turretTrim.position.set(0, -0.05, 0);
    turretSpireAssembly.add(turretTrim);

    const turretSpire = new THREE.Mesh(new THREE.ConeGeometry(1.48, 2.75, 8), frostingMat);
    turretSpire.position.set(0, 1.32, 0);
    turretSpire.castShadow = true;
    turretSpireAssembly.add(turretSpire);

    addGumdrop(0, 2.66, 0, 'roof', 0, 1.35, turretSpireAssembly, true);

    // 9. BRAND-STYLE CANDY DECORATIONS
    for (let i = -3; i <= 3; i++) {
      if (Math.abs(i) > 0) {
        addGumdrop(i * 1.28, Y0 + 0.22, gd / 2 + 0.28, 'terrace', i + 5, 0.92);
        addGumdrop(i * 1.28, Y0 + 0.22, -gd / 2 - 0.28, 'terrace', i + 7, 0.92);
      }
    }
    for (let i = -2; i <= 2; i++) {
      if (i !== 0) {
        addGumdrop(-gw / 2 - 0.28, Y0 + 0.22, i * 1.45, 'terrace', i + 4, 0.92);
        addGumdrop(gw / 2 + 0.28, Y0 + 0.22, i * 1.45, 'terrace', i + 6, 0.92);
      }
    }

    let cIdx = 0;
    for (let x = -3.7; x <= 3.75; x += 0.92) {
      if (Math.abs(x) < 1.1) continue;
      addMM(x, floorY + 0.72, gd / 2 + 0.19, new THREE.Vector3(0, 0, 1), 'wall', cIdx++);
      addMM(x, floorY + 3.25, gd / 2 + 0.19, new THREE.Vector3(0, 0, 1), 'wall', cIdx++);
      addMM(x, floorY + 0.72, -gd / 2 - 0.19, new THREE.Vector3(0, 0, -1), 'wall', cIdx++);
      addMM(x, floorY + 3.25, -gd / 2 - 0.19, new THREE.Vector3(0, 0, -1), 'wall', cIdx++);
    }
    for (let z = -3.1; z <= 3.15; z += 1.04) {
      if (Math.abs(z) < 0.9) continue;
      addMM(-gw / 2 - 0.19, floorY + 3.15, z, new THREE.Vector3(-1, 0, 0), 'wall', cIdx++);
      addMM(gw / 2 + 0.19, floorY + 3.15, z, new THREE.Vector3(1, 0, 0), 'wall', cIdx++);
    }

    for (let x = -3.2; x <= 3.25; x += 1.06) {
      if (Math.abs(x) < 1.0) continue;
      addMM(x, uBaseY + 2.75, ud / 2 + 0.19, new THREE.Vector3(0, 0, 1), 'wall', cIdx++);
      addMM(x, uBaseY + 2.75, -ud / 2 - 0.19, new THREE.Vector3(0, 0, -1), 'wall', cIdx++);
    }

    for (let x = -3.8; x <= 3.85; x += 1.52) {
      addPeppermint(x, floor2Y + 0.1, gd / 2 + 0.28, new THREE.Vector3(0, 0, 1), 'wall', (cIdx++ % 2) === 0, 0.92);
      addPeppermint(x, floor2Y + 0.1, -gd / 2 - 0.28, new THREE.Vector3(0, 0, -1), 'wall', (cIdx++ % 2) === 0, 0.92);
    }
    addPeppermint(-uw / 2 - 0.2, 1.85, 0, new THREE.Vector3(-1, 0, 0), 'wall', false, 1.45, roofAssembly, true);
    addPeppermint(uw / 2 + 0.2, 1.85, 0, new THREE.Vector3(1, 0, 0), 'wall', true, 1.45, roofAssembly, true);

    // Roof candies parented to roofAssembly so they tumble down with the roof!
    for (let x = -3.6; x <= 3.65; x += 1.2) {
      addGumdrop(x, roofH + 0.26, 0, 'roof', cIdx++, 1.05, roofAssembly, true);
      for (const sz of [-1, 1]) {
        const slopeNorm = new THREE.Vector3(0, Math.cos(slopeAngle), sz * Math.sin(slopeAngle));
        addMM(x, roofH * 0.64 + 0.15, sz * (roofHalfSpan * 0.36), slopeNorm, 'roof', cIdx++, 1.12, roofAssembly, true);
        if (Math.abs(x) > 1.0) {
          addMM(x, roofH * 0.26 + 0.16, sz * (roofHalfSpan * 0.74), slopeNorm, 'roof', cIdx++, 1.12, roofAssembly, true);
        }
        addFrostingGlob(x, -0.08, sz * (roofHalfSpan + 0.04), 0.22, 'roof', true, roofAssembly, true);
      }
    }

    for (const [gx, gz] of [
      [-0.75, 4.95], [0.75, 4.95], [0.0, 5.25],
      [-0.85, -4.85], [0.85, -4.85],
      [-5.0, -0.65], [-5.0, 0.65],
      [5.0, -0.65], [5.0, 0.65],
    ]) {
      addMM(gx, Y0 + 0.09, gz, new THREE.Vector3(0, 1, 0), 'terrace', cIdx++, 1.15);
    }

    group.updateMatrixWorld(true);
    for (const e of edibles) {
      e.mesh.getWorldPosition(e.worldPos);
    }
  }

  buildMansionGeometry();

  function getStructuralIntegrity(): number {
    let cur = 0;
    let max = 0;
    for (const e of edibles) {
      if (!e.structural) continue;
      cur += e.health;
      max += e.maxHealth;
    }
    return max > 0 ? cur / max : 1;
  }

  function syncCollapsedEdiblePositions(): void {
    group.updateMatrixWorld(true);
    for (const e of edibles) {
      if (e.attachedToCollapse && !e.destroyed) {
        e.mesh.getWorldPosition(e.worldPos);
      }
    }
  }

  function updateCollapsePhysics(
    dt: number,
    onDebrisBurst?: DebrisBurstCallback,
    onCollapseSound?: () => void
  ): void {
    const structRatio = getStructuralIntegrity();
    const stepDt = Math.min(dt, 0.05);

    // Stage 1: Progressive structural sag as walls weaken below 78%
    if (structRatio < 0.78 && collapseStage === 'intact') {
      collapseStage = 'sagging';
    }

    if (collapseStage === 'sagging' && !roofFall.active) {
      const sagFactor = Math.min(1, (0.78 - structRatio) / 0.45);
      roofAssembly.position.y = roofBasePos.y - sagFactor * 0.34;
      roofAssembly.rotation.z = sagFactor * 0.095;
      roofAssembly.rotation.x = -sagFactor * 0.045;
      turretSpireAssembly.rotation.z = -sagFactor * 0.16;

      creakTimer += stepDt;
      if (creakTimer > 1.8 && onDebrisBurst) {
        creakTimer = 0;
        onDebrisBurst(
          new THREE.Vector3((Math.random() - 0.5) * 6, roofBasePos.y, (Math.random() - 0.5) * 5),
          0xfff6e8,
          4
        );
      }
      syncCollapsedEdiblePositions();
    }

    // Stage 2: Turret Spire snaps and tumbles down onto the North-East terrace!
    if (structRatio < 0.56 && !turretFall.active && !turretFall.settled) {
      turretFall.active = true;
      turretFall.vel.set(1.55, 0.65, -1.25);
      turretFall.rotVel.set(-1.3, 0.5, -2.4);
      collapseStage = 'turret_fallen';
      onCollapseSound?.();
      if (onDebrisBurst) {
        onDebrisBurst(turretSpireAssembly.position.clone(), 0xfff6e8, 18);
        onDebrisBurst(turretSpireAssembly.position.clone(), 0xb86d2e, 12);
      }
    }

    // Stage 3: Grand Gable Roof caves in onto the upper story!
    if (structRatio < 0.34 && !roofFall.active && !roofFall.settled) {
      roofFall.active = true;
      roofFall.vel.set(0.55, -0.4, 0.42);
      roofFall.rotVel.set(0.38, 0.08, -0.52);
      collapseStage = 'collapsed';
      onCollapseSound?.();
      if (onDebrisBurst) {
        onDebrisBurst(roofAssembly.position.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x5a3018, 24);
        onDebrisBurst(roofAssembly.position.clone().add(new THREE.Vector3(0, 1.6, 0)), 0xfff6e8, 22);
      }
    }

    // Integrate Turret Spire rigid-body fall & bounce
    if (turretFall.active && !turretFall.settled) {
      turretFall.vel.y -= 14.5 * stepDt;
      turretSpireAssembly.position.addScaledVector(turretFall.vel, stepDt);
      turretSpireAssembly.rotation.x += turretFall.rotVel.x * stepDt;
      turretSpireAssembly.rotation.y += turretFall.rotVel.y * stepDt;
      turretSpireAssembly.rotation.z += turretFall.rotVel.z * stepDt;

      // Keep fallen spire cleanly within the 12x12 glass terrace edge
      turretSpireAssembly.position.x = THREE.MathUtils.clamp(turretSpireAssembly.position.x, -5.0, 5.0);
      turretSpireAssembly.position.z = THREE.MathUtils.clamp(turretSpireAssembly.position.z, -5.0, 5.0);

      if (turretSpireAssembly.position.y <= turretFall.floorY) {
        turretSpireAssembly.position.y = turretFall.floorY;
        turretFall.bounces++;
        if (turretFall.bounces === 1) {
          onDebrisBurst?.(turretSpireAssembly.position.clone(), 0xfff6e8, 16);
          turretFall.vel.y *= -0.28;
          turretFall.vel.x *= 0.4;
          turretFall.vel.z *= 0.4;
          turretFall.rotVel.multiplyScalar(0.35);
        } else {
          turretFall.vel.set(0, 0, 0);
          turretFall.rotVel.set(0, 0, 0);
          turretFall.settled = true;
          turretFall.active = false;
        }
      }
      syncCollapsedEdiblePositions();
    }

    // Integrate Gable Roof cave-in & settle
    if (roofFall.active && !roofFall.settled) {
      roofFall.vel.y -= 11.5 * stepDt;
      roofAssembly.position.addScaledVector(roofFall.vel, stepDt);
      roofAssembly.rotation.x = THREE.MathUtils.clamp(roofAssembly.rotation.x + roofFall.rotVel.x * stepDt, -0.45, 0.45);
      roofAssembly.rotation.z = THREE.MathUtils.clamp(roofAssembly.rotation.z + roofFall.rotVel.z * stepDt, -0.42, 0.42);

      if (roofAssembly.position.y <= roofFall.floorY) {
        roofAssembly.position.y = roofFall.floorY;
        roofFall.bounces++;
        if (roofFall.bounces === 1) {
          onDebrisBurst?.(roofAssembly.position.clone(), 0xb86d2e, 26);
          roofFall.vel.y *= -0.2;
          roofFall.vel.x *= 0.25;
          roofFall.vel.z *= 0.25;
          roofFall.rotVel.multiplyScalar(0.25);
        } else {
          roofFall.vel.set(0, 0, 0);
          roofFall.rotVel.set(0, 0, 0);
          roofFall.settled = true;
          roofFall.active = false;
        }
      }
      syncCollapsedEdiblePositions();
    }
  }

  function triggerCollapseDemo(): void {
    // Erode structural panels cleanly across thresholds so the full collapse plays dramatically!
    for (const e of edibles) {
      if (e.structural && !e.destroyed) {
        damageEdible(e, e.maxHealth * 0.72);
      }
    }
  }

  function setInteriorXray(enabled: boolean): void {
    for (const mat of xrayMaterials) {
      mat.transparent = enabled;
      mat.opacity = enabled ? 0.22 : 1.0;
      mat.depthWrite = !enabled;
      mat.needsUpdate = true;
    }
  }

  function damageEdible(target: EdibleTarget, amount: number): boolean {
    if (target.destroyed) return false;
    target.health = Math.max(0, target.health - amount);
    const ratio = target.health / target.maxHealth;

    if (target.structural) {
      const s = 0.58 + ratio * 0.42;
      target.mesh.scale.set(
        target.baseScale.x * (0.85 + ratio * 0.15),
        target.baseScale.y * s,
        target.baseScale.z * (0.72 + ratio * 0.28)
      );
      if (target.health <= 0.001) {
        target.destroyed = true;
        target.mesh.visible = false;
        return true;
      }
      return false;
    }

    const s = 0.25 + ratio * 0.75;
    target.mesh.scale.copy(target.baseScale).multiplyScalar(s);

    if (target.health <= 0.001) {
      target.destroyed = true;
      target.mesh.visible = false;
      return true;
    }
    return false;
  }

  function spawnDroppedTreat(pos: THREE.Vector3): EdibleTarget {
    const isMM = Math.random() < 0.65;
    let mesh: THREE.Mesh;
    let cat: EdibleCategory;
    let crumbColor: number;

    if (isMM) {
      const key = mmKeys[Math.floor(Math.random() * mmKeys.length)];
      mesh = new THREE.Mesh(mmGeo, mmMats[key]);
      mesh.scale.setScalar(1.55);
      mesh.rotation.x = -Math.PI / 2;
      cat = 'mm';
      crumbColor = mmColorHex[key];
    } else {
      const idx = Math.floor(Math.random() * gumdropPalette.length);
      mesh = new THREE.Mesh(gumdropGeo, gumdropMats[idx]);
      mesh.scale.setScalar(1.45);
      cat = 'gumdrop';
      crumbColor = gumdropPalette[idx].hex;
    }

    mesh.position.set(
      THREE.MathUtils.clamp(pos.x, -5.2, 5.2),
      Math.max(Y0 + 0.16, pos.y),
      THREE.MathUtils.clamp(pos.z, -5.2, 5.2)
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    dynamicDropsGroup.add(mesh);

    return registerEdible(
      mesh,
      cat,
      'terrace',
      new THREE.Vector3(0, 1, 0),
      2.2,
      2.6,
      crumbColor,
      false,
      true
    );
  }

  function getRemainingIntegrity(): number {
    let cur = 0;
    let max = 0;
    for (const e of edibles) {
      if (e.dynamicDrop) continue;
      cur += e.health;
      max += e.maxHealth;
    }
    return max > 0 ? cur / max : 1;
  }

  function getActiveEdibleCount(): number {
    let count = 0;
    for (const e of edibles) {
      if (!e.destroyed) count++;
    }
    return count;
  }

  return {
    group,
    edibles,
    interiorLight,
    setInteriorXray,
    damageEdible,
    spawnDroppedTreat,
    updateCollapsePhysics,
    triggerCollapseDemo,
    getCollapseStage: () => collapseStage,
    getStructuralIntegrity,
    getRemainingIntegrity,
    getActiveEdibleCount,
    rebuild: buildMansionGeometry,
  };
}
