import * as THREE from 'three';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
  logLevel: 'error',
});

try {
  const { VectorMemoryEngine } = await server.ssrLoadModule('/src/sim/vectorMemory.ts');
  const { PheromoneField } = await server.ssrLoadModule('/src/sim/pheromoneField.ts');
  const { CrumbPhysicsSystem } = await server.ssrLoadModule('/src/sim/crumbPhysics.ts');
  const { createDirtColonyWorld } = await server.ssrLoadModule('/src/world/dirtColony.ts');
  const { createGingerbreadMansion } = await server.ssrLoadModule('/src/world/gingerbreadMansion.ts');
  const { AntColonySimulation } = await server.ssrLoadModule('/src/sim/antColonySim.ts');
  const { QUALITY_PRESETS } = await server.ssrLoadModule('/src/config/worldConfig.ts');

  const dummyTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const fakePack = {
    gingerbreadMap: dummyTex,
    gingerbreadBump: dummyTex,
    gingerbreadRough: dummyTex,
    frostingBump: dummyTex,
    soilMap: dummyTex,
    soilBump: dummyTex,
    soilTopMap: dummyTex,
    walnutMap: dummyTex,
    waferShingleMap: dummyTex,
    waferShingleBump: dummyTex,
    interiorFloorMap: dummyTex,
    peppermintRedMap: dummyTex,
    peppermintGreenMap: dummyTex,
    candyCaneMap: dummyTex,
    sugarCrystalBump: dummyTex,
    sugarGlassMap: dummyTex,
    mmMaps: {
      red: dummyTex,
      blue: dummyTex,
      green: dummyTex,
      yellow: dummyTex,
      orange: dummyTex,
      brown: dummyTex,
    },
    dispose() {},
  };

  const dirt = createDirtColonyWorld(fakePack);
  const mansion = createGingerbreadMansion(fakePack);
  const phero = new PheromoneField(64);
  const crumbs = new CrumbPhysicsSystem(300);
  const vm = new VectorMemoryEngine();
  const sim = new AntColonySimulation(QUALITY_PRESETS.balanced, dirt, mansion, phero, crumbs, vm);

  // 1. Run 240 live simulation ticks at 4x speed
  for (let i = 0; i < 240; i++) {
    sim.update(0.033, 4.0);
    mansion.updateCollapsePhysics(0.033, (pos, hex, count) => crumbs.emitBurst(pos, hex, count, false));
    phero.update(0.033 * 4.0, i * 0.033);
    crumbs.update(0.033 * 2.0);
  }

  for (const a of sim.ants) {
    if (
      Number.isNaN(a.pos.x) ||
      Number.isNaN(a.pos.y) ||
      Number.isNaN(a.pos.z) ||
      Number.isNaN(a.heading)
    ) {
      throw new Error(`NaN detected in ant #${a.id}`);
    }
  }

  const metrics = sim.getColonyMetrics();
  const totalBites = metrics.reduce((s, m) => s + m.bitesTaken, 0);
  const totalFood = metrics.reduce((s, m) => s + m.foodStored, 0);
  const tunnelsCarved = metrics.reduce((s, m) => s + m.tunnelsCarved, 0);
  const vStats = vm.getStats();

  if (totalBites < 50) throw new Error(`Expected active devouring, got ${totalBites} bites`);
  if (totalFood < 20) throw new Error(`Expected food delivery, got ${totalFood}`);
  if (tunnelsCarved < 1) throw new Error(`Expected live tunnel digging, got ${tunnelsCarved}`);
  if (vStats.totalVectors < 100 || vStats.queriesTotal < 20) {
    throw new Error(`Expected active Vectorize indexing/queries, got ${JSON.stringify(vStats)}`);
  }

  // 2. Verify structural collapse physics transitions cleanly and rebuild restores intact state
  let debrisBursts = 0;
  mansion.triggerCollapseDemo();
  for (let i = 0; i < 120; i++) {
    mansion.updateCollapsePhysics(0.033, () => {
      debrisBursts++;
    });
  }
  const collapsedStage = mansion.getCollapseStage();
  if (collapsedStage !== 'collapsed') {
    throw new Error(`Expected 'collapsed' stage after triggerCollapseDemo, got '${collapsedStage}'`);
  }
  if (debrisBursts < 2) {
    throw new Error(`Expected collapse debris bursts, got ${debrisBursts}`);
  }

  mansion.rebuild();
  if (mansion.getCollapseStage() !== 'intact' || mansion.getRemainingIntegrity() < 0.99) {
    throw new Error('Rebuild did not restore intact mansion state');
  }

  console.log(
    'CI_SIM_CHECK_PASSED',
    JSON.stringify({
      ants: sim.ants.length,
      edibles: mansion.edibles.length,
      bites: totalBites,
      foodStored: Number(totalFood.toFixed(1)),
      tunnelsCarved,
      vectorsIndexed: vStats.totalVectors,
      vectorQueries: vStats.queriesTotal,
      avgCosine: Number(vStats.avgCosineScore.toFixed(3)),
      collapseVerified: collapsedStage,
      debrisBursts,
    })
  );
} finally {
  await server.close();
}
