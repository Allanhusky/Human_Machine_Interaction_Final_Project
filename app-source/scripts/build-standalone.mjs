import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const modules = ['mail-data.js', 'real-mails.js', 'state.js', 'real-mail-ui.js', 'app.js'];
const code = [];
for (const module of modules) {
  const source = await readFile(resolve(root, 'dist', module), 'utf8');
  code.push(source
    .replace(/^import .+;\s*$/gm, '')
    .replace(/^export \{[^}]+\};\s*$/gm, '')
    .replace(/^export (?=(?:const|let|function)\b)/gm, ''));
}
const css = await readFile(resolve(root, 'dist/styles.css'), 'utf8');
const js = `(() => {\n'use strict';\n${code.join('\n')}\n})();`.replace(/<\/script/gi, '<\\/script');
const html = (await readFile(resolve(root, 'dist/index.html'), 'utf8'))
  .replace('<link rel="stylesheet" href="./styles.css">', () => `<style>\n${css}\n</style>`)
  .replace('  <script type="module" src="./app.js"></script>\n', '')
  .replace('</body>', () => `<script>\n${js}\n</script>\n</body>`);
const target = resolve(root, process.argv[2] || 'dist/standalone.html');
await mkdir(dirname(target), { recursive: true });
await writeFile(target, html);
console.log(`Standalone Aster Mail: ${target} (${Buffer.byteLength(html)} bytes)`);
