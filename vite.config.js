import { readFileSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

// Writes /sw.js at build time: the offline copy's file list is every built file plus
// everything in public/. See src/app/sw.template.js.
const publicFiles = (dir = 'public', base = '') =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? publicFiles(`${dir}/${f.name}`, `${base}/${f.name}`) : [`${base}/${f.name}`]));

const offline = () => ({
  name: 'forge-offline',
  apply: 'build',
  generateBundle(_, bundle) {
    const built = Object.keys(bundle)
      .filter((f) => !f.endsWith('.map') && !f.endsWith('.html'))
      .map((f) => `/${f}`);
    const files = ['/', ...built, ...publicFiles().filter((f) => !f.endsWith('.txt'))];
    const source = readFileSync('src/app/sw.template.js', 'utf8')
      .replace('__VERSION__', String(Date.now()))
      .replace('__FILES__', JSON.stringify(files, null, 2));
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});

// host: true exposes the dev server on the local network so a phone on the same Wi-Fi can open it.
export default defineConfig({
  plugins: [offline()],
  server: { host: true, port: 5180, strictPort: true },
  preview: { host: true, port: 5180, strictPort: true },
});
