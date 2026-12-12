import { asset, type Item } from './data';
import { gestures } from './gestures';
import { createStage, type Stage } from './stage';
import { el, escapeHtml as esc, icons } from './utils';

export function gallery(host: HTMLElement, nextVariant?: (dir: 1 | -1) => void) {
  let item: Item,
    index = 0,
    stage: Stage | null = null;
  const frame = el('<div class="gallery-frame"></div>');
  const rail = el('<div class="gallery-tools" role="group" aria-label="Ракурсы"></div>');
  const note = el('<p class="gallery-note" aria-live="polite"></p>');
  host.append(frame, rail, note);
  function show(n: number) {
    stage?.dispose();
    stage = null;
    frame.replaceChildren();
    index = n;
    const count = item.photos.length;
    const is3d = index === count;
    rail
      .querySelectorAll<HTMLElement>('[data-media]')
      .forEach((x) => x.setAttribute('aria-pressed', String(Number(x.dataset.media) === index)));
    frame.classList.toggle('view-model', is3d);
    if (is3d) {
      note.textContent = 'Условная модель категории. Детали товара смотрите на фото.';
      const buttons = el(`<div class="rotate-controls" hidden>
      <button data-left aria-label="Повернуть влево">${icons.rotateLeft}</button>
      <button data-right aria-label="Повернуть вправо">${icons.rotateRight}</button>
      <button data-reset aria-label="Исходный ракурс">${icons.reset}</button></div>`);
      stage = createStage({
        sceneId: item.scene,
        interactive: true,
        intro: true,
        alt: 'Пример объёмной модели',
        onReady: () => {
          buttons.hidden = false;
        },
        onUnavailable: () => {
          buttons.hidden = true;
        },
      });
      frame.append(stage.element, buttons);
      buttons.querySelector('[data-left]')!.addEventListener('click', () => stage?.rotateBy(-22));
      buttons.querySelector('[data-right]')!.addEventListener('click', () => stage?.rotateBy(22));
      buttons.querySelector('[data-reset]')!.addEventListener('click', () => stage?.resetView());
    } else {
      const img = new Image();
      img.src = asset(item.photos[index]);
      img.alt = item.name;
      img.draggable = false;
      img.className = 'product-picture';
      img.onerror = () => {
        if (frame.contains(img)) note.textContent = 'Снимок недоступен. Откройте оригинал на сайте AVIRO.';
      };
      frame.append(img);
      note.textContent = `Фото AVIRO${count > 1 ? ' · ' + (n + 1) + ' из ' + count : nextVariant ? ' · Стрелками можно выбрать другой товар' : ''}`;
      if (count === 1 && nextVariant) {
        frame.append(
          el(`<button class="edge prev" aria-label="Предыдущий товар">${icons.chevronLeft}</button>`),
          el(`<button class="edge next" aria-label="Следующий товар">${icons.chevronRight}</button>`),
        );
      } else if (count > 1) {
        frame.append(
          el(`<button class="edge prev" aria-label="Предыдущее фото">${icons.chevronLeft}</button>`),
          el(`<button class="edge next" aria-label="Следующее фото">${icons.chevronRight}</button>`),
        );
      }
    }
  }
  function change(d: 1 | -1) {
    const len = item.photos.length;
    if (index === 0 && len === 1) nextVariant?.(d);
    else if (index < len && len > 1) show((index + d + len) % len);
  }
  const off = gestures(frame, 'photos', change, 'canvas,button,.view-model');
  frame.addEventListener('click', (e) => {
    if ((e.target as Element).closest('.prev')) change(-1);
    if ((e.target as Element).closest('.next')) change(1);
  });
  rail.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-media]');
    if (button) show(Number(button.dataset.media));
  });
  host.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
    if (index < item.photos.length) {
      e.preventDefault();
      change(e.key === 'ArrowRight' ? 1 : -1);
    }
  });
  return {
    set(next: Item) {
      item = next;
      rail.innerHTML =
        item.photos
          .map(
            (p, j) =>
              `<button data-media="${j}" aria-label="Фото ${j + 1}"><img src="${esc(asset(p))}" alt=""></button>`,
          )
          .join('') + (item.scene ? `<button data-media="${item.photos.length}">Пример 3D</button>` : '');
      rail.hidden = !(item.scene || item.photos.length > 1);
      show(0);
    },
    dispose() {
      stage?.dispose();
      off();
    },
  };
}
