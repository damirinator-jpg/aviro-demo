import { placementOf, canonical, building, category, data, planOf, room } from './data';

export const methods = ['embroidery', 'print', 'engraving', 'labels'] as const;
export type Method = (typeof methods)[number];
export type Route =
  | { name: 'about' }
  | { name: 'personalization'; method: Method; item?: string; qty?: number }
  | { name: 'building'; buildingId: string }
  | { name: 'plan'; buildingId: string }
  | { name: 'room'; buildingId: string; roomId: string }
  | {
      name: 'item';
      buildingId: string;
      roomId: string;
      categoryId: string;
      model?: string;
      color?: string;
      from?: string;
    }
  | {
      name: 'compare';
      buildingId: string;
      roomId: string;
      categoryId: string;
      model?: string;
      color?: string;
      from?: string;
    }
  | { name: 'category'; buildingId: string; roomId: string; categoryId: string; from?: string }
  | { name: 'catalog' }
  | { name: 'selection' };

export const fallbackRoute: Route = { name: 'building', buildingId: data.buildings[0].id };

export function toHash(route: Route): string {
  switch (route.name) {
    case 'building':
      return `#/building/${route.buildingId}`;
    case 'plan':
      return `#/plan/${route.buildingId}`;
    case 'room':
      return `#/room/${route.buildingId}/${route.roomId}`;
    case 'category':
      return `#/category/${route.buildingId}/${route.roomId}/${route.categoryId}?from=${route.from === 'catalog' ? 'catalog' : 'room'}`;
    case 'item':
    case 'compare': {
      const q = new URLSearchParams();
      if (route.model) q.set('model', route.model);
      if (route.color) q.set('color', route.color);
      if (route.from) q.set('from', route.from);
      const qs = q.toString();
      return `#/${route.name}/${route.buildingId}/${route.roomId}/${route.categoryId}${qs ? `?${qs}` : ''}`;
    }
    case 'about':
      return '#/about';
    case 'personalization': {
      const suffix = route.item
        ? '?' + new URLSearchParams({ item: route.item, qty: String(route.qty || 1) })
        : '';
      return '#/personalization/' + route.method + suffix;
    }
    case 'catalog':
      return '#/catalog';
    case 'selection':
      return '#/selection';
  }
}

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '');
  if (!clean) return fallbackRoute;
  const [path, query] = clean.split('?');
  const parts = path.split('/').filter(Boolean);
  const params = new URLSearchParams(query ?? '');
  const [head, ...rest] = parts;

  const validBuilding = (id?: string) => (id && building(id) ? id : null);
  const validRoom = (buildingId: string, id?: string) => {
    const plan = planOf(buildingId);
    return id && plan && plan.rooms.includes(id) && room(id) ? id : null;
  };

  if (head === 'about') return { name: 'about' };
  if (head === 'personalization') {
    const method = methods.find((m) => m === rest[0]) ?? 'embroidery';
    const id = params.get('item');
    const item =
      id && Object.values(data.categories).some((c) => c.items.some((i) => i.id === id)) ? id : undefined;
    const qty = Number(params.get('qty'));
    return {
      name: 'personalization',
      method,
      item,
      qty: Number.isInteger(qty) && qty >= 1 && qty <= 999 ? qty : 1,
    };
  }
  if (head === 'catalog') return { name: 'catalog' };
  if (head === 'selection') return { name: 'selection' };

  if (head === 'building') {
    const b = validBuilding(rest[0]);
    return b ? { name: 'building', buildingId: b } : fallbackRoute;
  }
  if (head === 'plan' && planOf(rest[0])?.rooms.length === 1) {
    return { name: 'room', buildingId: rest[0], roomId: planOf(rest[0])!.rooms[0] };
  }
  if (head === 'plan') {
    const b = validBuilding(rest[0]);
    return b ? { name: 'plan', buildingId: b } : fallbackRoute;
  }
  if (head === 'room') {
    const b = validBuilding(rest[0]);
    if (!b) return fallbackRoute;
    const r = validRoom(b, rest[1]);
    return r ? { name: 'room', buildingId: b, roomId: r } : { name: 'plan', buildingId: b };
  }
  if (head === 'item' || head === 'compare' || head === 'category') {
    let b = validBuilding(rest[0]);
    if (!b) return fallbackRoute;
    const originalRoom = validRoom(b, rest[1]);
    if (!originalRoom) return { name: 'plan', buildingId: b };
    const corrected = canonical(rest[2], params.get('model') ?? undefined);
    const catId = corrected.categoryId;
    const placement = placementOf(catId);
    // Only an explicit legacy alias can relocate a product to another space.
    if (placement && catId !== rest[2] && placementOf(rest[2])?.buildingId === b)
      b = placement.buildingId;
    const r = placement?.buildingId === b ? placement.roomId : originalRoom;
    const cat = catId ? category(catId) : undefined;
    if (!catId || !cat?.items?.length || !room(r)?.hotspots.some((h) => h.category === catId))
      return { name: 'room', buildingId: b, roomId: r };
    if (head === 'category')
      return {
        name: 'category',
        buildingId: b,
        roomId: r,
        categoryId: catId,
        from: params.get('from') === 'catalog' ? 'catalog' : 'room',
      };
    let model = corrected.itemId;
    if (catId === 'mattresses' && model && ['single', 'comfort', 'grand'].includes(model)) {
      const width = model === 'grand' ? 180 : model === 'single' ? 90 : 160;
      model = cat.items.find((x) => x.name.includes(' ' + width + ' ×'))?.id;
    }
    const color = params.get('color') ?? undefined;
    return {
      name: head === 'compare' && !cat.compare ? 'item' : head,
      buildingId: b,
      roomId: r,
      categoryId: catId,
      model: cat.items.some((i) => i.id === model) ? model : undefined,
      color: cat.colors && color && cat.colors[color] ? color : undefined,
      from: params.get('from') === 'catalog' ? 'catalog' : params.get('from') === 'room' ? 'room' : undefined,
    };
  }
  return fallbackRoute;
}

