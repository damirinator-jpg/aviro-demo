import { asset, catalogOrder, category, itemOf, placementOf, room as roomOf, scene } from '../data';
import { go } from '../router';
import { el, escapeHtml } from '../utils';
import type { Screen } from '../screen';

export function renderCatalog(): Screen {
  const cards = catalogOrder.map((id) => {
    const cat = category(id)!;
    const place = placementOf(id);
    const item = itemOf(id, cat.default)!;
    const poster = (cat.defaultColor && item.posters?.[cat.defaultColor]) || scene(item.scene)?.poster || '';
    const where = place ? roomOf(place.roomId)?.title ?? '' : '';
    return `
      <button type="button" class="catalog-card" data-category="${id}">
        <span class="shot"><img src="${asset(poster)}" alt="" loading="lazy" /></span>
        <span class="name">${escapeHtml(cat.title)}</span>
        <span class="where">${escapeHtml(where)}</span>
      </button>`;
  });

  const node = el(`
    <section class="screen" aria-label="Каталог товаров" style="padding:clamp(16px,2.6vw,34px) 0">
      <p class="eyebrow">Все категории</p>
      <h1 class="title-h2">Каталог товаров</h1>
      <div class="catalog-grid">${cards.join('')}</div>
      <p class="note-hint" style="margin-top:clamp(18px,2.4vw,30px)">
        Категории и характеристики показаны на демонстрационных данных.
      </p>
    </section>
  `);

  node.addEventListener('click', (ev) => {
    const card = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-category]');
    if (!card) return;
    const id = card.dataset.category!;
    const place = placementOf(id);
    if (!place) return;
    go({
      name: 'item',
      buildingId: place.buildingId,
      roomId: place.roomId,
      categoryId: id,
      from: 'catalog',
    });
  });

  return {
    element: node,
    stageIndex: 3,
    stageLabel: 'Каталог',
    focusTarget: node.querySelector<HTMLElement>('[data-category]'),
    dispose() {},
  };
}
