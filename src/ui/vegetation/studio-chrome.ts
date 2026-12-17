import {
  DEFAULT_SIDEBAR_WIDTH_PX,
  SIDEBAR_DRAWER_BREAKPOINT_PX,
  SIDEBAR_WIDTH_STORAGE_KEY,
  clampSidebarWidth,
  computeKeyboardSidebarWidth,
  computeResizedSidebarWidth,
  computeSidebarWidthBounds,
  groupDockToolIds,
  parseStoredSidebarWidth,
  shouldKeepDropUpOpenAfterClick,
  type DockGroupDefinition,
} from './studio-layout';
import { CURATED_TREE_RECIPES } from '../../model/assets/tree-showcase';
import { openAgentConnectModal } from './agent-connect-modal';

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
    title: 'Estúdio de Sprites para Games (10 Estilos: Top-Down, Iso 2:1, Sidescroll)',
    group: 'Estúdio 3D',
    keywords: 'sprites game topdown sidescroll isometrico isometric 2:1 dimetrico trimetrico hd-2d spritesheet rpg maker godot unity',
    href: '?props=impostor&tab=sprites',
    icon: 'ph-game-controller',
  },
  {
    title: 'Impostor Multivista 2.5D & LOD3 Octaédrico',
    group: 'Estúdio 3D',
    keywords: 'impostor 2.5d lod3 spritesheet atlas octahedral turntable hd-2d pixel art',
    href: '?props=impostor&tab=impostor',
    icon: 'ph-stack',
  },
  {
    title: 'Sprite Stacking 2.5D (Fatias Horizontais Retrô)',
    group: 'Estúdio 3D',
    keywords: 'sprite stacking spritestack fatias camadas 2.5d pixel art retro voxel turntable spritesheet png',
    href: '?props=impostor&tab=spritestack',
    icon: 'ph-squares-four',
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
  {
    title: 'API 3D & Servidor MCP (Conectar Code Agents, cURL & CLI)',
    group: 'Automação & Agentes',
    keywords: 'api rest mcp model context protocol code agent claude cursor cli openapi glb obj batch automatizar',
    href: '#api-mcp',
    icon: 'ph-plugs-connected',
  },
  // Curated Ready-to-Use Tree Recipes
  ...CURATED_TREE_RECIPES.map(entry => ({
    title: entry.name,
    group: `Receita Pronta · ${entry.tag}`,
    keywords: `receita pronta preset ${entry.name} ${entry.subtitle} ${entry.tag} ${entry.id}`,
    href: `?recipe=${encodeURIComponent(entry.id)}`,
    icon: 'ph-sparkle',
  })),
  // 9 Botanical Categories
  {
    title: 'Árvores (55 espécies)',
    group: 'Categoria',
    keywords: 'arvores carvalho ipe pinheiro coqueiro palmeira salgueiro bordo betula cerejeira jacaranda baoba bonsai ginkgo alamo cedro oliveira mangue dragao dracaena bambu bamboo acacia buriti carnauba sumauma larico larch joshua banksia snag carbonizada ashwood pantano marula castanheira seringueira pau brasil teca faia choupo',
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
    title: 'Flores e Ornamentais (28 espécies)',
    group: 'Categoria',
    keywords: 'flores girassol rosa tulipa orquidea lirio margarida dalia hibisco peonia maracuja lirio chama anturio mandacaru',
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
    title: 'Flora Silvestre (13 espécies)',
    group: 'Categoria',
    keywords: 'flora silvestre cogumelo shiitake polypore puffball devilstrand magecap samambaia monstera cacto musgo',
    href: '?props=wild-flora',
    icon: 'ph-leaf',
  },
  {
    title: 'Verduras, Legumes & Cultivos (67 espécies)',
    group: 'Categoria',
    keywords: 'verduras legumes horta tomate alface cenoura abobora milho feijao soja trigo arroz algoda cana tabaco taioba ora pro nobis',
    href: '?props=vegetables',
    icon: 'ph-carrot',
  },
  {
    title: 'Frutas e Frutíferas (48 espécies)',
    group: 'Categoria',
    keywords: 'frutas frutiferas roma abacate caqui melancia melao laranja limao manga banana morango uva amora framboesa mirtilo guarana cranberry lingonberry cloudberry cacau cupuacu acai jaca duriao lichia pera ameixa noz figo pequi graviola carambola cafe',
    href: '?props=fruits',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Ervas, Medicinais & Alquímicas (31 espécies)',
    group: 'Categoria',
    keywords: 'ervas medicinais manjericao alecrim hortela camomila babosa papoula acafrao dente de leao ginseng cardo brilhante lotus alquimico',
    href: '?props=herbs',
    icon: 'ph-first-aid-kit',
  },
  {
    title: 'Trepadeiras & Cipós (11 espécies · 4 suportes)',
    group: 'Categoria',
    keywords: 'trepadeira cipo hera inglesa kudzu glicinia wisteria lupulo bougainvillea cipo sao joao liana jiboia colar de perolas muro arco pendente',
    href: '?props=vines',
    icon: 'ph-spiral',
  },
  {
    title: 'Frutos & Colheitas Soltas (48 itens · Sem Árvore)',
    group: 'Categoria',
    keywords: 'frutos soltos colheita item drop loot inventario sobrevivencia survival cryofall rust green hell valheim cortado metade podre maduro maca abacate cacau duriao banana abobora berries cogumelo',
    href: '?props=produce',
    icon: 'ph-basket',
  },
  // Quick Species Shortcuts
  {
    title: 'Glicínia Lilás (Trepadeira Arco / Muro)',
    group: 'Trepadeira',
    keywords: 'glicinia wisteria trepadeira arco pergola cachos lilas',
    href: '?props=vines&model=wisteria-vine&support=arch',
    icon: 'ph-spiral',
  },
  {
    title: 'Hera-Inglesa em Ruína (Muro)',
    group: 'Trepadeira',
    keywords: 'hera english ivy muro pedra ruina trepadeira',
    href: '?props=vines&model=english-ivy&support=wall',
    icon: 'ph-spiral',
  },
  {
    title: 'Trigo Dourado / Cereais (Horta & Campo)',
    group: 'Cultivo',
    keywords: 'trigo wheat cevada arroz aveia centeio graos campo fazenda',
    href: '?props=vegetables&model=wheat',
    icon: 'ph-grains',
  },
  {
    title: 'Algodoeiro (Fibras & Capulhos)',
    group: 'Cultivo',
    keywords: 'algodao cotton linho canhamo fibra industrial',
    href: '?props=vegetables&model=cotton',
    icon: 'ph-plant',
  },
  {
    title: 'Cardo-Brilhante (Erva Alquímica)',
    group: 'Erva Alquímica',
    keywords: 'cardo glow thistle alquimia magia erva brilhante sobrevivencia',
    href: '?props=herbs&model=glow-thistle',
    icon: 'ph-sparkle',
  },
  {
    title: 'Papoula Medicinal (Cápsulas & Flor)',
    group: 'Medicinal',
    keywords: 'papoula opium poppy medicina capsula',
    href: '?props=herbs&model=opium-poppy',
    icon: 'ph-first-aid-kit',
  },
  {
    title: 'Flor-de-Maracujá / Passiflora',
    group: 'Flor Global',
    keywords: 'passiflora maracuja passionflower flor ornamental',
    href: '?props=flowers&model=passionflower',
    icon: 'ph-flower-lotus',
  },
  {
    title: 'Shiitake & Orelha-de-Pau em Tora',
    group: 'Fungo',
    keywords: 'shiitake polypore orelha de pau cogumelo fungo madeira',
    href: '?props=wild-flora&model=shiitake-polypore',
    icon: 'ph-leaf',
  },
  {
    title: 'Guaranazeiro Amazônico (Cacho Olho)',
    group: 'Frutífera',
    keywords: 'guarana amazonia berry fruta energia',
    href: '?props=fruits&model=guarana-bush',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Abacate Solto (Inteiro / Cortado ao Meio)',
    group: 'Fruto Solto',
    keywords: 'abacate avocado cortado metade caroco fruto solto item drop',
    href: '?props=produce&model=produce-avocado',
    icon: 'ph-basket',
  },
  {
    title: 'Cacau Colhido (Fava / Cortado)',
    group: 'Fruto Solto',
    keywords: 'cacau cocoa fava chocolate fruto solto amazonia',
    href: '?props=produce&model=produce-cocoa',
    icon: 'ph-basket',
  },
  {
    title: 'Durião Espinhoso (Sobrevivência)',
    group: 'Fruto Solto',
    keywords: 'duriao durian espinhos tropical asia fruto solto',
    href: '?props=produce&model=produce-durian',
    icon: 'ph-basket',
  },
  {
    title: 'Berries de Sobrevivência (7 Cores)',
    group: 'Fruto Solto',
    keywords: 'berries bagas rust cryofall valheim green hell sobrevivencia veneno cura azul vermelha amarela',
    href: '?props=produce&model=produce-survival-berry',
    icon: 'ph-basket',
  },
  {
    title: 'Abóbora de Colheita (Inteira / Cortada)',
    group: 'Fruto Solto',
    keywords: 'abobora pumpkin halloween colheita fazenda fruto solto',
    href: '?props=produce&model=produce-pumpkin',
    icon: 'ph-basket',
  },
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
    href: '?props=fruits&model=pomegranate',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Abacateiro',
    group: 'Espécie',
    keywords: 'abacate abacateiro fruta pomar',
    href: '?props=fruits&model=avocado',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Caquizeiro',
    group: 'Espécie',
    keywords: 'caqui caquizeiro fruta pomar',
    href: '?props=fruits&model=persimmon',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Girassol',
    group: 'Espécie',
    keywords: 'girassol flor amarela',
    href: '?props=flowers&model=sunflower',
    icon: 'ph-sun',
  },
  {
    title: 'Costela-de-Adão (Monstera)',
    group: 'Espécie',
    keywords: 'monstera costela de adao folhagem tropical',
    href: '?props=wild-flora&model=monstera',
    icon: 'ph-leaf',
  },
  {
    title: 'Bambu-Gigante (Colmos Segmentados)',
    group: 'Espécie',
    keywords: 'bambu gigante bamboo colmos asia pandas sobrevivencia',
    href: './?species=giant-bamboo',
    icon: 'ph-tree',
  },
  {
    title: 'Árvore Carbonizada / Survival Snag',
    group: 'Espécie',
    keywords: 'carbonizada queimada snag morta survival rust cryofall valheim',
    href: './?species=charred-ashwood',
    icon: 'ph-fire',
  },
  {
    title: 'Cacaueiro (Frutos no Tronco)',
    group: 'Frutífera',
    keywords: 'cacau cacaueiro amazonia chocolate cauliflora',
    href: '?props=fruits&orchard=cocoa-tree',
    icon: 'ph-orange-slice',
  },
  {
    title: 'Açaizeiro (Palmeira Amazônica)',
    group: 'Frutífera',
    keywords: 'acai acaizeiro palmeira amazonia fruta',
    href: '?props=fruits&orchard=acai-tree',
    icon: 'ph-orange-slice',
  },
];

