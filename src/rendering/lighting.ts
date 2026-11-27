import * as Three from 'three';

export function getSunDirection(sunAngle: number, isNight: boolean) {
  const angleInRadians = Three.MathUtils.degToRad(sunAngle);
  return new Three.Vector3(Math.cos(angleInRadians), isNight ? 0.55 : 0.85, Math.sin(angleInRadians)).normalize();
}

export function createStudioLighting(scene: Three.Scene) {
  const ambientLight = new Three.HemisphereLight(0xf0f7ff, 0x8b95a5, 0.65);
  const sunLight = createSunLight();
  const fillLight = new Three.DirectionalLight(0x93c5fd, 0.42);
  scene.add(ambientLight, sunLight, fillLight, createShadowPlane());

  function update(sunAngle: number, isNight: boolean) {
    const sunDirection = getSunDirection(sunAngle, isNight);
    sunLight.position.copy(sunDirection).multiplyScalar(26);
    sunLight.intensity = isNight ? 0.42 : 1.25;
    sunLight.color.setHex(isNight ? 0x93c5fd : 0xfff5e4);

    fillLight.position.set(-sunDirection.x * 18, 12, -sunDirection.z * 18);
    fillLight.intensity = isNight ? 0.28 : 0.42;

    ambientLight.intensity = isNight ? 0.34 : 0.65;
    ambientLight.color.setHex(isNight ? 0x3b82f6 : 0xf0f7ff);
    ambientLight.groundColor.setHex(isNight ? 0x0f172a : 0x8b95a5);
  }

  return { update };
}

function createSunLight() {
  const light = new Three.DirectionalLight(0xfff5e4, 1.25);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { near: 2, far: 70, left: -18, right: 18, top: 18, bottom: -18 });
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.025;
  return light;
}

function createShadowPlane() {
  const geometry = new Three.PlaneGeometry(60, 60);
  const material = new Three.ShadowMaterial({ opacity: 0.2 });
  const plane = new Three.Mesh(geometry, material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -0.4;
  plane.receiveShadow = true;
  return plane;
}
