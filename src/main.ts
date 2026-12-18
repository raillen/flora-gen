import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@phosphor-icons/web/regular/style.css';
import '@phosphor-icons/web/bold/style.css';
import './styles.css';
import { isNaturePropCategory } from './model/assets/nature-prop';
import { isOrchardQuerySpecies } from './ui/vegetation/orchard-catalog';

const searchParams = new URLSearchParams(window.location.search);
const natureCategory = searchParams.get('props');
const orchardParam = searchParams.get('orchard');
const modelParam = searchParams.get('model');

if (natureCategory === 'shrubs') {
  void import('./ui/vegetation/shrub-lab').then(({ startShrubLab }) => startShrubLab()).catch(error => {
    console.error('Erro no editor de arbustos:', error);
    document.body.textContent = 'Não foi possível iniciar o editor de arbustos. Recarregue a página.';
  });
} else if (natureCategory === 'aquatic') {
  void import('./ui/vegetation/aquatic-lab').then(({ startAquaticLab }) => startAquaticLab()).catch(error => {
    console.error('Erro no editor de plantas aquáticas:', error);
    document.body.textContent = 'Não foi possível iniciar o editor de plantas aquáticas. Recarregue a página.';
  });
} else if (natureCategory === 'fruits' && isOrchardQuerySpecies(orchardParam)) {
  void import('./ui/vegetation/tree-lab')
    .then(({ startTreeLab }) => startTreeLab({ initialOrchardSpecies: orchardParam }))
    .catch(error => {
      console.error('Erro no editor de árvores frutíferas:', error);
      document.body.textContent = 'Não foi possível iniciar o editor de árvores frutíferas. Recarregue a página.';
    });
} else if (natureCategory === 'composer') {
  void import('./ui/vegetation/map-lab').then(({ startMapLab }) => startMapLab()).catch(error => {
    console.error('Erro no compositor de mapas botânicos:', error);
    document.body.textContent = 'Não foi possível iniciar o compositor de mapas. Recarregue a página.';
  });
} else if (natureCategory === 'impostor') {
  void import('./ui/impostor/impostor-lab').then(({ startImpostorLab }) => startImpostorLab()).catch(error => {
    console.error('Erro no estúdio de impostores e foto para 3D:', error);
    document.body.textContent = 'Não foi possível iniciar o estúdio de impostores. Recarregue a página.';
  });
} else if (natureCategory === 'morphology') {
  void import('./ui/vegetation/morphology-lab')
    .then(({ startMorphologyLab }) => startMorphologyLab())
    .catch(error => {
      console.error('Erro no laboratório de morfologia botânica:', error);
      document.body.textContent = 'Não foi possível iniciar o laboratório de morfologia. Recarregue a página.';
    });
} else if (isNaturePropCategory(natureCategory)) {
  void import('./ui/props/prop-lab')
    .then(({ startNaturePropLab }) => startNaturePropLab(natureCategory, modelParam))
    .catch(error => {
      console.error('Erro no laboratório de props:', error);
      document.body.textContent = 'Não foi possível iniciar o laboratório de props. Recarregue a página.';
    });
} else {
  void import('./ui/vegetation/tree-lab').then(({ startTreeLab }) => startTreeLab()).catch(error => {
    console.error('Erro no laboratório:', error);
    document.body.textContent = 'Não foi possível iniciar a visualização de árvores. Recarregue a página.';
  });
}
