export interface StudioSearchEntry {
  readonly title: string;
  readonly group: string;
  readonly keywords: string;
  readonly href: string;
  readonly icon: string;
}

const STUDIO_SEARCH_CATALOG: readonly StudioSearchEntry[] = [
  // Direct Studio Tools (always top-of-mind, zero hidden menus)
  {
    title: 'Orto-Scan 3D (Fotos Ortogonais → Malha + Textura)',
    group: 'Estúdio 3D',
    keywords: 'orto scan ortogonal fotos malha textura profundidade photogrammetry reconstrucao 3d',
    href: '?props=impostor&tab=orthoscan',
    icon: 'ph-camera-rotate',
  },
  {
    title: 'Impostor Multivista 2.5D & LOD3 Octaédrico',
    group: 'Estúdio 3D',
    keywords: 'impostor 2.5d lod3 spritesheet atlas octahedral turntable hd-2d pixel art',
    href: '?props=impostor&tab=impostor',
    icon: 'ph-stack',
  },
  {
    title: 'Foto → 3D (5 Técnicas de Reconstrução)',
    group: 'Estúdio 3D',
    keywords: 'foto 3d imagem relevo depth relief voxel lathe cartoes cruzados parallax',
    href: '?props=impostor&tab=photo3d',
    icon: 'ph-image-square',
  },
  {
    title: 'Montar Mapa & Bioma (Horta, Pomar, Floresta)',
    group: 'Estúdio 3D',
    keywords: 'mapa bioma compor cena jardim horta pomar floresta terreno',
    href: '?props=composer',
    icon: 'ph-map-trifold',
  },
  // 9 Botanical Categories
  {
    title: 'Árvores (25 espécies)',
    group: 'Categoria',
    keywords: 'arvores carvalho ipe pinheiro coqueiro palmeira salgueiro bordo betula cerejeira jacaranda baoba bonsai',
    href: './',
    icon: 'ph-tree',
  },
  {
    title: 'Arbustos (7 espécies)',
    group: 'Categoria',
    keywords: 'arbustos azaleia hortensia buxo lavanda hibisco roseira',
    href: '?props=shrubs',
    icon: 'ph-plant',
  },
  {
    title: 'Plantas Aquáticas & Lago (7 espécies)',
    group: 'Categoria',
    keywords: 'aquaticas lago vitoria regia lotus taboa nenufar agua',
    href: '?props=aquatic',
    icon: 'ph-waves',
  },
  {
    title: 'Flores e Ornamentais (18 espécies)',
    group: 'Categoria',
    keywords: 'flores girassol rosa tulipa orquidea lirio margarida dália hibisco peonia',
    href: '?props=flowers',
    icon: 'ph-flower-lotus',
  },
  {
    title: 'Gramíneas e Bambus (6 espécies)',
    group: 'Categoria',
    keywords: 'gramineas grama bambu trigo junco capim pampas',
    href: '?props=grasses',
    icon: 'ph-wind',
  },
  {
    title: 'Flora Silvestre (11 espécies)',
    group: 'Categoria',
    keywords: 'flora silvestre cogumelo samambaia monstera costela de adao cacto musgo trepadeira',
    href: '?props=wild-flora',
    icon: 'ph-leaf',
  },
  {
    title: 'Verduras e Legumes (31 espécies)',
    group: 'Categoria',
    keywords: 'verduras legumes horta tomate alface cenoura abobora milho pimentao couve batata brocolis',
    href: '?props=vegetables',
    icon: 'ph-carrot',
  },
  {
    title: 'Frutas e Frutíferas (26 espécies)',
    group: 'Categoria',
    keywords: 'frutas frutiferas roma abacate caqui melancia melao laranja limao manga banana morango uva amora framboesa mirtilo',
    href: '?props=fruits',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Ervas e Medicinais (17 espécies)',
    group: 'Categoria',
    keywords: 'ervas medicinais manjericao alecrim hortela camomila babosa aloe vera salvia oregano',
    href: '?props=herbs',
    icon: 'ph-first-aid-kit',
  },
  // Quick Species Shortcuts
  {
    title: 'Carvalho (Árvore Frondosa)',
    group: 'Espécie',
    keywords: 'carvalho oak arvore frondosa',
    href: './',
    icon: 'ph-tree',
  },
  {
    title: 'Ipê Amarelo Florido',
    group: 'Espécie',
    keywords: 'ipe amarelo ornamental florido arvore',
    href: './?species=ipe-yellow',
    icon: 'ph-flower',
  },
  {
    title: 'Romãzeira',
    group: 'Espécie',
    keywords: 'roma romazeira fruteira pomar fruta',
    href: '?props=fruits&variant=pomegranate',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Abacateiro',
    group: 'Espécie',
    keywords: 'abacate abacateiro fruta pomar',
    href: '?props=fruits&variant=avocado',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Caquizeiro',
    group: 'Espécie',
    keywords: 'caqui caquizeiro fruta pomar',
    href: '?props=fruits&variant=persimmon',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Girassol',
    group: 'Espécie',
    keywords: 'girassol flor amarela',
    href: '?props=flowers&variant=sunflower',
    icon: 'ph-sun',
  },
  {
    title: 'Costela-de-Adão (Monstera)',
    group: 'Espécie',
    keywords: 'monstera costela de adao folhagem tropical',
    href: '?props=wild-flora&variant=monstera',
    icon: 'ph-leaf',
  },
];

