# Ant Colony Gingerbread Mansion Simulation

**Agent-ready full specifications** for a high-resolution, interactive 3D web simulation of four ant colonies of different species, powered by ant brains and a vector database for state/movements. The world is a 1 ft × 1 ft four-sided dirt colony with visible paths and cavities, topped by a sophisticated multi-room gingerbread mansion (up to 1 ft cube) that the ants enter, mix in, and devour at a realistic rate.

Created for implementation by **Google Antigravity** agents (Gemini 4 Neon as default/planner, optionally with Orchestrator + Hydrogen executor or /swarm multi-agent).

## Original Requirements
- Four-sided 1 ft × 1 ft colony, 3-inch dirt width with paths and cavities visible.
- Tops connect through a detailed gingerbread mansion with many rooms, realistic frosting, and brand-name style candies.
- High resolution 3D (higher than expected).
- Ant brains + vector database for state and movements.
- Full functional simulation; humans can watch and enable per-ant stats mode.
- House up to 1 ft tall cube.
- Default UI: **no text**, only floating “i” icon with all info (style of other apps in the user’s repos).
- Interactive on any device, viewport-optimized.
- 5 minutes of no interaction → kiosk mode rotating around the whole model.
- Best Cloudflare tooling + GitHub for display/source.

## Tech Stack (Dec 2026 best practices)
- **Frontend**: Vite + TypeScript + Three.js (WebGPURenderer preferred, WebGL2 fallback). InstancedMesh, OrbitControls, LODs, KTX2/Draco, pixelRatio ≤ 2.
- **Hosting**: Cloudflare Workers with Static Assets (preferred over Pages for new projects). GitHub repo as source; auto-deploy.
- **State**: Cloudflare **Vectorize** (20M vectors/index, 1536 dims, metadata, namespaces) for embeddings of positions, velocities, behaviors, trajectories. **Durable Objects** for authoritative/shared state + WebSockets. R2 for assets. Optional Workers AI.
- **Simulation**: Client-side primary loop. Hybrid brains (FSM + pheromone sensors + optional neural/retrieval). GPU pheromone fields.

## Geometry & Scale
- 1 unit = 1 inch. Base 12×12. Dirt ~3 units wide cutaways showing tunnels/cavities. Mansion up to 12-unit cube, multi-room with interiors.

## Species
1. **Leafcutter (Atta)** — Greenish, carry leaf/candy fragments, fungus gardeners.
2. **Fire (Solenopsis)** — Reddish, aggressive, form rafts/clusters under stress.
3. **Carpenter (Camponotus)** — Larger, dark, excavate wood-like cavities.
4. **Harvester (Pogonomyrmex)** — Seed/candy collectors, efficient trail optimizers.

Distinct sizes, colors, speeds, dig rates, trail strengths, and behaviors.

## Vectorize Schema
64–128 dims cosine (or up to 1536). Normalized pos/vel/energy/role/sensors/age + metadata (species, colony, timestamp, role, carrying, etc.). Batch upserts. Namespaces per colony. Used for nearest-neighbor queries of successful trails and historical state.

## UI
- Floating “i” icon only. Modal with info, controls, species, credits, architecture notes.
- Click ant for individual stats + optional camera follow.
- Idle timer (5 min) → kiosk auto-rotate / cinematic paths. Exit on any input.
- Optional stats panel toggle via “i” or keyboard.

