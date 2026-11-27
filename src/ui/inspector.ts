import { optionValues } from '../model/parameters';
import type { AssetColors, BuildingParameters } from '../model/parameters';
import { palettes } from '../model/presets';
import { presetCatalog } from '../model/catalog';
import type { PresetName } from '../model/presets';
import type { StudioState } from '../model/studio';
import { bindCatalog } from './catalog';
import { bindArchitectureOptions } from './architecture-options';
import { elementById } from './elements';
import { bindInspectorTabs } from './inspector-tabs';
import { bindNumericParameter } from './numeric-parameter';
import type { ShowToast } from './feedback';

interface InspectorActions {
  getState: () => StudioState;
  setParameters: (parameters: BuildingParameters) => boolean;
  loadPreset: (name: PresetName, preserveAngle: boolean) => boolean;
  showToast: ShowToast;
}

type NumericParameter = {
  [Key in keyof BuildingParameters]-?: BuildingParameters[Key] extends number ? Key : never;
}[keyof BuildingParameters];

type CheckboxParameter = {
  [Key in keyof BuildingParameters]-?: BuildingParameters[Key] extends boolean ? Key : never;
}[keyof BuildingParameters];

type OptionParameter = keyof typeof optionValues;

export function bindInspector(actions: InspectorActions) {
  const inspector = elementById('inspector');
  bindInspectorTabs(inspector);
  const refreshCatalog = bindCatalog(preset => {
    if (!actions.loadPreset(preset, true)) return;
    refresh();
    actions.showToast(`Modelo "${presetCatalog[preset].name}" carregado`);
  });

  const refreshArchitecture = bindArchitectureOptions({
    getParameters: () => actions.getState().parameters,
    setParameters: actions.setParameters,
  });
  const parameterActions: InspectorActions = {
    ...actions,
    setParameters(parameters) {
      const changed = actions.setParameters(parameters);
      refreshArchitecture();
      return changed;
    },
  };
  const controls = [...inspector.querySelectorAll<HTMLInputElement>('input[data-param]')]
    .map(input => bindParameter(input, parameterActions));
  const options = inspector.querySelectorAll<HTMLElement>('[data-pill-group]');
  const colors = inspector.querySelectorAll<HTMLInputElement>('input[data-color]');
  const refreshPalettes = bindPalettes(actions, refresh);

  function refresh() {
    const state = actions.getState();
    refreshCatalog(state.activePreset);
    refreshArchitecture();
    for (const refreshControl of controls) refreshControl?.();
    syncOptions(options, state.parameters);
    syncColors(colors, state.parameters.colors);
    refreshPalettes(state.parameters.colors);
  }

  for (const group of options) bindOptionGroup(group, parameterActions);
  for (const picker of colors) bindColor(picker, actions, refreshPalettes);
  refresh();
  return refresh;
}

function bindParameter(input: HTMLInputElement, actions: InspectorActions) {
  const parameterName = input.dataset.param;
  const { parameters } = actions.getState();
  if (input.type === 'range' && isNumericParameter(parameters, parameterName)) {
    return bindNumericParameter(input, parameterName, () => actions.getState().parameters[parameterName], value => {
      actions.setParameters({ ...actions.getState().parameters, [parameterName]: value });
    });
  }
  if (input.type === 'checkbox' && isCheckboxParameter(parameters, parameterName)) {
    const refresh = () => { input.checked = actions.getState().parameters[parameterName]; };
    input.addEventListener('change', () => {
      actions.setParameters({ ...actions.getState().parameters, [parameterName]: input.checked });
      refresh();
    });
    return refresh;
  }
}

function bindOptionGroup(group: HTMLElement, actions: InspectorActions) {
  const parameterName = group.dataset.pillGroup;
  if (!isOptionParameter(parameterName)) return;

  for (const button of group.querySelectorAll<HTMLButtonElement>('button[data-value]')) {
    button.addEventListener('click', () => {
      const value = optionValues[parameterName].find(option => option === button.dataset.value);
      if (value === undefined) return;
      const { parameters } = actions.getState();
      if (actions.setParameters({ ...parameters, [parameterName]: value })) syncOptions([group], actions.getState().parameters);
    });
  }
}

function bindColor(picker: HTMLInputElement, actions: InspectorActions, refreshPalettes: (colors: AssetColors) => void) {
  picker.addEventListener('input', () => {
    const { parameters } = actions.getState();
    const colorName = picker.dataset.color;
    if (!isColor(parameters.colors, colorName) || !/^#[0-9a-f]{6}$/i.test(picker.value)) return;
    actions.setParameters({ ...parameters, colors: { ...parameters.colors, [colorName]: picker.value } });
    const colors = actions.getState().parameters.colors;
    syncColors([picker], colors);
    refreshPalettes(colors);
  });
}

function bindPalettes(actions: InspectorActions, refresh: () => void) {
  const grid = elementById('palette-grid');
  const choices = palettes.map(palette => {
    const button = document.createElement('button');
    button.className = 'palette-option';
    button.type = 'button';
    const label = document.createElement('span');
    label.textContent = palette.name;
    const swatches = document.createElement('span');
    swatches.className = 'flex items-center gap-1';
    for (const color of Object.values(palette.colors).slice(0, 5)) {
      const swatch = document.createElement('span');
      swatch.className = 'w-4 h-4 rounded-full border border-slate-300/60';
      swatch.style.backgroundColor = color;
      swatch.setAttribute('aria-hidden', 'true');
      swatches.append(swatch);
    }
    button.append(label, swatches);
    button.addEventListener('click', () => {
      if (!actions.setParameters({ ...actions.getState().parameters, colors: { ...palette.colors } })) return;
      refresh();
      actions.showToast(`Paleta "${palette.name}" aplicada`);
    });
    grid.append(button);
    return { button, palette };
  });

  return function refreshPalettes(colors: AssetColors) {
    for (const { button, palette } of choices) {
      const isActive = Object.entries(palette.colors).every(([name, value]) => isColor(colors, name) && colors[name] === value);
      button.setAttribute('aria-pressed', String(isActive));
    }
  };
}

function syncOptions(groups: Iterable<HTMLElement>, parameters: BuildingParameters) {
  for (const group of groups) {
    const parameterName = group.dataset.pillGroup;
    if (!isOptionParameter(parameterName)) continue;
    for (const button of group.querySelectorAll<HTMLButtonElement>('button[data-value]')) {
      const isActive = button.dataset.value === parameters[parameterName];
      button.setAttribute('aria-pressed', String(isActive));
    }
  }
}

function syncColors(pickers: Iterable<HTMLInputElement>, colors: AssetColors) {
  for (const picker of pickers) {
    if (isColor(colors, picker.dataset.color)) picker.value = colors[picker.dataset.color];
  }
}

function isParameter(parameters: BuildingParameters, key: string | undefined): key is keyof BuildingParameters {
  return key !== undefined && Object.hasOwn(parameters, key);
}

function isNumericParameter(parameters: BuildingParameters, key: string | undefined): key is NumericParameter {
  return isParameter(parameters, key) && typeof parameters[key] === 'number';
}

function isCheckboxParameter(parameters: BuildingParameters, key: string | undefined): key is CheckboxParameter {
  return isParameter(parameters, key) && typeof parameters[key] === 'boolean';
}

function isOptionParameter(key: string | undefined): key is OptionParameter {
  return key !== undefined && Object.hasOwn(optionValues, key);
}

function isColor(colors: AssetColors, key: string | undefined): key is keyof AssetColors {
  return key !== undefined && Object.hasOwn(colors, key);
}
