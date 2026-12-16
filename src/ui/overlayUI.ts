import { SPECIES } from '../config/species';
import { QualityTier } from '../config/worldConfig';
import { AntAgent, ColonyMetrics, EnvironmentState } from '../sim/antColonySim';
import { VectorMemoryStats } from '../sim/vectorMemory';
import { SyncStatus } from '../net/syncClient';
import { CollapseStage } from '../world/gingerbreadMansion';
import { WebXRState } from './webxrSupport';

export interface UIStateSnapshot {
  fps: number;
  simSpeed: number;
  paused: boolean;
  qualityTier: QualityTier;
  activeQualityLabel: string;
  pheromonesVisible: boolean;
  xrayEnabled: boolean;
  sensorRaysEnabled: boolean;
  metricsHudVisible: boolean;
  dayNightEnabled: boolean;
  audioEnabled: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  kioskActive: boolean;
  followAnt: boolean;
  mansionIntegrity: number;
  collapseStage: CollapseStage;
  xrState: WebXRState;
  activeEdibles: number;
  totalEdibles: number;
  colonies: ColonyMetrics[];
  env: EnvironmentState;
  vectorStats: VectorMemoryStats;
  syncStatus: SyncStatus;
  gpuBackendLabel: string;
  selectedAnt: AntAgent | null;
}

export interface UIActions {
  onSetSpeed(speed: number): void;
  onTogglePause(): void;
  onSetQuality(tier: QualityTier): void;
  onTogglePheromones(): void;
  onToggleXray(): void;
  onToggleSensorRays(): void;
  onToggleMetricsHud(): void;
  onToggleDayNight(): void;
  onToggleAudio(): void;
  onToggleReducedMotion(): void;
  onToggleHighContrast(): void;
  onEnterKiosk(): void;
  onDropTreat(): void;
  onTriggerCollapse(): void;
  onToggleWebXR(): void;
  onFocusColony(speciesId: number): void;
  onResetView(): void;
  onRebuildMansion(): void;
  onExportGLB(): void;
  onExportVectors(): void;
  onScreenshot(): void;
  onToggleFollowAnt(): void;
  onClearSelectedAnt(): void;
}

const SPEED_OPTIONS = [0, 0.5, 1, 3, 10, 20];
const QUALITY_OPTIONS: Array<{ id: QualityTier; label: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Mobile / Eco' },
  { id: 'balanced', label: 'Balanced Desktop' },
  { id: 'ultra', label: 'Ultra Colony' },
];
const TOGGLE_OPTIONS = [
  { key: 'pheromone', label: 'Pheromone Heatmap (P)' },
  { key: 'xray', label: 'Interior X-Ray Cutaway (X)' },
  { key: 'rays', label: 'Ant Sensor Rays (R)' },
  { key: 'hud', label: 'Live Metrics HUD (M)' },
  { key: 'daynight', label: 'Day / Night Cycle (N)' },
  { key: 'audio', label: 'Spatial Colony Audio (A)' },
  { key: 'contrast', label: 'High Contrast UI' },
  { key: 'motion', label: 'Reduced Motion' },
] as const;

export class OverlayUI {
  private infoBtn: HTMLButtonElement;
  private modal: HTMLDivElement;
  private inspector: HTMLDivElement;
  private metricsHud: HTMLDivElement;
  private actions: UIActions;
  private activeTab: 'colonies' | 'controls' | 'arch' = 'colonies';
  private modalOpen = false;

  // Persistent cached element references (updated in-place, zero click flicker!)
  private integrityText!: HTMLElement;
  private integrityFill!: HTMLElement;
  private envSummary!: HTMLElement;
  private vectorKvContainer!: HTMLElement;
  private colonyStatEls: Array<{
    popLabel: HTMLElement;
    popVal: HTMLElement;
    foodVal: HTMLElement;
    bitesVal: HTMLElement;
  }> = [];
  private speedButtons = new Map<number, HTMLButtonElement>();
  private qualityButtons = new Map<QualityTier, HTMLButtonElement>();
  private toggleButtons = new Map<string, { btn: HTMLButtonElement; badge: HTMLElement }>();
  private xrActionBtn!: HTMLButtonElement;

