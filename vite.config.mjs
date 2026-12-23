// Dev: `npx vite games/lanternfall` · Build: one self-contained HTML file in dist/ that opens with a double click.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)), base: './',
  server: { host: '127.0.0.1', port: 5190, strictPort: true, fs: { allow: [fileURLToPath(new URL("../..", import.meta.url))] } },
  build: { assetsInlineLimit: 1e9, cssCodeSplit: false, chunkSizeWarningLimit: 30000, modulePreload: false, rollupOptions: { output: { inlineDynamicImports: true } } },
  plugins: [{
    name: 'single-file', enforce: 'post',
    generateBundle(_o, bundle) {
      const html = bundle['index.html'];
      for (const [name, f] of Object.entries(bundle)) {
        // Function replacers: minified code contains $& sequences that a string replacement would expand.
        if (f.type === 'chunk') { html.source = html.source.replace(/<script type="module"[^>]*><\/script>/, '').replace('</body>', () => `<script type="module">${f.code.replace(/<\/script/g, '<\\/script')}</script></body>`); delete bundle[name]; }
        else if (name.endsWith('.css')) { html.source = html.source.replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${f.source}</style>`); delete bundle[name]; }
      }
    },
  }],
});
