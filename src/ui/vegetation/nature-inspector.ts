import { bindInspectorTabs } from '../inspector-tabs';

export interface InspectorSection {
  name: string;
  icon?: string;
  nodes: HTMLElement[];
}

export function organizeNatureInspector(root: HTMLElement, sections: readonly InspectorSection[]): void {
  const navigation = document.createElement('div');
  navigation.className = 'nature-tabs';
  navigation.setAttribute('role', 'tablist');
  navigation.setAttribute('aria-label', 'Propriedades da vegetação');

  const form = root.querySelector('form');
  if (!form) throw new Error('Inspetor sem formulário.');
  form.before(navigation);

  sections.forEach(({ name, icon, nodes }, index) => {
    const panelId = `nature-panel-${index}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `nature-tab-${index}`;
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-controls', panelId);
    button.setAttribute('aria-selected', String(index === 0));
    button.tabIndex = index === 0 ? 0 : -1;
    if (icon) {
      button.innerHTML = `<i class="ph-bold ${icon}" aria-hidden="true"></i><span>${name}</span>`;
    } else {
      button.textContent = name;
    }
    navigation.append(button);

    const panel = document.createElement('section');
    panel.id = panelId;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', button.id);
    panel.className = 'nature-panel';
    panel.hidden = index !== 0;

    form.append(panel);
    for (const node of nodes) {
      panel.append(node);
    }
  });

  bindInspectorTabs(root);
}

export function labelFor(id: string): HTMLElement {
  const label = document.getElementById(id)?.closest('label');
  if (!label) throw new Error(`Campo ausente: ${id}`);
  return label;
}

export function natureNode(id: string): HTMLElement {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Controle ausente: ${id}`);
  return node;
}
