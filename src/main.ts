import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@phosphor-icons/web/regular/style.css';
import '@phosphor-icons/web/bold/style.css';
import './styles.css';
import './ui/inspector.css';

import { Box3 } from 'three';
import { getBuildingStatistics } from './building/generate';
import { downloadFile } from './export/download';
import { serializeRecipe, serializeWavefrontObject } from './export/serialize';
import type { BuildingParameters } from './model/parameters';
import { copyPreset } from './model/presets';
import type { PresetName } from './model/presets';
import { randomizeBuilding } from './model/randomize';
import type { ShaderMode, ShaderSettings, ViewportSettings } from './model/settings';
import { createInitialState } from './model/studio';
import type { StudioState } from './model/studio';
import { createViewport } from './rendering/viewport';
import { elementById, requireElement } from './ui/elements';
import { createToast, showBuildingStatistics } from './ui/feedback';
import type { ShowToast } from './ui/feedback';
import { bindInspector } from './ui/inspector';
import { bindShaderControls } from './ui/shader-controls';
import { bindToolbar } from './ui/toolbar';

function startStudio(showToast: ShowToast) {
  let state = createInitialState();
  const canvas = requireElement('#viewport-canvas', HTMLCanvasElement);
  const viewport = createViewport(canvas, elementById('viewport-wrapper'), state.viewport);
  let building = viewport.rebuild(state.parameters, state.shader, state.viewport);
  showBuildingStatistics(getBuildingStatistics(building));

  function applyBuildingState(nextState: StudioState) {
    try {
      building = viewport.rebuild(nextState.parameters, nextState.shader, nextState.viewport);
      state = nextState;
      showBuildingStatistics(getBuildingStatistics(building));
      return true;
    } catch (error) {
      console.error('Erro ao gerar asset 3D:', error);
      showToast('Erro ao atualizar geometria 3D', true);
      return false;
    }
  }

  function loadPreset(presetName: PresetName, preserveAngle: boolean) {
    const parameters = copyPreset(presetName);
    if (!applyBuildingState({ ...state, activePreset: presetName, parameters })) return false;
    frameCurrentBuilding(preserveAngle);
    return true;
  }

  function frameCurrentBuilding(preserveAngle = false) {
    const bounds = state.parameters.architecture ? new Box3().setFromObject(building) : undefined;
    viewport.cameraControls.frameBuilding(state.parameters, preserveAngle, bounds);
  }

  function setParameters(parameters: BuildingParameters) {
    return applyBuildingState({ ...state, parameters });
  }

  function toggleViewport(setting: keyof ViewportSettings) {
    const settings = { ...state.viewport, [setting]: !state.viewport[setting] };
    const nextState = { ...state, viewport: settings };
    if (setting === 'wireframe' || setting === 'isNight') {
      applyBuildingState(nextState);
    } else {
      viewport.applyViewportSettings(settings);
      state = nextState;
    }
  }

  const refreshInspector = bindInspector({ getState: () => state, setParameters, loadPreset, showToast });
  bindShaderControls({
    getShader: () => state.shader,
    selectShader: (mode: ShaderMode) => applyBuildingState({ ...state, shader: { ...state.shader, mode } }),
    setShaderValue: (setting: Exclude<keyof ShaderSettings, 'mode'>, value: number) => {
      const shader = { ...state.shader, [setting]: value };
      viewport.updateShader(shader);
      state = { ...state, shader };
    },
    showToast,
  });

  bindToolbar({
    getViewport: () => state.viewport,
    toggleViewport,
    zoomIn: viewport.cameraControls.zoomIn,
    zoomOut: viewport.cameraControls.zoomOut,
    resetCamera: () => frameCurrentBuilding(),
    resetParameters: () => {
      if (!loadPreset(state.activePreset, false)) return;
      refreshInspector();
      showToast('Parâmetros restaurados');
    },
    randomize: () => {
      const parameters = randomizeBuilding(state.parameters);
      if (!setParameters(parameters)) return;
      refreshInspector();
      frameCurrentBuilding(true);
      showToast('Nova variação procedural gerada!');
    },
    exportModel: () => {
      exportWithFeedback(showToast, 'Modelo 3D (.OBJ) exportado com sucesso!', 'Falha ao exportar .OBJ', () => {
        const content = serializeWavefrontObject(building, state.activePreset, new Date());
        downloadFile(content, 'text/plain;charset=utf-8', `polycraft-${state.activePreset}.obj`);
      });
    },
    exportRecipe: () => {
      exportWithFeedback(showToast, 'Receita JSON salva!', 'Falha ao exportar receita JSON', () => {
        const content = serializeRecipe(state.parameters, state.shader);
        downloadFile(content, 'application/json', `polycraft-recipe-${state.activePreset}.json`);
      });
    },
  });

  frameCurrentBuilding();
  viewport.renderFrame();
}

function exportWithFeedback(showToast: ShowToast, success: string, failure: string, exportFile: () => void) {
  try {
    exportFile();
    showToast(success);
  } catch (error) {
    console.error(failure, error);
    showToast(failure, true);
  }
}

const naturePage=new URLSearchParams(window.location.search).get('props');
if(naturePage==='shrubs'){
  void import('./ui/shrub-lab').then(({startShrubLab})=>startShrubLab()).catch(error=>{console.error('Erro no editor de arbustos:',error);document.body.textContent='Não foi possível iniciar o editor de arbustos.';});
} else if (naturePage === 'trees') {
  void import('./ui/tree-lab').then(({ startTreeLab }) => startTreeLab()).catch(error => {
    console.error('Erro no laboratório:', error);
    document.body.textContent = 'Não foi possível iniciar a visualização de árvores. Recarregue ou volte ao editor de edifícios.';
  });
} else {
  const showToast = createToast();
  try {
    startStudio(showToast);
  } catch (error) {
    console.error('Erro na inicialização:', error);
    showToast('Erro ao inicializar o motor 3D', true);
  }
}
