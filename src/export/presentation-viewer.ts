import * as Three from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface FloraPresentationSnapshot {
  title: string;
  glb: string;
  triangles: number;
  meshes: number;
}

export function startPresentation(snapshot: FloraPresentationSnapshot): void {
  try {
    mountPresentation(snapshot);
  } catch (error) {
    console.error(error);
    showPresentationError();
  }
}

function mountPresentation(snapshot: FloraPresentationSnapshot): void {
  const canvas = getElement('#presentation-canvas', HTMLCanvasElement);
  const frame = getElement('#presentation-stage', HTMLElement);
  const renderer = createRenderer(canvas);
  const scene = new Three.Scene();
  scene.background = new Three.Color('#edf2f8');
  scene.fog = new Three.FogExp2('#edf2f8', 0.006);
  const camera = new Three.PerspectiveCamera(40, 1, 0.05, 220);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.48;

  const lighting = createLighting(scene);
  const ground = createGround(scene);
  const grid = createGrid(scene);
  let model: Three.Group | undefined;
  let modelRadius = 5;
  let modelCenter = new Three.Vector3();
  let wireframe = false;
  let night = false;
  let autoRotate = false;

  function resize(): void {
    const width = Math.max(1, frame.clientWidth);
    const height = Math.max(1, frame.clientHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function frameModel(): void {
    if (!model) return;
    const box = new Three.Box3().setFromObject(model);
    const sphere = box.getBoundingSphere(new Three.Sphere());
    modelCenter = sphere.center;
    modelRadius = Math.max(0.5, sphere.radius);
    controls.target.copy(modelCenter);
    controls.minDistance = modelRadius * 0.4;
    controls.maxDistance = modelRadius * 12;
    const fov = Three.MathUtils.degToRad(camera.fov);
    const distance = (modelRadius / Math.sin(fov / 2)) * Math.max(1, 1 / camera.aspect) * 1.12;
    camera.position.copy(modelCenter).addScaledVector(new Three.Vector3(1, 0.62, 1).normalize(), distance);
    controls.update();

    ground.position.y = box.min.y - 0.015;
    grid.position.y = box.min.y - 0.01;
    lighting.frame(modelCenter, Math.max(1.2, modelRadius * 1.6));
  }

  function draw(): void {
    renderer.render(scene, camera);
  }

  function animate(): void {
    requestAnimationFrame(animate);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.15;
    controls.update();
    draw();
  }

  function setGrid(enabled: boolean): void {
    grid.visible = enabled;
  }

  function setWireframe(enabled: boolean): void {
    wireframe = enabled;
    model?.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!('wireframe' in material)) continue;
        (material as Three.Material & { wireframe: boolean }).wireframe = wireframe;
        material.needsUpdate = true;
      }
    });
  }

  function setNight(enabled: boolean): void {
    night = enabled;
    scene.background = new Three.Color(night ? '#0b1120' : '#edf2f8');
    scene.fog = new Three.FogExp2(night ? '#131d33' : '#edf2f8', night ? 0.008 : 0.006);
    lighting.update(45, night);
    (ground.material as Three.ShadowMaterial).opacity = night ? 0.3 : 0.2;
  }

  function zoom(factor: number): void {
    const offset = camera.position.clone().sub(controls.target);
    const distance = Three.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
    camera.position.copy(controls.target).add(offset.setLength(distance));
    controls.update();
  }

  const observer = new ResizeObserver(resize);
  observer.observe(frame);
  resize();
  bindControls();
  animate();

  new GLTFLoader().parse(decodeBase64(snapshot.glb), '', gltf => {
    model = gltf.scene;
    model.traverse(object => {
      if (!(object instanceof Three.Mesh)) return;
      object.castShadow = true;
      object.receiveShadow = true;
    });
    scene.add(model);
    frameModel();
    setWireframe(wireframe);
  }, error => {
    console.error(error);
    showPresentationError();
  });

  function bindControls(): void {
    const actions: Record<string, () => void> = {
      'zoom-in': () => zoom(0.85),
      'zoom-out': () => zoom(1.18),
      frame: frameModel,
    };
    for (const [name, action] of Object.entries(actions)) {
      getElement(`[data-action="${name}"]`, HTMLButtonElement).addEventListener('click', action);
    }
    bindToggle('rotate', enabled => { autoRotate = enabled; });
    bindToggle('grid', setGrid);
    bindToggle('wireframe', setWireframe);
    bindToggle('night', setNight);
  }

  function bindToggle(name: string, apply: (enabled: boolean) => void): void {
    const button = getElement(`[data-action="${name}"]`, HTMLButtonElement);
    button.addEventListener('click', () => {
      const enabled = button.getAttribute('aria-pressed') !== 'true';
      button.setAttribute('aria-pressed', String(enabled));
      apply(enabled);
    });
  }
}

