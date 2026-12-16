# HANDOFF.md — Ant Colony Gingerbread Mansion Simulation

**For Google Antigravity / Gemini 4 Neon (or /swarm)**

This document is the primary hand-off. Start here.

## Current State (Dec 15–16 2026)

Public repo: https://github.com/maximusmaximus/ant-colony-gingerbread-mansion-sim

### What is already built and runnable
- **Self-contained `index.html`** (Three.js 0.170 via CDN, no build step required). Open it in any modern browser.
- Four species with distinct parameters (color, size, speed, digRate, trail strength, load, aggression).
- ~280 ants with simple but functional **FSM brains**:
  - States: `WANDER`, `SEEK_FOOD`, `CARRY`, `RETURN`, `DIG`
  - Species-specific biases (Carpenters dig more, Harvesters stronger trail follow, Fire more aggressive).
- Coarse **pheromone influence grid** (24×24) with deposit on carry/high-energy and evaporation.
- Procedural gingerbread mansion: multi-level body, frosting drips/ridge, windows, 40+ brand-style candies (M&M spheres, gumdrops, candy-cane segments).
- Dirt base with four-sided walls and simple path grooves (1 unit = 1 inch, base ≈ 12×12).
- Progressive devouring (house scales down over time + individual candy health/scale reduction).
- Full UI matching requirements: only floating “i” icon + modal, click-to-select ant stats panel, 5-minute idle → kiosk auto-rotate (OrbitControls).
- In-memory Vectorize simulation (upsert of position/velocity/energy/state).
- Responsive, shadows, ACES tone mapping, fog, mobile-friendly pixelRatio cap.

### What is intentionally still placeholder / next priority
1. **Cloudflare Vectorize real integration** (Workers + bindings, batch upserts, nearest-neighbor queries for retrieval-augmented decisions).
2. **Durable Objects + WebSockets** for multi-user shared simulation.
3. **WebGPU compute pheromone fields** (replace CPU grid).
4. **True progressive destruction**: per-candy/frosting health with shader erosion or mesh morphing, particle crumbs, optional Rapier.js physics for broken pieces.
5. **Procedural / evolving tunnels** (CSG, SDF, or voxel digging that persists).
6. **High-fidelity PBR assets** (KTX2/Draco compressed models from R2, SSS frosting, brand-accurate markings).
7. **Advanced brains**: tiny MLPs or Workers AI scoring, full Vectorize retrieval of successful past trajectories, evolutionary parameter adaptation.
8. **Colony dynamics**: queens, brood chambers, castes, birth/death.
9. **Cinematic kiosk paths**, spatial audio, WebXR, export (glTF/JSON), config-driven species/house, quality tiers, accessibility.
10. Full Vite + TypeScript project structure with modular files (recommended for long-term).

## How to Run Right Now
1. Clone the repo.
2. Open `index.html` directly in a browser (or serve with any static server).
3. Interact: orbit/zoom/pan, click ants for stats, wait 5 min for kiosk, open “i” for info.

## Recommended Next Implementation Order for Antigravity
1. **Keep the single-file prototype working** while you scaffold a Vite + TypeScript project.
2. Extract ants, house, pheromone, and UI into modules.
3. Add real Cloudflare Worker + Vectorize + Durable Object bindings (see SPEC.md for schema).
4. Implement GPU pheromone compute + visual heatmap/trails.
5. Replace scale-based devouring with per-object health + visual destruction.
6. Layer the remaining sophisticated features from README.md / SPEC.md.
7. Optimize (InstancedMesh for all ants, LOD, device detection) and deploy to Cloudflare Workers Static Assets.

## Starting Prompt (copy-paste ready)
```
You are continuing development of the Ant Colony Gingerbread Mansion Simulation.

Repo: https://github.com/maximusmaximus/ant-colony-gingerbread-mansion-sim

Read HANDOFF.md, README.md, and SPEC.md first. Then examine the current enhanced index.html prototype.

Goals:
- Preserve the working single-file demo while expanding into a proper Vite + TypeScript + Three.js (WebGPU preferred) project.
- Implement the full original requirements plus the sophisticated feature list.
- Priority order: solid real-time simulation → Vectorize persistence & nearest-neighbor brains → Durable Objects multi-user → WebGPU pheromones → realistic progressive destruction → remaining polish.

Target performance: 60 fps desktop (500–2000 ants), 30+ fps mobile (100–400 ants).
UI constraint: default view has no text except the floating “i” icon.
Scale: 1 unit = 1 inch; base 12×12; mansion up to ~12-unit cube.

Use the existing prototype as the concrete starting point. Make the simulation feel alive, watchable, and progressively more sophisticated.
```

## Files in this hand-off
- `index.html` — Enhanced runnable prototype (current best demo).
- `README.md` — Full original specs + sophisticated feature list + roadmap.
- `SPEC.md` — Technical schema, Vectorize details, architecture diagram, performance targets.
- `HANDOFF.md` — This document (primary entry point for agents).
- `package.json` — Minimal stub (expand into full Vite project).

**The prototype already demonstrates the core scale, species differentiation, basic ant brains, devouring, minimal UI, and kiosk behavior.** Use it as the foundation and build the remaining sophisticated layers on top.

Good luck — make it spectacular.
