import * as path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..');
const { build } = await import(path.join(root, 'node_modules/esbuild/lib/main.js'));
// Bundles the content generator for plain node.
await build({
  entryPoints: [path.join(import.meta.dirname, 'generate.ts')],
  outfile: path.join(root, 'node_modules/.cache/content.cjs'),
  bundle: true, platform: 'node', format: 'cjs', alias: { '@': path.join(root, 'src') }, nodePaths: [path.join(root, 'node_modules')], logLevel: 'warning',
});
