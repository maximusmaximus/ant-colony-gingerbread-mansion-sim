import * as THREE from 'three';
import { WORLD } from '../config/worldConfig';

interface CrumbParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  scale: number;
  life: number;
  maxLife: number;
  floorY: number;
}

export class CrumbPhysicsSystem {
  readonly mesh: THREE.InstancedMesh;
  private readonly maxCount: number;
  private particles: CrumbParticle[];
  private cursor = 0;
  private dummy = new THREE.Object3D();
  private colorTmp = new THREE.Color();

  constructor(maxCount = 500) {
    this.maxCount = maxCount;
    const geo = new THREE.DodecahedronGeometry(0.055, 0);
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.55,
      metalness: 0.04,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    this.particles = [];
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < maxCount; i++) {
      this.mesh.setMatrixAt(i, zeroMat);
      this.mesh.setColorAt(i, this.colorTmp.setHex(0xffffff));
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        scale: 1,
        life: 0,
        maxLife: 1,
        floorY: WORLD.TERRACE_Y + 0.04,
      });
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  emitBurst(
    origin: THREE.Vector3,
    colorHex: number,
    count = 3,
    isSoil = false
  ): void {
    this.colorTmp.setHex(colorHex);
    for (let n = 0; n < count; n++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.maxCount;
      const p = this.particles[idx];
      p.active = true;
      p.pos.copy(origin);
      p.pos.x += (Math.random() - 0.5) * 0.14;
      p.pos.y += (Math.random() - 0.5) * 0.12;
      p.pos.z += (Math.random() - 0.5) * 0.14;

      const spread = isSoil ? 0.55 : 0.95;
      p.vel.set(
        (Math.random() - 0.5) * spread,
        0.5 + Math.random() * (isSoil ? 0.45 : 1.15),
        (Math.random() - 0.5) * spread
      );
      p.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      p.rotVel.set(
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10,
        (Math.random() - 0.5) * 10
      );
      p.scale = (isSoil ? 0.85 : 0.7) + Math.random() * 0.85;
      p.maxLife = 1.8 + Math.random() * 1.9;
      p.life = p.maxLife;
      p.floorY = isSoil ? 0.14 : WORLD.TERRACE_Y + 0.05;

      this.mesh.setColorAt(idx, this.colorTmp);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    const gravity = -9.2;
    let anyChanged = false;

    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyChanged = true;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      p.vel.y += gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      if (p.pos.y < p.floorY) {
        p.pos.y = p.floorY;
        p.vel.y *= -0.32;
        p.vel.x *= 0.65;
        p.vel.z *= 0.65;
      }

      p.rot.x += p.rotVel.x * dt;
      p.rot.y += p.rotVel.y * dt;
      p.rot.z += p.rotVel.z * dt;

      const fade = Math.min(1, p.life / 0.55);
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.scale.setScalar(p.scale * fade);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    if (anyChanged) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  clear(): void {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.maxCount; i++) {
      this.particles[i].active = false;
      this.mesh.setMatrixAt(i, zero);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
