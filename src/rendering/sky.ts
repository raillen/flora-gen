import * as Three from 'three';

export function createSkyDome() {
  const skyGeometry = new Three.SphereGeometry(95, 24, 16);
  const uniforms = {
    skyTopColor: { value: new Three.Color(0x93c5fd) },
    skyHorizonColor: { value: new Three.Color(0xf1f5f9) },
    skyBottomColor: { value: new Three.Color(0xdbe4ef) }
  };
  const skyMaterial = new Three.ShaderMaterial({
    side: Three.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 varyingWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        varyingWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 skyTopColor;
      uniform vec3 skyHorizonColor;
      uniform vec3 skyBottomColor;
      varying vec3 varyingWorldPosition;
      void main() {
        float elevation = normalize(varyingWorldPosition).y;
        vec3 color = elevation >= 0.0
          ? mix(skyHorizonColor, skyTopColor, pow(elevation, 0.65))
          : mix(skyHorizonColor, skyBottomColor, clamp(-elevation * 3.0, 0.0, 1.0));
        gl_FragColor = vec4(color, 1.0);
      }
    `
  });
  return { mesh: new Three.Mesh(skyGeometry, skyMaterial), uniforms };
}

const skyThemes = {
  day: { background: 0xedf2f8, top: 0x9bc7fb, horizon: 0xf3f6fa, bottom: 0xe2e8f0, fog: 0xedf2f8, density: 0.006 },
  night: { background: 0x0b1120, top: 0x091024, horizon: 0x1e293b, bottom: 0x0b1120, fog: 0x131d33, density: 0.008 },
};

export function applySkyTheme(scene: Three.Scene, sky: ReturnType<typeof createSkyDome>, isNight: boolean) {
  const theme = isNight ? skyThemes.night : skyThemes.day;
  sky.uniforms.skyTopColor.value.setHex(theme.top);
  sky.uniforms.skyHorizonColor.value.setHex(theme.horizon);
  sky.uniforms.skyBottomColor.value.setHex(theme.bottom);
  scene.background = new Three.Color(theme.background);
  scene.fog = new Three.FogExp2(theme.fog, theme.density);
}
