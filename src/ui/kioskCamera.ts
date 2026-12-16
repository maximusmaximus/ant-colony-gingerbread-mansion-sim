import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { WORLD } from '../config/worldConfig';

export interface CameraTransition {
  active: boolean;
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  t: number;
  duration: number;
}

export class CinematicCameraDirector {
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private posCurve: THREE.CatmullRomCurve3;
  private lookCurve: THREE.CatmullRomCurve3;
  private splineT = 0;
  private lastInputTime = performance.now();

  kioskActive = false;
  reducedMotion = false;
  followTarget: THREE.Vector3 | null = null;

  private transition: CameraTransition = {
    active: false,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
    t: 0,
    duration: 1.1,
  };

  private tmpPos = new THREE.Vector3();
  private tmpLook = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, controls: OrbitControls) {
    this.camera = camera;
    this.controls = controls;

    // Closed museum-grade cinematic spline path orbiting the 1ft×1ft diorama:
    // 1. Hero 3/4 gallery shot -> 2. Low cutaway glass sweep (South Fire) ->
    // 3. East Harvester cutaway + Mansion doorway -> 4. High North-East Turret & Roof ->
    // 5. North Leafcutter fungus cutaway -> 6. West Carpenter carved gallery -> back to Hero
    this.posCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(12.5, 11.2, 14.5),
        new THREE.Vector3(2.2, 4.2, 13.8),
        new THREE.Vector3(12.8, 5.4, 5.2),
        new THREE.Vector3(13.2, 13.5, -10.5),
        new THREE.Vector3(-1.8, 4.1, -13.6),
        new THREE.Vector3(-13.4, 5.2, -3.5),
        new THREE.Vector3(-11.8, 12.6, 11.4),
      ],
      true,
      'centripetal'
    );

    this.lookCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 6.2, 0),
        new THREE.Vector3(0, 2.3, 4.5),
        new THREE.Vector3(3.5, 4.2, 0.5),
        new THREE.Vector3(0.5, 8.8, -0.5),
        new THREE.Vector3(0, 2.2, -4.5),
        new THREE.Vector3(-4.0, 2.6, 0),
        new THREE.Vector3(0, 6.8, 0),
      ],
      true,
      'centripetal'
    );
  }

  markUserInteraction(): void {
    this.lastInputTime = performance.now();
    if (this.kioskActive) {
      this.kioskActive = false;
      this.controls.autoRotate = false;
    }
  }

  enterKiosk(): void {
    this.kioskActive = true;
    this.followTarget = null;
    this.transition.active = false;
  }

  exitKiosk(): void {
    this.kioskActive = false;
    this.controls.autoRotate = false;
    this.lastInputTime = performance.now();
  }

  focusColonySide(speciesId: number): void {
    this.exitKiosk();
    this.followTarget = null;
    const views: Array<{ pos: [number, number, number]; target: [number, number, number] }> = [
      // 0: North (Leafcutter)
      { pos: [0.2, 4.4, -14.2], target: [0, 2.3, -4.2] },
      // 1: South (Fire)
      { pos: [0.2, 4.4, 14.2], target: [0, 2.3, 4.2] },
      // 2: West (Carpenter)
      { pos: [-14.2, 4.4, 0.2], target: [-4.2, 2.3, 0] },
      // 3: East (Harvester)
      { pos: [14.2, 4.4, 0.2], target: [4.2, 2.3, 0] },
    ];
    const v = views[speciesId % 4];
    this.glideTo(new THREE.Vector3(...v.pos), new THREE.Vector3(...v.target), 1.0);
  }

  resetHeroView(): void {
    this.exitKiosk();
    this.followTarget = null;
    this.glideTo(new THREE.Vector3(12.6, 11.4, 14.8), new THREE.Vector3(0, 6.2, 0), 1.0);
  }

  glideTo(endPos: THREE.Vector3, endTarget: THREE.Vector3, duration = 1.0): void {
    this.transition = {
      active: true,
      startPos: this.camera.position.clone(),
      endPos: endPos.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: endTarget.clone(),
      t: 0,
      duration: this.reducedMotion ? 0.05 : duration,
    };
  }

  getIdleSeconds(): number {
    return (performance.now() - this.lastInputTime) / 1000;
  }

  update(dt: number): void {
    // 5-minute idle -> automatic kiosk activation
    if (
      !this.kioskActive &&
      performance.now() - this.lastInputTime > WORLD.KIOSK_IDLE_MS
    ) {
      this.enterKiosk();
    }

    if (this.transition.active) {
      this.transition.t += dt / this.transition.duration;
      const u = Math.min(1, this.transition.t);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.camera.position.lerpVectors(this.transition.startPos, this.transition.endPos, ease);
      this.controls.target.lerpVectors(this.transition.startTarget, this.transition.endTarget, ease);
      if (u >= 1) this.transition.active = false;
      this.controls.update();
      return;
    }

    if (this.kioskActive) {
      const rate = this.reducedMotion ? 0.005 : 0.017;
      this.splineT = (this.splineT + dt * rate) % 1;
      this.posCurve.getPointAt(this.splineT, this.tmpPos);
      this.lookCurve.getPointAt(this.splineT, this.tmpLook);

      const lerpAlpha = 1 - Math.exp(-dt * 2.2);
      this.camera.position.lerp(this.tmpPos, lerpAlpha);
      this.controls.target.lerp(this.tmpLook, lerpAlpha);
      this.controls.update();
      return;
    }

    if (this.followTarget) {
      const followAlpha = 1 - Math.exp(-dt * 4.5);
      this.controls.target.lerp(this.followTarget, followAlpha);
    }

    this.controls.update();
  }
}
