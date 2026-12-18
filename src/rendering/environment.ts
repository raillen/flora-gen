import * as Three from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { requireDrawingContext } from './drawing-context';

export interface StudioEnvironmentHandle {
  texture: Three.Texture;
  dispose(): void;
}

/**
 * Generates a physically calibrated PMREM studio environment using Three.js RoomEnvironment.
 * Provides crisp, balanced PBR specular reflections and subtle bounce light for foliage and bark.
 */
export function createStudioPmremEnvironment(renderer: Three.WebGLRenderer): StudioEnvironmentHandle {
  const pmrem = new Three.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const room = new RoomEnvironment();
  const target = pmrem.fromScene(room, 0.04);
  room.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) mat.dispose();
  });
  pmrem.dispose();
  return {
    texture: target.texture,
    dispose() {
      target.dispose();
    },
  };
}

export function createEnvironmentTexture(isNight: boolean) {
  const size = 128;
  const faces = [];
  const skyTop = isNight ? '#0b1530' : '#60a5fa';
  const skyMid = isNight ? '#1e293b' : '#dbeafe';
  const ground = isNight ? '#0f172a' : '#cbd5e1';

  for (let faceIndex = 0; faceIndex < 6; faceIndex++) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = requireDrawingContext(canvas);

    if (faceIndex === 2) {
      context.fillStyle = skyTop;
      context.fillRect(0, 0, size, size);
      const glow = context.createRadialGradient(size * 0.65, size * 0.35, 4, size * 0.65, size * 0.35, size * 0.45);
      glow.addColorStop(0, isNight ? 'rgba(147,197,253,0.45)' : 'rgba(255,255,245,0.95)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      context.fillStyle = glow;
      context.fillRect(0, 0, size, size);
    } else if (faceIndex === 3) {
      context.fillStyle = ground;
      context.fillRect(0, 0, size, size);
    } else {
      const gradient = context.createLinearGradient(0, 0, 0, size);
      gradient.addColorStop(0, skyTop);
      gradient.addColorStop(0.52, skyMid);
      gradient.addColorStop(0.56, isNight ? '#172033' : '#e2e8f0');
      gradient.addColorStop(1, ground);
      context.fillStyle = gradient;
      context.fillRect(0, 0, size, size);

      if (faceIndex === 0 || faceIndex === 4) {
        const sunGlow = context.createRadialGradient(size * 0.72, size * 0.25, 2, size * 0.72, size * 0.25, size * 0.28);
        sunGlow.addColorStop(0, isNight ? 'rgba(191,219,254,0.5)' : 'rgba(255,252,235,0.95)');
        sunGlow.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = sunGlow;
        context.fillRect(0, 0, size, size);
      }
    }
    faces.push(canvas);
  }

  const environmentTexture = new Three.CubeTexture(faces);
  environmentTexture.colorSpace = Three.SRGBColorSpace;
  environmentTexture.needsUpdate = true;
  return environmentTexture;
}
