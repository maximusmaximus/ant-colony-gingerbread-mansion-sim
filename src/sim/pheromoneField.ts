import * as THREE from 'three';
import { WORLD } from '../config/worldConfig';

export interface AntennaReading {
  left: number;
  center: number;
  right: number;
  alarm: number;
}

export class PheromoneField {
  readonly res: number;
  private readonly size: number;
  private food: Float32Array[];      // 4 species channels
  private scratch: Float32Array;
  private alarm: Float32Array;
  private rgbaData: Uint8Array<ArrayBuffer>;
  private dataTex: THREE.DataTexture;
  readonly overlayMesh: THREE.Mesh;
  private visible = false;
  private stepAccum = 0;

  constructor(res = 64) {
    this.res = res;
    this.size = res * res;
    this.food = [
      new Float32Array(this.size),
      new Float32Array(this.size),
      new Float32Array(this.size),
      new Float32Array(this.size),
    ];
    this.scratch = new Float32Array(this.size);
    this.alarm = new Float32Array(this.size);

    this.rgbaData = new Uint8Array(this.size * 4);
    this.dataTex = new THREE.DataTexture(this.rgbaData, res, res, THREE.RGBAFormat);
    this.dataTex.magFilter = THREE.LinearFilter;
    this.dataTex.minFilter = THREE.LinearFilter;
    this.dataTex.needsUpdate = true;

    // Custom GLSL Shader Material rendering glowing multi-species pheromone highways!
    const shaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uField: { value: this.dataTex },
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uField;
        uniform float uTime;
        varying vec2 vUv;

        void main() {
          vec4 p = texture2D(uField, vec2(vUv.x, 1.0 - vUv.y));
          // Species glow palette: Emerald (Leafcutter), Crimson (Fire), Sapphire (Carpenter), Amber (Harvester)
          vec3 c0 = vec3(0.24, 0.96, 0.48) * p.r;
          vec3 c1 = vec3(1.00, 0.30, 0.20) * p.g;
          vec3 c2 = vec3(0.42, 0.68, 1.00) * p.b;
          vec3 c3 = vec3(1.00, 0.78, 0.25) * p.a;

          vec3 col = c0 + c1 + c2 + c3;
          float intensity = max(max(p.r, p.g), max(p.b, p.a));
          float pulse = 0.88 + 0.12 * sin(uTime * 3.0 + (vUv.x + vUv.y) * 14.0);
          float alpha = smoothstep(0.03, 0.55, intensity) * 0.78 * pulse;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col * 1.45, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const planeGeo = new THREE.PlaneGeometry(WORLD.BASE_SIZE - 0.16, WORLD.BASE_SIZE - 0.16);
    planeGeo.rotateX(-Math.PI / 2);
    this.overlayMesh = new THREE.Mesh(planeGeo, shaderMat);
    this.overlayMesh.position.y = WORLD.TERRACE_Y + 0.29;
    this.overlayMesh.visible = false;
    this.overlayMesh.renderOrder = 5;
  }

  setVisible(vis: boolean): void {
    this.visible = vis;
    this.overlayMesh.visible = vis;
  }

  isVisible(): boolean {
    return this.visible;
  }

  private worldToGrid(x: number, z: number): [number, number] {
    const half = WORLD.BASE_SIZE / 2;
    const gx = Math.floor(((x + half) / WORLD.BASE_SIZE) * this.res);
    const gz = Math.floor(((z + half) / WORLD.BASE_SIZE) * this.res);
    return [
      Math.max(0, Math.min(this.res - 1, gx)),
      Math.max(0, Math.min(this.res - 1, gz)),
    ];
  }

  depositFood(speciesId: number, x: number, z: number, amount: number): void {
    const [gx, gz] = this.worldToGrid(x, z);
    const idx = gz * this.res + gx;
    const grid = this.food[speciesId];
    grid[idx] = Math.min(1.0, grid[idx] + amount);
  }

  depositAlarm(x: number, z: number, amount: number): void {
    const [gx, gz] = this.worldToGrid(x, z);
    const idx = gz * this.res + gx;
    this.alarm[idx] = Math.min(1.0, this.alarm[idx] + amount);
  }

  sample(speciesId: number, x: number, z: number): number {
    const [gx, gz] = this.worldToGrid(x, z);
    return this.food[speciesId][gz * this.res + gx];
  }

  sampleBraitenberg(
    speciesId: number,
    x: number,
    z: number,
    headingRad: number,
    sensorDist = 0.55,
    sensorSpread = 0.52
  ): AntennaReading {
    const lx = x + Math.sin(headingRad + sensorSpread) * sensorDist;
    const lz = z + Math.cos(headingRad + sensorSpread) * sensorDist;
    const cx = x + Math.sin(headingRad) * sensorDist;
    const cz = z + Math.cos(headingRad) * sensorDist;
    const rx = x + Math.sin(headingRad - sensorSpread) * sensorDist;
    const rz = z + Math.cos(headingRad - sensorSpread) * sensorDist;

    const [ax, az] = this.worldToGrid(x, z);
    return {
      left: this.sample(speciesId, lx, lz),
      center: this.sample(speciesId, cx, cz),
      right: this.sample(speciesId, rx, rz),
      alarm: this.alarm[az * this.res + ax],
    };
  }

  update(dt: number, elapsedTime: number): void {
    const mat = this.overlayMesh.material as THREE.ShaderMaterial;
    mat.uniforms.uTime.value = elapsedTime;

    this.stepAccum += dt;
    if (this.stepAccum < 0.08) return; // Diffuse/evaporate at ~12.5 Hz (fast & stable)
    const stepDt = Math.min(this.stepAccum, 0.25);
    this.stepAccum = 0;

    const evap = Math.pow(0.92, stepDt * 6.0);
    const alarmEvap = Math.pow(0.75, stepDt * 6.0);
    const diff = 0.14;
    const res = this.res;

    for (let s = 0; s < 4; s++) {
      const src = this.food[s];
      const dst = this.scratch;
      for (let z = 1; z < res - 1; z++) {
        const row = z * res;
        for (let x = 1; x < res - 1; x++) {
          const i = row + x;
          const avg =
            (src[i - 1] + src[i + 1] + src[i - res] + src[i + res]) * 0.25;
          dst[i] = (src[i] * (1 - diff) + avg * diff) * evap;
        }
      }
      src.set(dst);
    }

    for (let i = 0; i < this.size; i++) {
      this.alarm[i] *= alarmEvap;
    }

    if (this.visible) {
      // Upload RGBA heatmap texture to GPU
      const f0 = this.food[0];
      const f1 = this.food[1];
      const f2 = this.food[2];
      const f3 = this.food[3];
      const out = this.rgbaData;
      for (let i = 0; i < this.size; i++) {
        const j = i * 4;
        // DataTexture row flip matches PlaneGeometry UVs
        out[j] = Math.min(255, Math.floor(f0[i] * 255));
        out[j + 1] = Math.min(255, Math.floor(f1[i] * 255));
        out[j + 2] = Math.min(255, Math.floor(f2[i] * 255));
        out[j + 3] = Math.min(255, Math.floor(f3[i] * 255));
      }
      this.dataTex.needsUpdate = true;
    }
  }

  getColonyStrengths(): [number, number, number, number] {
    const out: [number, number, number, number] = [0, 0, 0, 0];
    for (let s = 0; s < 4; s++) {
      let sum = 0;
      const g = this.food[s];
      for (let i = 0; i < this.size; i++) sum += g[i];
      out[s] = sum;
    }
    return out;
  }

  clear(): void {
    for (let s = 0; s < 4; s++) this.food[s].fill(0);
    this.alarm.fill(0);
    this.rgbaData.fill(0);
    this.dataTex.needsUpdate = true;
  }
}
