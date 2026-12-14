/**
 * Non-destructive geometric environmental deposition & weathering pass.
 *
 * Applies real vertex normal-offset thickness and vertex-color blending for:
 * - `snow`: upward-facing bark limbs & canopy tops receive crisp snow buildup + white-blue tint
 * - `moss`: lower trunk & damp sheltered limbs receive velvety moss thickness + olive-emerald tint
 * - `charred` / `lightning`: dark carbonized bark fissure patina + lightning helical scar along trunk
 * - `dead`: desaturated weathered silver-brown wood patina
 *
 * Algorithmic inspiration: MIT-licensed `SamG-Coder/ProcThreeTree` (`src/conditions.js`),
 * operating cleanly on Flora Gen's Three.js `Group` meshes without mutating saved recipes.
 */

import * as Three from 'three';
import type { SurfaceConditionProfile } from '../../core/botany/growth-simulation';

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function hash3(x: number, y: number, z: number): number {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Applies geometric normal-offset deposition and vertex-color weathering to a generated
 * tree `Group` according to `profile`. Safe no-op when `profile.condition === 'none'`.
 */
export function applySurfaceConditionToTreeGroup(
  group: Three.Group,
  profile: SurfaceConditionProfile,
): void {
  if (profile.condition === 'none') return;

  group.updateMatrixWorld(true);
  const bounds = new Three.Box3().setFromObject(group);
  const height = Math.max(0.5, bounds.max.y - bounds.min.y);
  const minY = bounds.min.y;

  group.traverse(object => {
    if (!(object instanceof Three.Mesh)) return;
    const geometry = object.geometry as Three.BufferGeometry | undefined;
    if (!geometry) return;

    const posAttr = geometry.getAttribute('position');
    const normAttr = geometry.getAttribute('normal');
    if (!posAttr || !normAttr) return;

    let colorAttr = geometry.getAttribute('color');
    if (!colorAttr) {
      const ones = new Float32Array(posAttr.count * 3);
      ones.fill(1);
      colorAttr = new Three.Float32BufferAttribute(ones, 3);
      geometry.setAttribute('color', colorAttr);
    }

    const lowerName = object.name.toLowerCase();
    const isBark = lowerName.includes('bark') || lowerName.includes('wood') || lowerName.includes('trunk');
    const isFoliage = lowerName.includes('foliage') || lowerName.includes('flower') || lowerName.includes('corolla');

    let mutatedPositions = false;
    let mutatedColors = false;

    for (let i = 0; i < posAttr.count; i++) {
      const px = posAttr.getX(i);
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      const nx = normAttr.getX(i);
      const ny = normAttr.getY(i);
      const nz = normAttr.getZ(i);

      const hFrac = clamp01((py - minY) / height);
      const noise = hash3(Math.round(px * 6), Math.round(py * 6), Math.round(pz * 6));

      let r = colorAttr.getX(i);
      let g = colorAttr.getY(i);
      let b = colorAttr.getZ(i);

      // 1. Snow accumulation on upward-facing surfaces (physical normal offset + crisp bright snow cap)
      if (profile.snowAmount > 0.01) {
        const upFacing = isBark
          ? smoothstep(0.28, 0.86, ny + (noise - 0.5) * 0.22) * smoothstep(0.08, 0.45, hFrac)
          : smoothstep(-0.05, 0.72, ny + 0.25 * hFrac + (noise - 0.5) * 0.24);
        const snowMask = clamp01(upFacing * profile.snowAmount);
        if (snowMask > 0.02) {
          if (isBark) {
            const lift = snowMask * Math.min(0.032, height * 0.005);
            posAttr.setXYZ(i, px + nx * lift * 0.55, py + lift, pz + nz * lift * 0.55);
            mutatedPositions = true;
          }
          // Slightly cool-white sunlit snow color (boosted so it reads cleanly over dark bark/leaves).
          const mixAmt = isBark ? snowMask * 0.92 : snowMask * 0.78;
          r = r + (1.18 - r) * mixAmt;
          g = g + (1.22 - g) * mixAmt;
          b = b + (1.28 - b) * mixAmt;
          mutatedColors = true;
        }
      }

      // 2. Damp velvet moss deposition on lower trunk & sheltered upper faces of primary limbs
      if (profile.mossAmount > 0.01 && isBark) {
        const lowerBand = 1 - smoothstep(0.08, 0.72, hFrac);
        const northBias = smoothstep(-0.3, 0.85, -nz * 0.6 + ny * 0.55 + (noise - 0.5) * 0.28);
        const mossMask = clamp01((lowerBand * 0.85 + northBias * 0.55) * profile.mossAmount);
        if (mossMask > 0.05) {
          const swell = mossMask * Math.min(0.018, height * 0.0028);
          posAttr.setXYZ(i, px + nx * swell, py + ny * swell, pz + nz * swell);
          mutatedPositions = true;
          const mixAmt = mossMask * 0.84;
          r = r + (0.28 - r) * mixAmt;
          g = g + (0.56 - g) * mixAmt;
          b = b + (0.20 - b) * mixAmt;
          mutatedColors = true;
        }
      }

      // 3. Lightning helical scar down the trunk + carbonized char
      if (profile.lightningScar > 0.01 && isBark) {
        const radial = Math.hypot(px, pz);
        const angle = Math.atan2(pz, px);
        const spiralAngle = hFrac * Math.PI * 1.4 - 0.6;
        const angleDelta = Math.abs(Math.atan2(Math.sin(angle - spiralAngle), Math.cos(angle - spiralAngle)));
        const scarBand =
          (1 - smoothstep(0.05, 0.34, angleDelta))
          * smoothstep(0.04, 0.92, hFrac)
          * (radial < height * 0.14 ? 1 : 0.35);
        if (scarBand > 0.05) {
          // Slight inward cleft along the lightning strike track
          const indent = scarBand * Math.min(0.025, height * 0.004);
          posAttr.setXYZ(i, px - nx * indent, py, pz - nz * indent);
          mutatedPositions = true;
          const charMix = clamp01(scarBand * 0.92);
          r = r * (1 - charMix) + 0.09 * charMix;
          g = g * (1 - charMix) + 0.08 * charMix;
          b = b * (1 - charMix) + 0.08 * charMix;
          mutatedColors = true;
        }
      }

      // 4. Wildfire char across entire wood frame
      if (profile.charAmount > 0.01 && isBark) {
        const charMask = clamp01(profile.charAmount * (0.76 + 0.24 * (1 - hFrac) + (noise - 0.5) * 0.14));
        r = r * (1 - charMask) + 0.11 * charMask;
        g = g * (1 - charMask) + 0.10 * charMask;
        b = b * (1 - charMask) + 0.10 * charMask;
        mutatedColors = true;
      }

      // 5. Dead weathered silver-grey desiccation
      if (profile.condition === 'dead' && isBark) {
        const lum = r * 0.299 + g * 0.587 + b * 0.114;
        const silver = lum * 0.78 + 0.18;
        r = r * 0.42 + silver * 0.58;
        g = g * 0.42 + silver * 0.57;
        b = b * 0.42 + silver * 0.54;
        mutatedColors = true;
      }

      // 6. Storm-bent foliage subtle darkening on wind-tossed leaves
      if (profile.condition === 'storm' && isFoliage) {
        r *= 0.92;
        g *= 0.95;
        b *= 0.96;
        mutatedColors = true;
      }

      if (mutatedColors) {
        colorAttr.setXYZ(i, r, g, b);
      }
    }

    if (mutatedPositions) {
      posAttr.needsUpdate = true;
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
    if (mutatedColors) {
      colorAttr.needsUpdate = true;
    }

    // Apply roughness adjustment, ensure vertexColors are enabled, and attach leaf-silhouette snow shader
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!(material instanceof Three.MeshStandardMaterial)) continue;
      if (mutatedColors && !material.vertexColors) {
        material.vertexColors = true;
        material.needsUpdate = true;
      }
      if (Math.abs(profile.roughnessOffset) > 0.005) {
        material.roughness = clamp01(material.roughness + profile.roughnessOffset);
        material.needsUpdate = true;
      }

      // Pixel-accurate snow accumulation on alpha-cutout leaves (follows exact leaf contours with zero floating discs)
      if (profile.snowAmount > 0.05 && isFoliage && !material.userData.floraSnowInjected) {
        material.userData.floraSnowInjected = true;
        const previousCompile = material.onBeforeCompile;
        const previousKey = material.customProgramCacheKey;
        const snowStrength = profile.snowAmount;
        const snowMinY = minY;
        const snowHeight = height;

        material.onBeforeCompile = (shader, renderer) => {
          previousCompile.call(material, shader, renderer);
          shader.uniforms.uFloraSnowAmount = { value: snowStrength };
          shader.uniforms.uFloraSnowMinY = { value: snowMinY };
          shader.uniforms.uFloraSnowHeight = { value: snowHeight };

          shader.vertexShader = `varying float vFloraSnowFactor;\n${shader.vertexShader}`.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            vec3 floraWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
            vec3 floraWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
            float floraH = clamp((floraWorldPos.y - ${snowMinY.toFixed(4)}) / ${Math.max(0.5, snowHeight).toFixed(4)}, 0.0, 1.0);
            float floraUp = smoothstep(-0.12, 0.72, floraWorldNormal.y + 0.35 * floraH);
            float floraPatch = 0.65 + 0.35 * sin(floraWorldPos.x * 4.7 + floraWorldPos.z * 3.9 + floraWorldPos.y * 2.3);
            vFloraSnowFactor = clamp(floraUp * smoothstep(0.32, 0.88, floraH) * floraPatch * ${snowStrength.toFixed(3)}, 0.0, 0.94);`,
          );

          shader.fragmentShader = `varying float vFloraSnowFactor;\n${shader.fragmentShader}`.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), vFloraSnowFactor);`,
          );
        };
        material.customProgramCacheKey = () =>
          `${previousKey ? previousKey.call(material) : 'std'}-flora-snow-${snowStrength.toFixed(2)}`;
        material.needsUpdate = true;
      }
    }
  });

  // Build a dedicated crisp white 3D snow-cap layer seated directly on upward-facing solid bark limbs
  if (profile.snowAmount > 0.05) {
    const snowPositions: number[] = [];
    const snowNormals: number[] = [];
    const snowColors: number[] = [];
    const snowWeights: number[] = [];

    const sourceMeshes: Three.Mesh[] = [];
    group.traverse(object => {
      if (object instanceof Three.Mesh && object.name !== 'snow-cap') {
        sourceMeshes.push(object);
      }
    });

    for (const mesh of sourceMeshes) {
      const geo = mesh.geometry;
      const posAttr = geo.getAttribute('position');
      const normAttr = geo.getAttribute('normal');
      if (!posAttr || !normAttr) continue;

      const lowerName = mesh.name.toLowerCase();
      const isBark = lowerName.includes('bark') || lowerName.includes('wood') || lowerName.includes('trunk');
      if (!isBark) continue;

      const ox = mesh.position.x;
      const oy = mesh.position.y;
      const oz = mesh.position.z;
      const idxAttr = geo.getIndex();
      const triCount = idxAttr ? Math.floor(idxAttr.count / 3) : Math.floor(posAttr.count / 3);
      const liftBase = Math.min(0.036, height * 0.0065);

      for (let t = 0; t < triCount; t++) {
        const i0 = idxAttr ? idxAttr.getX(t * 3) : t * 3;
        const i1 = idxAttr ? idxAttr.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idxAttr ? idxAttr.getX(t * 3 + 2) : t * 3 + 2;

        const cy = (posAttr.getY(i0) + posAttr.getY(i1) + posAttr.getY(i2)) / 3 + oy;
        const cx = (posAttr.getX(i0) + posAttr.getX(i1) + posAttr.getX(i2)) / 3 + ox;
        const cz = (posAttr.getZ(i0) + posAttr.getZ(i1) + posAttr.getZ(i2)) / 3 + oz;
        const ny = (normAttr.getY(i0) + normAttr.getY(i1) + normAttr.getY(i2)) / 3;
        const hFrac = clamp01((cy - minY) / height);
        if (ny <= 0.42 || hFrac <= 0.16) continue;

        const nPatch = hash3(Math.round(cx * 4), Math.round(cy * 4), Math.round(cz * 4));
        for (const vi of [i0, i1, i2]) {
          const vx = posAttr.getX(vi) + ox;
          const vy = posAttr.getY(vi) + oy;
          const vz = posAttr.getZ(vi) + oz;
          const vnx = normAttr.getX(vi);
          const vny = Math.max(0.25, normAttr.getY(vi));
          const vnz = normAttr.getZ(vi);
          const vLen = Math.hypot(vnx, vny, vnz) || 1;
          const lift = liftBase * profile.snowAmount * (0.75 + nPatch * 0.5);

          snowPositions.push(vx + (vnx / vLen) * lift * 0.3, vy + lift, vz + (vnz / vLen) * lift * 0.3);
          snowNormals.push(vnx / vLen, Math.max(0.6, vny / vLen), vnz / vLen);
          const shade = 0.88 + 0.12 * hFrac;
          snowColors.push(shade * 0.96, shade * 0.98, shade * 1.03);
          snowWeights.push(0.22);
        }
      }
    }

    if (snowPositions.length >= 9) {
      const snowGeometry = new Three.BufferGeometry();
      snowGeometry.setAttribute('position', new Three.Float32BufferAttribute(snowPositions, 3));
      snowGeometry.setAttribute('normal', new Three.Float32BufferAttribute(snowNormals, 3));
      snowGeometry.setAttribute('color', new Three.Float32BufferAttribute(snowColors, 3));
      snowGeometry.setAttribute('windWeight', new Three.Float32BufferAttribute(snowWeights, 1));
      snowGeometry.computeBoundingBox();
      snowGeometry.computeBoundingSphere();

      const snowMaterial = new Three.MeshStandardMaterial({
        name: 'snow-cap',
        color: 0xf1f6ff,
        roughness: 0.76,
        metalness: 0.02,
        vertexColors: true,
        side: Three.DoubleSide,
      });
      const snowMesh = new Three.Mesh(snowGeometry, snowMaterial);
      snowMesh.name = 'snow-cap';
      snowMesh.castShadow = true;
      snowMesh.receiveShadow = true;
      group.add(snowMesh);
    }
  }
}
