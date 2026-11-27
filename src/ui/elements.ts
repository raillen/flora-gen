export function requireElement<ElementType extends HTMLElement>(selector: string, constructor: { new(): ElementType }) {
  const element = document.querySelector(selector);
  if (!(element instanceof constructor)) throw new Error(`Elemento obrigatório ausente ou inválido: ${selector}`);
  return element;
}

export function elementById(identifier: string) {
  return requireElement(`#${identifier}`, HTMLElement);
}
