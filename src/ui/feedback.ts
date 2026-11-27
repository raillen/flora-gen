import { elementById } from './elements';

export function createToast() {
  const container = elementById('toast');
  const icon = elementById('toast-icon');
  const label = elementById('toast-msg');
  let timer: number | undefined;
  return function showToast(message: string, isError = false) {
    label.textContent = message;
    icon.className = isError
      ? 'ph-bold ph-warning-circle text-rose-400 text-base'
      : 'ph-bold ph-check-circle text-emerald-400 text-base';
    container.classList.remove('opacity-0', 'translate-y-3');
    window.clearTimeout(timer);
    timer = window.setTimeout(() => container.classList.add('opacity-0', 'translate-y-3'), 2600);
  };
}

export type ShowToast = ReturnType<typeof createToast>;

export function showBuildingStatistics(statistics: { triangles: number; parts: number }) {
  elementById('stat-tris').textContent = statistics.triangles.toLocaleString('pt-BR');
  elementById('stat-parts').textContent = String(statistics.parts);
}
