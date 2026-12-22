// Builds the interactive model pages. Each <name>/page.html becomes one self-contained live.html (style, code and data
// inside), so it opens from disk as well as from the site.   cd viewer && npm install && npm run build
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build, transform} from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..');
const PAGES = {cd11: 'cd11-cycloid-reducer', sw100: 'harmonic-drive', robot: 'walking-pick-robot'};
const read = (...p) => readFileSync(join(...p), 'utf8');

const only = process.argv.slice(2);
for (const [name, folder] of Object.entries(PAGES)) {
  if (only.length && !only.includes(name)) continue;
  const js = await build({entryPoints: [join(here, name, 'main.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'eof', charset: 'utf8'});
  const css = await transform(read(repo, 'style.css') + read(here, 'frame.css'), {loader: 'css', minify: true});
  const page = read(here, name, 'page.html')
    .replace('/* style */', () => css.code.trim())
    .replace('/* code */', () => js.outputFiles[0].text.trim().replaceAll('</script', '<\\/script'));
  const out = join(repo, folder, 'live.html');
  writeFileSync(out, page);
  console.log(`${folder}/live.html  ${(page.length / 1024).toFixed(0)} KB`);
}
