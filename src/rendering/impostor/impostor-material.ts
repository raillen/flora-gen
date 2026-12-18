import * as THREE from 'three';
import {
  computeFrameCameraBasis,
  computeOctahedralBlendWeights,
  computeTurntableBlendWeights,
} from '../../core/impostor/octahedral-math';
import type {
  ImpostorAlphaMode,
  ImpostorDepthWriteMode,
  ImpostorDiagnosticChannel,
} from '../../model/assets/impostor';
import type { BakedImpostorResult } from './impostor-baker';

export interface ImpostorRuntimeOptions {
  readonly alphaMode?: ImpostorAlphaMode;
  readonly depthWriteMode?: ImpostorDepthWriteMode;
  readonly diagnosticChannel?: ImpostorDiagnosticChannel;
}

export interface ImpostorLiveUniformControls {
  group: THREE.Group;
  triangles: number;
  drawCalls: number;
  instanceCount: number;
  update(camera: THREE.Camera, sunDirection: THREE.Vector3, dynamicLightMix: number): void;
  setRuntimeOptions(options: ImpostorRuntimeOptions): void;
  dispose(): void;
}

function diagnosticChannelToIndex(channel: ImpostorDiagnosticChannel): number {
  switch (channel) {
    case 'albedo':
      return 1;
    case 'coverage':
      return 2;
    case 'normal':
      return 3;
    case 'depth':
      return 4;
    case 'weights':
      return 5;
    case 'lit':
    default:
      return 0;
  }
}

