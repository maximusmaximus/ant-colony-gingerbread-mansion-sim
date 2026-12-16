# Technical Specification: Ant Colony Gingerbread Mansion Simulation

## Architecture Overview

```mermaid
graph TD
    A[Browser Client - Three.js + WebGPU] -->|upsert / query| B[Cloudflare Worker]
    B -->|Vectorize| C[Vectorize Index]
    B -->|WebSocket| D[Durable Object - Sim State]
    B -->|R2| E[Static Assets / Models]
    F[GitHub Source] -->|Deploy| B
    G[Multiple Viewers] -->|Shared via DO| D
```

## Vectorize Details
- Index: one or per-colony namespaces
- Dimensions: 64–128 recommended for performance (can go to 1536)
- Distance: cosine
- Metadata: species, colony_id, role, timestamp, energy, carrying
- Operations: batch upsert every N frames, query nearest for brain decisions and historical replay

## Ant Brain Model
- Hybrid: Finite State Machine (wander, trail-follow, dig, carry, return, rest) + stigmergy (pheromone sensors)
- Optional: Retrieval-augmented (query Vectorize for similar successful past states)
- Optional: Tiny MLP or Workers AI for decision scoring
- Species parameters: speed, dig_rate, trail_strength, aggression, load_capacity, color, size

## Devouring Mechanics
- Each candy / frosting region has health
- Ants in contact reduce health at species-specific rates
- Visual: shader erosion, scale, particle emission of crumbs
- Optional physics: broken pieces become carryable RigidBodies

## Performance Targets
- Desktop: 60 fps with 500–2000 ants
- Mobile: 30+ fps with 100–400 ants
- Use InstancedMesh, GPU compute for pheromones, LOD, texture compression

## Deployment
- Cloudflare Workers + Static Assets
- wrangler.toml with Vectorize, DO, R2 bindings
- GitHub Actions for CI (build, optimize assets, deploy)

This spec is intended to be fed directly to an agentic system for implementation.