  // Persistent Per-Ant Inspector elements
  private inspDot!: HTMLElement;
  private inspTitle!: HTMLElement;
  private inspSci!: HTMLElement;
  private inspCaste!: HTMLElement;
  private inspState!: HTMLElement;
  private inspZone!: HTMLElement;
  private inspEnergy!: HTMLElement;
  private inspCarrying!: HTMLElement;
  private inspVector!: HTMLElement;
  private inspBarL!: HTMLElement;
  private inspBarC!: HTMLElement;
  private inspBarR!: HTMLElement;
  private inspFollowBtn!: HTMLButtonElement;
  private inspRaysBtn!: HTMLButtonElement;

  constructor(actions: UIActions) {
    this.actions = actions;

    // 1. Floating "i" icon — ONLY visible element on initial default load!
    this.infoBtn = document.createElement('button');
    this.infoBtn.id = 'info-btn';
    this.infoBtn.type = 'button';
    this.infoBtn.setAttribute('aria-label', 'Simulation info and controls');
    this.infoBtn.textContent = 'i';
    document.body.appendChild(this.infoBtn);

    // 2. Per-ant inspector card (persistent DOM, hidden until an ant is clicked)
    this.inspector = document.createElement('div');
    this.inspector.id = 'ant-inspector';
    this.inspector.innerHTML = `
      <div class="insp-head">
        <span class="dot" id="insp-dot"></span>
        <div>
          <div class="insp-title" id="insp-title"></div>
          <div style="font-size:11px;color:var(--muted);font-style:italic" id="insp-sci"></div>
        </div>
        <button type="button" class="insp-close" data-insp="close" aria-label="Close inspector">&times;</button>
      </div>
      <div class="insp-row"><span>Caste</span><strong id="insp-caste"></strong></div>
      <div class="insp-row"><span>Brain State</span><strong id="insp-state"></strong></div>
      <div class="insp-row"><span>Zone</span><strong id="insp-zone"></strong></div>
      <div class="insp-row"><span>Energy</span><strong id="insp-energy"></strong></div>
      <div class="insp-row"><span>Carrying</span><strong id="insp-carrying"></strong></div>
      <div class="insp-row"><span>Vector Recalls</span><strong id="insp-vector"></strong></div>
      <div class="sensor-bars">
        <div class="sensor-col">L Ant.<div class="sensor-bar"><i id="insp-bar-l"></i></div></div>
        <div class="sensor-col">Center<div class="sensor-bar"><i id="insp-bar-c"></i></div></div>
        <div class="sensor-col">R Ant.<div class="sensor-bar"><i id="insp-bar-r"></i></div></div>
      </div>
      <div class="insp-actions">
        <button type="button" data-insp="follow" id="insp-follow-btn">Follow Ant</button>
        <button type="button" data-insp="rays" id="insp-rays-btn">Rays On</button>
      </div>
    `;
    document.body.appendChild(this.inspector);
    this.inspDot = this.inspector.querySelector('#insp-dot')!;
    this.inspTitle = this.inspector.querySelector('#insp-title')!;
    this.inspSci = this.inspector.querySelector('#insp-sci')!;
    this.inspCaste = this.inspector.querySelector('#insp-caste')!;
    this.inspState = this.inspector.querySelector('#insp-state')!;
    this.inspZone = this.inspector.querySelector('#insp-zone')!;
    this.inspEnergy = this.inspector.querySelector('#insp-energy')!;
    this.inspCarrying = this.inspector.querySelector('#insp-carrying')!;
    this.inspVector = this.inspector.querySelector('#insp-vector')!;
    this.inspBarL = this.inspector.querySelector('#insp-bar-l')!;
    this.inspBarC = this.inspector.querySelector('#insp-bar-c')!;
    this.inspBarR = this.inspector.querySelector('#insp-bar-r')!;
    this.inspFollowBtn = this.inspector.querySelector('#insp-follow-btn')!;
    this.inspRaysBtn = this.inspector.querySelector('#insp-rays-btn')!;

    // 3. Optional compact metrics HUD (hidden by default)
    this.metricsHud = document.createElement('div');
    this.metricsHud.id = 'metrics-hud';
    document.body.appendChild(this.metricsHud);

    // 4. Floating "i" modal
    this.modal = document.createElement('div');
    this.modal.id = 'info-modal';
    this.modal.setAttribute('role', 'dialog');
    this.modal.setAttribute('aria-modal', 'true');
    this.modal.innerHTML = `
      <div class="modal-card">
        <div class="modal-header">
          <div class="modal-title">
            <h2>Ant Colony Gingerbread Mansion</h2>
            <p>1 ft × 1 ft 4-Species Terrarium Cutaway · Real-Time 3D Stigmergy &amp; Vectorize Brains</p>
          </div>
          <button type="button" class="icon-close" id="modal-close-btn" aria-label="Close">&times;</button>
        </div>
        <div class="modal-tabs" role="tablist">
          <button type="button" class="tab-btn active" data-tab="colonies">Colonies &amp; Mansion</button>
          <button type="button" class="tab-btn" data-tab="controls">Controls &amp; Visuals</button>
          <button type="button" class="tab-btn" data-tab="arch">Architecture &amp; Info</button>
        </div>
        <div class="modal-body">
          <div class="tab-pane active" data-pane="colonies">
            <div class="integrity-bar-wrap">
              <div class="integrity-top">
                <strong id="mansion-integrity-text">Mansion Integrity: 100%</strong>
                <span id="env-summary" style="color:var(--muted);font-size:12px;">23.5°C · 58% RH</span>
              </div>
              <div class="integrity-track">
                <div class="integrity-fill" id="mansion-integrity-fill" style="width:100%"></div>
              </div>
            </div>
            <p style="font-size:12px;color:var(--muted);margin-bottom:10px;">Click any colony below to glide the camera straight to its glass cutaway wall:</p>
            <div class="colony-grid" id="colony-cards"></div>
          </div>

          <div class="tab-pane" data-pane="controls">
            <div class="control-section">
              <h3>Simulation Speed</h3>
              <div class="pill-row" id="speed-pills"></div>
            </div>
            <div class="control-section">
              <h3>Visuals &amp; Immersion</h3>
              <div class="toggle-grid" id="toggle-grid"></div>
            </div>
            <div class="control-section">
              <h3>Quality Tier</h3>
              <div class="pill-row" id="quality-pills"></div>
            </div>
            <div class="control-section">
              <h3>Interactive Actions &amp; Exports</h3>
              <div class="pill-row" id="action-pills">
                <button type="button" class="pill-btn" data-act="kiosk">Cinematic Kiosk (K)</button>
                <button type="button" class="pill-btn" data-act="drop">Drop Candy Treat (T)</button>
                <button type="button" class="pill-btn" data-act="collapse">Trigger Collapse</button>
                <button type="button" class="pill-btn" data-act="webxr" id="webxr-action-btn">WebXR</button>
                <button type="button" class="pill-btn" data-act="reset-view">Reset Camera (0)</button>
                <button type="button" class="pill-btn" data-act="rebuild">Rebuild Mansion</button>
                <button type="button" class="pill-btn" data-act="glb">Export .GLB</button>
                <button type="button" class="pill-btn" data-act="json">Export Vectors JSON</button>
                <button type="button" class="pill-btn" data-act="shot">Screenshot PNG</button>
              </div>
            </div>
          </div>

          <div class="tab-pane" data-pane="arch">
            <div class="arch-box">
              <h4>Scale &amp; World Architecture</h4>
              <p>Modeled at <strong>1 unit = 1 inch</strong>. Four distinct ant species inhabit four 3-inch-deep visible glass cutaway soil walls surrounding a 12″ × 12″ terrarium base. Vertical shafts connect subterranean Queens, brood chambers, fungus gardens, and sugar granaries directly into a multi-room Victorian gingerbread mansion (within a 1 ft cube) encrusted with piped royal icing, brand-style M&amp;M's, swirled peppermints, candy canes, and sugar-dusted gumdrops.</p>
            </div>
            <div class="arch-box">
              <h4>Hybrid Ant Brains + 64-Dim Vectorize Index</h4>
              <p>Each worker runs a 10-state Finite State Machine combined with dual-antenna Braitenberg pheromone sensors and retrieval-augmented 64-dimensional cosine-similarity memory partitioned per colony namespace. Compatible with the repo's Cloudflare Worker + Vectorize + Durable Objects multi-user sync backend, with a seamless client-side Vectorize engine for instant offline &amp; GitHub Pages execution.</p>
              <div class="kv-grid" id="vector-kv"></div>
            </div>
            <div class="arch-box">
              <h4>Keyboard &amp; Camera Controls</h4>
              <p>Drag to orbit · Scroll/pinch to zoom · Right-drag or two-finger to pan · Click any ant to inspect its brain &amp; follow it · Shift+Click to drop candy. Idle for 5 minutes to start the automatic cinematic kiosk tour.</p>
              <div class="kbd-list">
                <span><kbd>I</kbd> Info Modal</span>
                <span><kbd>1</kbd>-<kbd>4</kbd> Focus Colony</span>
                <span><kbd>0</kbd> Hero View</span>
                <span><kbd>P</kbd> Pheromones</span>
                <span><kbd>X</kbd> Interior X-Ray</span>
                <span><kbd>M</kbd> Metrics HUD</span>
                <span><kbd>T</kbd> Drop Candy</span>
                <span><kbd>K</kbd> Kiosk Tour</span>
                <span><kbd>Space</kbd> Pause</span>
              </div>
            </div>
            <p style="font-size:11.5px;color:var(--muted);margin-top:8px;">
              Built with Three.js, TypeScript, Vite &amp; Cloudflare Workers/Vectorize architecture · Open Source on GitHub (<code>maximusmaximus/ant-colony-gingerbread-mansion-sim</code>)
            </p>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(this.modal);

    this.integrityText = this.modal.querySelector('#mansion-integrity-text')!;
    this.integrityFill = this.modal.querySelector('#mansion-integrity-fill')!;
    this.envSummary = this.modal.querySelector('#env-summary')!;
    this.vectorKvContainer = this.modal.querySelector('#vector-kv')!;
    this.xrActionBtn = this.modal.querySelector('#webxr-action-btn')!;

    this.buildStaticControlElements();
    this.bindStaticEvents();
  }

  private buildStaticControlElements(): void {
    // 1. Persistent 4 Colony cards
    const cardsHost = this.modal.querySelector('#colony-cards')!;
    for (const sp of SPECIES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'colony-card';
      card.innerHTML = `
        <div class="colony-head">
          <span class="dot" style="background:${sp.cssColor}"></span>
          <span class="colony-name">${sp.name} (${sp.side})</span>
          <span class="colony-sci">${sp.scientific}</span>
        </div>
        <div class="colony-desc">${sp.summary}</div>
        <div class="colony-stats-row">
          <div><span data-pop-lbl>Ants (+0)</span><strong data-pop-val>0</strong></div>
          <div><span>Food Stored</span><strong data-food-val>0</strong></div>
          <div><span>Bites / Digs</span><strong data-bites-val>0 / 0</strong></div>
        </div>
      `;
      card.addEventListener('click', () => {
        this.setModalOpen(false);
        this.actions.onFocusColony(sp.id);
      });
      cardsHost.appendChild(card);
      this.colonyStatEls.push({
        popLabel: card.querySelector('[data-pop-lbl]')!,
        popVal: card.querySelector('[data-pop-val]')!,
        foodVal: card.querySelector('[data-food-val]')!,
        bitesVal: card.querySelector('[data-bites-val]')!,
      });
    }

    // 2. Persistent Speed pills
    const speedHost = this.modal.querySelector('#speed-pills')!;
    for (const spd of SPEED_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn';
      btn.textContent = spd === 0 ? 'Pause' : `${spd}×`;
      btn.addEventListener('click', () => {
        if (spd === 0) this.actions.onTogglePause();
        else this.actions.onSetSpeed(spd);
      });
      speedHost.appendChild(btn);
      this.speedButtons.set(spd, btn);
    }

    // 3. Persistent Quality pills
    const qualHost = this.modal.querySelector('#quality-pills')!;
    for (const q of QUALITY_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-btn';
      btn.textContent = q.label;
      btn.addEventListener('click', () => this.actions.onSetQuality(q.id));
      qualHost.appendChild(btn);
      this.qualityButtons.set(q.id, btn);
    }

    // 4. Persistent Toggle buttons
    const togHost = this.modal.querySelector('#toggle-grid')!;
    for (const t of TOGGLE_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toggle-item';
      btn.innerHTML = `<span>${t.label}</span><span class="badge">OFF</span>`;
      const badge = btn.querySelector('.badge') as HTMLElement;
      btn.addEventListener('click', () => {
        if (t.key === 'pheromone') this.actions.onTogglePheromones();
        else if (t.key === 'xray') this.actions.onToggleXray();
        else if (t.key === 'rays') this.actions.onToggleSensorRays();
        else if (t.key === 'hud') this.actions.onToggleMetricsHud();
        else if (t.key === 'daynight') this.actions.onToggleDayNight();
        else if (t.key === 'audio') this.actions.onToggleAudio();
        else if (t.key === 'contrast') this.actions.onToggleHighContrast();
        else if (t.key === 'motion') this.actions.onToggleReducedMotion();
      });
      togHost.appendChild(btn);
      this.toggleButtons.set(t.key, { btn, badge });
    }
  }

  private bindStaticEvents(): void {
    this.infoBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toggleModal();
    });

    this.modal.querySelector('#modal-close-btn')!.addEventListener('click', () => {
      this.setModalOpen(false);
    });

    this.modal.addEventListener('click', (e) => {
      if (e.target === this.modal) this.setModalOpen(false);
    });

    this.modal.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as 'colonies' | 'controls' | 'arch';
        this.activeTab = tab;
        this.modal.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        this.modal.querySelectorAll('.tab-pane').forEach((p) => {
          p.classList.toggle('active', (p as HTMLElement).dataset.pane === tab);
        });
      });
    });

    this.modal.querySelector('#action-pills')!.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'kiosk') {
        this.setModalOpen(false);
        this.actions.onEnterKiosk();
      } else if (act === 'drop') {
        this.actions.onDropTreat();
      } else if (act === 'collapse') {
        this.setModalOpen(false);
        this.actions.onTriggerCollapse();
      } else if (act === 'webxr') {
        this.setModalOpen(false);
        this.actions.onToggleWebXR();
      } else if (act === 'reset-view') {
        this.setModalOpen(false);
        this.actions.onResetView();
      } else if (act === 'rebuild') {
        this.actions.onRebuildMansion();
      } else if (act === 'glb') {
        this.actions.onExportGLB();
      } else if (act === 'json') {
        this.actions.onExportVectors();
      } else if (act === 'shot') {
        this.setModalOpen(false);
        setTimeout(() => this.actions.onScreenshot(), 80);
      }
    });

    this.inspector.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = e.target as HTMLElement;
      if (target.closest('[data-insp="close"]')) {
        this.actions.onClearSelectedAnt();
      } else if (target.closest('[data-insp="follow"]')) {
        this.actions.onToggleFollowAnt();
      } else if (target.closest('[data-insp="rays"]')) {
        this.actions.onToggleSensorRays();
      }
    });
  }

  isModalOpen(): boolean {
    return this.modalOpen;
  }

  setModalOpen(open: boolean): void {
    this.modalOpen = open;
    this.modal.classList.toggle('open', open);
  }

  toggleModal(): void {
    this.setModalOpen(!this.modalOpen);
  }

  render(snap: UIStateSnapshot): void {
    document.body.classList.toggle('high-contrast', snap.highContrast);

    // 1. Update Per-Ant Inspector in-place (zero button click flicker)
    if (snap.selectedAnt) {
      const ant = snap.selectedAnt;
      const sp = SPECIES[ant.speciesId];
      this.inspector.classList.add('visible');
      this.inspDot.style.background = sp.cssColor;
      this.inspTitle.textContent = `${sp.name} #${ant.id + 1}`;
      this.inspSci.textContent = sp.scientific;
      this.inspCaste.textContent = ant.role.toUpperCase();
      this.inspState.textContent = ant.state.replace('_', ' ');
      this.inspZone.textContent = ant.underground
        ? `${sp.side.toUpperCase()} Cutaway`
        : 'Gingerbread Mansion';
      this.inspEnergy.textContent = `${Math.round(ant.energy * 100)}%`;
      this.inspCarrying.textContent = ant.carryingCategory
        ? ant.carryingCategory.toUpperCase()
        : '—';
      this.inspVector.textContent = `${ant.vectorHits}${
        ant.lastVectorScore > 0 ? ` (${(ant.lastVectorScore * 100).toFixed(0)}%)` : ''
      }`;
      this.inspBarL.style.width = `${Math.min(100, ant.sensorLeft * 220)}%`;
      this.inspBarC.style.width = `${Math.min(100, ant.sensorCenter * 220)}%`;
      this.inspBarR.style.width = `${Math.min(100, ant.sensorRight * 220)}%`;
      this.inspFollowBtn.classList.toggle('active', snap.followAnt);
      this.inspFollowBtn.textContent = snap.followAnt ? 'Following' : 'Follow Ant';
      this.inspRaysBtn.classList.toggle('active', snap.sensorRaysEnabled);
      this.inspRaysBtn.textContent = `Rays ${snap.sensorRaysEnabled ? 'On' : 'Off'}`;
    } else {
      this.inspector.classList.remove('visible');
    }

