import { asset, planOf, building, category, room as roomOf } from '../data';
import { go, type Route } from '../router';
import { coverPoint, el, escapeHtml as esc, icons } from '../utils';
import type { Screen } from '../screen';

export function renderRoom(route: Extract<Route, { name: 'room' }>): Screen {
  const b = building(route.buildingId)!,
    room = roomOf(route.roomId)!;
  const node = el(`<section class="screen room" aria-label="${esc(room.title)}">
    <nav class="crumbs">
      <a class="back" href="#/${planOf(b.id)!.rooms.length > 1 ? 'plan' : 'building'}/${b.id}" aria-label="Назад">${icons.arrowLeft}</a>
      <em>${esc(b.title)}</em><span>/</span><em>${esc(room.title)}</em>
    </nav>
    <figure class="room-figure" style="margin:0"><img src="${asset(room.image)}" alt="Визуализация интерьера · ${esc(room.title)}"></figure>
    <div class="room-links">${room.hotspots.map((h) => `<button data-category="${h.category}">${esc(category(h.category)!.title)} ${icons.arrowRight}</button>`).join('')}</div>
  </section>`);
  const figure = node.querySelector('figure')!;
  const pins = room.hotspots
    .filter((h) => h.pin)
    .map((h) => {
      const label = esc(category(h.category)!.title);
      const pin = el(
        `<button class="hotspot" data-category="${h.category}" aria-label="${label}"><span class="dot">${icons.plus}</span><span class="tag">${label} ${icons.arrowRight}</span></button>`,
      );
      figure.append(pin);
      return { h, pin };
    });
  node.addEventListener('click', (e) => {
    const id = (e.target as Element).closest<HTMLElement>('[data-category]')?.dataset.category;
    if (id) go({ name: 'category', buildingId: b.id, roomId: route.roomId, categoryId: id, from: 'room' });
  });
  const ro = new ResizeObserver(() => {
    const w = figure.clientWidth,
      hgt = figure.clientHeight;
    const placed: Array<[number, number]> = [];
    for (const { h, pin } of pins) {
      const { left, top } = coverPoint(w, hgt, ...room.imageSize, ...h.xyPct);
      pin.hidden =
        left < 25 ||
        left > w - 25 ||
        top < 25 ||
        top > hgt - 25 ||
        placed.some(([x, y]) => Math.hypot(left - x, top - y) < 58);
      if (pin.hidden) continue;
      placed.push([left, top]);
      pin.style.left = left + 'px';
      pin.style.top = top + 'px';
      pin.querySelector<HTMLElement>('.tag')!.hidden =
        left + 235 > w ||
        pins.some((p) => {
          const [x, y] = p.h.xyPct;
          return x > h.xyPct[0] && (x - h.xyPct[0]) * w < 23600 && Math.abs(y - h.xyPct[1]) * hgt < 6500;
        });
    }
  });
  ro.observe(figure);
  return {
    element: node,
    stageIndex: 3,
    stageLabel: 'Товары в интерьере',
    focusTarget: node.querySelector<HTMLElement>('[data-category]'),
    dispose: () => ro.disconnect(),
  };
}