export function currentRoute(): Route {
  return parseHash(window.location.hash);
}

export function go(route: Route, replace = false): void {
  const hash = toHash(route);
  if (window.location.hash === hash) return;
  if (replace) {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.history.pushState({ previous: window.location.hash }, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  }
}

/**
 * Меняет адрес, не перерисовывая экран: выбор модели и цвета
 * остаётся в ссылке, но не засоряет историю и не сбрасывает состояние.
 */
export function goBack(r: Route): void {
  if (window.history.state?.previous === toHash(r)) {
    window.history.back();
    return;
  }
  go(r, true);
}
export function replaceSilently(route: Route): void {
  const hash = toHash(route);
  if (window.location.hash === hash) return;
  window.history.replaceState(window.history.state, '', hash);
}

/** Куда возвращает стрелка «назад» и Escape. */
export function parentOf(route: Route): Route {
  switch (route.name) {
    case 'building':
      return route;
    case 'plan':
      return { name: 'building', buildingId: route.buildingId };
    case 'room':
      if (planOf(route.buildingId)?.rooms.length === 1)
        return { name: 'building', buildingId: route.buildingId };
      return { name: 'plan', buildingId: route.buildingId };
    case 'item':
      return {
        name: 'category',
        buildingId: route.buildingId,
        roomId: route.roomId,
        categoryId: route.categoryId,
        from: route.from,
      };
    case 'category':
      return route.from === 'catalog'
        ? { name: 'catalog' }
        : { name: 'room', buildingId: route.buildingId, roomId: route.roomId };
    case 'compare':
      return {
        name: 'item',
        buildingId: route.buildingId,
        roomId: route.roomId,
        categoryId: route.categoryId,
        model: route.model,
        color: route.color,
        from: route.from,
      };
    case 'about':
    case 'personalization':
    case 'catalog':
      return { name: 'building', buildingId: data.buildings[0].id };
    case 'selection':
      return { name: 'building', buildingId: data.buildings[0].id };
  }
}
