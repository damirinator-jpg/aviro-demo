import { asset, data, catalogOrder, category, itemOf, placementOf } from '../data';
import { go } from '../router';
import { el, escapeHtml as esc, icons } from '../utils';
import sections from '../data/sections.json';
import type { Screen } from '../screen';

const services: Record<string, string> = {
  gravyura: 'engraving',
  pechaty: 'print',
  vishivka: 'embroidery',
  'tekstilynie-birki': 'labels',
};
let space = '',
  query = '',
  offset = 0;
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/([0-9])\s*[xх×]\s*/g, '$1x')
    .trim();
let refreshPreset: (() => void) | undefined;
/** Применять выбор из меню и тогда, когда каталог уже открыт. */
export function presetCatalog(spaceId: string, text = ''): void {
  space = data.buildings.some((b) => b.id === spaceId) ? spaceId : '';
  query = text;
  offset = 0;
  refreshPreset?.();
}

export function renderCatalog(): Screen {
  const node = el(`<section class="screen directory" aria-label="Каталог товаров">
    <div class="dir-head"><h1 class="title-plan">Каталог товаров</h1>
    <input type="search" aria-label="Поиск по каталогу" placeholder="Товар, размер, код или артикул" />
    </div>
    <div class="dir-tools">
      <div class="tabs">${[{ id: '', title: 'Все' }, ...data.buildings].map((x) => `<button data-space="${x.id}">${esc(x.title)}</button>`).join('')}</div>
      <button data-all>Все разделы AVIRO ${icons.arrowRight}</button>
    </div>
    <div class="dir-scroll">
      <p class="dir-count" aria-live="polite"></p>
      <div class="catalog-grid"></div>
      <div class="official"><h2>Разделы AVIRO</h2>
      <p>Персонализация доступна здесь. Ссылки со стрелкой ↗ открывают каталог поставщика.</p>
      <div data-links></div></div>
    </div></section>`);
  const input = node.querySelector('input')!;
  const grid = node.querySelector<HTMLElement>('.catalog-grid')!;
  const scroll = node.querySelector<HTMLElement>('.dir-scroll')!;
  input.value = query;
  const draw = () => {
    const q = norm(query);
    const matches = (s: string) => q.split(/\s+/).every((t) => norm(s).includes(t));
    const cards: string[] = [];
    let total = 0;
    for (const id of catalogOrder) {
      const cat = category(id)!,
        place = placementOf(id)!;
      if (space && space !== place.buildingId) continue;
      const results = q
        ? cat.items.filter((i) => matches([cat.title, i.name, ...Object.values(i.specs)].join(' ')))
        : cat.items;
      total += results.length;
      for (const item of q ? results : [itemOf(id, cat.default)!]) {
        cards.push(`<button class="catalog-card" data-category="${id}" data-sku="${item.id}">
          <span class="shot"><img src="${asset(item.photos[0])}" alt="" loading="lazy"></span>
          <span class="name">${esc(q ? item.name : cat.title)}</span>
          <span class="where">${esc(q ? cat.title : data.rooms[place.roomId].title)} · ${q ? 'К товару' : results.length + ' поз.'}</span>
        </button>`);
      }
    }
    node
      .querySelectorAll<HTMLElement>('[data-space]')
      .forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.space === space)));
    grid.innerHTML = cards.join('');
    node.querySelector('.dir-count')!.textContent = total
      ? `${q ? 'Найдено' : 'В демоверсии'} · ${total} поз. ${q ? '' : ' / ' + cards.length + ' катег.'}`
      : 'Товары не найдены. Измените запрос или выберите другое пространство.';
    // Supplier links span the whole catalogue. A space shows its own assortment only.
    node.querySelector<HTMLElement>('.official')!.hidden = !!space;
    node.querySelector('[data-links]')!.innerHTML =
      sections
        .map((section) => {
          const links = section.links.filter(([s]) =>
            matches(
              section.title +
                ' ' +
                s +
                (s === 'Текстильные бирки' ? ' эмблемы' : s === 'Гравюра' ? ' гравировка' : ''),
            ),
          );
          if (!links.length) return '';
          return `<details ${q ? 'open' : ''}><summary>${esc(section.title)} (${links.length})</summary>${links.map(([name, url]) => (section.title === 'Персонализация' && services[url.split('/').pop()!] ? `<a href="#/personalization/${services[url.split('/').pop()!]}">${name === 'Текстильные бирки' ? 'Бирки и эмблемы' : name === 'Гравюра' ? 'Гравировка' : esc(name)} →</a>` : `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(name)} ↗</a>`)).join('')}</details>`;
        })
        .join('') ||
      '<a href="https://viesnicupreces.lv/ru" target="_blank" rel="noopener noreferrer">Перейти на сайт AVIRO ↗</a>';
    scroll.scrollTop = 0;
  };
  const refresh = () => {
    input.value = query;
    draw();
  };
  refreshPreset = refresh;
  input.addEventListener('input', () => {
    query = input.value;
    draw();
  });
  node.addEventListener('click', (ev) => {
    const btn = (ev.target as Element).closest('button');
    if (!btn) return;
    const { category: id, space: filter, sku } = btn.dataset;
    if (filter !== undefined) {
      space = filter;
      draw();
      return;
    }
    if (btn.hasAttribute('data-all')) {
      query = input.value = '';
      space = '';
      draw();
      node.querySelector('.official')!.scrollIntoView({ block: 'start' });
      return;
    }
    if (id)
      go(
        query.trim()
          ? { name: 'item', ...placementOf(id)!, categoryId: id, model: sku, from: 'catalog' }
          : { name: 'category', ...placementOf(id)!, categoryId: id, from: 'catalog' },
      );
  });
  draw();
  const raf = requestAnimationFrame(() => {
    scroll.scrollTop = offset;
  });
  return {
    element: node,
    stageIndex: 3,
    stageLabel: 'Каталог',
    focusTarget: input,
    dispose() {
      if (refreshPreset === refresh) refreshPreset = undefined;
      cancelAnimationFrame(raf);
      offset = scroll.scrollTop;
    },
  };
}
