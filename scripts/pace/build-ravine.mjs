import * as path from 'node:path';
const root = path.resolve(import.meta.dirname, '../..');
const { build } = await import(path.join(root, 'node_modules/esbuild/lib/main.js'));
// Bundles the woods pace script for plain node; content files require() their icons, which become 0 here.
await build({
  entryPoints: [path.join(import.meta.dirname, 'ravine.ts')], outfile: path.join(root, 'node_modules/.cache/ravine.cjs'),
  bundle: true, platform: 'node', format: 'cjs', alias: { '@': path.join(root, 'src') }, nodePaths: [path.join(root, 'node_modules')], logLevel: 'warning',
  plugins: [{ name: 'assets', setup(b) { b.onLoad({ filter: /\.(png|jpe?g|gif|webp|m4a)$/ }, () => ({ contents: 'module.exports = 0;', loader: 'js' })); } }],
});
