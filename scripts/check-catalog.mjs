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
