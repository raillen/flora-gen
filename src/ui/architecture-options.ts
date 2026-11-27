import { getArchitectureOptions, setArchitectureOption } from '../model/architecture';
import type { ArchitectureOptions } from '../model/architecture';
import type { BuildingParameters } from '../model/parameters';
import { elementById } from './elements';
import { bindFloorTextures } from './floor-textures';

type OptionName = keyof ArchitectureOptions;
type ToggleName = { [Name in OptionName]: ArchitectureOptions[Name] extends boolean ? Name : never }[OptionName];
type ChoiceName = { [Name in OptionName]: ArchitectureOptions[Name] extends string ? Name : never }[OptionName];
type AvailableWhen = (parameters: BuildingParameters, options: ArchitectureOptions) => boolean;

interface ArchitectureEditor {
  setOption<Name extends OptionName>(name: Name, value: ArchitectureOptions[Name]): void;
}

type OptionControl = (container: HTMLElement, editor: ArchitectureEditor) =>
  (parameters: BuildingParameters, options: ArchitectureOptions) => void;

const textures = [
  { value: 'inherit', label: 'Mesmo material da fachada' },
  { value: 'concrete', label: 'Placas de concreto' },
  { value: 'brick', label: 'Tijolinho' },
  { value: 'stucco', label: 'Reboco' },
  { value: 'wood', label: 'Madeira ripada' },
] as const;

const hasAnnex: AvailableWhen = (_parameters, options) => options.annexSide !== 'none';
const hasGarage: AvailableWhen = (parameters, options) => hasAnnex(parameters, options) && options.annexUse === 'garage';
const hasSecondFloor: AvailableWhen = parameters => parameters.floors >= 2;
const hasBalcony: AvailableWhen = parameters => parameters.floors >= 2 && parameters.balconyType !== 'none';
const hasPitchedRoof: AvailableWhen = parameters => parameters.roofType === 'gable' || parameters.roofType === 'hip';

const architectureSections = {
  'architecture-volumes': [
    choice('annexSide', 'Anexo lateral', [
      { value: 'none', label: 'Sem anexo' },
      { value: 'left', label: 'Lado esquerdo' },
      { value: 'right', label: 'Lado direito' },
    ]),
    choice('annexUse', 'Uso do anexo', [
      { value: 'garage', label: 'Garagem' },
      { value: 'outbuilding', label: 'Edícula' },
      { value: 'secondary', label: 'Volume secundário' },
    ], hasAnnex),
    choice('garageDoor', 'Portão da garagem', [
      { value: 'slatted', label: 'Madeira ripada' },
      { value: 'tilt', label: 'Basculante' },
      { value: 'open', label: 'Sem portão (vão aberto)' },
    ], hasGarage),
    toggle('hasAnnexTerrace', 'Terraço sobre o anexo', hasAnnex),
    choice('cantilever', 'Avanço do segundo andar', [
      { value: 'none', label: 'Sem balanço' },
      { value: 'short', label: 'Balanço de 0,8' },
      { value: 'deep', label: 'Balanço de 1,6' },
    ], hasSecondFloor),
    toggle('hasPorch', 'Alpendre frontal com colunas'),
    toggle('hasExternalStair', 'Escada metálica para o segundo andar', hasSecondFloor),
  ],
  'architecture-facade': [
    toggle('hasCommercialGroundFloor', 'Térreo comercial com vitrines'),
    choice('groundWallTexture', 'Material do térreo', textures),
    choice('upperWallTexture', 'Material dos andares superiores', textures, hasSecondFloor),
  ],
  'architecture-openings': [
    toggle('hasBayWindows', 'Janelas salientes (bay windows)'),
    toggle('hasCornerWindows', 'Janelas de canto em vidro contínuo'),
    choice('shutters', 'Venezianas externas', [
      { value: 'none', label: 'Sem venezianas' },
      { value: 'open', label: 'Abertas' },
      { value: 'closed', label: 'Fechadas' },
    ]),
    choice('balconyDoors', 'Portas de correr para as sacadas', [
      { value: 'none', label: 'Sem porta de correr' },
      { value: 'closed', label: 'Porta fechada' },
      { value: 'open', label: 'Porta aberta' },
    ], hasBalcony),
  ],
  'architecture-roof': [
    toggle('hasDormers', 'Águas-furtadas', hasPitchedRoof),
    choice('pergola', 'Pergolado de madeira', [
      { value: 'none', label: 'Sem pergolado' },
      { value: 'terrace', label: 'No terraço', availableWhen: (parameters, options) =>
        parameters.roofType === 'flat' || (options.annexSide !== 'none' && options.hasAnnexTerrace) },
      { value: 'yard', label: 'No quintal' },
    ]),
    toggle('hasWaterTank', 'Caixa d’água'),
    toggle('hasElevatorTower', 'Torre de elevador'),
    toggle('hasAntennas', 'Antenas'),
    toggle('hasNeonSign', 'Letreiro de neon'),
  ],
} satisfies Record<string, readonly OptionControl[]>;

