import { elementById, requireElement } from './elements';

export function bindNumericParameter(slider: HTMLInputElement, name: string, read: () => number, commit: (value: number) => void) {
  const exactInput = requireElement(`#val-${name}`, HTMLInputElement);
  const error = elementById(`error-${name}`);
  const wholeNumbersOnly = exactInput.inputMode === 'numeric';
  exactInput.min = slider.min;
  exactInput.max = slider.max;
  exactInput.step = wholeNumbersOnly ? '1' : 'any';

  function refresh() {
    const value = String(Number(read().toPrecision(12)));
    exactInput.value = value;
    slider.value = value;
    const minimum = Number(slider.min);
    const progress = (slider.valueAsNumber - minimum) / (Number(slider.max) - minimum);
    slider.style.setProperty('--range-progress', `${progress * 100}%`);
    showError('');
  }

  function showError(message: string) {
    error.textContent = message;
    if (message) {
      exactInput.setAttribute('aria-describedby', error.id);
      exactInput.setAttribute('aria-invalid', 'true');
    } else {
      exactInput.removeAttribute('aria-describedby');
      exactInput.removeAttribute('aria-invalid');
    }
  }

  function applyExactValue() {
    if (!exactInput.validity.valid) {
      const minimum = Number(exactInput.min).toLocaleString('pt-BR');
      const maximum = Number(exactInput.max).toLocaleString('pt-BR');
      showError(`Digite um número ${wholeNumbersOnly ? 'inteiro ' : ''}entre ${minimum} e ${maximum}.`);
      return;
    }
    apply(exactInput.valueAsNumber);
  }

  function apply(value: number) {
    if (Number.isFinite(value) && read() !== value) commit(value);
    refresh();
  }

  slider.addEventListener('input', () => apply(slider.valueAsNumber));
  exactInput.addEventListener('change', applyExactValue);
  exactInput.addEventListener('input', () => showError(''));
  exactInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') applyExactValue();
    if (event.key === 'Escape') refresh();
  });
  return refresh;
}
