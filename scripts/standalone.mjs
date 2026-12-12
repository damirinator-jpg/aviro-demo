import { build } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createHash } from 'node:crypto';

const { output } = await build({
  build: {
    write: false,
    assetsInlineLimit: 1000000,
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const css = output.find((e) => e.fileName.endsWith('.css')).source;
if (/url\((?!['"]?data:)/.test(css)) throw Error('External CSS asset');
const js = output.find((e) => e.type === 'chunk' && e.isEntry).code;
const data = JSON.parse(await readFile('src/data/aviro-data.json', 'utf8'));
const items = Object.values(data.categories).flatMap((c) => c.items);
const usedScenes = new Set(
  [...items, ...data.buildings, ...Object.values(data.plans)].map((x) => x.scene).filter(Boolean),
);
const files = new Set([
  data.mark,
  ...items.flatMap((i) => i.photos),
  ...data.buildings.map((b) => b.photo),
  ...Object.values(data.rooms).map((r) => r.image),
  ...Object.values(data.plans)
    .map((p) => p.svg)
    .filter(Boolean),
  ...[...usedScenes].flatMap((id) => [data.scenes[id].model, data.scenes[id].poster]),
]);
const map = {},
  blobs = [],
  seen = new Map();
const types = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.glb': 'model/gltf-binary',
  '.svg': 'image/svg+xml',
};
for (const path of files) {
  const b = await readFile('public/' + (/^(goods|spaces)\//.test(path) ? '' : 'assets/') + path);
  const digest = createHash('sha256').update(b).digest('hex');
  if (!seen.has(digest)) {
    seen.set(digest, blobs.length);
    blobs.push([types[extname(path)], b.toString('base64')]);
  }
  map[path] = seen.get(digest);
}
const loader = `(()=>{const ids=${JSON.stringify(map)},data=${JSON.stringify(blobs)},cache={};
globalThis.__aviroAsset=path=>{
 const i=ids[path];
 if(i===undefined) throw new Error('Missing asset '+path);
 if(!cache[i]){
  const [type,str]=data[i], raw=atob(str), buf=new Uint8Array(raw.length);
  for(let n=0;n<raw.length;n++)buf[n]=raw.charCodeAt(n);
  cache[i]=URL.createObjectURL(new Blob([buf],{type})); data[i]=null;
 }
 return cache[i];
}})();`;
const html = (await readFile('index.html', 'utf8'))
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    /<script type="module"[^>]+><\/script>/,
    () =>
      '<script>' +
      loader +
      '</script><script type="module">' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>',
  );
await writeFile(process.argv[2] || 'AVIRO-preview.html', html);
console.log(items.length, 'items,', files.size, 'assets,', blobs.length, 'unique binaries');