const STUDIO_SWITCH_ITEMS: ReadonlyArray<{
  readonly key: 'impostor' | 'spritestack' | 'sprites' | 'composer';
  readonly label: string;
  readonly icon: string;
  readonly href: string;
}> = [
  { key: 'impostor', label: 'Impostor 2.5D', icon: 'ph-stack', href: '?props=impostor&tab=impostor' },
  { key: 'spritestack', label: 'Sprite Stacking', icon: 'ph-squares-four', href: '?props=impostor&tab=spritestack' },
  { key: 'sprites', label: 'Sprites Game', icon: 'ph-game-controller', href: '?props=impostor&tab=sprites' },
  { key: 'composer', label: 'Montar Mapa', icon: 'ph-map-trifold', href: '?props=composer' },
];

export type CompassCardinal = 'front' | 'right' | 'back' | 'left' | 'quarter';

export interface StudioChromeOptions {
  /** Current active studio route key for highlighting quick navigation buttons. */
  activeStudio: 'flora' | 'composer' | 'impostor' | 'spritestack' | 'sprites';
  /** Optional callback to snap the 3D camera from the top-right N/E/S/W compass. */
  onCompassSnap?: (direction: CompassCardinal) => void;
  /** Optional callback when the user clicks the top-right primary Exportar 3D CTA. */
  onPrimaryExportClick?: () => void;
  /** Optional callback when switching directly to Impostor/SpriteStack/GameSprites inside the impostor lab without page reload. */
  onQuickStudioSwitch?: (target: 'impostor' | 'spritestack' | 'sprites') => boolean;
}

