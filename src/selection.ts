import { canonical, placementOf, category, data, itemOf, room } from './data';

export interface SelectionEntry {
  buildingId: string;
  roomId: string;
  categoryId: string;
  itemId: string;
  color?: string;
  embroidery?: boolean;
  note?: string;
  qty: number;
}

const STORAGE_KEY = 'aviro.selection.v3';
const STORAGE_VERSION = 3;

type Listener = (entries: SelectionEntry[]) => void;

let entries: SelectionEntry[] = [];
let storageOk = true;
const listeners = new Set<Listener>();

export function keyOf(e: Omit<SelectionEntry, 'qty'>): string {
  return [
    e.buildingId,
    e.roomId,
    e.categoryId,
    e.itemId,
    e.color ?? '',
    e.embroidery ? '1' : '0',
    (e.note ?? '').trim(),
  ].join('|');
}

function storage(): Storage | null {
  try {
    const s = window.localStorage;
    const probe = '__aviro_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

function load(): void {
  const s = storage();
  if (!s) {
    storageOk = false;
    return;
  }
  try {
    const parsed = JSON.parse(s.getItem(STORAGE_KEY) ?? 'null');
    if (!parsed || parsed.version !== STORAGE_VERSION || !Array.isArray(parsed.items)) return;
    const merged = new Map<string, SelectionEntry>();
    for (const entry of parsed.items) {
      if (!entry) continue;
      const ids = canonical(entry.categoryId, entry.itemId);
      const placement = placementOf(ids.categoryId);
      if (!placement || placementOf(entry.categoryId)?.buildingId !== entry.buildingId) continue;
      const e = { ...entry, ...ids, ...placement };
      if (!isValid(e)) continue;
      const key = keyOf(e);
      e.qty = clampQty(clampQty(e.qty) + (merged.get(key)?.qty || 0));
      merged.set(key, e);
    }
    entries = Array.from(merged.values());
  } catch {
    entries = [];
  }
}

function isValid(e: SelectionEntry): boolean {
  if (!e || typeof e !== 'object') return false;
  if (!data.rooms[e.roomId] || !data.categories[e.categoryId]) return false;
  const cat = category(e.categoryId);
  if (!cat || !cat.items.some((i) => i.id === e.itemId)) return false;
  if (e.color && !(cat.colors && cat.colors[e.color])) return false;
  return true;
}

function save(): void {
  const s = storage();
  if (!s) {
    storageOk = false;
    return;
  }
  try {
    s.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, items: entries }));
    storageOk = true;
  } catch {
    storageOk = false;
  }
}

function emit(): void {
  for (const l of listeners) l(entries);
}

export function clampQty(n: number): number {
  const v = Math.floor(Number(n));
  if (!Number.isFinite(v) || v < 1) return 1;
  return Math.min(v, 999);
}

export function subscribe(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function all(): SelectionEntry[] {
  return entries.slice();
}

export function positions(): number {
  return entries.length;
}

export function totalItems(): number {
  return entries.reduce((sum, e) => sum + e.qty, 0);
}

export function isStorageAvailable(): boolean {
  return storageOk;
}

export function add(entry: SelectionEntry): void {
  const key = keyOf(entry);
  const found = entries.find((e) => keyOf(e) === key);
  if (found) found.qty = clampQty(found.qty + entry.qty);
  else entries.push({ ...entry, qty: clampQty(entry.qty) });
  save();
  emit();
}

export function has(entry: Omit<SelectionEntry, 'qty'>): boolean {
  const key = keyOf(entry);
  return entries.some((e) => keyOf(e) === key);
}

export function qtyOf(entry: Omit<SelectionEntry, 'qty'>): number {
  const key = keyOf(entry);
  return entries.find((e) => keyOf(e) === key)?.qty ?? 0;
}

export function setQty(key: string, qty: number): void {
  const found = entries.find((e) => keyOf(e) === key);
  if (!found) return;
  found.qty = clampQty(qty);
  save();
  emit();
}

export function remove(key: string): void {
  entries = entries.filter((e) => keyOf(e) !== key);
  save();
  emit();
}

/** Группировка по помещениям в порядке зданий и планов. */
export function grouped(): { roomId: string; title: string; items: SelectionEntry[] }[] {
  const order: string[] = [];
  for (const b of data.buildings) {
    const plan = data.plans[b.plan];
    if (plan) order.push(...plan.rooms);
  }
  const groups: { roomId: string; title: string; items: SelectionEntry[] }[] = [];
  for (const roomId of order) {
    const items = entries.filter((e) => e.roomId === roomId);
    if (items.length) groups.push({ roomId, title: room(roomId)?.title ?? roomId, items });
  }
  const rest = entries.filter((e) => !order.includes(e.roomId));
  if (rest.length) groups.push({ roomId: 'other', title: 'Другое', items: rest });
  return groups;
}

export function describe(e: SelectionEntry): { name: string; meta: string[] } {
  const cat = category(e.categoryId);
  const item = itemOf(e.categoryId, e.itemId);
  const singular: Record<string, string> = {
    mattresses: 'Матрас',
    towels: 'Полотенце',
    chairs: 'Кресло',
    machines: 'Кофемашина',
  };
  const prefix = singular[e.categoryId] ?? cat?.title ?? '';
  const meta: string[] = [];
  if (item) {
    const code = item.specs['Артикул'] || item.specs['Код на сайте AVIRO'];
    if (code) meta.push((item.specs['Артикул'] ? 'Арт. ' : 'Код ') + code);
    for (const key of ['Размер', 'Цвет', 'Плотность']) {
      const v = item.specs[key];
      if (v && !item.name.toLowerCase().includes(v.toLowerCase())) meta.push(v);
    }
    if (item.offer.gross)
      meta.push(
        (item.offer.gross / 100).toLocaleString('ru-RU', { style: 'currency', currency: 'EUR' }) +
          ' с НДС за шт.',
      );
    else meta.push('Цена по запросу');
  }
  if (e.embroidery) meta.push('вышивка логотипа');
  return { name: item?.source ? item.name : `${prefix} ${item?.name ?? ''}`.trim(), meta };
}

export function asText(): string {
  const lines: string[] = ['AVIRO · подборка', ''];
  for (const g of grouped()) {
    lines.push(`${g.title}:`);
    for (const e of g.items) {
      const d = describe(e);
      lines.push(`  — ${d.name} · ${d.meta.join(' · ')} · ${e.qty} шт.`);
      if (e.embroidery && e.note?.trim()) lines.push(`      пожелания к вышивке: ${e.note.trim()}`);
    }
    lines.push('');
  }
  lines.push(`Всего позиций: ${positions()}, штук: ${totalItems()}.`);
  lines.push(data.notice + '. Цены и наличие уточняйте у AVIRO.');
  return lines.join('\n');
}

load();
