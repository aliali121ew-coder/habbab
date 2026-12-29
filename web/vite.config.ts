import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const outDir = resolve(import.meta.dirname, '../dist');

// `wrangler dev` serves dist/ while it runs. Emptying the folder at the start of a build let it
// reload an empty asset list and answer 404 for every page until restarted, so the build writes
// over the old files in place and only then removes the hashed assets the new bundle no longer uses.
function pruneStaleAssets(): Plugin {
  return {
    name: 'prune-stale-assets',
    apply: 'build',
    writeBundle(_options, bundle) {
      const assets = resolve(outDir, 'assets');
      if (!existsSync(assets)) return;
      const keep = new Set(Object.keys(bundle).map((file) => resolve(outDir, file)));
      for (const name of readdirSync(assets)) {
        const path = resolve(assets, name);
        if (!keep.has(path)) rmSync(path, { force: true });
      }
      // Emit a precache list of every built file the app can show — code, styles, fonts and
      // pictures — (excluding the huge map-only chunks) for sw.js, so all pages open offline.
      const precache = Object.keys(bundle)
        .filter((file) => /\.(js|css|woff2|jpe?g|png|webp|svg)$/.test(file) && !/assets\/(OfflineMap|mapPlaces)-/.test(file))
        .map((file) => `/${file.replace(/^\/+/, '')}`);
      writeFileSync(resolve(outDir, 'precache.json'), JSON.stringify(precache));
      // The service worker carries the build's mark, so each release is a new worker: the phone then
      // fetches the new files and drops the old ones.
      const mark = createHash('sha256').update(Object.keys(bundle).sort().join('\n')).digest('hex').slice(0, 12);
      const worker = resolve(outDir, 'sw.js');
      const source = readFileSync(resolve(import.meta.dirname, 'public/sw.js'), 'utf8');
      if (!source.includes('__BUILD__')) throw new Error('public/sw.js has no __BUILD__ mark');
      writeFileSync(worker, source.replace('__BUILD__', mark));
    },
  };
}

// Full-screen sizes go through variables, so that on a window narrower than 360px, where the whole
// page is drawn smaller (fitNarrowScreens in public/theme.js), they still fill the window.
function fullScreenVariables(): Plugin {
  return {
    name: 'full-screen-variables',
    transform(code, id) {
      if (!/\.css(\?|$)/.test(id) || id.includes('node_modules')) return null;
      return {
        code: code
          .replace(/(?<![\w.(-])100dvh\b/g, 'var(--full-h, 100dvh)')
          .replace(/(?<![\w.(-])100vw\b/g, 'var(--full-w, 100vw)')
          .replace(/calc\(100dvh\b/g, 'calc(var(--full-h, 100dvh)')
          .replace(/calc\(100vw\b/g, 'calc(var(--full-w, 100vw)'),
        map: null,
      };
    },
  };
}

export default defineConfig({
  root: resolve(import.meta.dirname),
  plugins: [react(), tailwindcss(), fullScreenVariables(), pruneStaleAssets()],
  build: {
    outDir,
    emptyOutDir: false,
    // Inlined fonts would be data: URLs, which the Content-Security-Policy blocks.
    assetsInlineLimit: 0,
  },
});
