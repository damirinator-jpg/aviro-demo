import type { Item } from './data';
import { escapeHtml as e } from './utils';

export const stock = 'Наличие',
  sale = 'Скидки',
  ask = 'Условия цены';
export const inStock = 'В наличии';
export type Basis = 'gross' | 'net';
export type Query = {
  terms: Record<string, string[]>;
  min: string;
  max: string;
  q: string;
  sort: string;
  basis: Basis;
};
export const initial = (): Query => ({ terms: {}, min: '', max: '', q: '', sort: 'default', basis: 'gross' });
const number = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'EUR' });
export const money = (cents: number) => number.format(cents / 100);
export function discount(i: Item) {
  const { gross, oldGross } = i.offer;
  return gross && oldGross && gross < oldGross ? Math.round((1 - gross / oldGross) * 100) : 0;
}
export function priceLine(item: Item, detail = false, basis: Basis = 'gross') {
  const o = item.offer,
    price = o[basis],
    other = basis === 'gross' ? o.net : o.gross;
  const old = basis === 'gross' ? o.oldGross : o.oldNet;
  const label = basis === 'gross' ? 'с НДС' : 'без НДС';
  const pct = discount(item);
  return `<div class="quote"><div class="cost"><strong>${price ? money(price) : 'Цена по запросу'}</strong>
 ${pct && old ? `<del>${money(old)}</del>` : ''}${detail && pct ? `<span class="reduction">−${pct}%</span>` : ''}</div>
 ${price ? `<small>${label}${other ? ' · ' + money(other) + (basis === 'gross' ? ' без НДС' : ' с НДС') : ''}</small>` : ''}
 <span class="availability ${o.status === inStock ? 'yes' : ''}">${e(o.status)}</span>
 ${detail ? `<small>По данным каталога AVIRO от ${item.checked || '12.12.2026'}. Перед заказом уточните цену и наличие.</small>` : ''}</div>`;
}
const base = [
  'Размер',
  'Цвет',
  'Материал',
  'Состав',
  'Плотность',
  'Наполнение',
  'Вес',
  'Технология',
  'Толщина',
  'Объём',
  'Мощность',
  'Серия',
  'Тип продукта',
  'Класс продукции',
];
const profiles: [string, string[]][] = [
  [
    'mattresses',
    [
      'Спальное место',
      'Толщина',
      'Жёсткость',
      'Технология',
      'Тип пружин',
      'Максимальная нагрузка',
      'Чехол',
      'Наполнение',
      'Состав',
    ],
  ],
  [
    'pillows duvets',
    ['Размер', 'Наполнение', 'Плотность', 'Вес наполнителя', 'Состав', 'Серия', 'Обработка края'],
  ],
  [
    'chairs conference seats desks',
    [
      'Цвет',
      'Материал',
      'Высота сиденья',
      'Нагрузка',
      'Материал ножек',
      'Подлокотники',
      'Штабелирование',
      'Размер',
      'Вес',
      'Серия',
    ],
  ],
  [
    'towels colored mats soft beach robes linen flax throws napkins fiesta cloth kitchen',
    ['Размер', 'Цвет', 'Плотность', 'Состав', 'Ткань', 'Дизайн', 'Обработка края', 'Серия'],
  ],
  [
    'dryers hands lamps bars kettles machines',
    ['Мощность', 'Объём', 'Ёмкость', 'Монтаж', 'Цвет', 'Материал', 'Давление', 'Вес', 'Размер'],
  ],
  ['care body capsules paper-towels', ['Тип продукта', 'Объём', 'Вес', 'Упаковка', 'Серия']],
  [
    'chefs aprons ties slippers gloves',
    ['Размер', 'Цвет', 'Состав', 'Материал', 'Рукава', 'Тип носка', 'Толщина подошвы', 'Длина'],
  ],
  [
    'cutlery trays paper reception mirrors hangers',
    ['Тип продукта', 'Серия', 'Материал', 'Размер', 'Цвет', 'Стержень', 'Дизайн'],
  ],
];
export function property(i: Item, k: string): string {
  if (k === stock) return i.offer.status;
  if (k === sale) return discount(i) ? 'Со скидкой' : '';
  if (k === ask) return i.offer.gross ? 'С указанной ценой' : 'По запросу';
  return i.specs[k] || '';
}
export const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
export function facets(id: string, items: Item[]) {
  const keys = [
    ...new Set([
      stock,
      sale,
      ask,
      ...(profiles.find(([ids]) => ids.split(' ').includes(id))?.[1] || []),
      ...base,
      ...items.flatMap((i) => Object.keys(i.specs)),
    ]),
  ];
  return keys
    .filter(
      (k) =>
        !(id === 'mattresses' && k === 'Размер') &&
        !/Артикул|Код на сайте|Размер коробки|Штрихкод|^Модель$|^Описание$|^Ссылка/i.test(k),
    )
    .map((key) => ({
      key,
      values: [...new Set(items.map((i) => property(i, key)).filter(Boolean))].sort((a, b) =>
        collator.compare(a, b),
      ),
    }))
    .filter(
      ({ key, values }) =>
        values.length && (key === sale || values.length > 1 || items.some((i) => !property(i, key))),
    );
}
function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/(\d)\s*[хx×]\s*(?=\d)/g, '$1x')
    .trim();
}
export function amount(v: string) {
  return v.trim() === '' ? null : Math.round(Number(v.replace(',', '.')) * 100);
}
export function matches(i: Item, q: Query, skip = '') {
  const terms = norm(q.q).split(/\s+/);
  if (q.q) {
    const hay = norm([i.name, i.label, ...Object.values(i.specs)].join(' '));
    if (!terms.every((t) => hay.includes(t))) return false;
  }
  const min = amount(q.min),
    max = amount(q.max),
    price = i.offer[q.basis];
  if ((min !== null && (price === null || price < min)) || (max !== null && (price === null || price > max)))
    return false;
  return Object.entries(q.terms).every(
    ([k, arr]) => k === skip || !arr.length || arr.includes(property(i, k)),
  );
}
export function result(items: Item[], q: Query) {
  const filtered = items.filter((i) => matches(i, q));
  return filtered.sort((a, b) => {
    const x = a.offer[q.basis],
      y = b.offer[q.basis];
    switch (q.sort) {
      case 'asc':
      case 'desc':
        return x === null ? Number(y !== null) : y === null ? -1 : q.sort === 'asc' ? x - y : y - x;
      case 'title':
        return collator.compare(a.name, b.name);
      case 'sale':
        return discount(b) - discount(a);
      case 'stock':
        return Number(b.offer.status === inStock) - Number(a.offer.status === inStock);
      default:
        return 0;
    }
  });
}
