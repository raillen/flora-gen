import type { ViewportSettings } from '../model/settings';
import { elementById } from './elements';

interface ToolbarActions {
  getViewport: () => ViewportSettings;
  toggleViewport: (setting: keyof ViewportSettings) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetCamera: () => void;
  resetParameters: () => void;
  randomize: () => void;
  exportModel: () => void;
  exportRecipe: () => void;
}

const toggleClasses = {
  selected: 'p-2 bg-brand-50 text-brand-600 rounded-lg transition-colors',
  default: 'p-2 hover:bg-slate-100 rounded-lg text-slate-600 hover:text-slate-900 transition-colors',
};

const viewportToggles = [
  { identifier: 'btn-auto-rotate', setting: 'autoRotate' },
  { identifier: 'btn-toggle-grid', setting: 'showGrid' },
  { identifier: 'btn-toggle-wire', setting: 'wireframe' },
] as const;

export function bindToolbar(actions: ToolbarActions) {
  const buttons = [
    ['btn-zoom-in', actions.zoomIn],
    ['btn-zoom-out', actions.zoomOut],
    ['btn-cam-reset', actions.resetCamera],
    ['btn-reset-params', actions.resetParameters],
    ['btn-randomize', actions.randomize],
    ['btn-export-obj', actions.exportModel],
    ['btn-export-json', actions.exportRecipe],
  ] as const;
  for (const [identifier, action] of buttons) elementById(identifier).addEventListener('click', action);

  for (const { identifier, setting } of viewportToggles) {
    const button = elementById(identifier);
    const refresh = () => {
      const enabled = actions.getViewport()[setting];
      button.className = enabled ? toggleClasses.selected : toggleClasses.default;
      button.setAttribute('aria-pressed', String(enabled));
    };
    button.addEventListener('click', () => {
      actions.toggleViewport(setting);
      refresh();
    });
    refresh();
  }
  bindThemeToggle(actions);
}

function bindThemeToggle(actions: ToolbarActions) {
  const button = elementById('btn-day-night');
  const icon = elementById('icon-day-night');
  const refresh = () => {
    const isNight = actions.getViewport().isNight;
    button.setAttribute('aria-pressed', String(isNight));
    icon.className = isNight ? 'ph-bold ph-moon text-indigo-500 text-lg' : 'ph-bold ph-sun text-amber-500 text-lg';
  };
  button.addEventListener('click', () => {
    actions.toggleViewport('isNight');
    refresh();
  });
  refresh();
}
