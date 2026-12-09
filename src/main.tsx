import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { reportVisitOnce } from './game/visitStats.ts';

// Fallback gracioso: se alguma imagem falhar, esconde-a em vez de mostrar
// texto alternativo/caixa partida — o fundo em gradiente dos contentores
// (menu, cartões) continua a dar o visual.
document.addEventListener(
  'error',
  (event) => {
    const el = event.target;
    if (el instanceof HTMLImageElement) {
      el.style.visibility = 'hidden';
    }
  },
  true,
);

createRoot(document.getElementById('root')!).render(<App />);
// Contagem de visita anónima (1x por sessão); nunca bloqueia o menu.
reportVisitOnce();
