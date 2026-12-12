import { asset, building, category, itemOf, room as roomOf, scene } from '../data';
import { go, type Route } from '../router';
import { el, escapeHtml, icons } from '../utils';
import type { Screen } from '../screen';

export function renderCompare(route: Extract<Route, { name: 'compare' }>): Screen {
  const b = building(route.buildingId)!;
  const room = roomOf(route.roomId)!;
  const cat = category(route.categoryId)!;
  const current = itemOf(route.categoryId, route.model)!;

  // одинаковый порядок строк для всех вариантов
  const rows: string[] = [];
  for (const item of cat.items) {
    for (const key of Object.keys(item.specs)) if (!rows.includes(key)) rows.push(key);
  }

  const node = el(`
    <section class="screen comparison" aria-label="Сравнение моделей">
      <nav class="crumbs" style="padding-top:clamp(12px,2vw,24px)">
        <a class="back" href="#/item/${b.id}/${route.roomId}/${route.categoryId}?model=${current.id}${route.from ? `&from=${route.from}` : ''}" aria-label="Назад к карточке">${icons.arrowLeft}</a>
        <em>${escapeHtml(room.title)}</em>
        <span>/</span>
        <em>${escapeHtml(cat.title)}</em>
      </nav>
      <h1 class="title-plan" style="margin-top:clamp(16px,2.6vw,34px)">Сравнение моделей</h1>
      <div class="compare-wrap">
        <table class="compare-table">
          <caption class="sr-only">Сравнение вариантов категории ${escapeHtml(cat.title)}</caption>
          <thead>
            <tr>
              <th scope="col" class="row-label"><span class="sr-only">Параметр</span></th>
              ${cat.items
                .map((i) => {
                  const poster = i.photos[0] ?? scene(i.scene)?.poster ?? '';
                  return `<th scope="col">
                    <img src="${asset(poster)}" alt="${escapeHtml(i.name)}" loading="lazy" />
                    <div class="model-name">${escapeHtml(i.name)}</div>
                  </th>`;
                })
                .join('')}
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (key) => `<tr>
                  <th scope="row" class="row-label">${escapeHtml(key)}</th>
                  ${cat.items.map((i) => `<td>${escapeHtml(i.specs[key] ?? '—')}</td>`).join('')}
                </tr>`,
              )
              .join('')}
            <tr>
              <th scope="row" class="row-label"></th>
              ${cat.items
                .map(
                  (i) =>
                    `<td class="pick"><button type="button" class="btn ${i.id === current.id ? '' : 'btn--ghost'}" data-pick="${i.id}" style="justify-content:center">Выбрать</button></td>`,
                )
                .join('')}
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  `);

  node.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-pick]');
    if (!btn) return;
    go({
      name: 'item',
      buildingId: b.id,
      roomId: route.roomId,
      categoryId: route.categoryId,
      model: btn.dataset.pick,
      color: route.color,
      from: route.from,
    });
  });

  return {
    element: node,
    stageIndex: 3,
    stageLabel: 'Сравнение',
    focusTarget: node.querySelector<HTMLElement>('[data-pick]'),
    dispose() {},
  };
}
