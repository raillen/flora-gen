import * as Three from 'three';
import { samplePeriodicNoise } from '../../core/noise';
import type { GroundTheme, MapStyle } from '../../model/assets/biome-composer';

interface GroundPalette {
  readonly baseRgb: readonly [number, number, number];
  readonly accentRgb: readonly [number, number, number];
  readonly deepRgb: readonly [number, number, number];
  readonly rimRgb: readonly [number, number, number];
  readonly cartoonHex: number;
  readonly rimCartoonHex: number;
  readonly roughness: number;
}

const GROUND_PALETTES: Record<GroundTheme, GroundPalette> = {
  'garden-meadow': {
    baseRgb: [88, 134, 62],
    accentRgb: [112, 154, 74],
    deepRgb: [64, 102, 46],
    rimRgb: [104, 82, 58],
    cartoonHex: 0x6ea84f,
    rimCartoonHex: 0x8b6e4e,
    roughness: 0.91,
  },
  'cultivated-beds': {
    baseRgb: [94, 130, 66],
    accentRgb: [114, 146, 78],
    deepRgb: [72, 102, 50],
    rimRgb: [92, 68, 48],
    cartoonHex: 0x73a654,
    rimCartoonHex: 0x846447,
    roughness: 0.92,
  },
  'orchard-grass': {
    baseRgb: [96, 136, 58],
    accentRgb: [126, 156, 72],
    deepRgb: [72, 106, 44],
    rimRgb: [108, 86, 60],
    cartoonHex: 0x76aa4e,
    rimCartoonHex: 0x8e7250,
    roughness: 0.90,
  },
  'forest-moss': {
    baseRgb: [64, 92, 48],
    accentRgb: [88, 114, 58],
    deepRgb: [52, 64, 38],
    rimRgb: [76, 58, 42],
    cartoonHex: 0x557d44,
    rimCartoonHex: 0x6f553c,
    roughness: 0.94,
  },
};

function createGroundDataTextures(
  palette: GroundPalette,
  seedNumber: number,
  isSoilBed = false,
): { albedo: Three.DataTexture; normal: Three.DataTexture } {
  const size = 256;
  const albedoData = new Uint8Array(size * size * 4);
  const heightMap = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n1 = samplePeriodicNoise(u, v, 6, 6, seedNumber);
      const n2 = samplePeriodicNoise(u, v, 16, 16, seedNumber + 37);
      const fine = samplePeriodicNoise(u, v, 36, 36, seedNumber + 91);

      let h = n1 * 0.5 + n2 * 0.32 + fine * 0.18;
      if (isSoilBed) {
        // Subtle parallel hoe furrows along U for cultivated vegetable beds
        const furrow = Math.sin(v * Math.PI * 16 + n1 * 1.4) * 0.5 + 0.5;
        h = h * 0.55 + furrow * 0.45;
      }
      heightMap[y * size + x] = h;

      const mixA = Math.max(0, Math.min(1, h * 1.15 - 0.08));
      const mixDeep = Math.max(0, Math.min(1, (0.48 - n1) * 1.7));

      const rBase = palette.baseRgb[0] * (1 - mixA) + palette.accentRgb[0] * mixA;
      const gBase = palette.baseRgb[1] * (1 - mixA) + palette.accentRgb[1] * mixA;
      const bBase = palette.baseRgb[2] * (1 - mixA) + palette.accentRgb[2] * mixA;

      const r = Math.round(rBase * (1 - mixDeep * 0.45) + palette.deepRgb[0] * (mixDeep * 0.45));
      const g = Math.round(gBase * (1 - mixDeep * 0.45) + palette.deepRgb[1] * (mixDeep * 0.45));
      const b = Math.round(bBase * (1 - mixDeep * 0.45) + palette.deepRgb[2] * (mixDeep * 0.45));

      const idx = (y * size + x) * 4;
      albedoData[idx] = Math.max(0, Math.min(255, r));
      albedoData[idx + 1] = Math.max(0, Math.min(255, g));
      albedoData[idx + 2] = Math.max(0, Math.min(255, b));
      albedoData[idx + 3] = 255;
    }
  }

  const normalData = new Uint8Array(size * size * 4);
  const strength = isSoilBed ? 3.2 : 1.9;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heightMap[y * size + xp]! - heightMap[y * size + xm]!) * strength;
      const dy = (heightMap[yp * size + x]! - heightMap[ym * size + x]!) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      normalData[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      normalData[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      normalData[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      normalData[idx + 3] = 255;
    }
  }

  const albedo = new Three.DataTexture(albedoData, size, size, Three.RGBAFormat);
  albedo.colorSpace = Three.SRGBColorSpace;
  albedo.wrapS = Three.RepeatWrapping;
  albedo.wrapT = Three.RepeatWrapping;
  albedo.repeat.set(isSoilBed ? 3 : 4, isSoilBed ? 1.5 : 4);
  albedo.needsUpdate = true;

  const normal = new Three.DataTexture(normalData, size, size, Three.RGBAFormat);
  normal.wrapS = Three.RepeatWrapping;
  normal.wrapT = Three.RepeatWrapping;
  normal.repeat.set(isSoilBed ? 3 : 4, isSoilBed ? 1.5 : 4);
  normal.needsUpdate = true;

  return { albedo, normal };
}

