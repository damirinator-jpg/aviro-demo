import { asset, category, room, building, type Item } from '../data';
import { go, goBack, parentOf, toHash, type Route } from '../router';
import { el, icons, escapeHtml as e } from '../utils';
import {
  discount,
  priceLine,
  facets,
  property,
  matches,
  result,
  initial,
  stock,
  sale,
  amount,
  type Query,
} from '../facets';
import { renderRoom } from './room';
import { renderCatalog } from './catalog';
import * as sel from '../selection';
import type { Screen } from '../screen';

type CategoryRoute = Extract<Route, { name: 'category' }>;
const memory = new Map<
  string,
  { query: Query; top: number; side: number; opened: Set<string>; focus: string }
>();
const filterIcon =
  '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 7h5m5 0h10M2 17h10m5 0h5"/><circle cx="9.5" cy="7" r="2.5"/><circle cx="14.5" cy="17" r="2.5"/></svg>';
const searchIcon =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>';
const swatch: Record<string, string> = {
  'винтажный коричневый': '#825944',
  горчичный: '#c49832',
  изумрудный: '#27634f',
  коньячный: '#9a552b',
  'рыже-коричневый': '#9f4f32',
  'космический серый': '#585b60',
  'слоновая кость': '#eee9d9',
  титан: '#aaa7a1',
  табачный: '#765033',
  жемчужный: '#e5e0dc',
  верблюжий: '#c49d72',
  хром: '#c5c6c7',
  'серо-коричневый': '#8c7967',
  натуральный: '#d7c7ae',
  белый: '#fff',
  серый: '#939497',
  чёрный: '#27282a',
  бежевый: '#dfcdb9',
  коричневый: '#865539',
  'тёмно-серый': '#494850',
  бордовый: '#7c3442',
  зелёный: '#5c8669',
  синий: '#35568e',
  красный: '#b64437',
  жёлтый: '#eec542',
  серебряный: '#ccc',
  карамельный: '#ac784b',
  песочный: '#e0cba1',
  голубой: '#a2cde1',
};
function summary(item: Item) {
  const s = item.specs;
  if (s['Рисунок']) return s['Рисунок'];
  if (s['Спальное место']) return s['Спальное место'] + (s['Толщина'] ? ' · высота ' + s['Толщина'] : '');
  return [
    'Спальное место',
    'Размер',
    'Цвет',
    'Плотность',
    'Высота сиденья',
    'Мощность',
    'Объём',
    'Вес',
    'Материал',
    'Упаковка',
    'Артикул',
    'Код на сайте AVIRO',
  ]
    .map((k) => s[k])
    .filter((x) => x && x.length < 42 && !item.label.includes(x))
    .slice(0, 2)
    .join(' · ');
}

