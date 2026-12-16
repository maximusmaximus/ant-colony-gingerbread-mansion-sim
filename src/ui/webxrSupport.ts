import * as THREE from 'three';

export interface WebXRState {
  supportedMode: 'immersive-ar' | 'immersive-vr' | null;
  active: boolean;
  label: string;
}

/**
 * Optional WebXR immersive viewer.
 * Scales the 1 unit = 1 inch diorama by 0.0254 m/in so the 1 ft × 1 ft ant colony & gingerbread
 * mansion appear at true 1:1 physical tabletop scale in AR passthrough or VR!
 */
export class WebXRController {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private dioramaRoot: THREE.Group;
  private savedBg: THREE.Color | THREE.Texture | null = null;
  private currentSession: XRSession | null = null;
  private state: WebXRState = {
    supportedMode: null,
    active: false,
    label: 'WebXR (Checking...)',
  };

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    dioramaRoot: THREE.Group
  ) {
    this.renderer = renderer;
    this.scene = scene;
    this.dioramaRoot = dioramaRoot;
    this.renderer.xr.enabled = true;
    void this.probeSupport();
  }

  private async probeSupport(): Promise<void> {
    if (typeof navigator === 'undefined' || !('xr' in navigator) || !navigator.xr) {
      this.state = { supportedMode: null, active: false, label: 'WebXR Unavailable' };
      return;
    }
    try {
      const arOk = await navigator.xr.isSessionSupported('immersive-ar');
      if (arOk) {
        this.state = { supportedMode: 'immersive-ar', active: false, label: 'Enter AR Tabletop' };
        return;
      }
      const vrOk = await navigator.xr.isSessionSupported('immersive-vr');
      if (vrOk) {
        this.state = { supportedMode: 'immersive-vr', active: false, label: 'Enter VR View' };
        return;
      }
      this.state = { supportedMode: null, active: false, label: 'WebXR Unavailable' };
    } catch {
      this.state = { supportedMode: null, active: false, label: 'WebXR Unavailable' };
    }
  }

  getState(): WebXRState {
    return { ...this.state };
  }

  async toggleSession(): Promise<void> {
    if (this.currentSession) {
      await this.currentSession.end();
      return;
    }
    if (!this.state.supportedMode || !navigator.xr) return;

    const mode = this.state.supportedMode;
    try {
      const session = await navigator.xr.requestSession(mode, {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
      });
      this.currentSession = session;
      this.state.active = true;
      this.state.label = mode === 'immersive-ar' ? 'Exit AR' : 'Exit VR';

      // Exact physical 1:1 tabletop scale: 1 inch = 0.0254 meters!
      this.dioramaRoot.scale.setScalar(0.0254);
      this.dioramaRoot.position.set(0, 0.88, -0.78);

      if (mode === 'immersive-ar') {
        this.savedBg = this.scene.background;
        this.scene.background = null;
      }

      session.addEventListener('end', () => {
        this.currentSession = null;
        this.state.active = false;
        this.state.label = mode === 'immersive-ar' ? 'Enter AR Tabletop' : 'Enter VR View';
        this.dioramaRoot.scale.setScalar(1);
        this.dioramaRoot.position.set(0, 0, 0);
        if (mode === 'immersive-ar' && this.savedBg) {
          this.scene.background = this.savedBg;
          this.savedBg = null;
        }
      });

      await this.renderer.xr.setSession(session);
    } catch {
      this.currentSession = null;
      this.state.active = false;
    }
  }
}
