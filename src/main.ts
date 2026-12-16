// src/main.ts — Expanded modular starting point for Antigravity
// Run with Vite. Builds on the prototype concepts.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// === CONFIG ===
const CONFIG = {
  baseSize: 12,
  dirtHeight: 3.5,
  antsPerColony: 60,
  devourRate: 0.000012,
  kioskTimeout: 5 * 60 * 1000,
};

// Species with expanded parameters
export const SPECIES = [
  { id: 0, name: 'Leafcutter', color: 0x4a7c3a, size: 0.18, speed: 0.042, digRate: 0.8, trailStrength: 1.2, roleBias: 'forager' },
  { id: 1, name: 'Fire', color: 0xc43a2a, size: 0.15, speed: 0.058, digRate: 0.4, trailStrength: 0.7, roleBias: 'soldier' },
  { id: 2, name: 'Carpenter', color: 0x2a2a2a, size: 0.22, speed: 0.032, digRate: 1.4, trailStrength: 0.9, roleBias: 'excavator' },
  { id: 3, name: 'Harvester', color: 0x8b6a3a, size: 0.17, speed: 0.048, digRate: 0.6, trailStrength: 1.5, roleBias: 'forager' },
];

// Ant class with richer FSM
class Ant {
  mesh: THREE.Group;
  species: typeof SPECIES[0];
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  energy = 0.8;
  role: string;
  state: 'wander' | 'trail' | 'dig' | 'carry' | 'return' = 'wander';
  age = 0;

  constructor(species: typeof SPECIES[0], position: THREE.Vector3) {
    this.species = species;
    this.pos.copy(position);
    this.role = species.roleBias;
    // mesh creation omitted for brevity — see prototype index.html
  }

  update(dt: number, houseCenter: THREE.Vector3) {
    this.age += dt;
    // FSM transitions + stigmergy placeholder
    if (this.state === 'wander' && Math.random() < 0.01) this.state = 'trail';
    // ... expand with pheromone sensing, energy, carrying logic
    this.pos.add(this.vel.clone().multiplyScalar(dt * 60));
  }
}

// Scene setup, mansion, dirt walls, animation loop — expand from prototype
// Vectorize client stub:
export async function upsertAntState(id: string, embedding: number[], metadata: any) {
  // TODO: replace with Cloudflare Vectorize binding
  console.log('upsert', id, metadata);
}

console.log('Modular starting point ready for Antigravity expansion');