export function renderChooser(route: CategoryRoute): Screen {
  const { buildingId, roomId, categoryId, from } = route;
  const cat = category(categoryId)!,
    items = cat.items,
    groups = facets(categoryId, items);
  const back = parentOf(route);
  const bg = from === 'catalog' ? renderCatalog() : renderRoom({ name: 'room', buildingId, roomId });
  const key = toHash(route);
  const state = memory.get(key) ?? {
    query: initial(),
    top: 0,
    side: 0,
    opened: new Set(groups.slice(0, 4).map((g) => g.key)),
    focus: '',
  };
  memory.set(key, state);
  let q = state.query;
  const priced = items.filter((i) => i.offer.gross !== null);
  const hasSale = items.some((i) => discount(i));
  const common = ['Наличие', 'Толщина', 'Жёсткость', 'Технология']
    .filter((k) => property(items[0], k) && items.every((i) => property(i, k) === property(items[0], k)))
    .map((k) => k + ' · ' + property(items[0], k));
  const dialog = el<HTMLDialogElement>(`<dialog class="chooser" aria-labelledby="chooser-title">
 <div class="picker">
  <header class="picker-head">
    <div><p class="trail">${from === 'catalog' ? 'Каталог товаров' : e(building(buildingId)!.title) + ' &nbsp; / &nbsp; ' + e(room(roomId)!.title)}</p>
    <h1 id="chooser-title">${e(cat.title)}</h1></div>
    <label class="picker-search">${searchIcon}<input type="search" aria-label="Поиск в категории" placeholder="Название, размер, код"></label>
    <button class="dismiss" autofocus aria-label="Закрыть выбор товаров">${icons.close}</button>
  </header>
  <div class="picker-content">
   <aside class="filters" aria-label="Фильтры">
    <div class="facet-top"><strong>${filterIcon} Фильтры</strong><button class="clear" data-clear>Сбросить</button></div>
    <div class="facet-scroll">
    ${
      priced.length
        ? `<details open class="prices"><summary>Цена, €</summary>
     <div class="range"><label>От<input type="number" step="0.01" min="0" inputmode="decimal" data-money="min"></label>
     <label>До<input type="number" step="0.01" min="0" inputmode="decimal" data-money="max"></label></div>
     <div class="tax"><button data-basis="gross">С НДС</button><button data-basis="net">Без НДС</button></div></details>`
        : '<p class="no-price">Цены по запросу</p>'
    }
    ${groups
      .map(
        (g, j) => `<details data-facet="${j}" ${state.opened.has(g.key) ? 'open' : ''}>
      <summary>${e(g.key)} <span class="selected-count"></span></summary>
      ${g.values
        .map(
          (v, k) => `<label class="choice"><input type="checkbox" data-g="${j}" data-v="${k}">
      ${g.key === 'Цвет' && swatch[v.toLowerCase()] ? `<i style="background:${swatch[v.toLowerCase()]}"></i>` : ''}<span>${e(v)}</span><small></small></label>`,
        )
        .join('')}
     </details>`,
      )
      .join('')}
    ${common.length ? `<div class="fixed-specs"><b>Общие параметры</b>${common.map((x) => `<p>${e(x)}</p>`).join('')}</div>` : ''}
    </div>
    <button class="mobile-apply btn"></button>
   </aside>
   <div class="results">
     <div class="result-top">
       <button class="mobile-filter">${filterIcon} Фильтры <span></span></button>
       <span class="matches" aria-live="polite"></span>
       <select aria-label="Сортировка"><option value="default">По умолчанию</option>
       ${priced.length ? '<option value="asc">Сначала дешевле</option><option value="desc">Сначала дороже</option>' : ''}
       <option value="title">По названию</option><option value="stock">Сначала в наличии</option>
       ${hasSale ? '<option value="sale">По скидке</option>' : ''}</select>
     </div>
     <div class="p-scroll"><div class="tags"></div><div class="tiles" data-count="${items.length}"></div>
     <p class="updated">Данные AVIRO на ${e(items[0].checked || '12.12.2026')} · <a target="_blank" rel="noopener noreferrer" href="${e(cat.source)}">Раздел поставщика ↗</a></p></div>
   </div>
  </div>
 </div></dialog>`);
  bg.element.append(dialog);
  const one = <T extends HTMLElement = HTMLElement>(s: string) => dialog.querySelector<T>(s)!;
  const search = one<HTMLInputElement>('input[type=search]'),
    sort = one<HTMLSelectElement>('select'),
    scroll = one('.p-scroll'),
    side = one('.facet-scroll'),
    tiles = one('.tiles'),
    tags = one('.tags');
  const checks = [...dialog.querySelectorAll<HTMLInputElement>('[data-g]')],
    ranges = [...dialog.querySelectorAll<HTMLInputElement>('[data-money]')];
  const entry = (i: Item) => ({ buildingId, roomId, categoryId, itemId: i.id });
  function tile(i: Item) {
    const href = toHash({ name: 'item', buildingId, roomId, categoryId, model: i.id, from });
    const saved = sel.has(entry(i)),
      pct = discount(i);
    return `<article class="tile"><a href="${href}" data-view="${i.id}" aria-label="${e(i.name)}">
   <div class="tile-img"><img src="${asset(i.photos[0])}" loading="lazy" alt="">${pct ? `<span class="reduction">−${pct}%</span>` : ''}</div>
   <div class="tile-copy"><strong>${e(i.label)}</strong><span>${e(summary(i))}</span></div>
   ${priceLine(i, false, q.basis)}</a>
   <button class="save-item" data-save="${i.id}" aria-label="${saved ? 'Открыть подборку' : 'Добавить в подборку'} · ${e(i.name)}" aria-pressed="${saved}">${icons.bookmark}</button></article>`;
  }
  const moneyKey = (x: HTMLInputElement) => x.dataset.money as 'min' | 'max';
  function sync() {
    search.value = q.q;
    sort.value = q.sort;
    ranges.forEach((x) => {
      x.value = q[moneyKey(x)];
      const vals = priced.map((i) => i.offer[q.basis]).filter((n): n is number => n !== null);
      x.placeholder = vals.length
        ? String((moneyKey(x) === 'min' ? Math.min(...vals) : Math.max(...vals)) / 100)
        : '';
    });
  }
  function render() {
    const list = result(items, q),
      min = amount(q.min),
      max = amount(q.max);
    const invalid =
      (min !== null && max !== null && min > max) ||
      [min, max].some((x) => x !== null && (!Number.isFinite(x) || x < 0));
    const buttons: string[] = [];
    if (q.q) buttons.push(`<button data-remove-q>${e(q.q)} ${icons.close}</button>`);
    if (q.min || q.max)
      buttons.push(
        `<button data-remove-price>${q.min ? 'от ' + e(q.min) : ''} ${q.max ? 'до ' + e(q.max) : ''} € ${icons.close}</button>`,
      );
    dialog
      .querySelectorAll<HTMLElement>('[data-basis]')
      .forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.basis === q.basis)));
    const byGroup = groups.map(({ key }, j) => {
      const count = q.terms[key]?.length || 0;
      one(`[data-facet="${j}"] .selected-count`).textContent = count ? String(count) : '';
      return items.filter((i) => matches(i, q, key));
    });
    checks.forEach((x) => {
      const j = Number(x.dataset.g),
        g = groups[j],
        v = g.values[Number(x.dataset.v)];
      const n = byGroup[j].filter((i) => property(i, g.key) === v).length;
      x.checked = q.terms[g.key]?.includes(v) ?? false;
      x.disabled = !n && !x.checked;
      x.parentElement!.querySelector('small')!.textContent = String(n);
      if (x.checked)
        buttons.push(
          `<button data-uncheck="${j}/${x.dataset.v}">${[stock, sale].includes(g.key) ? '' : e(g.key) + ' · '}${e(v)} ${icons.close}</button>`,
        );
    });
    tags.innerHTML = buttons.join('');
    one('.mobile-filter span').textContent = buttons.length ? String(buttons.length) : '';
    one<HTMLButtonElement>('.clear').disabled = !buttons.length;
    const n = invalid ? 0 : list.length;
    one('.matches').textContent = `${n} из ${items.length}`;
    one('.mobile-apply').textContent = `Показать товары (${n})`;
    tiles.innerHTML = n
      ? list.map(tile).join('')
      : `<div class="none-found"><h2>${invalid ? 'Проверьте диапазон цен' : 'Нет подходящих товаров'}</h2><p>${invalid ? 'Укажите неотрицательные цены от меньшей к большей.' : 'Уберите одно из условий или измените поиск.'}</p><button class="btn" data-clear>Сбросить фильтры</button></div>`;
    scroll.scrollTop = 0;
  }
  function toggleFilters(open: boolean) {
    dialog.classList.toggle('editing', open);
    one('.results').inert = open;
    one('.picker-head').inert = open;
    one(open ? '.mobile-apply' : '.mobile-filter').focus();
  }
  function leave() {
    if (dialog.classList.contains('editing')) toggleFilters(false);
    else goBack(back);
  }
  dialog.addEventListener('cancel', (ev) => {
    ev.preventDefault();
    leave();
  });
  dialog.addEventListener('input', (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t === search) q.q = search.value;
    else if (t.dataset.money) q[moneyKey(t)] = t.value;
    else if (t.dataset.g !== undefined) {
      const g = groups[Number(t.dataset.g)],
        v = g.values[Number(t.dataset.v)];
      const set = new Set(q.terms[g.key] || []);
      if (t.checked) set.add(v);
      else set.delete(v);
      q.terms[g.key] = [...set];
    } else return;
    render();
  });
  sort.onchange = () => {
    q.sort = sort.value;
    render();
  };
  dialog.addEventListener('click', (ev) => {
    const target = ev.target as Element;
    const link = target.closest<HTMLElement>('[data-view]');
    if (link) {
      state.focus = link.dataset.view!;
      if (ev instanceof MouseEvent && !ev.altKey && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey) {
        ev.preventDefault();
        go({ name: 'item', buildingId, roomId, categoryId, model: state.focus, from });
      }
    }
    const btn = target.closest('button');
    if (target === dialog || btn?.matches('.dismiss')) return leave();
    if (!btn) return;
    if (btn.matches('.mobile-filter,.mobile-apply')) return toggleFilters(btn.matches('.mobile-filter'));
    const a = btn.dataset;
    if (a.save) {
      const item = items.find((i) => i.id === a.save)!;
      if (sel.has(entry(item))) return go({ name: 'selection' });
      sel.add({ ...entry(item), qty: 1 });
      btn.setAttribute('aria-pressed', 'true');
      btn.setAttribute('aria-label', 'Открыть подборку · ' + item.name);
      btn.title = 'В подборке';
      one('.matches').textContent = 'Добавлено · ' + tiles.children.length + ' из ' + items.length;
      return;
    }
    if (a.basis) {
      q.basis = a.basis === 'net' ? 'net' : 'gross';
      q.min = q.max = '';
    }
    if ('clear' in a) q = state.query = { ...initial(), sort: q.sort, basis: q.basis };
    if ('removeQ' in a) q.q = '';
    if ('removePrice' in a) q.min = q.max = '';
    if (a.uncheck) {
      const [j, k] = a.uncheck.split('/').map(Number),
        g = groups[j];
      q.terms[g.key] = q.terms[g.key].filter((x) => x !== g.values[k]);
    }
    sync();
    render();
  });
  const mq = matchMedia('(max-width:760px)');
  function resize() {
    if (!mq.matches && dialog.classList.contains('editing')) toggleFilters(false);
  }
  mq.addEventListener('change', resize);
  sync();
  render();
  // Mount the native top layer as soon as the router has inserted this screen.
  queueMicrotask(() => {
    if (!dialog.isConnected) return;
    dialog.showModal();
    scroll.scrollTop = state.top;
    side.scrollTop = state.side;
    const last = state.focus ? dialog.querySelector<HTMLElement>(`[data-view="${state.focus}"]`) : null;
    (last || one('.dismiss')).focus({ preventScroll: true });
  });
  return {
    element: bg.element,
    stageLabel: cat.title,
    stageIndex: 3,
    dispose() {
      mq.removeEventListener('change', resize);
      state.top = scroll.scrollTop;
      state.side = side.scrollTop;
      state.opened = new Set(
        groups.filter((_, j) => one<HTMLDetailsElement>(`[data-facet="${j}"]`).open).map((g) => g.key),
      );
      dialog.close();
      bg.dispose();
    },
  };
}
