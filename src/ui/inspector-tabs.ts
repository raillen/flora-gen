import { elementById } from './elements';

export function bindInspectorTabs(inspector: HTMLElement) {
  const tabs = [...inspector.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const entries = tabs.map(tab => ({ tab, panel: elementById(tab.getAttribute('aria-controls') ?? '') }));

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener('click', () => activate(index));
    tab.addEventListener('keydown', event => {
      const nextIndex = getNextTab(index, tabs.length, event.key);
      if (nextIndex === undefined) return;
      event.preventDefault();
      activate(nextIndex);
      tabs[nextIndex]?.focus();
    });
  }

  function activate(activeIndex: number) {
    for (const [index, { tab, panel }] of entries.entries()) {
      const isActive = index === activeIndex;
      tab.setAttribute('aria-selected', String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      panel.hidden = !isActive;
    }
  }
}

function getNextTab(index: number, tabCount: number, key: string) {
  switch (key) {
    case 'ArrowLeft': return (index + tabCount - 1) % tabCount;
    case 'ArrowRight': return (index + 1) % tabCount;
    case 'Home': return 0;
    case 'End': return tabCount - 1;
    default: return undefined;
  }
}
