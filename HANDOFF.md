# Handoff for Google Antigravity / Gemini 4 Neon

This repository contains a working prototype and full specifications for the Ant Colony Gingerbread Mansion Simulation.

## Current State (Dec 2026)
- Self-contained `index.html` prototype runs immediately in any modern browser (Three.js CDN).
- Demonstrates: 1 ft × 1 ft four-sided dirt colony with paths/cavities, multi-room gingerbread mansion with candies and frosting, four species with distinct colors/sizes/speeds, simple stigmergic ant brains, slow devouring, OrbitControls, floating “i” icon only UI, per-ant stats on click, 5-minute kiosk auto-rotate.
- In-memory vector store simulation ready for Cloudflare Vectorize.
- README.md and SPEC.md contain the full original requirements + sophisticated feature list.

## What the Prototype Does Well
- Scale and layout match the 1 ft base + mansion spec.
- Minimal UI (“i” icon).
- Responsive and touch-friendly.
- Basic species differentiation.
- Kiosk mode after inactivity.

## Priority Build-Out for Antigravity (recommended order)
1. **Scaffold proper Vite + TypeScript project** (configs already sketched in package.json / vite.config.ts / tsconfig.json). Move logic out of the single HTML into modular src/ files.
2. **Upgrade ant brains**: Expand the FSM (wander / trail-follow / dig / carry / return / rest). Add local pheromone sensing and simple trail deposition. Species-specific parameters and behaviors (Leafcutter cut-and-carry, Fire alarm clustering, Carpenter excavation, Harvester efficient trails).
3. **InstancedMesh for ants**: Scale to 200–2000 ants with good performance. Use LODs and device detection for quality tiers.
4. **Better mansion & devouring**: Higher-detail procedural or loaded geometry. Per-candy / frosting health, shader-based erosion or dissolve, particle crumbs, realistic rates. Brand-style markings (stylized).
5. **Cloudflare integration**:
   - Vectorize: upsert ant state embeddings (pos/vel/energy/role/sensors) and query nearest successful trajectories for retrieval-augmented decisions.
   - Durable Objects + WebSockets for multi-user shared observation.
   - Workers Static Assets for hosting. R2 for assets.
6. **WebGPU pheromone fields**: Compute shader for multi-channel diffusion/evaporation + visualization.
7. **Advanced features** (from README): Progressive destruction physics, cinematic kiosk spline cameras, procedural digging (SDF/CSG/voxels), colony dynamics (queens, castes, birth/death), spatial audio, WebXR, glTF/JSON export, config-driven species/candy/house, accessibility.
8. **Polish**: PBR materials (SSS frosting, specular sugar), shadows, fog, day/night optional, credits in “i” modal, GitHub Actions for asset optimization.

## Starting Prompt (copy-paste into Antigravity)
```
Implement the full Ant Colony Gingerbread Mansion Simulation from the README.md in this repo.

Start from the existing index.html prototype and the modular structure hints. 

Priority:
1. Make a clean Vite + TypeScript project.
2. Significantly upgrade the ant brains (FSM + stigmergy + species differences) and use InstancedMesh.
3. Improve the gingerbread mansion visuals and make devouring more realistic (per-object health + particles).
4. Add Cloudflare Vectorize persistence for ant states and Durable Objects for shared state.
5. Then layer sophisticated features (WebGPU pheromones, multi-user, advanced destruction, cinematic cameras, etc.).

Keep the UI minimal (only floating “i” icon). Target 60 fps desktop / solid mobile. Use best practices for Three.js + Cloudflare.

The prototype is a working reference — expand it rather than replace the core experience.
```

## Files to focus on
- index.html (current prototype)
- README.md (full specs + feature list)
- SPEC.md (schema & architecture)
- (to be created) src/main.ts, src/ants.ts, src/mansion.ts, src/vectorize.ts, wrangler.toml, etc.

## Notes for the agent
- Scale: 1 unit ≈ 1 inch. Base 12×12. Mansion up to ~12 units tall.
- Four species: Leafcutter (Atta), Fire (Solenopsis), Carpenter (Camponotus), Harvester (Pogonomyrmex).
- Default site has no text except the “i” icon.
- After 5 minutes idle → kiosk auto-rotate.
- Best Cloudflare tooling: Workers Static Assets + Vectorize + Durable Objects + R2.

Clone this repo and begin. The prototype already runs; build on it.