    // 2. Optional Live Metrics HUD (hidden by default)
    this.metricsHud.classList.toggle('visible', snap.metricsHudVisible);
    if (snap.metricsHudVisible) {
      const rows = snap.colonies
        .map((c) => {
          const sp = SPECIES[c.speciesId];
          return `<div class="hud-line"><span class="left"><i class="dot" style="background:${sp.cssColor}"></i>${sp.name}</span><strong>${c.population} · ${Math.round(c.foodStored)}g</strong></div>`;
        })
        .join('');
      this.metricsHud.innerHTML = `
        <div class="hud-line" style="margin-bottom:6px;padding-bottom:6px;border-bottom:1px solid var(--border)">
          <span>Mansion ${(snap.mansionIntegrity * 100).toFixed(1)}%</span>
          <strong>${Math.round(snap.fps)} FPS</strong>
        </div>
        ${rows}
        <div class="hud-line" style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border);color:var(--muted)">
          <span>Vectors: ${snap.vectorStats.totalVectors}</span>
          <span>${snap.kioskActive ? 'KIOSK' : `${snap.simSpeed}×`}</span>
        </div>
      `;
    }

    if (!this.modalOpen) return;

    const pct = (snap.mansionIntegrity * 100).toFixed(1);
    const stageLabels: Record<CollapseStage, string> = {
      intact: 'Intact',
      sagging: 'Sagging',
      turret_fallen: 'Turret Fallen',
      collapsed: 'Roof Collapsed',
    };
    this.integrityText.textContent = `Mansion: ${pct}% · ${stageLabels[snap.collapseStage]} (${snap.activeEdibles}/${snap.totalEdibles})`;
    this.integrityFill.style.width = `${Math.max(0, Math.min(100, snap.mansionIntegrity * 100))}%`;
    this.envSummary.textContent = `${snap.env.temperatureC.toFixed(1)}°C · ${Math.round(snap.env.humidityPct)}% RH · ${Math.round(snap.fps)} FPS`;

