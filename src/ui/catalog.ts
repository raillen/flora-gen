import modernHousePreview from '../assets/presets/modern-house.webp';
import cartoonTownhousePreview from '../assets/presets/cartoon-townhouse.webp';
import urbanBuildingPreview from '../assets/presets/urban-building.webp';
import minimalLoftPreview from '../assets/presets/minimal-loft.webp';
import { assetCategories, getCategoryForPreset, presetCatalog } from '../model/catalog';
import { isPresetName } from '../model/presets';
import type { PresetName } from '../model/presets';
import { elementById, requireElement } from './elements';

const presetPreviews: Partial<Record<PresetName, string>> = {
  modernHouse: modernHousePreview,
  cartoonTownhouse: cartoonTownhousePreview,
  urbanBuilding: urbanBuildingPreview,
  minimalLoft: minimalLoftPreview,
};

export function bindCatalog(activatePreset: (preset: PresetName) => void) {
  const selector = requireElement('#asset-category', HTMLSelectElement);
  const models = elementById('preset-buttons');
  const activeModel = elementById('inspector-active-model');
  let shownCategory: string | undefined;
  populateCategorySelector(selector);

  selector.addEventListener('change', () => {
    const category = assetCategories.find(entry => entry.identifier === selector.value);
    if (category?.status === 'available' && category.identifier !== shownCategory) activatePreset(category.presets[0]);
    selector.value = shownCategory ?? '';
  });

  models.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const preset = event.target.closest<HTMLButtonElement>('button[data-preset]')?.dataset.preset;
    if (isPresetName(preset)) activatePreset(preset);
  });

  return function refreshCatalog(activePreset: PresetName) {
    const category = getCategoryForPreset(activePreset);
    if (shownCategory !== category.identifier) {
      models.replaceChildren(...category.presets.map(createPresetButton));
      shownCategory = category.identifier;
    }
    selector.value = category.identifier;
    activeModel.textContent = presetCatalog[activePreset].name;
    for (const button of models.querySelectorAll<HTMLButtonElement>('button[data-preset]')) {
      button.setAttribute('aria-pressed', String(button.dataset.preset === activePreset));
    }
  };
}

function populateCategorySelector(selector: HTMLSelectElement) {
  for (const category of assetCategories) {
    const isPlanned = category.status === 'planned';
    const label = isPlanned ? `${category.name} (em breve)` : category.name;
    const option = new Option(label, category.identifier);
    option.disabled = isPlanned;
    selector.append(option);
  }
}

function createPresetButton(preset: PresetName) {
  const { name, description } = presetCatalog[preset];
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.preset = preset;
  button.className = 'preset-card';

  const artwork = document.createElement('span');
  artwork.className = 'preset-artwork';
  artwork.setAttribute('aria-hidden', 'true');
  const preview = presetPreviews[preset];
  if (preview) {
    const image = document.createElement('img');
    image.src = preview;
    image.alt = '';
    image.width = 440;
    image.height = 248;
    artwork.append(image);
  }
  const selectedIcon = document.createElement('i');
  selectedIcon.className = 'ph-bold ph-check preset-checked';
  artwork.append(selectedIcon);

  const caption = document.createElement('span');
  caption.className = 'preset-caption';
  const title = document.createElement('strong');
  title.textContent = name;
  const detail = document.createElement('span');
  detail.textContent = description;

  caption.append(title, detail);
  button.append(artwork, caption);
  return button;
}
