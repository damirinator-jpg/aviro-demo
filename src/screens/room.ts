import { asset, building, category, room as roomOf } from '../data';
import { go, type Route } from '../router';
import { coverPoint, el, escapeHtml, icons } from '../utils';
import type { Screen } from '../screen';

export function renderRoom(route: Extract<Route, { name: 'room' }>): Screen {
  const b = building(route.buildingId)!;
  const room = roomOf(route.roomId)!;

  const node = el(`
    <section class="screen room" aria-label="${escapeHtml(room.title)}">
      <div class="room-top">
        <nav class="crumbs">
          <a class="back" href="#/plan/${b.id}" aria-label="Назад к плану">${icons.arrowLeft}</a>
          <em>${escapeHtml(b.title)}</em>
          <span>/</span>
          <em>${escapeHtml(room.title)}</em>
        </nav>
        <div class="room-aside" data-aside></div>
      </div>
      <figure class="room-figure" data-figure style="margin:0">
        <img src="${asset(room.image)}" alt="Интерьер: ${escapeHtml(room.title)}" />
      </figure>
    </section>
  `);

  const figure = node.querySelector('[data-figure]') as HTMLElement;
  const aside = node.querySelector('[data-aside]') as HTMLElement;
  const img = figure.querySelector('img') as HTMLImageElement;

  const openCategory = (categoryId: string) =>
    go({
      name: 'item',
      buildingId: b.id,
      roomId: route.roomId,
      categoryId,
      from: 'room',
    });

  const hotspots = room.hotspots.map((hs) => {
    const cat = category(hs.category);
    const btn = el<HTMLButtonElement>(`
      <button type="button" class="hotspot" data-category="${hs.category}"
        aria-label="Открыть категорию ${escapeHtml(cat?.title ?? '')}">
        <span class="dot">${icons.plus}</span>
        <span class="tag">${escapeHtml(cat?.title ?? '')} ${icons.arrowRight}</span>
      </button>
    `);
    btn.addEventListener('click', () => openCategory(hs.category));
    figure.appendChild(btn);
    return { btn, hs };
  });

  // дублирующая кнопка категории под фото
  for (const hs of room.hotspots) {
    const cat = category(hs.category);
    const btn = el<HTMLButtonElement>(
      `<button type="button" class="btn btn--ghost" data-dup="${hs.category}">${escapeHtml(cat?.title ?? '')} ${icons.arrowRight}</button>`,
    );
    btn.addEventListener('click', () => openCategory(hs.category));
    aside.appendChild(btn);
  }
  aside.appendChild(el('<p class="note-hint">Нажмите на предмет в интерьере.</p>'));

  const place = () => {
    const rect = figure.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const [iw, ih] = room.imageSize;
    for (const { btn, hs } of hotspots) {
      const { left, top } = coverPoint(rect.width, rect.height, iw, ih, hs.xyPct[0], hs.xyPct[1]);
      btn.style.left = `${left}px`;
      btn.style.top = `${top}px`;
      const tag = btn.querySelector('.tag') as HTMLElement;
      const needed = left + 34 + tag.offsetWidth + 16;
      btn.classList.toggle('hotspot--stacked', needed > rect.width);
    }
  };

  const ro = new ResizeObserver(place);
  ro.observe(figure);
  if (img.complete) place();
  else img.addEventListener('load', place, { once: true });

  return {
    element: node,
    stageIndex: 3,
    stageLabel: 'Товары в интерьере',
    focusTarget: hotspots[0]?.btn,
    dispose() {
      ro.disconnect();
    },
  };
}
