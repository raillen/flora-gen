import type { ShaderMode, ShaderSettings } from '../model/settings';
import { shaderDefinitions } from '../rendering/shaders';
import { elementById, requireElement } from './elements';
import type { ShowToast } from './feedback';

interface ShaderActions {
  getShader: () => ShaderSettings;
  selectShader: (mode: ShaderMode) => boolean;
  setShaderValue: (setting: ShaderNumber, value: number) => void;
  showToast: ShowToast;
}

type ShaderNumber = Exclude<keyof ShaderSettings, 'mode'>;
type ShaderStage = 'vertexSource' | 'fragmentSource';

const sliders = [
  { setting: 'celBands', identifier: 'cel-bands', format: (value: number) => String(value) },
  { setting: 'outlineWidth', identifier: 'outline-width', format: (value: number) => value.toFixed(3) },
  { setting: 'rimPower', identifier: 'rim-power', format: (value: number) => value.toFixed(2) },
  { setting: 'sunAngle', identifier: 'sun-angle', format: (value: number) => `${value}°` },
] as const;

const shaderSelected = 'shader-opt-btn flex items-center gap-2 p-2 rounded-xl border border-brand-500 bg-brand-50 text-brand-700 text-left transition-all';
const shaderAvailable = 'shader-opt-btn flex items-center gap-2 p-2 rounded-xl border border-slate-200 hover:border-slate-300 bg-white text-slate-700 text-left transition-all';
const tabSelected = 'glsl-tab py-2.5 px-3 text-xs font-bold text-brand-600 border-b-2 border-brand-600';
const tabAvailable = 'glsl-tab py-2.5 px-3 text-xs font-semibold text-slate-500 hover:text-slate-800 border-b-2 border-transparent';

export function bindShaderControls(actions: ShaderActions) {
  const closePopover = bindShaderPopover();
  bindShaderOptions(actions);
  bindSliders(actions);
  bindSourceInspector(actions, closePopover);
}

function bindShaderPopover() {
  const trigger = elementById('btn-shader-menu');
  const popover = elementById('shader-popover');
  const setOpen = (isOpen: boolean) => {
    popover.classList.toggle('hidden', !isOpen);
    trigger.setAttribute('aria-expanded', String(isOpen));
  };

  trigger.addEventListener('click', () => setOpen(popover.classList.contains('hidden')));
  document.addEventListener('click', event => {
    if (event.target instanceof Node && !popover.contains(event.target) && !trigger.contains(event.target)) setOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !popover.classList.contains('hidden')) {
      setOpen(false);
      trigger.focus();
    }
  });
  return () => setOpen(false);
}

function bindShaderOptions(actions: ShaderActions) {
  const container = elementById('shader-options');
  const modes = Object.keys(shaderDefinitions).filter(isShaderMode);
  const buttons = modes.map(mode => {
    const button = createShaderButton(mode);
    button.addEventListener('click', () => {
      if (actions.selectShader(mode)) refresh();
    });
    container.append(button);
    return { mode, button };
  });

  function refresh() {
    const { mode } = actions.getShader();
    const definition = shaderDefinitions[mode];
    elementById('active-shader-label').textContent = definition.name;
    elementById('ctrl-cel-bands').hidden = mode !== 'toon' && mode !== 'comic';
    elementById('ctrl-outline-width').hidden = !definition.usesOutline;
    for (const entry of buttons) {
      const selected = entry.mode === mode;
      entry.button.className = selected ? shaderSelected : shaderAvailable;
      entry.button.setAttribute('aria-pressed', String(selected));
    }
  }
  refresh();
}

function isShaderMode(value: string): value is ShaderMode {
  return Object.hasOwn(shaderDefinitions, value);
}

function createShaderButton(mode: ShaderMode) {
  const definition = shaderDefinitions[mode];
  const button = document.createElement('button');
  button.dataset.shaderId = mode;
  const icon = document.createElement('i');
  icon.className = `ph-bold ${definition.icon} text-base shrink-0`;
  icon.setAttribute('aria-hidden', 'true');
  const description = document.createElement('div');
  description.className = 'min-w-0';
  const title = document.createElement('div');
  title.className = 'text-xs font-bold truncate';
  title.textContent = definition.name;
  const subtitle = document.createElement('div');
  subtitle.className = 'text-[10px] opacity-75 truncate';
  subtitle.textContent = definition.subtitle;
  description.append(title, subtitle);
  button.append(icon, description);
  return button;
}

function bindSliders(actions: ShaderActions) {
  for (const { setting, identifier, format } of sliders) {
    const slider = requireElement(`#shader-${identifier}`, HTMLInputElement);
    const readout = elementById(`val-${identifier}`);
    const initialValue = actions.getShader()[setting];
    slider.value = String(initialValue);
    readout.textContent = format(initialValue);
    slider.addEventListener('input', () => {
      const value = slider.valueAsNumber;
      if (!Number.isFinite(value)) return;
      actions.setShaderValue(setting, value);
      readout.textContent = format(value);
    });
  }
}

function bindSourceInspector(actions: ShaderActions, closePopover: () => void) {
  const modal = requireElement('#glsl-modal', HTMLDialogElement);
  const display = elementById('glsl-code-display');
  const copyLabel = elementById('glsl-copy-label');
  const tabs = [
    { button: elementById('tab-frag'), stage: 'fragmentSource' },
    { button: elementById('tab-vert'), stage: 'vertexSource' },
  ] as const;
  let stage: ShaderStage = 'fragmentSource';

  function refresh() {
    const definition = shaderDefinitions[actions.getShader().mode];
    elementById('glsl-modal-title').textContent = `Shader GLSL: ${definition.name}`;
    display.textContent = definition[stage].trim();
    copyLabel.textContent = 'Copiar';
    for (const tab of tabs) {
      tab.button.className = tab.stage === stage ? tabSelected : tabAvailable;
      tab.button.setAttribute('aria-pressed', String(tab.stage === stage));
    }
  }

  for (const tab of tabs) {
    tab.button.addEventListener('click', () => {
      stage = tab.stage;
      refresh();
    });
  }
  elementById('btn-view-glsl').addEventListener('click', () => {
    closePopover();
    refresh();
    modal.showModal();
  });
  elementById('btn-close-glsl').addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => { if (event.target === modal) modal.close(); });
  modal.addEventListener('close', () => elementById('btn-shader-menu').focus());
  elementById('btn-copy-glsl').addEventListener('click', async () => {
    try {
      await copyShaderSource(modal, display.textContent ?? '');
      copyLabel.textContent = 'Copiado';
      actions.showToast('Código GLSL copiado!');
    } catch {
      copyLabel.textContent = 'Tentar copiar';
      actions.showToast('Falha ao copiar o código GLSL', true);
    }
  });
}

async function copyShaderSource(modal: HTMLDialogElement, source: string) {
  if (navigator.clipboard) {
    await navigator.clipboard.writeText(source);
    return;
  }

  // The Clipboard API is unavailable when the editor is served from a non-secure local address.
  const selectedElement = document.activeElement;
  const selection = document.createElement('textarea');
  selection.value = source;
  selection.className = 'fixed opacity-0';
  modal.append(selection);
  try {
    selection.select();
    if (!document.execCommand('copy')) throw new Error('O navegador recusou a cópia.');
  } finally {
    selection.remove();
    if (selectedElement instanceof HTMLElement) selectedElement.focus();
  }
}
