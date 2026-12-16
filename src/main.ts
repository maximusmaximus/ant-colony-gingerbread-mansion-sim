import './styles.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  detectAutoQuality,
  QUALITY_PRESETS,
  QualityPreset,
  QualityTier,
  WORLD,
} from './config/worldConfig';
import { createProceduralTextures } from './textures/pbrTextures';
import { createDirtColonyWorld } from './world/dirtColony';
import { createGingerbreadMansion } from './world/gingerbreadMansion';
import { PheromoneField } from './sim/pheromoneField';
import { CrumbPhysicsSystem } from './sim/crumbPhysics';
import { VectorMemoryEngine } from './sim/vectorMemory';
import { AntColonySimulation } from './sim/antColonySim';
import { CinematicCameraDirector } from './ui/kioskCamera';
import { SpatialColonyAudio } from './audio/spatialAudio';
import { CloudflareSyncClient } from './net/syncClient';
import {
  captureCanvasScreenshot,
  exportMansionGLB,
  exportVectorTrajectories,
} from './ui/exporters';
import { OverlayUI } from './ui/overlayUI';
import { WebXRController } from './ui/webxrSupport';

function bootstrap(): void {
  const container = document.getElementById('canvas-container');
  if (!container) throw new Error('Missing #canvas-container');

  // Quality tier initialization
  let qualityTier: QualityTier = 'auto';
  let activePreset: QualityPreset = QUALITY_PRESETS[detectAutoQuality()];

  // High-resolution WebGL2 PBR Renderer
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true, // Enables crisp PNG screenshot export
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activePreset.pixelRatioCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);

  const hasWebGPU = typeof navigator !== 'undefined' && 'gpu' in navigator;
  const gpuBackendLabel = hasWebGPU ? 'WebGL2 PBR (WebGPU Capable)' : 'WebGL2 PBR';

  // Scene & Studio PMREM Environment Reflections
  const scene = new THREE.Scene();
  const bgDay = new THREE.Color(0x160d08);
  const bgNight = new THREE.Color(0x090712);
  scene.background = bgDay.clone();
  scene.fog = new THREE.FogExp2(0x160d08, 0.014);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.58;

  // Camera & Damped OrbitControls
  const camera = new THREE.PerspectiveCamera(
    44,
    window.innerWidth / window.innerHeight,
    0.15,
    140
  );
  camera.position.set(12.6, 11.4, 14.8);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.target.set(0, 6.2, 0);
  controls.minDistance = 4.2;
  controls.maxDistance = 36;
  controls.maxPolarAngle = Math.PI * 0.49;

  // Studio Three-Point Gallery Lighting + Subterranean Cutaway Rim Illumination
  const hemiLight = new THREE.HemisphereLight(0xfff2e0, 0x2d180a, 0.65);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff4df, 1.85);
  keyLight.position.set(11, 20, 10);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(activePreset.shadowMapSize, activePreset.shadowMapSize);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 52;
  keyLight.shadow.camera.left = -14;
  keyLight.shadow.camera.right = 14;
  keyLight.shadow.camera.top = 18;
  keyLight.shadow.camera.bottom = -6;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xa3c9ff, 0.52);
  rimLight.position.set(-14, 10, -12);
  scene.add(rimLight);

  // Subtle warm low gallery fill lights around the 4 cutaway dirt faces so tunnels pop!
  const cutawayFillA = new THREE.PointLight(0xffcb8c, 0.72, 22, 1.4);
  cutawayFillA.position.set(8.5, 2.2, 8.5);
  scene.add(cutawayFillA);

  const cutawayFillB = new THREE.PointLight(0xffcb8c, 0.72, 22, 1.4);
  cutawayFillB.position.set(-8.5, 2.2, -8.5);
  scene.add(cutawayFillB);

  // Ambient floating warm sugar-dust motes around the diorama
  const dustCount = 140;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 24;
    dustPos[i * 3 + 1] = 1.0 + Math.random() * 16;
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * 24;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffe4b8,
    size: 0.09,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // Unified Diorama Root (scales cleanly to 1:1 physical 1ft scale during WebXR AR/VR!)
  const dioramaRoot = new THREE.Group();
  dioramaRoot.name = 'DioramaRoot';
  scene.add(dioramaRoot);

  // Build Procedural PBR Textures + World Geometry
  const textures = createProceduralTextures();
  const dirtColony = createDirtColonyWorld(textures);
  dioramaRoot.add(dirtColony.group);

  const mansion = createGingerbreadMansion(textures);
  dioramaRoot.add(mansion.group);

  // Core Simulation Engines
  const vectorMemory = new VectorMemoryEngine();
  let pheromones = new PheromoneField(activePreset.pheromoneRes);
  dioramaRoot.add(pheromones.overlayMesh);

  let crumbs = new CrumbPhysicsSystem(activePreset.maxCrumbs);
  dioramaRoot.add(crumbs.mesh);

  let sim = new AntColonySimulation(
    activePreset,
    dirtColony,
    mansion,
    pheromones,
    crumbs,
    vectorMemory
  );
  dioramaRoot.add(sim.group);

  const webxr = new WebXRController(renderer, scene, dioramaRoot);

  // Camera Director, Audio & Cloudflare Sync
  const cameraDirector = new CinematicCameraDirector(camera, controls);
  const audio = new SpatialColonyAudio();
  const syncClient = new CloudflareSyncClient({
    onRemoteTreatDrop: (pos) => {
      const treat = mansion.spawnDroppedTreat(pos);
      crumbs.emitBurst(treat.worldPos, treat.crumbColorHex, 6, false);
    },
  });

  void syncClient.init().then((status) => {
    if (status.mode === 'cloudflare' && status.workerUrl) {
      vectorMemory.setRemoteEndpoint(status.workerUrl);
    }
  });

  // Simulation runtime toggles
  let simSpeed = 1;
  let paused = false;
  let xrayEnabled = false;
  let metricsHudVisible = false;
  let dayNightEnabled = false;
  let highContrast = false;
  let followAnt = false;
  let dayPhase = 0;

  function rebuildForQuality(tier: QualityTier): void {
    qualityTier = tier;
    const resolved = tier === 'auto' ? detectAutoQuality() : tier;
    activePreset = QUALITY_PRESETS[resolved];

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, activePreset.pixelRatioCap));
    keyLight.shadow.mapSize.set(activePreset.shadowMapSize, activePreset.shadowMapSize);
    keyLight.shadow.map?.dispose();
    keyLight.shadow.map = null;

    const pheroWasVisible = pheromones.isVisible();
    dioramaRoot.remove(pheromones.overlayMesh);
    pheromones = new PheromoneField(activePreset.pheromoneRes);
    pheromones.setVisible(pheroWasVisible);
    dioramaRoot.add(pheromones.overlayMesh);

    dioramaRoot.remove(crumbs.mesh);
    crumbs = new CrumbPhysicsSystem(activePreset.maxCrumbs);
    dioramaRoot.add(crumbs.mesh);

    dioramaRoot.remove(sim.group);
    sim = new AntColonySimulation(
      activePreset,
      dirtColony,
      mansion,
      pheromones,
      crumbs,
      vectorMemory
    );
    dioramaRoot.add(sim.group);
    followAnt = false;
    cameraDirector.followTarget = null;
  }

  function dropRandomTreat(): void {
    const angle = Math.random() * Math.PI * 2;
    const r = 3.2 + Math.random() * 1.9;
    const pos = new THREE.Vector3(Math.cos(angle) * r, WORLD.TERRACE_Y + 0.18, Math.sin(angle) * r);
    const treat = mansion.spawnDroppedTreat(pos);
    crumbs.emitBurst(treat.worldPos, treat.crumbColorHex, 6, false);
    syncClient.broadcastTreatDrop(treat.worldPos);
  }

  // UI Controller
  const ui = new OverlayUI({
    onSetSpeed(s) {
      paused = false;
      simSpeed = s;
    },
    onTogglePause() {
      paused = !paused;
    },
    onSetQuality(t) {
      rebuildForQuality(t);
    },
    onTogglePheromones() {
      pheromones.setVisible(!pheromones.isVisible());
    },
    onToggleXray() {
      xrayEnabled = !xrayEnabled;
      mansion.setInteriorXray(xrayEnabled);
    },
    onToggleSensorRays() {
      sim.showSensorRays = !sim.showSensorRays;
    },
    onToggleMetricsHud() {
      metricsHudVisible = !metricsHudVisible;
    },
    onToggleDayNight() {
      dayNightEnabled = !dayNightEnabled;
      if (!dayNightEnabled) {
        scene.background = bgDay.clone();
        (scene.fog as THREE.FogExp2).color.copy(bgDay);
        keyLight.intensity = 1.85;
        hemiLight.intensity = 0.65;
        mansion.interiorLight.intensity = 2.2;
      }
    },
    onToggleAudio() {
      audio.toggle();
    },
    onToggleReducedMotion() {
      cameraDirector.reducedMotion = !cameraDirector.reducedMotion;
    },
    onToggleHighContrast() {
      highContrast = !highContrast;
    },
    onEnterKiosk() {
      cameraDirector.enterKiosk();
    },
    onDropTreat() {
      dropRandomTreat();
    },
    onTriggerCollapse() {
      mansion.triggerCollapseDemo();
    },
    onToggleWebXR() {
      void webxr.toggleSession();
    },
    onFocusColony(id) {
      followAnt = false;
      cameraDirector.focusColonySide(id);
    },
    onResetView() {
      followAnt = false;
      cameraDirector.resetHeroView();
    },
    onRebuildMansion() {
      sim.resetSimulation(activePreset.antsPerColony);
      mansion.setInteriorXray(xrayEnabled);
    },
    onExportGLB() {
      void exportMansionGLB(mansion.group);
    },
    onExportVectors() {
      exportVectorTrajectories(vectorMemory);
    },
    onScreenshot() {
      renderer.render(scene, camera);
      captureCanvasScreenshot(renderer);
    },
    onToggleFollowAnt() {
      followAnt = !followAnt;
      if (!followAnt) cameraDirector.followTarget = null;
    },
    onClearSelectedAnt() {
      sim.selectedAntId = null;
      followAnt = false;
      cameraDirector.followTarget = null;
    },
  });

  // Pointer interaction: distinguish clean click vs orbit drag for ant selection!
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let pointerDownX = 0;
  let pointerDownY = 0;

  renderer.domElement.addEventListener('pointerdown', (ev) => {
    pointerDownX = ev.clientX;
    pointerDownY = ev.clientY;
    cameraDirector.markUserInteraction();
  });

  renderer.domElement.addEventListener('pointerup', (ev) => {
    const moved = Math.hypot(ev.clientX - pointerDownX, ev.clientY - pointerDownY);
    if (moved > 6) return; // User was orbiting, not clicking an ant

    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    // Shift+Click drops a fresh candy right where you clicked on the mansion!
    if (ev.shiftKey) {
      const mHits = raycaster.intersectObjects([mansion.group, dirtColony.group], true);
      if (mHits.length > 0) {
        const treat = mansion.spawnDroppedTreat(mHits[0].point);
        crumbs.emitBurst(treat.worldPos, treat.crumbColorHex, 6, false);
        syncClient.broadcastTreatDrop(treat.worldPos);
      }
      return;
    }

    // Direct ant click hit-test (plus forgiving nearest-screen-ant fallback for tiny ants!)
    const hits = raycaster.intersectObject(sim.bodyMesh, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      sim.selectedAntId = hits[0].instanceId;
      return;
    }

    // Forgiving screen-space proximity pick (within 24px radius) so clicking moving ants feels effortless
    let nearestId: number | null = null;
    let nearestDistSq = 24 * 24;
    const proj = new THREE.Vector3();
    for (let i = 0; i < sim.ants.length; i++) {
      proj.copy(sim.ants[i].pos).project(camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = (proj.x * 0.5 + 0.5) * rect.width;
      const sy = (-proj.y * 0.5 + 0.5) * rect.height;
      const dx = sx - (ev.clientX - rect.left);
      const dy = sy - (ev.clientY - rect.top);
      const dSq = dx * dx + dy * dy;
      if (dSq < nearestDistSq) {
        nearestDistSq = dSq;
        nearestId = i;
      }
    }

    if (nearestId !== null) {
      sim.selectedAntId = nearestId;
    } else {
      sim.selectedAntId = null;
      followAnt = false;
      cameraDirector.followTarget = null;
    }
  });

  // Global inactivity reset listeners
  for (const evName of ['pointermove', 'wheel', 'touchstart'] as const) {
    window.addEventListener(evName, () => cameraDirector.markUserInteraction(), { passive: true });
  }

  // Keyboard shortcuts & accessible camera nudge controls
  window.addEventListener('keydown', (e) => {
    cameraDirector.markUserInteraction();
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const key = e.key.toLowerCase();

    if (key === 'i') {
      ui.toggleModal();
    } else if (key === 'escape') {
      if (ui.isModalOpen()) ui.setModalOpen(false);
      else if (sim.selectedAntId !== null) {
        sim.selectedAntId = null;
        followAnt = false;
        cameraDirector.followTarget = null;
      }
    } else if (key === 'p') {
      pheromones.setVisible(!pheromones.isVisible());
    } else if (key === 'x') {
      xrayEnabled = !xrayEnabled;
      mansion.setInteriorXray(xrayEnabled);
    } else if (key === 'r') {
      sim.showSensorRays = !sim.showSensorRays;
    } else if (key === 'm') {
      metricsHudVisible = !metricsHudVisible;
    } else if (key === 'n') {
      dayNightEnabled = !dayNightEnabled;
    } else if (key === 'a') {
      audio.toggle();
    } else if (key === 'k') {
      if (cameraDirector.kioskActive) cameraDirector.exitKiosk();
      else cameraDirector.enterKiosk();
    } else if (key === 't') {
      dropRandomTreat();
    } else if (key === ' ') {
      e.preventDefault();
      paused = !paused;
    } else if (key === '1' || key === '2' || key === '3' || key === '4') {
      followAnt = false;
      cameraDirector.focusColonySide(Number(key) - 1);
    } else if (key === '0') {
      followAnt = false;
      cameraDirector.resetHeroView();
    } else if (key === 'arrowleft' || key === 'arrowright') {
      // Smooth keyboard azimuth orbit
      const angle = key === 'arrowleft' ? 0.14 : -0.14;
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      camera.position.copy(controls.target).add(offset);
    }
  });

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Main 60 FPS Animation Loop (renderer.setAnimationLoop required for WebXR support)
  const clock = new THREE.Clock();
  let fpsSmooth = 60;
  let uiAccum = 0;

  function animate(): void {
    const rawDt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    if (rawDt > 0.0005) {
      fpsSmooth = fpsSmooth * 0.92 + (1 / rawDt) * 0.08;
    }

    if (!paused) {
      sim.update(rawDt, simSpeed);
      mansion.updateCollapsePhysics(
        rawDt * Math.min(simSpeed, 3),
        (origin, colorHex, count) => crumbs.emitBurst(origin, colorHex, count, false),
        () => audio.playCollapseRumble()
      );
      pheromones.update(rawDt * simSpeed, elapsed);
      crumbs.update(rawDt * Math.min(simSpeed, 4));
      audio.triggerActivity(sim.recentChews, sim.recentDigs, rawDt);
    }

    // Subtle living candlelight shimmer inside mansion rooms
    const candleFlicker = 1.0 + Math.sin(elapsed * 7.3) * 0.06 + Math.cos(elapsed * 13.1) * 0.04;
    if (dayNightEnabled) {
      dayPhase += rawDt * 0.065;
      const daylight = 0.5 + 0.5 * Math.cos(dayPhase); // 1 = warm day, 0 = cozy night
      keyLight.intensity = 0.35 + daylight * 1.65;
      hemiLight.intensity = 0.24 + daylight * 0.48;
      mansion.interiorLight.intensity = (1.6 + (1 - daylight) * 2.8) * candleFlicker;
      (scene.background as THREE.Color).copy(bgNight).lerp(bgDay, daylight);
      (scene.fog as THREE.FogExp2).color.copy(scene.background as THREE.Color);
    } else {
      mansion.interiorLight.intensity = 2.2 * candleFlicker;
    }

    // Gentle sugar-dust float
    if (!cameraDirector.reducedMotion) {
      dustPoints.rotation.y = elapsed * 0.015;
    }

    // Follow selected ant camera mode
    const selected = sim.getSelectedAnt();
    if (followAnt && selected) {
      cameraDirector.followTarget = selected.pos;
    } else if (!selected) {
      cameraDirector.followTarget = null;
    }

    if (!renderer.xr.isPresenting) {
      cameraDirector.update(rawDt);
    }
    renderer.render(scene, camera);

    // Refresh UI DOM at a clean 6 Hz (zero overhead while canvas runs at 60 FPS!)
    uiAccum += rawDt;
    if (uiAccum >= 0.16) {
      uiAccum = 0;
      ui.render({
        fps: fpsSmooth,
        simSpeed,
        paused,
        qualityTier,
        activeQualityLabel: activePreset.label,
        pheromonesVisible: pheromones.isVisible(),
        xrayEnabled,
        sensorRaysEnabled: sim.showSensorRays,
        metricsHudVisible,
        dayNightEnabled,
        audioEnabled: audio.isEnabled(),
        reducedMotion: cameraDirector.reducedMotion,
        highContrast,
        kioskActive: cameraDirector.kioskActive,
        followAnt,
        mansionIntegrity: mansion.getRemainingIntegrity(),
        collapseStage: mansion.getCollapseStage(),
        xrState: webxr.getState(),
        activeEdibles: mansion.getActiveEdibleCount(),
        totalEdibles: mansion.edibles.length,
        colonies: sim.getColonyMetrics(),
        env: sim.env,
        vectorStats: vectorMemory.getStats(),
        syncStatus: syncClient.getStatus(),
        gpuBackendLabel,
        selectedAnt: selected,
      });
    }
  }

  renderer.setAnimationLoop(animate);
}

bootstrap();
