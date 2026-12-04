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

const natureCategory = new URLSearchParams(window.location.search).get('props');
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
} else if (isNaturePropCategory(natureCategory)) {
  void import('./ui/props/prop-lab')
    .then(({ startNaturePropLab }) => startNaturePropLab(natureCategory))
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
