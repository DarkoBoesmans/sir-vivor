import { defineConfig } from 'vite';
// relatieve paden: werkt op GitHub Pages in een submap
export default defineConfig({ base: './', build: { target: 'es2023', assetsInlineLimit: 0 } });
