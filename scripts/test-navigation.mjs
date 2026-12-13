import { build } from 'vite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = name => JSON.parse(readFileSync(root + 'src/data/' + name + '.json', 'utf8'));
const data = read('aviro-data');

// Exercise the actual TypeScript modules and JSON imports without a browser or external storage.
async function bundle(entry) {
  const built = await build({
    root,
    configFile: false,
    logLevel: 'error',
    build: {
      write: false,
      lib: { entry: root + 'src/' + entry + '.ts', formats: ['es'], fileName: entry },
    },
  });
  const js = (built[0] ?? built).output.find(chunk => chunk.isEntry).code;
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}

const items = [
  { buildingId: 'hotel', roomId: 'bedroom', categoryId: 'throws', itemId: 'p8fc0fc0625', qty: 4 },
  { buildingId: 'spa', roomId: 'pool', categoryId: 'beach', itemId: 'p8fc0fc0625', qty: 3 },
  { buildingId: 'terrace', roomId: 'patio', categoryId: 'garden', itemId: 'out48792', qty: 9 },
];
const store = new Map([['aviro.selection.v3', JSON.stringify({ version: 3, items })]]);
globalThis.window = {
  localStorage: {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  },
};
const selection = await bundle('selection');
assert.deepEqual(selection.all(), [{ ...items[1], qty: 7 }, items[2]]);
console.log('Selection migration OK');

const { parseHash, parentOf, toHash } = await bundle('router');
const placements = new Map();
let checked = 0;
for (const building of data.buildings) {
  for (const roomId of data.plans[building.plan].rooms) {
    for (const { category } of data.rooms[roomId].hotspots) {
      const prefix = [building.id, roomId, category].join('/');
      placements.set(category, prefix);
      for (const item of data.categories[category].items) {
        for (const from of ['catalog', 'room']) {
          const hash = '#/item/' + prefix + '?model=' + item.id + '&from=' + from;
          const route = parseHash(hash);
          assert.equal(route.name, 'item', hash);
          assert.equal(toHash(route), hash);
          assert.equal(parentOf(route).roomId, roomId);
          checked++;
        }
      }
      for (const other of data.buildings) {
        if (other === building) continue;
        const hash = '#/category/' + [other.id, data.plans[other.plan].rooms[0], category].join('/');
        assert.equal(parseHash(hash).name, 'room', hash);
        checked++;
      }
    }
  }
}

for (const [key, alias] of Object.entries(read('aliases'))) {
  const hash = '#/item/' + placements.get(alias.old) + '?model=' + key;
  const route = parseHash(hash);
  assert.equal(route.name, 'item', hash);
  assert.equal([route.buildingId, route.roomId, route.categoryId].join('/'), placements.get(alias.category));
  assert.equal(route.model, alias.id);
  checked++;
}
console.log(checked, 'routes passed');
