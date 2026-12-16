# Ant Colony Gingerbread Mansion Simulation

- **Live Demo (GitHub Pages)**: https://maximusmaximus.github.io/ant-colony-gingerbread-mansion-sim/
- **Live Full-Stack Demo (Cloudflare Workers + Vectorize + Durable Objects)**: https://ant-colony-gingerbread-mansion-sim.maxinfeld-artshow.workers.dev/

Both URLs automatically connect to the live Cloudflare Worker for shared multi-user WebSocket presence (`SimRoom` Durable Object), cross-viewer candy drops, and live 64-dim cosine Cloudflare Vectorize upserts (`ant-colony-states`). Append `?worker=local` to run purely offline in browser memory.

A high-resolution, interactive 3D web simulation of four distinct ant species colonies living inside a **1 ft × 1 ft four-sided glass cutaway dirt terrarium**, climbing out into a detailed **multi-room Victorian gingerbread mansion** (up to a 1 ft cube), mixing across rooms, and progressively devouring candies, frosting, and gingerbread walls.

## Features Implemented

### 3D Diorama & Procedural PBR Assets (`1 unit = 1 inch`)
- **4-Sided Cutaway Dirt Terrarium (`12″ × 12″ × 3.6″`)**: Displaced 3D soil cutaway walls behind clear museum glass on all four sides (North, South, West, East) resting on a walnut gallery plinth. Each face displays carved underground tunnels, a Queen's Royal Chamber, pulsing brood nursery, and species-specific specialty chamber (Leafcutter fungus garden, Fire warm nest, Carpenter carved gallery, Harvester sugar granary).
- **Real-Time Procedural Digging**: Excavator and Carpenter ants dynamically carve brand-new subterranean tunnel branches and mini-chambers directly into the cutaway soil geometry while kicking loose falling soil crumbs.
- **Multi-Room Victorian Gingerbread Mansion**: Ground-floor rooms (Grand Foyer with wafer staircase, Candy Parlor with hearth, Sugar Banquet Hall with wafer table, Frosting Kitchen), upper mezzanine & overhanging balcony, octagonal corner turret tower with gumdrop finial, dormer windows, chimney with marshmallow puffs, and glowing translucent sugar-glass windows.
- **Procedural High-Res PBR Textures**: Spiced porous baked gingerbread, piped royal icing clearcoat, chocolate-wafer scalloped shingles, brand-style glossy `"m"` M&M's (6 colors), swirled red & green peppermint wheels, helical candy canes, and sparkling sugar-coated gumdrops.

### Four Distinct Ant Species & Hybrid Brains
| Side | Species | Specialty | Behavior Highlights |
| --- | --- | --- | --- |
| **North** | **Leafcutter** (*Atta cephalotes*) | Fungus Gardeners | Harvests gumdrops & frosting to feed its glowing subterranean fungus garden |
| **South** | **Fire** (*Solenopsis invicta*) | Aggressive Swarmers | Fast, aggressive swarmers triggering alarm pheromones & rival skirmishes |
| **West** | **Carpenter** (*Camponotus pennsylvanicus*) | Master Excavators | Large obsidian workers excelling at chewing gingerbread walls & carving new tunnels |
| **East** | **Harvester** (*Pogonomyrmex barbatus*) | Trail Optimizers | Strongest pheromone trails & highest Vectorize nearest-neighbor trajectory recall |

- **Articulated InstancedMesh Rendering**: Hundreds to 2,000 ants rendered in 3 draw calls with sculpted multi-segment bodies, animated tripod-gait scurrying legs, and color-matched carried crumbs clamped in their mandibles.
- **Hybrid Ant Brain**: 10-state FSM + Braitenberg dual-antenna pheromone sensors + **64-dim cosine-similarity Vectorize memory** partitioned per colony namespace, with evolutionary trail/vector weight reinforcement and Queen brood hatching.
- **Progressive Destruction, Structural Collapse & Crumb Physics**: 188 individually tracked candies, icicles, interior treats, and structural panels erode and shrink as ants chew, emitting bouncing 3D physics crumbs. As structural walls weaken, the roof progressively sags, the octagonal turret spire snaps and tumbles onto the terrace, and the gable roof caves in with debris bursts (also testable on demand via **Trigger Collapse**).
- **Shader Pheromone Heatmap**: Real-time multi-channel diffusing & evaporating pheromone grid rendered via custom GLSL additive glow overlay.

### Minimalist UI, Kiosk Mode, WebXR & Tools
- **Zero-Text Default View**: Only a single floating translucent **`i`** icon is visible by default.
- **Click-to-Inspect Any Ant**: Click any ant to inspect its caste, FSM state, energy, carrying item, live Braitenberg L/C/R sensor bars, Vectorize retrieval hits, 3D antenna sensor rays, Vector retrieval tether line, and toggle **Follow Ant** camera lock.
- **5-Minute Idle → Cinematic Kiosk Tour**: Smooth Catmull-Rom spline tour gliding past all four cutaway faces, mansion interior, and roof spire; exits instantly on any user input.
- **WebXR 1:1 Tabletop AR/VR Mode**: On WebXR-capable headsets and devices, enter immersive AR passthrough or VR directly from the `i` modal to view the entire 1 ft × 1 ft diorama scaled to true physical 1:1 tabletop dimensions (`1 in = 0.0254 m`).
- **Controls & Exports (inside `i` modal)**: Speed (`Pause` – `20×`), Quality Tier (`Auto` / `Mobile` / `Balanced` / `Ultra`), Interior X-Ray Cutaway (`X`), Pheromone Heatmap (`P`), Live Metrics HUD (`M`), Day/Night Cycle (`N`), Procedural Spatial Audio (`A`), Drop Candy Treat (`T` or `Shift+Click`), Trigger Collapse, WebXR AR/VR, Rebuild Mansion, Export `.GLB`, Export Vectorize `.JSON`, and Screenshot `.PNG`.

## Local Development

```bash
npm install
npm run dev
```

Build production bundle:

```bash
npm run build
npm run preview
```

## Cloudflare Workers + Vectorize + Durable Objects Deployment

This repository includes a complete Cloudflare Workers backend in [`worker/`](./worker) and [`wrangler.jsonc`](./wrangler.jsonc) for shared multi-user WebSocket sync (`SimRoom` Durable Object) and persistent 64-dim cosine Vectorize state indexing:

```bash
# 1. Create the 64-dim cosine Vectorize index
npx wrangler vectorize create ant-colony-states --dimensions=64 --metric=cosine

# 2. Create optional R2 bucket
npx wrangler r2 bucket create ant-colony-mansion-assets

# 3. Build frontend + deploy Worker with Static Assets
npm run build
npx wrangler deploy
```

To connect the GitHub Pages frontend to a deployed Worker, append `?worker=https://your-worker.workers.dev` to the URL or set `VITE_WORKER_URL` at build time. Without a Worker URL, the app runs seamlessly using the built-in client-side 64-dim cosine Vectorize engine.

## Repository Layout
- `src/` — Modular TypeScript + Three.js simulation, textures, world geometry, Vectorize engine, and UI
- `worker/` — Cloudflare Worker API (`/api/vectorize/*`, `/api/ws`, `/api/health`) and `SimRoom` Durable Object
- `.github/workflows/pages.yml` — Automated GitHub Pages build & deploy workflow
- `legacy/prototype-standalone.html` — Original single-file Three.js prototype preserved for reference
- `SPEC.md` & `HANDOFF.md` — Technical specifications and build notes