const IMPOSTOR_VERTEX_SHADER = `
  varying vec2 vLocalUv;
  void main() {
    vLocalUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * High-fidelity Depth-Reprojected Octahedral & 2.5D Turntable Impostor Shader.
 *
 * Uses per-frame tangent-plane depth parallax reprojection (Ryan Brucks method)
 * with 2-step iterative refinement, optional 4x4 Bayer ordered dithering, and
 * live diagnostic channel visualization (albedo, coverage, world normal, depth, weights).
 */
const IMPOSTOR_FRAGMENT_SHADER = `
  uniform sampler2D uAlbedoAtlas;
  uniform sampler2D uNormalAtlas;
  uniform sampler2D uDepthAtlas;
  uniform vec2 uGrid;
  uniform vec2 uCell0;
  uniform vec2 uCell1;
  uniform vec2 uCell2;
  uniform vec3 uWeights;
  uniform vec3 uViewDir;
  uniform vec3 uDir0;
  uniform vec3 uRight0;
  uniform vec3 uUp0;
  uniform vec3 uDir1;
  uniform vec3 uRight1;
  uniform vec3 uUp1;
  uniform vec3 uDir2;
  uniform vec3 uRight2;
  uniform vec3 uUp2;
  uniform float uAlphaCutoff;
  uniform float uParallaxStrength;
  uniform vec3 uSunDir;
  uniform float uDynamicLightMix;
  uniform float uAlphaMode;
  uniform float uDiagnosticMode;
  uniform float uWriteSurfaceDepth;

  varying vec2 vLocalUv;

  float bayer4x4(vec2 fragCoord) {
    vec2 cell = floor(mod(fragCoord, 4.0));
    float x = cell.x;
    float y = cell.y;
    float index = 0.0;
    if (y < 0.5) {
      index = x < 0.5 ? 0.0 : x < 1.5 ? 8.0 : x < 2.5 ? 2.0 : 10.0;
    } else if (y < 1.5) {
      index = x < 0.5 ? 12.0 : x < 1.5 ? 4.0 : x < 2.5 ? 14.0 : 6.0;
    } else if (y < 2.5) {
      index = x < 0.5 ? 3.0 : x < 1.5 ? 11.0 : x < 2.5 ? 1.0 : 9.0;
    } else {
      index = x < 0.5 ? 15.0 : x < 1.5 ? 7.0 : x < 2.5 ? 13.0 : 5.0;
    }
    return (index + 0.5) / 16.0;
  }

  vec2 cellUv(vec2 cell, vec2 uv) {
    vec2 safeUv = clamp(uv, vec2(0.004), vec2(0.996));
    float u = (cell.x + safeUv.x) / uGrid.x;
    float v = 1.0 - (cell.y + (1.0 - safeUv.y)) / uGrid.y;
    return vec2(u, v);
  }

  void sampleWarpedCell(
    vec2 cell,
    vec3 frameDir,
    vec3 frameRight,
    vec3 frameUp,
    vec2 localUv,
    out vec4 albedo,
    out vec3 normalW,
    out float depth
  ) {
    vec3 delta = uViewDir - frameDir;
    vec2 rayTan = vec2(dot(delta, frameRight), dot(delta, frameUp));

    vec2 uv0 = cellUv(cell, localUv);
    float d0 = texture2D(uDepthAtlas, uv0).r;
    float aProbe = texture2D(uAlbedoAtlas, uv0).a;
    float validD0 = mix(0.5, d0, step(0.1, aProbe));
    vec2 offset1 = rayTan * ((validD0 - 0.5) * uParallaxStrength);
    vec2 localUv1 = clamp(localUv - offset1, vec2(0.004), vec2(0.996));

    vec2 uv1 = cellUv(cell, localUv1);
    float d1 = texture2D(uDepthAtlas, uv1).r;
    float aProbe1 = texture2D(uAlbedoAtlas, uv1).a;
    float validD1 = mix(validD0, d1, step(0.1, aProbe1));
    float refinedDepth = 0.5 * (validD0 + validD1);
    vec2 finalLocalUv = clamp(localUv - rayTan * ((refinedDepth - 0.5) * uParallaxStrength), vec2(0.004), vec2(0.996));
    vec2 finalUv = cellUv(cell, finalLocalUv);

    albedo = texture2D(uAlbedoAtlas, finalUv);
    vec4 nSample = texture2D(uNormalAtlas, finalUv);
    normalW = normalize(nSample.rgb * 2.0 - 1.0);
    depth = texture2D(uDepthAtlas, finalUv).r;
  }

  void main() {
    vec4 a0; vec3 n0; float d0;
    sampleWarpedCell(uCell0, uDir0, uRight0, uUp0, vLocalUv, a0, n0, d0);

    float w0 = a0.a * uWeights.x;
    vec3 colorAccum = a0.rgb * w0;
    vec3 normalAccum = n0 * w0;
    float depthAccum = d0 * w0;
    float alphaAccum = w0;

    if (uWeights.y > 0.001) {
      vec4 a1; vec3 n1; float d1;
      sampleWarpedCell(uCell1, uDir1, uRight1, uUp1, vLocalUv, a1, n1, d1);
      float w1 = a1.a * uWeights.y;
      colorAccum += a1.rgb * w1;
      normalAccum += n1 * w1;
      depthAccum += d1 * w1;
      alphaAccum += w1;
    }

    if (uWeights.z > 0.001) {
      vec4 a2; vec3 n2; float d2;
      sampleWarpedCell(uCell2, uDir2, uRight2, uUp2, vLocalUv, a2, n2, d2);
      float w2 = a2.a * uWeights.z;
      colorAccum += a2.rgb * w2;
      normalAccum += n2 * w2;
      depthAccum += d2 * w2;
      alphaAccum += w2;
    }

    if (uDiagnosticMode > 1.5 && uDiagnosticMode < 2.5) {
      // Coverage inspection mode visualizes the full alpha field prior to cutoff.
      gl_FragColor = vec4(vec3(clamp(alphaAccum, 0.0, 1.0)), 1.0);
      return;
    }

    if (uAlphaMode > 0.5) {
      float threshold = mix(uAlphaCutoff * 0.45, 0.96, bayer4x4(gl_FragCoord.xy));
      if (alphaAccum < threshold) discard;
    } else {
      if (alphaAccum < uAlphaCutoff) discard;
    }

    float safeAlpha = max(0.001, alphaAccum);
    vec3 baseSrgb = colorAccum / safeAlpha;
    vec3 baseLinear = pow(max(baseSrgb, vec3(0.0)), vec3(2.2));
    vec3 worldNormal = length(normalAccum) > 0.001 ? normalize(normalAccum) : vec3(0.0, 1.0, 0.0);
    float blendedDepth = clamp(depthAccum / safeAlpha, 0.0, 1.0);

    #if __VERSION__ >= 300
      if (uWriteSurfaceDepth > 0.5) {
        gl_FragDepth = clamp(gl_FragCoord.z + (0.5 - blendedDepth) * 0.012, 0.0001, 0.9999);
      } else {
        gl_FragDepth = gl_FragCoord.z;
      }
    #elif defined(GL_EXT_frag_depth)
      if (uWriteSurfaceDepth > 0.5) {
        gl_FragDepthEXT = clamp(gl_FragCoord.z + (0.5 - blendedDepth) * 0.012, 0.0001, 0.9999);
      } else {
        gl_FragDepthEXT = gl_FragCoord.z;
      }
    #endif

    if (uDiagnosticMode > 0.5) {
      if (uDiagnosticMode < 1.5) {
        gl_FragColor = vec4(baseSrgb, 1.0);
        return;
      }
      if (uDiagnosticMode < 3.5) {
        gl_FragColor = vec4(worldNormal * 0.5 + 0.5, 1.0);
        return;
      }
      if (uDiagnosticMode < 4.5) {
        gl_FragColor = vec4(vec3(blendedDepth), 1.0);
        return;
      }
      gl_FragColor = vec4(clamp(uWeights, 0.0, 1.0), 1.0);
      return;
    }

    vec3 sunDir = normalize(uSunDir);
    float ndl = max(0.0, dot(worldNormal, sunDir));
    float wrapNdl = clamp((dot(worldNormal, sunDir) + 0.35) / 1.35, 0.0, 1.0);
    float hemi = worldNormal.y * 0.5 + 0.5;
    vec3 hemiColor = mix(vec3(0.28, 0.32, 0.27), vec3(0.78, 0.86, 0.96), hemi);
    vec3 sunColor = vec3(1.12, 1.04, 0.92) * (wrapNdl * 0.65 + ndl * 0.35);
    vec3 litLinear = baseLinear * (hemiColor * 0.62 + sunColor * 0.72);
    vec3 litSrgb = pow(clamp(litLinear, 0.0, 1.0), vec3(1.0 / 2.2));

    vec3 outputColor = mix(baseSrgb, litSrgb, uDynamicLightMix);
    gl_FragColor = vec4(outputColor, 1.0);
  }
