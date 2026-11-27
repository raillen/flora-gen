import * as Three from 'three';
import type { BuildingParameters } from '../model/parameters';

const initialOrbit = { radius: 16.5, theta: Math.PI * 0.22, phi: Math.PI * 0.35 };
type Point = { x: number; y: number };

export function createCameraControls(camera: Three.PerspectiveCamera, canvas: HTMLCanvasElement) {
  const target = new Three.Vector3(0, 3, 0);
  const desiredTarget = target.clone();
  const orbit = { ...initialOrbit };
  const desiredOrbit = { ...initialOrbit };
  let maximumRadius = 55;
  let dragMode: 'orbit' | 'pan' | 'pinch' | null = null;
  let previousPoint: Point = { x: 0, y: 0 };
  let previousPinchDistance = 0;

  const cameraRight = new Three.Vector3();
  const cameraUp = new Three.Vector3();

  function orbitBy(deltaX: number, deltaY: number, sensitivity: number) {
    desiredOrbit.theta -= deltaX * sensitivity;
    desiredOrbit.phi = Three.MathUtils.clamp(desiredOrbit.phi - deltaY * sensitivity, 0.12, Math.PI * 0.48);
  }

  function panBy(deltaX: number, deltaY: number) {
    const panFactor = desiredOrbit.radius * 0.0014;
    cameraRight.setFromMatrixColumn(camera.matrix, 0);
    cameraUp.setFromMatrixColumn(camera.matrix, 1);
    desiredTarget.addScaledVector(cameraRight, -deltaX * panFactor);
    desiredTarget.addScaledVector(cameraUp, deltaY * panFactor);
    desiredTarget.y = Three.MathUtils.clamp(desiredTarget.y, 0, 22);
  }

  function moveMouse(event: MouseEvent) {
    if (!dragMode) return;
    const deltaX = event.clientX - previousPoint.x;
    const deltaY = event.clientY - previousPoint.y;
    previousPoint = { x: event.clientX, y: event.clientY };
    if (dragMode === 'orbit') orbitBy(deltaX, deltaY, 0.008);
    else if (dragMode === 'pan') panBy(deltaX, deltaY);
  }

  function startTouch(event: TouchEvent) {
    const touch = event.touches.item(0);
    if (!touch) return;
    if (event.touches.length === 1) {
      dragMode = 'orbit';
      previousPoint = { x: touch.clientX, y: touch.clientY };
    } else if (event.touches.length === 2) {
      const pinch = getPinch(event.touches);
      if (!pinch) return;
      dragMode = 'pinch';
      previousPoint = pinch.center;
      previousPinchDistance = pinch.distance;
    }
  }

  function moveTouch(event: TouchEvent) {
    event.preventDefault();
    if (!dragMode) return;
    const touch = event.touches.item(0);
    if (event.touches.length === 1 && dragMode === 'orbit' && touch) {
      orbitBy(touch.clientX - previousPoint.x, touch.clientY - previousPoint.y, 0.01);
      previousPoint = { x: touch.clientX, y: touch.clientY };
    } else if (event.touches.length === 2 && dragMode === 'pinch') {
      const pinch = getPinch(event.touches);
      if (!pinch) return;
      const zoomOffset = (previousPinchDistance - pinch.distance) * 0.05;
      desiredOrbit.radius = Three.MathUtils.clamp(desiredOrbit.radius + zoomOffset, 5, maximumRadius);
      panBy(pinch.center.x - previousPoint.x, pinch.center.y - previousPoint.y);
      previousPoint = pinch.center;
      previousPinchDistance = pinch.distance;
    }
  }

  function bindInput() {
    canvas.addEventListener('contextmenu', event => event.preventDefault());
    canvas.addEventListener('mousedown', event => {
      previousPoint = { x: event.clientX, y: event.clientY };
      dragMode = event.shiftKey || event.button === 1 || event.button === 2 ? 'pan' : 'orbit';
    });
    window.addEventListener('mousemove', moveMouse);
    window.addEventListener('mouseup', () => { dragMode = null; });
    canvas.addEventListener('wheel', event => {
      event.preventDefault();
      const zoomSpeed = desiredOrbit.radius * 0.0012;
      desiredOrbit.radius = Three.MathUtils.clamp(desiredOrbit.radius + event.deltaY * zoomSpeed, 5, maximumRadius);
    }, { passive: false });
    canvas.addEventListener('touchstart', startTouch);
    canvas.addEventListener('touchmove', moveTouch, { passive: false });
    canvas.addEventListener('touchend', () => { dragMode = null; });
    canvas.addEventListener('touchcancel', () => { dragMode = null; });
  }

  function frameBuilding(parameters: BuildingParameters, preserveAngle = false, bounds?: Three.Box3) {
    const totalHeight = parameters.foundationHeight + parameters.floors * parameters.floorHeight + parameters.roofHeight;
    const dimensions = bounds?.getSize(new Three.Vector3());
    const center = bounds?.getCenter(new Three.Vector3());
    const maximumDimension = dimensions
      ? Math.max(dimensions.x, dimensions.y, dimensions.z)
      : Math.max(parameters.width, parameters.depth, totalHeight);
    if (center) desiredTarget.copy(center);
    else desiredTarget.set(0, totalHeight * 0.44, 0);
    desiredOrbit.radius = Math.max(12, maximumDimension * 1.9);
    maximumRadius = Math.max(55, desiredOrbit.radius * 1.6);
    if (!preserveAngle) {
      desiredOrbit.theta = initialOrbit.theta;
      desiredOrbit.phi = initialOrbit.phi;
    }
  }

  function update(deltaSeconds: number, autoRotate: boolean) {
    if (autoRotate && !dragMode) desiredOrbit.theta += deltaSeconds * 0.45;
    const damping = Math.min(1, deltaSeconds * 10);
    orbit.radius = Three.MathUtils.lerp(orbit.radius, desiredOrbit.radius, damping);
    orbit.theta = Three.MathUtils.lerp(orbit.theta, desiredOrbit.theta, damping);
    orbit.phi = Three.MathUtils.lerp(orbit.phi, desiredOrbit.phi, damping);
    target.lerp(desiredTarget, damping);

    const { radius, theta, phi } = orbit;
    camera.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta),
    );
    camera.lookAt(target);
  }

  bindInput();
  return {
    frameBuilding,
    update,
    zoomIn: () => { desiredOrbit.radius = Math.max(5.5, desiredOrbit.radius * 0.82); },
    zoomOut: () => { desiredOrbit.radius = Math.min(maximumRadius, desiredOrbit.radius * 1.22); },
  };
}

function getPinch(touches: TouchList) {
  const firstTouch = touches.item(0);
  const secondTouch = touches.item(1);
  if (!firstTouch || !secondTouch) return null;
  return {
    distance: Math.hypot(firstTouch.clientX - secondTouch.clientX, firstTouch.clientY - secondTouch.clientY),
    center: { x: (firstTouch.clientX + secondTouch.clientX) / 2, y: (firstTouch.clientY + secondTouch.clientY) / 2 },
  };
}