interface DropUpInstance {
  readonly container: HTMLElement;
  readonly trigger: HTMLButtonElement;
  readonly menu: HTMLElement;
  readonly setOpen: (open: boolean) => void;
  readonly isOpen: () => boolean;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function readStoredSidebarWidth(): string | null {
  try {
    return window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredSidebarWidth(widthPx: number): void {
  try {
    window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(widthPx));
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

function replaceInspectorHeaderWithCategory(stage: HTMLElement, inspector: HTMLElement): void {
  const categoryControl = stage.querySelector<HTMLElement>('.nature-category-control');
  const inspectorHead = inspector.querySelector<HTMLElement>('.nature-inspector-head');
  if (!inspectorHead) return;

  for (const child of Array.from(inspectorHead.children)) {
    if (!child.classList.contains('nature-head-actions')) {
      child.remove();
    }
  }

  if (categoryControl) {
    inspectorHead.prepend(categoryControl);
  }
  inspectorHead.classList.add('vc-inspector-head-compact');
}

function installSidebarResizer(lab: HTMLElement, stage: HTMLElement, inspector: HTMLElement): void {
  const resizer = document.createElement('div');
  resizer.className = 'vc-sidebar-resizer';
  resizer.setAttribute('role', 'separator');
  resizer.setAttribute('aria-orientation', 'vertical');
  resizer.setAttribute('aria-label', 'Redimensionar painel lateral');
  resizer.tabIndex = 0;
  resizer.title = 'Arraste para redimensionar o painel (duplo clique para restaurar)';

  let currentWidth = parseStoredSidebarWidth(readStoredSidebarWidth(), window.innerWidth);

  function applyWidth(nextWidth: number, persist: boolean): void {
    const bounds = computeSidebarWidthBounds(window.innerWidth);
    currentWidth = clampSidebarWidth(nextWidth, window.innerWidth);
    lab.style.setProperty('--vc-sidebar-width', `${currentWidth}px`);
    resizer.setAttribute('aria-valuemin', String(bounds.min));
    resizer.setAttribute('aria-valuemax', String(bounds.max));
    resizer.setAttribute('aria-valuenow', String(currentWidth));
    if (persist) {
      writeStoredSidebarWidth(currentWidth);
    }
  }

  applyWidth(currentWidth, false);

  let activePointerId: number | null = null;
  let dragStartX = 0;
  let dragStartWidth = currentWidth;

  function finishDrag(persist: boolean): void {
    if (activePointerId === null) return;
    activePointerId = null;
    lab.classList.remove('is-resizing');
    resizer.classList.remove('is-dragging');
    if (persist) {
      writeStoredSidebarWidth(currentWidth);
    }
    window.dispatchEvent(new Event('resize'));
  }

  resizer.addEventListener('pointerdown', event => {
    if (event.button !== 0 || window.innerWidth <= SIDEBAR_DRAWER_BREAKPOINT_PX) return;
    event.preventDefault();
    activePointerId = event.pointerId;
    dragStartX = event.clientX;
    dragStartWidth = Math.round(inspector.getBoundingClientRect().width) || currentWidth;
    lab.classList.add('is-resizing');
    resizer.classList.add('is-dragging');
    resizer.setPointerCapture(event.pointerId);
  });

  resizer.addEventListener('pointermove', event => {
    if (activePointerId !== event.pointerId) return;
    const nextWidth = computeResizedSidebarWidth(
      dragStartWidth,
      dragStartX,
      event.clientX,
      window.innerWidth,
    );
    applyWidth(nextWidth, false);
  });

  resizer.addEventListener('pointerup', event => {
    if (activePointerId !== event.pointerId) return;
    if (resizer.hasPointerCapture(event.pointerId)) {
      resizer.releasePointerCapture(event.pointerId);
    }
    finishDrag(true);
  });

  resizer.addEventListener('pointercancel', event => {
    if (activePointerId !== event.pointerId) return;
    finishDrag(false);
  });

  resizer.addEventListener('dblclick', () => {
    if (window.innerWidth <= SIDEBAR_DRAWER_BREAKPOINT_PX) return;
    applyWidth(DEFAULT_SIDEBAR_WIDTH_PX, true);
    window.dispatchEvent(new Event('resize'));
  });

  resizer.addEventListener('keydown', event => {
    if (window.innerWidth <= SIDEBAR_DRAWER_BREAKPOINT_PX) return;
    const nextWidth = computeKeyboardSidebarWidth(currentWidth, event.key, event.shiftKey, window.innerWidth);
    if (nextWidth === null) return;
    event.preventDefault();
    applyWidth(nextWidth, true);
    window.dispatchEvent(new Event('resize'));
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth <= SIDEBAR_DRAWER_BREAKPOINT_PX) return;
    applyWidth(currentWidth, false);
  });

  stage.append(resizer);
}

function positionDropUpWithinStage(menu: HTMLElement, stage: HTMLElement): void {
  menu.style.removeProperty('transform');
  const stageRect = stage.getBoundingClientRect();
  const menuRect = menu.getBoundingClientRect();
  const margin = 8;

  let shiftX = 0;
  if (menuRect.left < stageRect.left + margin) {
    shiftX = stageRect.left + margin - menuRect.left;
  } else if (menuRect.right > stageRect.right - margin) {
    shiftX = stageRect.right - margin - menuRect.right;
  }

  if (shiftX !== 0) {
    menu.style.transform = `translateX(${Math.round(shiftX)}px)`;
  }
}

function resolveToolLabel(button: HTMLButtonElement): string {
  const ariaLabel = button.getAttribute('aria-label')?.trim();
  if (ariaLabel) return ariaLabel;
  const title = button.getAttribute('title')?.trim();
  if (title) return title;
  return button.textContent?.trim() || 'Ação';
}

function decorateReparentedToolButton(button: HTMLButtonElement): void {
  button.classList.add('vc-dropup-item');
  button.setAttribute('role', button.hasAttribute('aria-pressed') ? 'menuitemcheckbox' : 'menuitem');

  if (!button.querySelector('.vc-dropup-item-label')) {
    const labelSpan = document.createElement('span');
    labelSpan.className = 'vc-dropup-item-label';
    labelSpan.textContent = resolveToolLabel(button);
    button.append(labelSpan);
  }

  if (button.hasAttribute('aria-pressed') && !button.querySelector('.vc-dropup-check')) {
    const check = document.createElement('span');
    check.className = 'vc-dropup-check';
    check.setAttribute('aria-hidden', 'true');
    check.innerHTML = '<i class="ph-bold ph-check"></i>';
    button.append(check);
  }
}

function createDockDropUp(options: {
  id: string;
  label: string;
  icon: string;
  ariaLabel: string;
  align: 'left' | 'right';
  stage: HTMLElement;
  onBeforeOpen: (self: DropUpInstance) => void;
}): DropUpInstance {
  const container = document.createElement('div');
  container.className = `vc-dropup vc-dropup-align-${options.align}`;

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'vc-dropup-trigger';
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', options.id);
  trigger.setAttribute('aria-label', options.ariaLabel);
  trigger.innerHTML = `
    <i class="ph-bold ${options.icon}" aria-hidden="true"></i>
    <span class="vc-dropup-label">${options.label}</span>
    <span class="vc-dropup-badge" hidden aria-hidden="true"></span>
    <i class="ph-bold ph-caret-up vc-dropup-caret" aria-hidden="true"></i>
  `;

  const menu = document.createElement('div');
  menu.id = options.id;
  menu.className = 'vc-dropup-menu';
  menu.setAttribute('role', 'menu');
  menu.hidden = true;

  let openState = false;

  const instance: DropUpInstance = {
    container,
    trigger,
    menu,
    isOpen: () => openState,
    setOpen(open: boolean): void {
      if (open === openState) return;
      if (open) {
        options.onBeforeOpen(instance);
      }
      openState = open;
      menu.hidden = !open;
      trigger.setAttribute('aria-expanded', String(open));
      container.classList.toggle('is-open', open);
      if (open) {
        positionDropUpWithinStage(menu, options.stage);
      } else {
        menu.style.removeProperty('transform');
      }
    },
  };

  trigger.addEventListener('click', event => {
    event.stopPropagation();
    instance.setOpen(!openState);
  });

  container.append(trigger, menu);
  return instance;
}

function syncDropUpActiveBadge(
  dropUp: DropUpInstance,
  definition: DockGroupDefinition,
  buttons: readonly HTMLButtonElement[],
): void {
  if (!definition.tracksActiveState) return;
  const badge = dropUp.trigger.querySelector<HTMLElement>('.vc-dropup-badge');
  const activeCount = buttons.filter(button => button.getAttribute('aria-pressed') === 'true').length;

  dropUp.trigger.classList.toggle('has-active', activeCount > 0);
  if (badge) {
    badge.hidden = activeCount === 0;
    badge.textContent = String(activeCount);
  }
}

function installDockDropUpMenus(
  stage: HTMLElement,
  options: StudioChromeOptions,
): {
  setActiveStudioBadge: (active: 'flora' | 'composer' | 'impostor' | 'spritestack' | 'sprites') => void;
} {
  const dropUps: DropUpInstance[] = [];

  function closeExternalPopovers(): void {
    const exportMenu = document.getElementById('nature-export-options');
    const exportBtn = document.getElementById('nature-export-open');
    if (exportMenu && !exportMenu.hidden) {
      exportMenu.hidden = true;
      exportBtn?.setAttribute('aria-expanded', 'false');
    }

    const shaderPopover = document.getElementById('nature-shader-popover');
    const shaderBtn = document.getElementById('nature-style-open');
    if (shaderPopover && !shaderPopover.hidden) {
      shaderPopover.hidden = true;
      shaderBtn?.setAttribute('aria-expanded', 'false');
    }
  }

  function closeAllDropUps(except?: DropUpInstance): void {
    for (const dropUp of dropUps) {
      if (dropUp !== except) {
        dropUp.setOpen(false);
      }
    }
  }

  function handleBeforeOpen(self: DropUpInstance): void {
    closeAllDropUps(self);
    closeExternalPopovers();
  }

  // Flip existing "Arquivo" drop-up caret to point upward for visual consistency
  const exportBtn = document.getElementById('nature-export-open');
  if (exportBtn) {
    const caret = exportBtn.querySelector<HTMLElement>('.ph-caret-down');
    if (caret) {
      caret.classList.remove('ph-caret-down');
      caret.classList.add('ph-caret-up');
    }
    exportBtn.addEventListener('click', () => closeAllDropUps());
  }

  const styleBtn = document.getElementById('nature-style-open');
  styleBtn?.addEventListener('click', () => closeAllDropUps());

  // 1. Group `.viewport-toolbar` buttons into coherent drop-up menus (Ferramentas, Câmera, Exibição)
  const viewportToolbar = stage.querySelector<HTMLElement>('.viewport-toolbar');
  if (viewportToolbar) {
    const existingButtons = Array.from(viewportToolbar.querySelectorAll<HTMLButtonElement>('button.viewport-tool'));
    const buttonById = new Map<string, HTMLButtonElement>();
    const orderedIds: string[] = [];

    for (const button of existingButtons) {
      if (!button.id) continue;
      buttonById.set(button.id, button);
      orderedIds.push(button.id);
    }

    const grouped = groupDockToolIds(orderedIds);
    viewportToolbar.innerHTML = '';
    viewportToolbar.classList.add('vc-dock-toolbar');

    for (const group of grouped) {
      const dropUp = createDockDropUp({
        id: `vc-dock-menu-${group.definition.key}`,
        label: group.definition.label,
        icon: group.definition.icon,
        ariaLabel: group.definition.ariaLabel,
        align: 'left',
        stage,
        onBeforeOpen: handleBeforeOpen,
      });

      const groupButtons: HTMLButtonElement[] = [];
      for (const toolId of group.toolIds) {
        const button = buttonById.get(toolId);
        if (!button) continue;
        decorateReparentedToolButton(button);
        const isToggle = button.hasAttribute('aria-pressed');

        button.addEventListener('click', () => {
          if (!shouldKeepDropUpOpenAfterClick(toolId, isToggle)) {
            dropUp.setOpen(false);
          }
          window.queueMicrotask(() => syncDropUpActiveBadge(dropUp, group.definition, groupButtons));
        });

        dropUp.menu.append(button);
        groupButtons.push(button);
      }

      if (group.definition.tracksActiveState) {
        syncDropUpActiveBadge(dropUp, group.definition, groupButtons);
        const observer = new MutationObserver(() => {
          syncDropUpActiveBadge(dropUp, group.definition, groupButtons);
        });
        for (const button of groupButtons) {
          observer.observe(button, { attributes: true, attributeFilter: ['aria-pressed'] });
        }
      }

      dropUps.push(dropUp);
      viewportToolbar.append(dropUp.container);
    }
  }

  // 2. Group Studio Quick Switchers (Impostor 2.5D, Stack 2.5D, Sprites Game, Mapa) into one compact "Estúdios" drop-up
  const quickSwitchButtons: HTMLButtonElement[] = [];
  let studiosDropUp: DropUpInstance | null = null;
  const viewportActions = stage.querySelector<HTMLElement>('.viewport-actions');
  if (viewportActions) {
    studiosDropUp = createDockDropUp({
      id: 'vc-dock-menu-studios',
      label: 'Estúdios',
      icon: 'ph-squares-four',
      ariaLabel: 'Alternar entre estúdios 3D',
      align: 'right',
      stage,
      onBeforeOpen: handleBeforeOpen,
    });
    studiosDropUp.container.classList.add('vc-studios-dropup');

    for (const item of STUDIO_SWITCH_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vc-dropup-item vc-quick-link';
      btn.setAttribute('role', 'menuitem');
      btn.dataset.vcStudioLink = item.key;
      btn.innerHTML = `
        <i class="ph-bold ${item.icon}" aria-hidden="true"></i>
        <span class="vc-dropup-item-label">${item.label}</span>
        <span class="vc-dropup-nav-indicator" aria-hidden="true"><i class="ph-bold ph-arrow-up-right"></i></span>
      `;
      btn.addEventListener('click', () => {
        studiosDropUp?.setOpen(false);
        if (
          (item.key === 'impostor' || item.key === 'spritestack' || item.key === 'sprites')
          && options.onQuickStudioSwitch?.(item.key)
        ) {
          return;
        }
        window.location.assign(item.href);
      });
      studiosDropUp.menu.append(btn);
      quickSwitchButtons.push(btn);
    }

    dropUps.push(studiosDropUp);
    viewportActions.prepend(studiosDropUp.container);
  }

  document.addEventListener('click', event => {
    if (!(event.target instanceof Node)) return;
    for (const dropUp of dropUps) {
      if (dropUp.isOpen() && !dropUp.container.contains(event.target)) {
        dropUp.setOpen(false);
      }
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeAllDropUps();
    }
  });

  window.addEventListener('resize', () => {
    for (const dropUp of dropUps) {
      if (dropUp.isOpen()) {
        positionDropUpWithinStage(dropUp.menu, stage);
      }
    }
  });

  function setActiveStudioBadge(active: 'flora' | 'composer' | 'impostor' | 'spritestack' | 'sprites'): void {
    let anyStudioActive = false;
    for (const btn of quickSwitchButtons) {
      const isActive = btn.dataset.vcStudioLink === active;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
      if (isActive) anyStudioActive = true;
    }
    studiosDropUp?.trigger.classList.toggle('has-active', anyStudioActive);
  }

  setActiveStudioBadge(options.activeStudio);
  return { setActiveStudioBadge };
}

/**
 * Upgrades any Flora Gen workspace (`<main class="tree-lab">`) into the crisp
 * VehicleCraft Studio layout:
 * - Full-width 54px Studio Topbar (Logo + unboxed inline metrics + Global Search Ctrl+K + Theme + Export CTA)
 * - Clean top-center Stage Quick Bar (Undo/Redo + Zen Mode + Shader/Backdrop)
 * - Top-right interactive Camera Compass (N / E / S / W / 3/4)
 * - Compact Right Inspector Header with the Category dropdown directly in place
 * - Resizable Right Inspector Sidebar with drag handle & keyboard support
 * - Coherent bottom floating dock drop-up menus (Câmera, Exibição, Ferramentas, Estúdios, Arquivo)
 *
 * Preserves every existing DOM element & ID by reparenting live controls safely.
 */
export function enhanceFloraStudioChrome(options: StudioChromeOptions): {
  setActiveStudioBadge: (active: 'flora' | 'composer' | 'impostor' | 'spritestack' | 'sprites') => void;
} {
  const lab = document.querySelector<HTMLElement>('main.tree-lab');
  const stage = lab?.querySelector<HTMLElement>('.tree-stage');
  const inspector = document.getElementById('nature-inspector');
  if (!lab || !stage || !inspector || lab.dataset.vcChrome === 'ready') {
    return { setActiveStudioBadge: () => {} };
  }
  lab.dataset.vcChrome = 'ready';
  lab.classList.add('vc-studio-shell');

  // 1. Build Full-Width Top Studio Header Bar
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
      const targetHref = currentMatches[activeSearchIndex]!.href;
      if (targetHref === '#api-mcp') {
        searchDropdown.hidden = true;
        openAgentConnectModal();
      } else {
        window.location.assign(targetHref);
      }
    } else if (event.key === 'Escape') {
      searchDropdown.hidden = true;
      searchInput.blur();
    }
  });

