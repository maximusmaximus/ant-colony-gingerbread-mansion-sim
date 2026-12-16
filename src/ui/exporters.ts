import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { VectorMemoryEngine } from '../sim/vectorMemory';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportMansionGLB(mansionGroup: THREE.Object3D): Promise<void> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      mansionGroup,
      (result) => {
        if (result instanceof ArrayBuffer) {
          triggerDownload(
            new Blob([result], { type: 'model/gltf-binary' }),
            `gingerbread-mansion-${Date.now()}.glb`
          );
        } else {
          triggerDownload(
            new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
            `gingerbread-mansion-${Date.now()}.gltf`
          );
        }
        resolve();
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

export function exportVectorTrajectories(vectorMemory: VectorMemoryEngine): void {
  const json = vectorMemory.exportJson();
  triggerDownload(
    new Blob([json], { type: 'application/json' }),
    `ant-colony-vectorize-${Date.now()}.json`
  );
}

export function captureCanvasScreenshot(renderer: THREE.WebGLRenderer): void {
  renderer.domElement.toBlob((blob) => {
    if (!blob) return;
    triggerDownload(blob, `ant-colony-mansion-${Date.now()}.png`);
  }, 'image/png');
}