function createRenderer(canvas: HTMLCanvasElement): Three.WebGLRenderer {
  const renderer = new Three.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputEncoding = Three.sRGBEncoding;
  renderer.toneMapping = Three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = Three.PCFSoftShadowMap;
  return renderer;
}

function createLighting(scene: Three.Scene) {
  const ambient = new Three.HemisphereLight(0xf0f7ff, 0x8b95a5, 0.65);
  const sun = new Three.DirectionalLight(0xfff5e4, 1.25);
  const fill = new Three.DirectionalLight(0x93c5fd, 0.42);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.025;
  scene.add(ambient, sun, sun.target, fill);
  const center = new Three.Vector3();
  let radius = 18;

  function update(sunAngle: number, isNight: boolean): void {
    const angle = Three.MathUtils.degToRad(sunAngle);
    const direction = new Three.Vector3(Math.cos(angle), isNight ? 0.55 : 0.85, Math.sin(angle)).normalize();
    sun.position.copy(center).addScaledVector(direction, 26);
    sun.target.position.copy(center);
    sun.intensity = isNight ? 0.42 : 1.25;
    sun.color.setHex(isNight ? 0x93c5fd : 0xfff5e4);
    fill.position.copy(center).add(new Three.Vector3(-direction.x * 18, 12, -direction.z * 18));
    fill.intensity = isNight ? 0.28 : 0.42;
    ambient.intensity = isNight ? 0.34 : 0.65;
    ambient.color.setHex(isNight ? 0x3b82f6 : 0xf0f7ff);
    ambient.groundColor.setHex(isNight ? 0x0f172a : 0x8b95a5);
  }

  function frame(nextCenter: Three.Vector3, nextRadius: number): void {
    center.copy(nextCenter);
    radius = Math.max(0.5, nextRadius);
    Object.assign(sun.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: Math.max(0.5, 26 - radius * 2),
      far: Math.max(70, 26 + radius * 2.5),
    });
    sun.shadow.camera.updateProjectionMatrix();
    update(45, false);
  }

  frame(center, radius);
  return { update, frame };
}

function createGround(scene: Three.Scene): Three.Mesh<Three.PlaneGeometry, Three.ShadowMaterial> {
  const ground = new Three.Mesh(new Three.PlaneGeometry(60, 60), new Three.ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  return ground;
}

function createGrid(scene: Three.Scene): Three.GridHelper {
  const grid = new Three.GridHelper(34, 34, 0xcbd5e1, 0xe2e8f0);
  for (const material of [grid.material].flat()) {
    material.transparent = true;
    material.opacity = 0.55;
  }
  scene.add(grid);
  return grid;
}

function decodeBase64(value: string): ArrayBuffer {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

function getElement<ElementType extends HTMLElement>(selector: string, type: { new (): ElementType }): ElementType {
  const element = document.querySelector(selector);
  if (!(element instanceof type)) throw new Error(`Controle ausente: ${selector}`);
  return element;
}

function showPresentationError(): void {
  const error = document.querySelector<HTMLElement>('#presentation-error');
  if (error) error.hidden = false;
}