export type CompassCardinal = 'front' | 'right' | 'back' | 'left' | 'quarter';

export interface StudioChromeOptions {
  /** Current active studio route key for highlighting quick navigation buttons. */
  activeStudio: 'flora' | 'composer' | 'impostor' | 'orthoscan';
  /** Optional callback to snap the 3D camera from the top-right N/E/S/W compass. */
  onCompassSnap?: (direction: CompassCardinal) => void;
  /** Optional callback when the user clicks the top-right primary Exportar 3D CTA. */
  onPrimaryExportClick?: () => void;
  /** Optional callback when switching directly to Impostor/Orto-Scan inside the impostor lab without page reload. */
  onQuickStudioSwitch?: (target: 'impostor' | 'orthoscan') => boolean;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/**
 * Upgrades any Flora Gen workspace (`<main class="tree-lab">`) into the crisp
 * VehicleCraft Studio layout:
 * - Full-width 54px Studio Topbar (Logo + unboxed inline metrics + Global Search Ctrl+K + Theme + Export CTA)
 * - Clean top-center Stage Quick Bar (Undo/Redo + Zen Mode + Shader/Backdrop)
 * - Top-right interactive Camera Compass (N / E / S / W / 3/4)
 * - Right Inspector Category Bar (`Categoria: ...`) with zero hidden tools
 * - Visible bottom-right Quick Studio Switchers (Impostor 2.5D, Orto-Scan 3D, Montar Mapa)
 *
 * Preserves every existing DOM element & ID by reparenting live controls safely.
 */
export function enhanceFloraStudioChrome(options: StudioChromeOptions): {
  setActiveStudioBadge: (active: 'flora' | 'composer' | 'impostor' | 'orthoscan') => void;
} {
  const lab = document.querySelector<HTMLElement>('main.tree-lab');
  const stage = lab?.querySelector<HTMLElement>('.tree-stage');
  const inspector = document.getElementById('nature-inspector');
  if (!lab || !stage || !inspector || lab.dataset.vcChrome === 'ready') {
    return { setActiveStudioBadge: () => {} };
  }
  lab.dataset.vcChrome = 'ready';
  lab.classList.add('vc-studio-shell');

  // 1. Build Full-Width Top Studio Header Bar (VehicleCraft Studio style)
  const topbar = document.createElement('header');
  topbar.className = 'vc-topbar';
  topbar.setAttribute('aria-label', 'Barra principal do Flora Gen Studio');

  const topLeft = document.createElement('div');
  topLeft.className = 'vc-topbar-left';

  const topRight = document.createElement('div');
  topRight.className = 'vc-topbar-right';

  // Reparent brand + inline metrics from `.viewport-identity` into topbar left
  const identity = stage.querySelector<HTMLElement>('.viewport-identity');
  if (identity) {
    const brand = identity.querySelector('.nature-brand');
    const metrics = identity.querySelector('#tree-metrics');
    if (brand) topLeft.append(brand);
    if (metrics) {
      const sep = document.createElement('span');
      sep.className = 'vc-topbar-sep';
      sep.setAttribute('aria-hidden', 'true');
      topLeft.append(sep, metrics);
    }
    identity.remove();
  }

  // Global Search Combobox (Ctrl+K)
  const searchWrap = document.createElement('div');
  searchWrap.className = 'vc-search-wrap';
  searchWrap.innerHTML = `
    <i class="ph-bold ph-magnifying-glass vc-search-icon" aria-hidden="true"></i>
    <input
      type="search"
      class="vc-search-input"
      placeholder="Pesquisar plantas e ferramentas..."
      aria-label="Pesquisar modelos, categorias e ferramentas"
      autocomplete="off"
    />
    <kbd class="vc-search-kbd" aria-hidden="true">Ctrl+K</kbd>
    <div class="vc-search-dropdown" role="listbox" hidden></div>
  `;
  topRight.append(searchWrap);

  const searchInput = searchWrap.querySelector<HTMLInputElement>('.vc-search-input')!;
  const searchDropdown = searchWrap.querySelector<HTMLElement>('.vc-search-dropdown')!;
  let activeSearchIndex = 0;
  let currentMatches: readonly StudioSearchEntry[] = STUDIO_SEARCH_CATALOG.slice(0, 8);

  function renderSearchDropdown(query: string): void {
    const normalized = normalizeSearch(query);
    currentMatches = normalized
      ? STUDIO_SEARCH_CATALOG.filter(item =>
          normalizeSearch(`${item.title} ${item.group} ${item.keywords}`).includes(normalized),
        ).slice(0, 8)
      : STUDIO_SEARCH_CATALOG.slice(0, 8);

    activeSearchIndex = Math.min(activeSearchIndex, Math.max(0, currentMatches.length - 1));
    if (currentMatches.length === 0) {
      searchDropdown.innerHTML = `<div class="vc-search-empty">Nenhum modelo encontrado para "${query.replace(/</g, '&lt;')}"</div>`;
    } else {
      searchDropdown.innerHTML = currentMatches
        .map(
          (item, index) => `
            <a
              class="vc-search-item${index === activeSearchIndex ? ' is-selected' : ''}"
              href="${item.href}"
              role="option"
              aria-selected="${index === activeSearchIndex}"
              data-vc-search-idx="${index}"
            >
              <i class="ph-bold ${item.icon}" aria-hidden="true"></i>
              <span class="vc-search-item-copy">
                <strong>${item.title}</strong>
                <small>${item.group}</small>
              </span>
            </a>
          `,
        )
        .join('');
    }
    searchDropdown.hidden = false;
  }

  searchInput.addEventListener('focus', () => renderSearchDropdown(searchInput.value));
  searchInput.addEventListener('input', () => {
    activeSearchIndex = 0;
    renderSearchDropdown(searchInput.value);
  });
  searchInput.addEventListener('keydown', event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      activeSearchIndex = (activeSearchIndex + 1) % Math.max(1, currentMatches.length);
      renderSearchDropdown(searchInput.value);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      activeSearchIndex = (activeSearchIndex - 1 + Math.max(1, currentMatches.length)) % Math.max(1, currentMatches.length);
      renderSearchDropdown(searchInput.value);
    } else if (event.key === 'Enter' && currentMatches[activeSearchIndex]) {
      event.preventDefault();
      window.location.assign(currentMatches[activeSearchIndex]!.href);
    } else if (event.key === 'Escape') {
      searchDropdown.hidden = true;
      searchInput.blur();
    }
  });

  document.addEventListener('click', event => {
    if (!(event.target instanceof Node) || !searchWrap.contains(event.target)) {
      searchDropdown.hidden = true;
    }
  });

  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      searchInput.focus();
      searchInput.select();
    }
  });

  // Promote existing Theme button & mobile Inspector Open button into Topbar Right
  const nightButton = document.getElementById('nature-night');
  if (nightButton) {
    nightButton.classList.add('vc-topbar-icon-btn');
    topRight.append(nightButton);
  }

  const inspectorOpenBtn = document.getElementById('nature-inspector-open');
  if (inspectorOpenBtn) {
    inspectorOpenBtn.classList.add('vc-topbar-drawer-btn');
    topRight.append(inspectorOpenBtn);
  }

  // VehicleCraft Signature Dark Slate Primary CTA in Top-Right (`Exportar 3D`)
  const topExportBtn = document.createElement('button');
  topExportBtn.type = 'button';
  topExportBtn.className = 'vc-topbar-cta';
  topExportBtn.innerHTML = '<i class="ph-bold ph-download-simple" aria-hidden="true"></i><span>Exportar 3D</span>';
  topExportBtn.addEventListener('click', () => {
    if (options.onPrimaryExportClick) {
      options.onPrimaryExportClick();
      return;
    }
    const existingExportTrigger = document.getElementById('nature-export-open');
    if (existingExportTrigger) {
      existingExportTrigger.click();
    }
  });
  topRight.append(topExportBtn);

  topbar.append(topLeft, topRight);
  lab.prepend(topbar);

  // 2. Move `#nature-category-select` right into the top of the Right Inspector (like VehicleCraft's "Categoria: Carro ▾")
  const categoryControl = stage.querySelector<HTMLElement>('.nature-category-control');
  const inspectorHead = inspector.querySelector<HTMLElement>('.nature-inspector-head');
  if (categoryControl && inspectorHead) {
    const catRow = document.createElement('div');
    catRow.className = 'vc-inspector-category';
    const catLabel = document.createElement('span');
    catLabel.className = 'vc-inspector-category-label';
    catLabel.textContent = 'Categoria:';
    catRow.append(catLabel, categoryControl);
    inspectorHead.after(catRow);
  }

  // 3. Transform `.viewport-hud` into the clean top-center VehicleCraft Quick-Shortcuts Bar (`.vc-stage-bar`)
  const hud = stage.querySelector<HTMLElement>('.viewport-hud');
  const hudControls = hud?.querySelector<HTMLElement>('.viewport-controls');
  if (hud && hudControls) {
    hud.classList.add('vc-stage-hud');
    hudControls.classList.add('vc-stage-bar');

    // Add Zen Mode ("Ocultar UI") button directly inside the quick bar
    const zenButton = document.createElement('button');
    zenButton.type = 'button';
    zenButton.className = 'vc-stage-bar-btn';
    zenButton.setAttribute('aria-pressed', 'false');
    zenButton.title = 'Ocultar ou mostrar painel lateral (Modo Foco)';
    zenButton.innerHTML = '<i class="ph-bold ph-eye-slash" aria-hidden="true"></i><span>Ocultar UI</span>';
    zenButton.addEventListener('click', () => {
      const zen = !lab.classList.toggle('is-zen-mode');
      const isZen = !zen;
      zenButton.setAttribute('aria-pressed', String(isZen));
      const icon = zenButton.querySelector('i');
      const span = zenButton.querySelector('span');
      if (icon) icon.className = isZen ? 'ph-bold ph-eye' : 'ph-bold ph-eye-slash';
      if (span) span.textContent = isZen ? 'Mostrar UI' : 'Ocultar UI';
      window.setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    });

    const historyPill = hudControls.querySelector('.history-pill');
    if (historyPill) {
      historyPill.after(zenButton);
    } else {
      hudControls.prepend(zenButton);
    }
  }

  // 4. Add Top-Right Interactive Camera Compass (N / E / S / W / 3/4) inspired by VehicleCraft
  if (options.onCompassSnap) {
    const compass = document.createElement('div');
    compass.className = 'vc-compass';
    compass.setAttribute('role', 'group');
    compass.setAttribute('aria-label', 'Bússola de câmera');
    compass.innerHTML = `
      <button type="button" class="vc-compass-dir vc-compass-n" data-vc-dir="front" title="Vista Frontal (N)">N</button>
      <button type="button" class="vc-compass-dir vc-compass-e" data-vc-dir="right" title="Vista Direita (E)">E</button>
      <button type="button" class="vc-compass-dir vc-compass-s" data-vc-dir="back" title="Vista Traseira (S)">S</button>
      <button type="button" class="vc-compass-dir vc-compass-w" data-vc-dir="left" title="Vista Esquerda (W)">W</button>
      <button type="button" class="vc-compass-center" data-vc-dir="quarter" title="Ângulo 3/4 Estúdio" aria-label="Ângulo 3/4">
        <span class="vc-compass-dot"></span>
      </button>
    `;
    compass.addEventListener('click', event => {
      const btn = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-vc-dir]');
      if (!btn) return;
      options.onCompassSnap?.(btn.dataset.vcDir as CompassCardinal);
    });
    stage.append(compass);
  }

  // 5. Add Clean Visible Studio Quick Switchers to bottom-right `.viewport-actions` (Zero hidden tools!)
  const quickSwitchButtons: HTMLButtonElement[] = [];
  const viewportActions = stage.querySelector<HTMLElement>('.viewport-actions');
  if (viewportActions) {
    const switcherGroup = document.createElement('div');
    switcherGroup.className = 'vc-studio-switchers';
    switcherGroup.setAttribute('role', 'navigation');
    switcherGroup.setAttribute('aria-label', 'Ferramentas rápidas do estúdio');

    const switchItems: ReadonlyArray<{
      key: 'impostor' | 'orthoscan' | 'composer';
      label: string;
      icon: string;
      href: string;
    }> = [
      { key: 'impostor', label: 'Impostor 2.5D', icon: 'ph-stack', href: '?props=impostor&tab=impostor' },
      { key: 'orthoscan', label: 'Orto-Scan 3D', icon: 'ph-camera-rotate', href: '?props=impostor&tab=orthoscan' },
      { key: 'composer', label: 'Mapa', icon: 'ph-map-trifold', href: '?props=composer' },
    ];

    for (const item of switchItems) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vc-quick-link';
      btn.dataset.vcStudioLink = item.key;
      btn.innerHTML = `<i class="ph-bold ${item.icon}" aria-hidden="true"></i><span>${item.label}</span>`;
      btn.addEventListener('click', () => {
        if (
          (item.key === 'impostor' || item.key === 'orthoscan')
          && options.onQuickStudioSwitch?.(item.key)
        ) {
          return;
        }
        window.location.assign(item.href);
      });
      switcherGroup.append(btn);
      quickSwitchButtons.push(btn);
    }

    viewportActions.prepend(switcherGroup);
  }

  function setActiveStudioBadge(active: 'flora' | 'composer' | 'impostor' | 'orthoscan'): void {
    for (const btn of quickSwitchButtons) {
      btn.classList.toggle('is-active', btn.dataset.vcStudioLink === active);
    }
  }
  setActiveStudioBadge(options.activeStudio);

  return { setActiveStudioBadge };
}
