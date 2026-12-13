import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (file) => JSON.parse(readFileSync('src/data/' + file + '.json', 'utf8'));
const data = read('aviro-data');
const directory = read('sections');
const ids = new Set(),
  pages = new Set(),
  photos = new Set(),
  categories = new Set();
const file = (p) =>
  assert(p && existsSync('public/' + (/^(goods|spaces)\//.test(p) ? '' : 'assets/') + p), p);
const source = (link) => assert.equal(new URL(link).origin, 'https://viesnicupreces.lv');
file(data.mark);
for (const b of data.buildings) {
  file(b.photo);
  const plan = data.plans[b.plan];
  if (plan.svg) file(plan.svg);
  for (const room of plan.rooms) {
    const r = data.rooms[room];
    file(r.image);
    for (const h of r.hotspots) {
      assert(data.categories[h.category]);
      categories.add(h.category);
    }
  }
}
for (const [id, c] of Object.entries(data.categories)) {
  assert(categories.has(id), id);
  source(c.source);
  assert(
    c.items.some((i) => i.id === c.default),
    id,
  );
  for (const i of c.items) {
    assert(i.name && i.photos.length && !ids.has(i.id) && !pages.has(i.source), i.id);
    source(i.source);
    ids.add(i.id);
    pages.add(i.source);
    assert(i.offer && i.label);
    for (const key of ['gross', 'net', 'oldGross', 'oldNet']) {
      const cents = i.offer[key];
      assert(cents === null || (Number.isSafeInteger(cents) && cents > 0), i.id);
    }
    assert(
      ['В наличии', 'Нет в наличии', 'Под заказ', 'Уточнить наличие', 'Предзаказ'].includes(i.offer.status),
    );
    if (i.offer.oldGross) assert(i.offer.gross && i.offer.oldGross > i.offer.gross);
    assert(!i.scene);
    for (const p of i.photos) {
      file(p);
      photos.add(p);
    }
  }
}
for (const section of directory) for (const [, url] of section.links) source(url);
console.log(
  data.buildings.length,
  'spaces,',
  categories.size,
  'categories,',
  ids.size,
  'products,',
  photos.size,
  'photos',
);

const owners = new Map(), roomOwners = new Set(), spaceIds = new Set();
const claim = (key, owner) => {
  const prior = owners.get(key);
  assert(!prior || prior === owner, `Cross-space duplicate ${key} (${prior}, ${owner})`);
  owners.set(key, owner);
};
const codes = new Set(),
  skus = new Set(),
  seenCategories = new Set();
for (const b of data.buildings) {
  const plan = data.plans[b.plan];
  assert(!spaceIds.has(b.id), b.id);
  spaceIds.add(b.id);
  assert(plan.rooms.length >= 2);
  let count = 0;
  for (const room of plan.rooms) {
    assert(!roomOwners.has(room), room);
    roomOwners.add(room);
    assert(data.rooms[room].hotspots.length, room);
    for (const h of data.rooms[room].hotspots) {
      assert(!seenCategories.has(h.category), h.category);
      seenCategories.add(h.category);
      for (const i of data.categories[h.category].items) {
        const sku = i.specs['Артикул']?.trim().toUpperCase();
        const code = i.specs['Код на сайте AVIRO'];
        assert(sku, i.id);
        if (sku) {
          assert(!skus.has(sku), sku);
          skus.add(sku);
          // The supplier uses /COL-... for colour variants of the same model.
          claim('family:' + sku.split('/COL-')[0], b.id);
          claim('name:' + i.name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), b.id);
          count++;
        }
        assert(code && !codes.has(code), code || i.id);
        codes.add(code);
      }
    }
  }
  console.log(b.title, count);
}
assert.equal(roomOwners.size, Object.keys(data.rooms).length);
assert.equal(ids.size, codes.size);
for (const [id, alias] of Object.entries(read('aliases'))) {
  assert(data.categories[alias.old], id);
  assert(data.categories[alias.category]?.items.some(i => i.id === alias.id), id);
}
console.log(codes.size, 'unique codes,', skus.size, 'known unique SKUs');