  searchDropdown.addEventListener('click', event => {
    const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href="#api-mcp"]') : null;
    if (anchor) {
      event.preventDefault();
      searchDropdown.hidden = true;
      openAgentConnectModal();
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
  const apiConnectBtn = document.createElement('button');
  apiConnectBtn.id = 'vc-agent-connect-open';
  apiConnectBtn.type = 'button';
  apiConnectBtn.className = 'vc-topbar-api-btn';
  apiConnectBtn.title = 'Conectar via API 3D, MCP (Code Agents) ou CLI';
  apiConnectBtn.setAttribute('aria-label', 'API 3D e MCP para agentes');
  apiConnectBtn.innerHTML = '<i class="ph-bold ph-plugs-connected" aria-hidden="true"></i><span>API / MCP</span>';
  apiConnectBtn.addEventListener('click', () => openAgentConnectModal());
  topRight.append(apiConnectBtn);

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

  // Primary CTA in Top-Right (`Exportar 3D`)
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

  // 2. Replace redundant inspector header texts directly with `#nature-category-select`
  replaceInspectorHeaderWithCategory(stage, inspector);

  // 3. Make the right inspector sidebar resizable via drag handle & keyboard
  installSidebarResizer(lab, stage, inspector);

  // 4. Transform `.viewport-hud` into the clean top-center Quick-Shortcuts Bar (`.vc-stage-bar`)
  const hud = stage.querySelector<HTMLElement>('.viewport-hud');
  const hudControls = hud?.querySelector<HTMLElement>('.viewport-controls');
  if (hud && hudControls) {
    hud.classList.add('vc-stage-hud');
    hudControls.classList.add('vc-stage-bar');

    const zenButton = document.createElement('button');
    zenButton.type = 'button';
    zenButton.className = 'vc-stage-bar-btn';
    zenButton.setAttribute('aria-pressed', 'false');
    zenButton.title = 'Ocultar ou mostrar painel lateral (Modo Foco)';
    zenButton.innerHTML = '<i class="ph-bold ph-eye-slash" aria-hidden="true"></i><span>Ocultar UI</span>';
    zenButton.addEventListener('click', () => {
      const isZen = lab.classList.toggle('is-zen-mode');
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

  // 5. Add Top-Right Interactive Camera Compass (N / E / S / W / 3/4)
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

  // 6. Group bottom floating dock controls into coherent drop-up menus
  return installDockDropUpMenus(stage, options);
}

