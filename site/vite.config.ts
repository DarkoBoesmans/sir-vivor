import { defineConfig } from 'vite';
import { bouwPaginas } from './bouw-paginas';
import { WORTEL } from './src/lib/adres';
export default defineConfig({ base: WORTEL, plugins: [bouwPaginas()], build: { target: 'es2023', assetsInlineLimit: 0 } });
