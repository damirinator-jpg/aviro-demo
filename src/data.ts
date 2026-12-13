import originalIds from './data/aliases.json';
const aliases: Record<string, { old: string; category: string; id: string }> = originalIds;
export function canonical(cat: string, id?: string) {
  const prior = id && aliases[id];
  return prior && prior.old === cat
    ? { categoryId: prior.category, itemId: prior.id }
    : { categoryId: cat, itemId: id };
}
import raw from './data/aviro-data.json';

export interface Hotspot {
  pin?: boolean;
  category: string;
  xyPct: [number, number];
}

export interface Room {
  title: string;
  image: string;
  imageSize: [number, number];
  planMarkerPct: [number, number];

  hotspots: Hotspot[];
}

export interface Item {
  photos: string[];
  source: string;
  id: string;
  name: string;

  specs: Record<string, string>;
  offer: {
    gross: number | null;
    net: number | null;
    oldGross: number | null;
    oldNet: number | null;
    status: string;
  };
  label: string;
  note?: string;
  checked?: string;
}

export interface ColorSpec {
  title: string;
  fabric: string;
  trim: string;
}

export interface Category {
  source: string;
  title: string;
  default: string;
  defaultColor?: string;
  compare?: boolean;
  colors?: Record<string, ColorSpec>;
  options?: { id: string; title: string; noteLabel: string }[];
  items: Item[];
}

export interface Plan {
  title: string;
  svg: string;
  rooms: string[];
}

export interface Building {
  id: string;
  title: string;
  description: string;
  photo: string;
  plan: string;
}

export interface AviroData {
  version: number;
  locale: string;
  demo: boolean;
  notice: string;
  mark: string;
  buildings: Building[];
  plans: Record<string, Plan>;
  rooms: Record<string, Room>;
  categories: Record<string, Category>;
}

export const data = raw as unknown as AviroData;

/** Путь к визуальному материалу относительно базы сборки. */
export function asset(rel: string): string {
  const local = (globalThis as typeof globalThis & { __aviroAsset?: (path: string) => string }).__aviroAsset;
  if (local) return local(rel);
  if (rel.startsWith('goods/') || rel.startsWith('spaces/')) return import.meta.env.BASE_URL + rel;
  const base = import.meta.env.BASE_URL || './';
  return `${base.replace(/\/$/, '')}/assets/${rel}`;
}

export function building(id: string): Building | undefined {
  return data.buildings.find((b) => b.id === id);
}

export function planOf(buildingId: string): Plan | undefined {
  const b = building(buildingId);
  return b ? data.plans[b.plan] : undefined;
}

export function room(id: string): Room | undefined {
  return data.rooms[id];
}

export function category(id: string): Category | undefined {
  return data.categories[id];
}

export function itemOf(categoryId: string, itemId: string | undefined): Item | undefined {
  const c = category(categoryId);
  if (!c) return undefined;
  return c.items.find((i) => i.id === itemId) ?? c.items.find((i) => i.id === c.default) ?? c.items[0];
}

/** Где находится категория: здание и помещение. */
export interface Placement {
  buildingId: string;
  roomId: string;
}

const placements = new Map<string, Placement>();
for (const b of data.buildings) {
  const plan = data.plans[b.plan];
  if (!plan) continue;
  for (const roomId of plan.rooms) {
    const r = data.rooms[roomId];
    if (!r) continue;
    for (const hs of r.hotspots) {
      if (!placements.has(hs.category)) placements.set(hs.category, { buildingId: b.id, roomId });
    }
  }
}

export function placementOf(categoryId: string): Placement | undefined {
  return placements.get(categoryId);
}

export function roomsOfBuilding(buildingId: string): { id: string; room: Room }[] {
  const plan = planOf(buildingId);
  if (!plan) return [];
  return plan.rooms.flatMap((id) => {
    const r = data.rooms[id];
    return r ? [{ id, room: r }] : [];
  });
}

export function categoryOfRoom(roomId: string): string | undefined {
  return data.rooms[roomId]?.hotspots[0]?.category;
}

export const catalogOrder: string[] = Object.keys(data.categories);
