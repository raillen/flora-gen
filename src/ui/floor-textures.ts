import { getArchitectureOptions, setFloorWallTexture } from '../model/architecture';
import type { ArchitectureOptions } from '../model/architecture';
import type { BuildingParameters } from '../model/parameters';
import { requireElement } from './elements';

export type WallTextureChoice = { value: ArchitectureOptions['groundWallTexture']; label: string };

export function bindFloorTextures(
  textures: readonly WallTextureChoice[],
  read: () => BuildingParameters,
  update: (parameters: BuildingParameters) => boolean,
) {
  const floors = requireElement('#architecture-material-floor', HTMLSelectElement);
  const material = requireElement('#architecture-material-override', HTMLSelectElement);

  for (const { value, label } of textures) {
    material.add(new Option(value === 'inherit' ? 'Usar material do grupo' : label, value));
  }
  floors.addEventListener('change', refresh);
  material.addEventListener('change', () => {
    const selection = textures.find(texture => texture.value === material.value);
    if (selection) update(setFloorWallTexture(read(), Number(floors.value), selection.value));
    refresh();
  });

  function refresh() {
    const parameters = read();
    if (floors.options.length !== parameters.floors) {
      const activeFloor = Math.min(Number(floors.value) || 1, parameters.floors);
      floors.replaceChildren(...Array.from({ length: parameters.floors }, (_, index) =>
        new Option(index === 0 ? 'Térreo' : `${index + 1}º andar`, String(index + 1))));
      floors.value = String(activeFloor);
    }
    material.value = getArchitectureOptions(parameters.architecture).floorWallTextures[Number(floors.value)] ?? 'inherit';
  }
  return refresh;
}