`;

function createImpostorShaderMaterial(baked: BakedImpostorResult): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uAlbedoAtlas: { value: baked.albedoTexture },
      uNormalAtlas: { value: baked.normalTexture },
      uDepthAtlas: { value: baked.depthTexture },
      uGrid: { value: new THREE.Vector2(baked.manifest.gridCols, baked.manifest.gridRows) },
      uCell0: { value: new THREE.Vector2(0, 0) },
      uCell1: { value: new THREE.Vector2(0, 0) },
      uCell2: { value: new THREE.Vector2(0, 0) },
      uWeights: { value: new THREE.Vector3(1, 0, 0) },
      uViewDir: { value: new THREE.Vector3(0, 0, 1) },
      uDir0: { value: new THREE.Vector3(0, 0, 1) },
      uRight0: { value: new THREE.Vector3(1, 0, 0) },
      uUp0: { value: new THREE.Vector3(0, 1, 0) },
      uDir1: { value: new THREE.Vector3(0, 0, 1) },
      uRight1: { value: new THREE.Vector3(1, 0, 0) },
      uUp1: { value: new THREE.Vector3(0, 1, 0) },
      uDir2: { value: new THREE.Vector3(0, 0, 1) },
      uRight2: { value: new THREE.Vector3(1, 0, 0) },
      uUp2: { value: new THREE.Vector3(0, 1, 0) },
      uAlphaCutoff: { value: baked.config.alphaCutoff },
      uParallaxStrength: { value: baked.config.depthParallaxStrength },
      uSunDir: { value: new THREE.Vector3(0.6, 0.85, 0.55).normalize() },
      uDynamicLightMix: { value: baked.config.litAlbedo ? 0.35 : 0.90 },
      uAlphaMode: { value: baked.config.alphaMode === 'dither' ? 1 : 0 },
      uDiagnosticMode: { value: diagnosticChannelToIndex(baked.config.diagnosticChannel) },
      uWriteSurfaceDepth: { value: baked.config.depthWriteMode === 'surface' ? 1 : 0 },
    },
    vertexShader: IMPOSTOR_VERTEX_SHADER,
    fragmentShader: IMPOSTOR_FRAGMENT_SHADER,
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
  });
}

/**
 * Builds an interactive single impostor billboard OR an instanced stress-test field (25× or 100×)
 * whose view frames, tangent-plane depth warp, and dynamic normal relighting update immediately on every orbit step.
 */
export function createInteractiveImpostorPreview(
  baked: BakedImpostorResult,
  fieldCount: 1 | 25 | 100 = 1,
): ImpostorLiveUniformControls {
  const group = new THREE.Group();
  group.name = `impostor-preview-${fieldCount}`;

  const diameter = baked.manifest.boundingSphereRadius * 2;
  const centerY = baked.manifest.worldCenterY;
  const planeGeo = new THREE.PlaneGeometry(diameter, diameter, 1, 1);
  const material = createImpostorShaderMaterial(baked);

  // Precompute tangent basis for every baked frame (zero allocations inside update loop)
  const cols = baked.manifest.gridCols;
  const frameBases = baked.manifest.frames.map(f => computeFrameCameraBasis(f.direction));
  const getBasis = (col: number, row: number) => {
    const idx = Math.max(0, Math.min(frameBases.length - 1, row * cols + col));
    return frameBases[idx]!;
  };

  const billboards: THREE.Mesh[] = [];
  const positions: { x: number; z: number; scale: number }[] = [];

  if (fieldCount === 1) {
    positions.push({ x: 0, z: 0, scale: 1 });
  } else {
    const side = Math.round(Math.sqrt(fieldCount));
    const spacing = Math.max(diameter * 0.92, 1.4);
    for (let rz = 0; rz < side; rz++) {
      for (let cx = 0; cx < side; cx++) {
        const hash = Math.sin((cx * 127.1 + rz * 311.7) * 0.73) * 43758.5453;
        const jx = ((hash - Math.floor(hash)) - 0.5) * spacing * 0.42;
        const hash2 = Math.sin((cx * 269.5 + rz * 183.3) * 0.91) * 43758.5453;
        const jz = ((hash2 - Math.floor(hash2)) - 0.5) * spacing * 0.42;
        const scale = 0.84 + (((hash + hash2) % 1 + 1) % 1) * 0.34;
        positions.push({
          x: (cx - (side - 1) * 0.5) * spacing + jx,
          z: (rz - (side - 1) * 0.5) * spacing + jz,
          scale,
        });
      }
    }
  }

  for (let i = 0; i < positions.length; i++) {
    const p = positions[i]!;
    const mesh = new THREE.Mesh(planeGeo, material);
    mesh.position.set(p.x, centerY * p.scale, p.z);
    mesh.scale.setScalar(p.scale);
    mesh.name = `impostor-billboard-${i}`;
    group.add(mesh);
    billboards.push(mesh);
  }

  const camWorldPos = new THREE.Vector3();
  const pivotPos = new THREE.Vector3();
  const toCam = new THREE.Vector3();
  const basisMat = new THREE.Matrix4();
  const basisRight = new THREE.Vector3();
  const basisUp = new THREE.Vector3();
  const basisQuat = new THREE.Quaternion();

  function setFrameUniforms(
    slot: 0 | 1 | 2,
    col: number,
    row: number,
  ): void {
    const b = getBasis(col, row);
    const cellU = material.uniforms[`uCell${slot}`]!.value as THREE.Vector2;
    const dirU = material.uniforms[`uDir${slot}`]!.value as THREE.Vector3;
    const rightU = material.uniforms[`uRight${slot}`]!.value as THREE.Vector3;
    const upU = material.uniforms[`uUp${slot}`]!.value as THREE.Vector3;
    cellU.set(col, row);
    dirU.set(b.dir[0], b.dir[1], b.dir[2]);
    rightU.set(b.right[0], b.right[1], b.right[2]);
    upU.set(b.up[0], b.up[1], b.up[2]);
  }

  return {
    group,
    triangles: fieldCount * 2,
    drawCalls: fieldCount,
    instanceCount: fieldCount,
    update(camera: THREE.Camera, sunDirection: THREE.Vector3, dynamicLightMix: number) {
      camera.getWorldPosition(camWorldPos);
      group.getWorldPosition(pivotPos);
      pivotPos.y += centerY;
      toCam.copy(camWorldPos).sub(pivotPos);
      const len = toCam.length();
      if (len < 1e-5) toCam.set(0, 0, 1);
      else toCam.divideScalar(len);

      // Compute exact world-Y upright billboard orientation matching orthoCam during baking (zero roll drift!)
      const viewBasis = computeFrameCameraBasis([toCam.x, toCam.y, toCam.z]);
      basisRight.set(viewBasis.right[0], viewBasis.right[1], viewBasis.right[2]);
      basisUp.set(viewBasis.up[0], viewBasis.up[1], viewBasis.up[2]);
      basisMat.makeBasis(basisRight, basisUp, toCam);
      basisQuat.setFromRotationMatrix(basisMat);

      if (baked.manifest.mode === 'turntable-25d') {
        const yaw = Math.atan2(toCam.x, toCam.z);
        const tilt = (baked.manifest.elevationDeg * Math.PI) / 180;
        for (const mesh of billboards) {
          mesh.rotation.set(0, yaw, 0, 'YXZ');
          mesh.rotation.x = -tilt * 0.45;
        }
        const [s0, s1] = computeTurntableBlendWeights(
          [toCam.x, toCam.y, toCam.z],
          baked.manifest.gridCols,
          baked.manifest.gridRows,
          baked.config.blendFrames && !baked.config.pixelArtMode,
        );
        setFrameUniforms(0, s0.col, s0.row);
        setFrameUniforms(1, s1.col, s1.row);
        setFrameUniforms(2, s0.col, s0.row);
        material.uniforms.uWeights!.value.set(s0.weight, s1.weight, 0);
        // Project view direction onto the baked elevation cone for crisp horizontal depth warp
        const cosE = Math.cos(tilt);
        const sinE = Math.sin(tilt);
        material.uniforms.uViewDir!.value.set(Math.sin(yaw) * cosE, sinE, Math.cos(yaw) * cosE).normalize();
      } else {
        for (const mesh of billboards) {
          mesh.quaternion.copy(basisQuat);
        }
        const samples = computeOctahedralBlendWeights(
          [toCam.x, toCam.y, toCam.z],
          baked.manifest.gridCols,
          baked.manifest.mode,
        );
        if (!baked.config.blendFrames) {
          // Pick dominant frame when blending is explicitly turned off
          const best = samples[0].weight >= samples[1].weight && samples[0].weight >= samples[2].weight
            ? samples[0]
            : samples[1].weight >= samples[2].weight
              ? samples[1]
              : samples[2];
          setFrameUniforms(0, best.col, best.row);
          setFrameUniforms(1, best.col, best.row);
          setFrameUniforms(2, best.col, best.row);
          material.uniforms.uWeights!.value.set(1, 0, 0);
        } else {
          setFrameUniforms(0, samples[0].col, samples[0].row);
          setFrameUniforms(1, samples[1].col, samples[1].row);
          setFrameUniforms(2, samples[2].col, samples[2].row);
          material.uniforms.uWeights!.value.set(samples[0].weight, samples[1].weight, samples[2].weight);
        }
        material.uniforms.uViewDir!.value.copy(toCam);
      }

      material.uniforms.uSunDir!.value.copy(sunDirection).normalize();
      material.uniforms.uDynamicLightMix!.value = dynamicLightMix;
    },
    setRuntimeOptions(options: ImpostorRuntimeOptions) {
      if (options.alphaMode !== undefined) {
        material.uniforms.uAlphaMode!.value = options.alphaMode === 'dither' ? 1 : 0;
      }
      if (options.depthWriteMode !== undefined) {
        material.uniforms.uWriteSurfaceDepth!.value = options.depthWriteMode === 'surface' ? 1 : 0;
      }
      if (options.diagnosticChannel !== undefined) {
        material.uniforms.uDiagnosticMode!.value = diagnosticChannelToIndex(options.diagnosticChannel);
      }
    },
    dispose() {
      planeGeo.dispose();
      material.dispose();
    },
  };
}