## Sophisticated Feature Additions (to maximize impressiveness for Neon / Antigravity)
1. **WebGPU Compute Pheromone Fields**: Multi-channel diffusion + evaporation on GPU for large-scale trails. Visualized as glowing or heatmap overlays.
2. **Durable Objects Multi-User Sync**: Shared real-time simulation via WebSockets for multiple concurrent viewers. Optional collaborative food placement or observation modes.
3. **Progressive Destruction Physics**: Per-candy/frosting health, mesh erosion/shader dissolve, particle crumbs, structural collapse. Physics-based carrying of pieces (optional Rapier.js).
4. **Advanced Ant Brains**: Hybrid FSM + Braitenberg-style sensors + retrieval-augmented decisions from Vectorize nearest successful trajectories. Optional tiny on-device MLPs (ONNX or Workers AI). Species-specific parameters that can evolve over long runs based on success metrics.
5. **High-Fidelity PBR**: Subsurface scattering on frosting/candies, specular sugar textures, brand-style markings (stylized M&Ms “m”, candy cane stripes, gumdrops). Dynamic shadows, wet/dry transitions. KTX2 + Draco compressed.
6. **Cinematic Kiosk Camera**: Smooth spline paths (orbit, room interiors, follow selected ant, day/night cycle).
7. **Deep Stats & Visualization**: Per-ant brain sensor rays / activity overlay, pheromone heatmaps, colony metrics (population, energy, trail strength, caste).
8. **Procedural / Evolving Tunnels**: Real-time CSG, SDF, or voxel digging so ants excavate visible cavities that persist and expand.
9. **Automatic Quality Tiers**: Device detection — mobile 100–400 ants, desktop 500–2000+. LOD, reduced particle counts, DPR cap.
10. **Colony Dynamics**: Queens, brood chambers, caste differentiation (workers/majors/soldiers), birth/death cycles, environmental factors (simulated humidity/temperature affecting activity).
11. **Spatial Audio**: PositionalAudio for chewing, movement, ambient colony sound. Optional mute.
12. **Export & Sharing**: glTF export of current mansion state, trajectory JSON from Vectorize, screenshot or video capture.
13. **WebXR Support**: Optional immersive viewing on supported devices.
14. **Config-Driven**: JSON/YAML for species parameters, candy types, house complexity, so agents can easily iterate and extend.
15. **Accessibility**: Keyboard camera controls, reduced-motion option, high-contrast stats.
16. **Asset Pipeline**: R2 for models/textures, free/CC credits listed in the “i” modal. GitHub Actions for optimization (texture compression, etc.).

## Implementation Roadmap for Antigravity Agent
1. Scaffold Vite + TypeScript + Three.js project with responsive canvas, OrbitControls (damping + auto-rotate), floating “i” icon, 5-min idle kiosk.
2. Build dirt cutaway base (four-sided visible paths/cavities) + placeholder multi-room mansion.
3. Implement InstancedMesh ants (four species, distinct colors/sizes) with basic FSM + local sensing + simple stigmergy.
4. Add devouring visuals (scale erosion, particle crumbs, per-object health).
5. Integrate Cloudflare Worker bindings for Vectorize (upsert + query) + Durable Objects.
6. Replace placeholders with high-res PBR assets (frosting, brand-style candies).
7. Add sophisticated features incrementally (pheromone GPU fields, multi-user, advanced brains, digging, etc.) with verification at each step.
8. Optimize for 60 fps desktop / 30+ mobile. Deploy to Cloudflare Workers Static Assets. Document.

## Starting Prompt for Gemini 4 Neon in Antigravity
```
Implement the full Ant Colony Gingerbread Mansion Simulation described in this README.

Prioritize a working, visually impressive, performant prototype first (responsive 3D scene, four species ants with basic brains, visible dirt paths + mansion, devouring, “i” icon, kiosk mode).

Then add Cloudflare Vectorize persistence and Durable Objects for shared state.

Finally layer in the sophisticated features (WebGPU pheromone fields, progressive destruction, advanced brains, procedural digging, cinematic cameras, etc.).

Target 60 fps on desktop and solid performance on mobile. Use best practices for Three.js + Cloudflare Workers + Vectorize.

The prototype index.html in this repo can serve as a starting reference.
```

## Prototype
See `index.html` for a self-contained Three.js prototype demonstrating the core scene, four species, simple stigmergic brains, devouring, OrbitControls, “i” modal, stats, and kiosk auto-rotate. It runs immediately in any modern browser.

---

**Research & initial prototype by the Grok team for Max Infeld · December 2026**

This repository is optimized for agentic building. Clone it and feed the README + prototype to Antigravity / Gemini 4 Neon (or /swarm) for the full sophisticated implementation.