    this.xrActionBtn.textContent = snap.xrState.label;
    this.xrActionBtn.disabled = !snap.xrState.supportedMode && !snap.xrState.active;
    this.xrActionBtn.style.opacity = this.xrActionBtn.disabled ? '0.45' : '1';
    this.xrActionBtn.classList.toggle('active', snap.xrState.active);

    // Update colony cards in-place
    for (let i = 0; i < snap.colonies.length; i++) {
      const c = snap.colonies[i];
      const els = this.colonyStatEls[i];
      if (!els) continue;
      els.popLabel.textContent = `Ants (+${c.births})`;
      els.popVal.textContent = String(c.population);
      els.foodVal.textContent = String(Math.round(c.foodStored));
      els.bitesVal.textContent = `${c.bitesTaken} / ${c.tunnelsCarved}`;
    }

    // Update speed pills in-place
    for (const [spd, btn] of this.speedButtons) {
      const isActive = (spd === 0 && snap.paused) || (!snap.paused && snap.simSpeed === spd);
      btn.classList.toggle('active', isActive);
    }

    // Update quality pills in-place
    for (const [tier, btn] of this.qualityButtons) {
      btn.classList.toggle('active', snap.qualityTier === tier);
      if (tier === 'auto') {
        btn.textContent = `Auto (${snap.activeQualityLabel})`;
      }
    }

