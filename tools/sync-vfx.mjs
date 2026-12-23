// Copies the VFX Studio modules the effect player uses into vendor/vfx, so this repo builds without the tool.
// Usage: node tools/sync-vfx.mjs [path to the vfx-tool checkout, default ../..]. Input: the imports of src/fx/*.ts. Output: vendor/vfx/**.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), from = resolve(process.argv[2] ?? join(root, '../..'), 'src'), to = join(root, 'vendor/vfx');
// Type-only imports vanish in the build; following them would drag in most of the tool.
const runtime = text => text.replace(/^(?:import|export)\s+type\s[^;]*?from\s*['"][^'"]+['"];?/gm, '').replace(/^import\s*\{\s*(?:type\s+[\w\s]+,?\s*)+\}\s*from\s*['"][^'"]+['"];?/gm, '');
const imports = source => [...runtime(source).matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.[^'"]+)['"]/g)].map(m => m[1]), seen = new Set();
const find = p => [p, `${p}.ts`, p.replace(/\.js$/, '.ts'), join(p, 'index.ts')].find(f => existsSync(f) && /\.\w+$/.test(f));
const queue = readdirSync(join(root, 'src/fx')).flatMap(f => imports(readFileSync(join(root, 'src/fx', f), 'utf8'))).filter(i => i.includes('/vendor/vfx/')).map(i => join(from, i.split('/vendor/vfx/')[1]));
while (queue.length) {
  const file = find(queue.pop()); if (!file) throw new Error('A module the effects need was not found.');
  if (seen.has(file)) continue; seen.add(file);
  if (/\.[jt]s$/.test(file)) queue.push(...imports(readFileSync(file, 'utf8')).map(i => resolve(dirname(file), i)));
}
rmSync(to, { recursive: true, force: true });
for (const f of seen) { const out = join(to, relative(from, f)); if (relative(from, f).startsWith('..')) throw new Error(`Outside src: ${f}`); mkdirSync(dirname(out), { recursive: true }); cpSync(f, out); }
for (const f of readdirSync(join(from, '..')).filter(f => /^licen[cs]e(\.\w+)?$/i.test(f))) cpSync(join(from, '..', f), join(to, f));
console.log(`${seen.size} modules copied`);
