import type { ShaderMode } from '../model/settings';

const sharedVertexShader = `
// PolyCraft Modular Asset Vertex Shader (Textured + World Space)
varying vec3 varyingNormal;
varying vec3 varyingWorldPosition;
varying vec3 varyingViewDirection;
varying vec2 varyingTextureCoordinates;

void main() {
  varyingTextureCoordinates = uv;
  vec4 worldPosition = modelMatrix * vec4(position, 1.0);
  varyingWorldPosition = worldPosition.xyz;
  varyingNormal = normalize(mat3(modelMatrix) * normal);
  varyingViewDirection = normalize(cameraPosition - worldPosition.xyz);
  gl_Position = projectionMatrix * viewMatrix * worldPosition;
}
`;

export const outlineVertexShader = `
// Inverted-Hull Cartoon Ink Outline Vertex Shader
uniform float outlineWidth;

void main() {
  vec3 displaced = position + normal * outlineWidth;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
}
`;

export const outlineFragmentShader = `
// Cartoon Ink Outline Fragment Shader
uniform vec3 outlineColorValue;

void main() {
  gl_FragColor = vec4(outlineColorValue, 1.0);
}
`;

export const shaderDefinitions = {
  toon: {
    name: 'Toon Studio',
    subtitle: 'Cel + Textura + Vidro',
    icon: 'ph-sparkle',
    usesOutline: false,
    vertexSource: sharedVertexShader,
    fragmentSource: `
// Stylized Textured Toon + Reflective Glass GLSL Fragment Shader
uniform vec3 materialColor;
uniform sampler2D surfaceTexture;
uniform float surfaceTextureStrength;
uniform vec3 sunDirection;
uniform vec3 ambientLightColor;
uniform vec3 rimLightColor;
uniform float celBandCount;
uniform float rimLightStrength;
uniform float emissiveStrength;
uniform float materialOpacity;
uniform float glassEnabled;
uniform float nightEnabled;

varying vec3 varyingNormal;
varying vec3 varyingWorldPosition;
varying vec3 varyingViewDirection;
varying vec2 varyingTextureCoordinates;

void main() {
  vec3 surfaceNormal = normalize(varyingNormal);
  vec3 lightDirection = normalize(sunDirection);
  vec3 viewDirection = normalize(varyingViewDirection);

  // Sample procedural texture and blend with material color
  vec3 textureColor = texture2D(surfaceTexture, varyingTextureCoordinates).rgb;
  vec3 albedo = materialColor * mix(vec3(1.0), textureColor * 1.08, surfaceTextureStrength);

  // Special physical-cartoon shader branch for Transparent Reflective Glass
  if (glassEnabled > 0.5) {
    float normalViewDotProduct = max(dot(surfaceNormal, viewDirection), 0.0);
    float fresnel = pow(1.0 - normalViewDotProduct, 2.4);

    vec3 reflectionDirection = reflect(-viewDirection, surfaceNormal);
    vec3 skyTop = mix(vec3(0.32, 0.64, 0.98), vec3(0.08, 0.16, 0.36), nightEnabled);
    vec3 skyHorizon = mix(vec3(0.88, 0.95, 1.00), vec3(0.18, 0.28, 0.48), nightEnabled);
    vec3 environmentReflection = mix(skyHorizon, skyTop, clamp(reflectionDirection.y * 0.7 + 0.3, 0.0, 1.0));

    // Stylized diagonal architectural glass sheen streaks
    float diagonalPosition = fract((varyingWorldPosition.x + varyingWorldPosition.y * 0.85 + varyingWorldPosition.z) * 0.42);
    float firstStreak = smoothstep(0.08, 0.12, diagonalPosition) * (1.0 - smoothstep(0.18, 0.22, diagonalPosition));
    float secondStreak = smoothstep(0.26, 0.29, diagonalPosition) * (1.0 - smoothstep(0.31, 0.34, diagonalPosition));
    float sheen = (firstStreak * 0.32 + secondStreak * 0.18) * (1.0 - nightEnabled * 0.45);

    vec3 halfwayDirection = normalize(lightDirection + viewDirection);
    float sunSpecularHighlight = pow(max(dot(surfaceNormal, halfwayDirection), 0.0), 48.0) * 0.75;

    vec3 glassColor = mix(albedo * 0.75, environmentReflection, clamp(0.32 + fresnel * 0.65, 0.0, 0.92));
    glassColor += vec3(1.0, 0.99, 0.96) * (sheen + sunSpecularHighlight);
    float finalAlpha = clamp(materialOpacity + fresnel * 0.42 + sheen * 0.25, 0.16, 0.94);

    gl_FragColor = vec4(glassColor, finalAlpha);
    return;
  }

  // Smooth anti-aliased cel-shading bands
  float normalLightDotProduct = dot(surfaceNormal, lightDirection);
  float halfLambert = normalLightDotProduct * 0.5 + 0.5;
  float bands = max(2.0, celBandCount);
  float scaled = clamp(normalLightDotProduct, 0.0, 1.0) * bands;
  float celStep = floor(scaled) + smoothstep(0.42, 0.58, fract(scaled));
  float cel = clamp(celStep / bands, 0.0, 1.0);

  // Studio 3-point bounce (warm key + cool sky hemisphere + subtle ground bounce)
  float hemisphereBlend = surfaceNormal.y * 0.5 + 0.5;
  vec3 coolShadow = mix(ambientLightColor * 0.78, ambientLightColor * 1.08, hemisphereBlend);
  vec3 warmKey = mix(vec3(1.04, 1.01, 0.96), vec3(0.75, 0.86, 1.04), nightEnabled);
  vec3 lighting = mix(coolShadow, warmKey, cel * 0.82 + halfLambert * 0.18);

  // Subtle vertical ground-contact ambient occlusion
  float groundOcclusion = smoothstep(-0.25, 1.8, varyingWorldPosition.y) * 0.14 + 0.86;

  // Stylized specular glint on beveled edges
  vec3 halfwayDirection = normalize(lightDirection + viewDirection);
  float specularHighlight = smoothstep(0.92, 0.97, max(dot(surfaceNormal, halfwayDirection), 0.0)) * 0.16;

  // Soft Fresnel Rim Light
  float fresnel = pow(1.0 - max(dot(surfaceNormal, viewDirection), 0.0), 3.0);
  float rim = smoothstep(0.38, 0.72, fresnel) * rimLightStrength * 0.65;

  vec3 litColor = albedo * lighting * groundOcclusion + vec3(specularHighlight) + rimLightColor * rim;
  vec3 finalColor = mix(litColor, albedo * 1.45 + vec3(0.24, 0.18, 0.06), emissiveStrength);

  gl_FragColor = vec4(finalColor, materialOpacity);
}
`
  },
  standard: {
    name: 'PBR Studio',
    subtitle: 'Textura + Bump + Sombras',
    icon: 'ph-sun-dim',
    usesOutline: false,
    vertexSource: `// PBR Studio Material (MeshStandardMaterial & MeshPhysicalMaterial)
// Utiliza mapas procedurais Albedo + BumpMap + CubeEnvMap de estúdio,
// transparência física no vidro e sombras reais PCFSoftShadowMap.`,
    fragmentSource: `// PBR Studio Pipeline:
// - Albedo & Bump Maps 512x512 gerados em memória via CanvasTexture
// - Vidro: MeshPhysicalMaterial (transparent: true, roughness: 0.06, reflectivity: 0.95)
// - Iluminação de 3 pontos + ACESFilmicToneMapping + EnvMap procedural`
  },
  comic: {
    name: 'Comic Ink',
    subtitle: 'Contorno + Halftone',
    icon: 'ph-pen-nib',
    usesOutline: true,
    vertexSource: sharedVertexShader,
    fragmentSource: `
// Comic Book Textured Cel + Screen-Space Halftone Fragment Shader
uniform vec3 materialColor;
uniform sampler2D surfaceTexture;
uniform float surfaceTextureStrength;
uniform vec3 sunDirection;
uniform vec3 ambientLightColor;
uniform vec3 rimLightColor;
uniform float celBandCount;
uniform float rimLightStrength;
uniform float emissiveStrength;
uniform float materialOpacity;
uniform float glassEnabled;

varying vec3 varyingNormal;
varying vec3 varyingWorldPosition;
varying vec3 varyingViewDirection;
varying vec2 varyingTextureCoordinates;

void main() {
  vec3 surfaceNormal = normalize(varyingNormal);
  vec3 lightDirection = normalize(sunDirection);
  vec3 viewDirection = normalize(varyingViewDirection);

  vec3 textureColor = texture2D(surfaceTexture, varyingTextureCoordinates).rgb;
  vec3 albedo = materialColor * mix(vec3(1.0), textureColor * 1.08, surfaceTextureStrength * 0.75);

  if (glassEnabled > 0.5) {
    float fresnel = pow(1.0 - max(dot(surfaceNormal, viewDirection), 0.0), 2.0);
    float diagonalPosition = step(0.18, fract((varyingWorldPosition.x + varyingWorldPosition.y) * 0.55)) *
           (1.0 - step(0.28, fract((varyingWorldPosition.x + varyingWorldPosition.y) * 0.55)));
    vec3 glassColor = mix(albedo, vec3(0.95, 0.98, 1.0), fresnel * 0.65 + diagonalPosition * 0.45);
    gl_FragColor = vec4(glassColor, clamp(materialOpacity + fresnel * 0.35 + diagonalPosition * 0.25, 0.2, 0.92));
    return;
  }

  float normalLightDotProduct = dot(surfaceNormal, lightDirection);
  float bands = max(2.0, celBandCount);
  float quantized = floor(max(normalLightDotProduct, 0.0) * bands) / bands;

  vec2 cell = mod(gl_FragCoord.xy, 6.0) - 3.0;
  float distanceFromCenter = length(cell);
  float shadowMask = smoothstep(0.26, -0.05, normalLightDotProduct);
  float dotPattern = step(distanceFromCenter, shadowMask * 1.65);

  vec3 lightedSurfaceColor = albedo * mix(ambientLightColor * 0.88, vec3(1.08), quantized * 0.8 + 0.24);
  lightedSurfaceColor = mix(lightedSurfaceColor, lightedSurfaceColor * 0.72, dotPattern * 0.5);

  float fresnel = 1.0 - max(dot(surfaceNormal, viewDirection), 0.0);
  float rim = step(0.68, fresnel) * rimLightStrength * 0.85;

  vec3 color = lightedSurfaceColor + rimLightColor * rim;
  color = mix(color, albedo * 1.5, emissiveStrength);

  gl_FragColor = vec4(color, materialOpacity);
}
`
  },
  clay: {
    name: 'Studio Clay',
    subtitle: 'Maquete Cerâmica',
    icon: 'ph-cube-transparent',
    usesOutline: false,
    vertexSource: sharedVertexShader,
    fragmentSource: `
// Architectural Clay Maquette Fragment Shader
uniform vec3 materialColor;
uniform sampler2D surfaceTexture;
uniform float surfaceTextureStrength;
uniform vec3 sunDirection;
uniform float rimLightStrength;
uniform float emissiveStrength;
uniform float materialOpacity;
uniform float glassEnabled;

varying vec3 varyingNormal;
varying vec3 varyingWorldPosition;
varying vec3 varyingViewDirection;
varying vec2 varyingTextureCoordinates;

void main() {
  vec3 surfaceNormal = normalize(varyingNormal);
  vec3 lightDirection = normalize(sunDirection);
  vec3 viewDirection = normalize(varyingViewDirection);

  if (glassEnabled > 0.5) {
    float fresnel = pow(1.0 - max(dot(surfaceNormal, viewDirection), 0.0), 2.2);
    gl_FragColor = vec4(mix(vec3(0.78, 0.86, 0.92), vec3(1.0), fresnel * 0.7), clamp(materialOpacity + fresnel * 0.35, 0.2, 0.85));
    return;
  }

  float textureLuminance = dot(texture2D(surfaceTexture, varyingTextureCoordinates).rgb, vec3(0.333));
  float hemisphereBlend = surfaceNormal.y * 0.5 + 0.5;
  vec3 hemisphereLight = mix(vec3(0.75, 0.77, 0.83), vec3(0.99, 0.98, 0.95), hemisphereBlend);
  float wrappedDiffuse = clamp((dot(surfaceNormal, lightDirection) + 0.42) / 1.42, 0.0, 1.0);
  float fresnel = pow(1.0 - max(dot(surfaceNormal, viewDirection), 0.0), 2.5) * rimLightStrength * 0.42;

  float materialLuminance = dot(materialColor, vec3(0.299, 0.587, 0.114));
  vec3 clayTone = mix(vec3(0.92, 0.90, 0.87), mix(vec3(materialLuminance), materialColor, 0.25), 0.52);
  clayTone *= mix(1.0, 0.88 + textureLuminance * 0.2, surfaceTextureStrength * 0.65);

  vec3 color = clayTone * (hemisphereLight * 0.64 + vec3(wrappedDiffuse * 0.48)) + vec3(fresnel);
  color = mix(color, vec3(1.0, 0.94, 0.78), emissiveStrength * 0.65);

  gl_FragColor = vec4(color, materialOpacity);
}
`
  },
  blueprint: {
    name: 'Gooch CAD',
    subtitle: 'Arquitetura Técnica',
    icon: 'ph-blueprint',
    usesOutline: true,
    vertexSource: sharedVertexShader,
    fragmentSource: `
// Gooch Warm-Cool Technical Illustration + World Grid Shader
uniform vec3 materialColor;
uniform vec3 sunDirection;
uniform float rimLightStrength;
uniform float emissiveStrength;
uniform float materialOpacity;
uniform float glassEnabled;

varying vec3 varyingNormal;
varying vec3 varyingWorldPosition;
varying vec3 varyingViewDirection;

void main() {
  vec3 surfaceNormal = normalize(varyingNormal);
  vec3 lightDirection = normalize(sunDirection);
  vec3 viewDirection = normalize(varyingViewDirection);

  float lightBlend = dot(surfaceNormal, lightDirection) * 0.5 + 0.5;
  vec3 cool = vec3(0.12, 0.24, 0.52) + materialColor * 0.22;
  vec3 warm = vec3(0.78, 0.88, 1.00) + materialColor * 0.15;
  vec3 gooch = mix(cool, warm, lightBlend);

  vec3 grid = abs(fract(varyingWorldPosition * 1.5 - 0.5) - 0.5);
  float lineX = 1.0 - smoothstep(0.015, 0.045, grid.x);
  float lineY = 1.0 - smoothstep(0.015, 0.045, grid.y);
  float lineZ = 1.0 - smoothstep(0.015, 0.045, grid.z);
  float gridFactor = clamp((lineY * 0.7 + (lineX + lineZ) * 0.25), 0.0, 1.0);

  float edge = pow(1.0 - max(dot(surfaceNormal, viewDirection), 0.0), 3.0) * (0.4 + rimLightStrength * 0.7);
  vec3 color = mix(gooch, vec3(0.95, 0.98, 1.0), gridFactor * 0.26);
  color += vec3(0.45, 0.78, 1.0) * edge;
  color = mix(color, vec3(0.65, 0.95, 1.0), emissiveStrength * 0.6);

  float alpha = glassEnabled > 0.5 ? clamp(materialOpacity + edge * 0.35, 0.25, 0.85) : materialOpacity;
  gl_FragColor = vec4(color, alpha);
}
`
  },
  holo: {
    name: 'Holograma',
    subtitle: 'Scanlines + Fresnel',
    icon: 'ph-scanLine',
    usesOutline: false,
    vertexSource: sharedVertexShader,
    fragmentSource: `
// Stylized Sci-Fi Hologram Low-Poly Shader
uniform vec3 materialColor;
uniform vec3 sunDirection;
uniform float elapsedTime;
uniform float rimLightStrength;
uniform float emissiveStrength;

varying vec3 varyingNormal;
varying vec3 varyingWorldPosition;
varying vec3 varyingViewDirection;

void main() {
  vec3 surfaceNormal = normalize(varyingNormal);
  vec3 viewDirection = normalize(varyingViewDirection);
  vec3 lightDirection = normalize(sunDirection);

  float fresnel = pow(1.0 - abs(dot(surfaceNormal, viewDirection)), 2.2);
  float scanLine = sin(varyingWorldPosition.y * 18.0 - elapsedTime * 3.8) * 0.5 + 0.5;
  float pulse = smoothstep(0.75, 1.0, scanLine);

  float facet = dot(surfaceNormal, lightDirection) * 0.35 + 0.65;
  vec3 hologramBaseColor = mix(vec3(0.05, 0.55, 0.95), vec3(0.35, 0.98, 0.92), fresnel);
  hologramBaseColor = mix(hologramBaseColor, materialColor, 0.18);

  vec3 color = hologramBaseColor * facet + vec3(0.45, 1.0, 0.98) * (fresnel * (0.65 + rimLightStrength) + pulse * 0.22);
  color += vec3(0.3, 0.9, 1.0) * emissiveStrength * 0.45;

  float alpha = clamp(0.38 + fresnel * 0.55 + pulse * 0.12, 0.30, 0.94);
  gl_FragColor = vec4(color, alpha);
}
`
  }
} as const satisfies Record<ShaderMode, {
  name: string;
  subtitle: string;
  icon: string;
  usesOutline: boolean;
  vertexSource: string;
  fragmentSource: string;
}>;