function createLoamBedGeometry(lengthX: number, widthZ: number, height: number): Three.BufferGeometry {
  // Smooth tapered raised garden bed whose flat top sits exactly at y = 0 so plants rest flush on the soil
  const shape = new Three.Shape();
  const hx = lengthX * 0.5;
  const hz = widthZ * 0.5;
  const r = Math.min(hx, hz) * 0.36;
  shape.moveTo(-hx + r, -hz);
  shape.lineTo(hx - r, -hz);
  shape.quadraticCurveTo(hx, -hz, hx, -hz + r);
  shape.lineTo(hx, hz - r);
  shape.quadraticCurveTo(hx, hz, hx - r, hz);
  shape.lineTo(-hx + r, hz);
  shape.quadraticCurveTo(-hx, hz, -hx, hz - r);
  shape.lineTo(-hx, -hz + r);
  shape.quadraticCurveTo(-hx, -hz, -hx + r, -hz);

  const geometry = new Three.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: height * 0.55,
    bevelSize: 0.16,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geometry.rotateX(Math.PI / 2);
  geometry.computeBoundingBox();
  if (geometry.boundingBox) {
    // Align top of the cultivated soil bed cleanly to y = -0.002 so y = 0 stems sit flush with zero z-fighting
    geometry.translate(0, -0.002 - geometry.boundingBox.max.y, 0);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export interface MapGroundHandle {
  readonly group: Three.Group;
  dispose(): void;
}

export function createMapGround(
  theme: GroundTheme,
  radius: number,
  style: MapStyle,
): MapGroundHandle {
  const group = new Three.Group();
  group.name = 'map-ground';

  const palette = GROUND_PALETTES[theme];
  const disposables: { dispose(): void }[] = [];
  const isBeds = theme === 'cultivated-beds';
  const topY = isBeds ? -0.042 : -0.003;
  const discThickness = 0.24;

  // Soft beveled organic meadow disc (bottom tapers naturally like a sculpted botanical diorama island)
  const turfGeo = new Three.CylinderGeometry(radius * 1.06, radius * 1.12, discThickness, 64, 1);
  turfGeo.translate(0, topY - discThickness * 0.5, 0);
  disposables.push(turfGeo);

  let turfMaterial: Three.MeshStandardMaterial;
  let rimMaterial: Three.MeshStandardMaterial;

  if (style === 'cartoon') {
    turfMaterial = new Three.MeshStandardMaterial({
      color: palette.cartoonHex,
      roughness: 0.88,
      metalness: 0,
      envMapIntensity: 0.14,
    });
    rimMaterial = new Three.MeshStandardMaterial({
      color: palette.rimCartoonHex,
      roughness: 0.92,
      metalness: 0,
      envMapIntensity: 0.10,
    });
  } else {
    const seedIndex = theme === 'garden-meadow' ? 11 : theme === 'cultivated-beds' ? 23 : theme === 'orchard-grass' ? 41 : 59;
    const textures = createGroundDataTextures(palette, seedIndex, false);
    disposables.push(textures.albedo, textures.normal);
    turfMaterial = new Three.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.albedo,
      normalMap: textures.normal,
      normalScale: new Three.Vector2(0.55, 0.55),
      roughness: palette.roughness,
      metalness: 0,
      envMapIntensity: 0.16,
    });
    rimMaterial = new Three.MeshStandardMaterial({
      color: new Three.Color(palette.rimRgb[0] / 255, palette.rimRgb[1] / 255, palette.rimRgb[2] / 255),
      roughness: 0.94,
      metalness: 0,
      envMapIntensity: 0.12,
    });
  }
  disposables.push(turfMaterial, rimMaterial);

  const turfMesh = new Three.Mesh(turfGeo, [rimMaterial, turfMaterial, rimMaterial]);
  turfMesh.name = 'ground-meadow';
  turfMesh.receiveShadow = true;
  group.add(turfMesh);

  if (isBeds) {
    const soilPalette: GroundPalette = {
      baseRgb: [104, 74, 50],
      accentRgb: [122, 90, 62],
      deepRgb: [68, 46, 30],
      rimRgb: [78, 54, 36],
      cartoonHex: 0x7d593b,
      rimCartoonHex: 0x6a4930,
      roughness: 0.95,
    };

    let bedMaterial: Three.MeshStandardMaterial;
    if (style === 'cartoon') {
      bedMaterial = new Three.MeshStandardMaterial({
        color: soilPalette.cartoonHex,
        roughness: 0.92,
        metalness: 0,
        envMapIntensity: 0.10,
      });
    } else {
      const soilTex = createGroundDataTextures(soilPalette, 77, true);
      disposables.push(soilTex.albedo, soilTex.normal);
      bedMaterial = new Three.MeshStandardMaterial({
        color: 0xffffff,
        map: soilTex.albedo,
        normalMap: soilTex.normal,
        normalScale: new Three.Vector2(0.85, 0.85),
        roughness: 0.95,
        metalness: 0,
        envMapIntensity: 0.12,
      });
    }
    disposables.push(bedMaterial);

    const bedLength = Math.min(radius * 1.54, 10.6);
    const bedWidth = Math.max(1.2, Math.min(1.68, radius * 0.23));
    const bedGeo = createLoamBedGeometry(bedLength, bedWidth, 0.044);
    disposables.push(bedGeo);

    const rowZ = [-radius * 0.42, 0, radius * 0.42];
    for (let i = 0; i < rowZ.length; i++) {
      const bed = new Three.Mesh(bedGeo, bedMaterial);
      bed.name = `cultivated-bed-${i + 1}`;
      bed.position.set(0, 0, rowZ[i]!);
      bed.receiveShadow = true;
      group.add(bed);
    }
  }

  return {
    group,
    dispose() {
      for (const item of disposables) item.dispose();
    },
  };
}