export function bindArchitectureOptions(actions: {
  getParameters: () => BuildingParameters;
  setParameters: (parameters: BuildingParameters) => boolean;
}) {
  const editor: ArchitectureEditor = {
    setOption(name, value) {
      const parameters = actions.getParameters();
      actions.setParameters(setArchitectureOption(parameters, name, value));
      refresh();
    },
  };

  const controls = Object.entries(architectureSections).flatMap(([identifier, fields]) => {
    const container = elementById(identifier);
    return fields.map(mount => mount(container, editor));
  });

  const refreshFloorTextures = bindFloorTextures(textures, actions.getParameters, actions.setParameters);

  function refresh() {
    const parameters = actions.getParameters();
    const options = getArchitectureOptions(parameters.architecture);
    for (const updateControl of controls) updateControl(parameters, options);
    refreshFloorTextures();
  }
  return refresh;
}

function toggle(name: ToggleName, label: string, availableWhen?: AvailableWhen): OptionControl {
  return (container, editor) => {
    const input = document.createElement('input');
    input.id = `architecture-${name}`;
    input.className = 'parameter-checkbox';
    input.type = 'checkbox';
    const wrapper = createLabel(input, label);
    wrapper.className = 'parameter-toggle';
    wrapper.append(input);
    container.append(wrapper);
    input.addEventListener('change', () => editor.setOption(name, input.checked));
    return (parameters, options) => {
      input.checked = options[name];
      input.disabled = availableWhen ? !availableWhen(parameters, options) : false;
    };
  };
}

function choice<Name extends ChoiceName>(
  name: Name,
  label: string,
  choices: readonly { value: ArchitectureOptions[Name]; label: string; availableWhen?: AvailableWhen }[],
  availableWhen?: AvailableWhen,
): OptionControl {
  return (container, editor) => {
    const select = document.createElement('select');
    select.id = `architecture-${name}`;
    select.className = 'architecture-select';
    const wrapper = createLabel(select, label);
    wrapper.className = 'architecture-choice';
    wrapper.append(select);
    container.append(wrapper);
    const entries = choices.map(entry => {
      const option = new Option(entry.label, entry.value);
      select.add(option);
      return { option, entry };
    });

    select.addEventListener('change', () => {
      const selection = entries.find(({ option }) => option.value === select.value && !option.disabled);
      if (selection) editor.setOption(name, selection.entry.value);
    });

    return (parameters, options) => {
      select.disabled = availableWhen ? !availableWhen(parameters, options) : false;
      for (const { option, entry } of entries) {
        option.disabled = entry.availableWhen ? !entry.availableWhen(parameters, options) : false;
      }
      select.value = options[name];
    };
  };
}

function createLabel(input: HTMLInputElement | HTMLSelectElement, title: string) {
  const label = document.createElement('label');
  label.htmlFor = input.id;
  const caption = document.createElement('span');
  caption.textContent = title;
  label.append(caption);
  return label;
}