    // Update toggle buttons in-place
    const toggleValues: Record<string, boolean> = {
      pheromone: snap.pheromonesVisible,
      xray: snap.xrayEnabled,
      rays: snap.sensorRaysEnabled,
      hud: snap.metricsHudVisible,
      daynight: snap.dayNightEnabled,
      audio: snap.audioEnabled,
      contrast: snap.highContrast,
      motion: snap.reducedMotion,
    };
    for (const [key, pair] of this.toggleButtons) {
      const isOn = Boolean(toggleValues[key]);
      pair.btn.classList.toggle('on', isOn);
      pair.badge.textContent = isOn ? 'ON' : 'OFF';
    }

    if (this.activeTab === 'arch') {
      const vs = snap.vectorStats;
      const syncLabel =
        snap.syncStatus.mode === 'cloudflare' && snap.syncStatus.connected
          ? `Cloudflare Worker Live (${snap.syncStatus.viewers} online · ${vs.remoteSyncedBatches} Vectorize batches)`
          : snap.syncStatus.mode === 'cloudflare'
          ? `Cloudflare Vectorize Live (${vs.remoteSyncedBatches} batches synced)`
          : 'Local 64-Dim Cosine Engine (Offline Ready)';
      this.vectorKvContainer.innerHTML = `
        <div class="kv-item"><span>Vectors Indexed (64-dim)</span><strong>${vs.totalVectors.toLocaleString()}</strong></div>
        <div class="kv-item"><span>Nearest-Neighbor Queries</span><strong>${vs.queriesTotal.toLocaleString()}</strong></div>
        <div class="kv-item"><span>Avg Retrieval Cosine</span><strong>${(vs.avgCosineScore * 100).toFixed(1)}%</strong></div>
        <div class="kv-item"><span>Renderer / Backend</span><strong>${snap.gpuBackendLabel}</strong></div>
        <div class="kv-item" style="grid-column:span 2"><span>Sync &amp; Vectorize Mode</span><strong>${syncLabel}</strong></div>
      `;
    }
  }
}
