import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    // Caminhos relativos: o dist funciona servido da raiz, de subpasta
    // ou embutido num espaço web estático (sem servidor).
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Todas as imagens/texturas são importadas no código, por isso o
      // Vite emite-as para dist/assets/ — o dist fica só index.html +
      // assets/, servível no espaço e standalone. Não voltar a referenciar
      // './src/assets/...' em texto: partia onde src/ não é servido.
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
