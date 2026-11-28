import { styleFields, styleNames } from '../../model/assets/vegetation-style';
import type { StyleOptions, VegetationStyle } from '../../model/assets/vegetation-style';

const MATERIAL_ONLY_KEYS = ['brushScale', 'brushStrength', 'bands', 'textureSize'];
const RETRO_TEXTURE_SIZES = [16, 32, 64, 128];

export function styleOptionsMarkup(styles: readonly VegetationStyle[]): string {
  return styles.map(style => `<option value="${style}">${styleNames[style]}</option>`).join('');
}

export function bindStyleControls(root: HTMLElement) {
  let activeStyle: VegetationStyle | undefined;
  const savedByStyle = new Map<VegetationStyle, StyleOptions>();

  function read(): StyleOptions | undefined {
    if (!activeStyle || !styleFields[activeStyle].length) return undefined;
    const values: StyleOptions = {};
    for (const input of root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-style-key]')) {
      const field = styleFields[activeStyle].find(entry => entry[0] === input.dataset.styleKey);
      if (field) values[field[0]] = Number(input.value);
    }
    return values;
  }

  function show(style: VegetationStyle, options?: StyleOptions, restore = false): void {
    if (activeStyle && activeStyle !== style) {
      const previous = read();
      if (previous) savedByStyle.set(activeStyle, previous);
    }
    if (restore) options = savedByStyle.get(style);
    activeStyle = style;
    root.hidden = !styleFields[style].length;

    if (root.dataset.style === style) {
      for (const input of root.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-style-key]')) {
        const field = styleFields[style].find(entry => entry[0] === input.dataset.styleKey);
        if (field) input.value = String(options?.[field[0]] ?? field[5]);
        const output = input.parentElement?.querySelector('output');
        if (output) output.value = input.value;
      }
      return;
    }

    root.dataset.style = style;
    const fieldsMarkup = styleFields[style]
      .map(([key, label, minimum, maximum, step, defaultValue]) => {
        const value = options?.[key] ?? defaultValue;
        if (key === 'textureSize') {
          const sizeOptions = RETRO_TEXTURE_SIZES.map(
            size => `<option value="${size}" ${value === size ? 'selected' : ''}>${size} px</option>`,
          ).join('');
          return `<label>${label}<select data-style-key="${key}">${sizeOptions}</select></label>`;
        }
        return `<label><span>${label} <output>${value}</output></span><input data-style-key="${key}" type="range" min="${minimum}" max="${maximum}" step="${step}" value="${value}"></label>`;
      })
      .join('');
    root.innerHTML = `<legend>Design · ${styleNames[style]}</legend>${fieldsMarkup}`;
  }

  root.addEventListener('input', event => {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      const output = input.parentElement?.querySelector('output');
      if (output) output.value = input.value;
    }
  });

  return { show, read };
}

/** Live geometry edits coalesce; a material-only slider does not need to wait. */
export function bindLiveVegetation(
  form: HTMLFormElement,
  apply: () => void,
  shouldSkip: (target: HTMLElement) => boolean,
) {
  let timer: number | undefined;
  let frame = 0;

  function cancel(): void {
    if (timer !== undefined) window.clearTimeout(timer);
    timer = undefined;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function flush(): void {
    cancel();
    apply();
  }

  function schedule(event: Event): void {
    const target = event.target;
    if (
      !(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)
      || shouldSkip(target)
      || target.disabled
      || target.type === 'file'
      || target.classList.contains('nature-scrubber')
    ) {
      return;
    }
    if (!target.checkValidity() || (target.type === 'number' && !Number.isFinite(target.valueAsNumber))) {
      target.setAttribute('aria-invalid', 'true');
      target.title = target.validationMessage;
      return;
    }
    target.removeAttribute('aria-invalid');
    target.removeAttribute('title');
    cancel();
    if (target.dataset.styleKey && MATERIAL_ONLY_KEYS.includes(target.dataset.styleKey)) {
      frame = requestAnimationFrame(flush);
      return;
    }
    timer = window.setTimeout(flush, event.type === 'change' ? 0 : 140);
  }

  form.addEventListener('input', schedule);
  form.addEventListener('change', schedule);
  form.addEventListener('submit', event => {
    event.preventDefault();
    flush();
  });
  window.addEventListener('pagehide', cancel, { once: true });

  return { cancel, flush };
}

/** Match the building inspector: precise numeric entry and a scrubber for quick edits. */
export function bindNumericSliders(form: HTMLFormElement): () => void {
  const pairs: { number: HTMLInputElement; slider: HTMLInputElement }[] = [];
  for (const numberInput of form.querySelectorAll<HTMLInputElement>('input[type="number"]')) {
    const label = numberInput.closest('label');
    if (!label || !numberInput.min || !numberInput.max) continue;

    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'nature-scrubber';
    slider.setAttribute('aria-label', `${(label.textContent ?? 'Valor').trim()} (controle deslizante)`);

    const syncSlider = () => {
      slider.min = numberInput.min;
      slider.max = numberInput.max;
      slider.step =
        numberInput.step === 'any' || !numberInput.step
          ? String(Number(numberInput.max) - Number(numberInput.min) > 5 ? 0.05 : 0.01)
          : numberInput.step;
      slider.value = numberInput.value;
      slider.disabled = numberInput.disabled;
    };

    for (const eventName of ['input', 'change'] as const) {
      slider.addEventListener(eventName, () => {
        numberInput.value = slider.value;
        numberInput.dispatchEvent(new Event(eventName, { bubbles: true }));
      });
    }
    numberInput.addEventListener('input', syncSlider);
    numberInput.addEventListener('change', syncSlider);
    label.append(slider);
    pairs.push({ number: numberInput, slider });
    syncSlider();
  }

  return () => {
    for (const { number, slider } of pairs) {
      slider.min = number.min;
      slider.max = number.max;
      slider.value = number.value;
      slider.disabled = number.disabled;
    }
  };
}
