import { priceLine } from '../facets';
import { planOf, building, category, itemOf, room as roomOf } from '../data';
import { go, goBack, toHash, parentOf, replaceSilently, type Route } from '../router';
import { gallery } from '../gallery';

import { el, escapeHtml, icons, toast } from '../utils';
import * as selection from '../selection';
import type { Screen } from '../screen';

export function renderProduct(route: Extract<Route, { name: 'item' }>): Screen {
  const b = building(route.buildingId)!;
  const room = roomOf(route.roomId)!;
  const cat = category(route.categoryId)!;
  const item = itemOf(route.categoryId, route.model)!;
  const colorIds = cat.colors ? Object.keys(cat.colors) : [];
  let color = route.color && cat.colors?.[route.color] ? route.color : (cat.defaultColor ?? colorIds[0]);
  let qty = 1;
  let embroidery = false;
  let note = '';

  const back = parentOf(route);
  const option = cat.options?.[0];

  const node = el(`
    <section class="screen product" aria-label="${escapeHtml(cat.title)}: ${escapeHtml(item.name)}">
      <nav class="crumbs">
        <a class="back" href="${toHash(back)}" aria-label="Назад">${icons.arrowLeft}</a>
        <em>${escapeHtml(room.title)}</em>
        <span>/</span>
        <em>${escapeHtml(cat.title)}</em>
      </nav>
      <div class="product-body">
        <div class="product-visual" data-visual>
        </div>
        <div class="product-info">
          <div class="product-scroll">
          <p class="eyebrow">${escapeHtml(cat.title)}</p>
          <h1 class="title-h2" data-name>${escapeHtml(item.name)}</h1>
          <div class="buy-info">${priceLine(item, true)}${item.note ? `<p class="note-hint">${escapeHtml(item.note)}</p>` : ''}</div>
          <a class="source related" href="${toHash(back)}">${icons.grid} Все варианты (${cat.items.length})</a>
          ${['towels', 'colored'].includes(route.categoryId) ? `<a class="source related" href="#/category/hotel/bathroom/${route.categoryId === 'towels' ? 'colored' : 'towels'}?from=${route.from === 'catalog' ? 'catalog' : 'room'}">${route.categoryId === 'towels' ? 'Цветные полотенца' : 'Белые полотенца'} ${icons.arrowRight}</a>` : ''}
          ${option ? `<a class="source related" data-custom href="#/personalization/embroidery?item=${encodeURIComponent(item.id)}">Примеры вышивки и расчёт ${icons.arrowRight}</a>` : ''}
          <a class="source" data-original href="${escapeHtml(item.source)}" target="_blank" rel="noopener noreferrer">Карточка AVIRO ${icons.arrowRight}</a>
          <a class="source" href="${escapeHtml(cat.source)}" target="_blank" rel="noopener noreferrer">Весь раздел ${icons.arrowRight}</a>
          <dl class="specs" data-specs></dl>
          ${
            cat.colors
              ? `<div class="colors">
                   <span class="label">Цвет <span aria-hidden="true">/</span> <b data-color-title></b></span>
                   <span class="swatches" role="group" aria-label="Цвет">
                     ${colorIds
                       .map(
                         (id) =>
                           `<button type="button" class="swatch" data-color="${id}" title="${escapeHtml(cat.colors![id].title)}" aria-label="${escapeHtml(cat.colors![id].title)}" style="background:${cat.colors![id].fabric}"></button>`,
                       )
                       .join('')}
                   </span>
                 </div>`
              : ''
          }
          ${
            option
              ? `<div class="option-row">
                   <label><input type="checkbox" data-option /> ${escapeHtml(option.title)}</label>
                 </div>
                 <div class="note-field" data-note hidden>
                   <label for="note-input">${escapeHtml(option.noteLabel)}</label>
                   <textarea id="note-input" rows="2" maxlength="300"></textarea>
                   <p class="note-hint">Условия и сроки уточняются отдельно.</p>
                 </div>`
              : ''
          }
          </div>
          <div class="product-actions">
            <div class="qty">
              <button type="button" data-minus aria-label="Меньше">−</button>
              <input type="number" min="1" max="999" step="1" value="1" aria-label="Количество" data-qty />
              <button type="button" data-plus aria-label="Больше">+</button>
            </div>
            <button type="button" class="btn" data-add>Добавить в подборку ${icons.plus}</button>
          </div>
          <div class="added-routes" data-routes hidden>
            <a href="#/selection">Открыть подборку</a>
            <a href="#/${planOf(b.id)!.rooms.length > 1 ? 'plan' : 'building'}/${b.id}">${planOf(b.id)!.rooms.length > 1 ? (b.id === 'hotel' || b.id === 'office' ? 'К комнатам' : 'К зонам') : 'К пространствам'}</a>
          </div>
        </div>
      </div>
    </section>
  `);

  const visual = node.querySelector('[data-visual]') as HTMLElement;
  const specsEl = node.querySelector('[data-specs]') as HTMLElement;
  const nameEl = node.querySelector('[data-name]') as HTMLElement;
  const routesEl = node.querySelector('[data-routes]') as HTMLElement;
  const addBtn = node.querySelector('[data-add]') as HTMLButtonElement;
  const qtyInput = node.querySelector('[data-qty]') as HTMLInputElement;
  const custom = node.querySelector<HTMLAnchorElement>('[data-custom]');
  custom?.addEventListener('click', () => {
    custom.href = toHash({ name: 'personalization', method: 'embroidery', item: item.id, qty });
  });
  const colorTitle = node.querySelector('[data-color-title]') as HTMLElement | null;
  const media = gallery(visual);
  const renderSpecs = () => {
    specsEl.textContent = '';
    for (const [k, v] of Object.entries(item.specs)) {
      specsEl.appendChild(el(`<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`));
    }
    if (cat.compare) {
      const link = el<HTMLButtonElement>(
        `<button type="button" class="compare-link" data-compare>Сравнить ${escapeHtml(cat.title.toLowerCase())} ${icons.arrowRight}</button>`,
      );
      link.addEventListener('click', () =>
        go({
          name: 'compare',
          buildingId: b.id,
          roomId: route.roomId,
          categoryId: route.categoryId,
          model: item.id,
          color,
          from: route.from,
        }),
      );
      const wrap = el('<div style="padding-top:clamp(12px,1.6vw,20px)"></div>');
      wrap.appendChild(link);
      specsEl.appendChild(wrap);
    }
  };

  const syncUrl = () => {
    replaceSilently({
      name: 'item',
      buildingId: b.id,
      roomId: route.roomId,
      categoryId: route.categoryId,
      model: item.id,
      color,
      from: route.from,
    });
  };

  const syncAddState = () => {
    const entry = {
      buildingId: b.id,
      roomId: route.roomId,
      categoryId: route.categoryId,
      itemId: item.id,
      color,
      embroidery,
      note,
    };
    const inList = selection.has(entry);
    addBtn.innerHTML = inList ? `В подборке ${icons.arrowRight}` : `Добавить в подборку ${icons.plus}`;
    routesEl.hidden = !inList;
  };

  const update = (opts: { rebuild?: boolean } = {}) => {
    nameEl.textContent = item.name;
    nameEl.classList.toggle('long', item.name.length > 28);
    for (const btn of Array.from(node.querySelectorAll<HTMLButtonElement>('[data-color]'))) {
      btn.setAttribute('aria-pressed', String(btn.dataset.color === color));
    }
    if (colorTitle && color && cat.colors) colorTitle.textContent = cat.colors[color].title;
    renderSpecs();
    syncAddState();
    syncUrl();
    if (opts.rebuild) media.set(item);
    node.querySelector<HTMLAnchorElement>('[data-original]')!.href = item.source;
    node.setAttribute('aria-label', cat.title + ' · ' + item.name);
  };

  node.addEventListener('click', (ev) => {
    const target = ev.target as HTMLElement;
    if (
      target.closest('a')?.getAttribute('href') === toHash(back) &&
      !ev.ctrlKey &&
      !ev.altKey &&
      !ev.shiftKey &&
      !ev.metaKey
    ) {
      ev.preventDefault();
      goBack(back);
      return;
    }
    const swatch = target.closest<HTMLButtonElement>('[data-color]');
    if (swatch) {
      color = swatch.dataset.color!;
      update();
      return;
    }
  });

  const optionInput = node.querySelector('[data-option]') as HTMLInputElement | null;
  const noteBox = node.querySelector('[data-note]') as HTMLElement | null;
  const noteInput = noteBox?.querySelector('textarea') as HTMLTextAreaElement | null;
  optionInput?.addEventListener('change', () => {
    embroidery = optionInput.checked;
    if (noteBox) noteBox.hidden = !embroidery;
    if (!embroidery) {
      note = '';
      if (noteInput) noteInput.value = '';
    }
    syncAddState();
  });
  noteInput?.addEventListener('input', () => {
    note = noteInput.value;
    syncAddState();
  });

  const setQty = (value: number) => {
    qty = selection.clampQty(value);
    qtyInput.value = String(qty);
  };
  (node.querySelector('[data-minus]') as HTMLButtonElement).addEventListener('click', () => setQty(qty - 1));
  (node.querySelector('[data-plus]') as HTMLButtonElement).addEventListener('click', () => setQty(qty + 1));
  qtyInput.addEventListener('change', () => setQty(Number(qtyInput.value)));

  addBtn.addEventListener('click', () => {
    if (!routesEl.hidden) {
      go({ name: 'selection' });
      return;
    }
    selection.add({
      buildingId: b.id,
      roomId: route.roomId,
      categoryId: route.categoryId,
      itemId: item.id,
      color,
      embroidery,
      note,
      qty,
    });
    syncAddState();
    toast(
      selection.isStorageAvailable() ? 'Добавлено в подборку' : 'Добавлено, но без сохранения в браузере',
    );
  });

  update({ rebuild: true });

  return {
    element: node,
    stageIndex: 3,
    stageLabel: 'Карточка товара',
    focusTarget: addBtn,
    dispose() {
      media.dispose();
    },
  };
}
