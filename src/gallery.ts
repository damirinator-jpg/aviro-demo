import { asset, type Item } from './data';
import { gestures } from './gestures';
import { el, escapeHtml as esc, icons } from './utils';

export function gallery(host: HTMLElement) {
  let item: Item,
    index = 0;
  const frame = el('<div class="gallery-frame"></div>');
  const rail = el('<div class="gallery-tools" role="group" aria-label="Ракурсы"></div>');
  const note = el('<p class="gallery-note" aria-live="polite"></p>');
  host.append(frame, rail, note);
  function show(n: number) {
    frame.replaceChildren();
    index = n;
    const count = item.photos.length;

    rail
      .querySelectorAll<HTMLElement>('[data-media]')
      .forEach((x) => x.setAttribute('aria-pressed', String(Number(x.dataset.media) === index)));
    const img = new Image();
    img.src = asset(item.photos[index]);
    img.alt = item.name;
    img.draggable = false;
    img.className = 'product-picture';
    img.onerror = () => {
      if (frame.contains(img)) note.textContent = 'Снимок недоступен. Откройте оригинал на сайте AVIRO.';
    };
    frame.append(img);
    note.textContent = `Фото AVIRO${count > 1 ? ' · ' + (n + 1) + ' из ' + count : ''}`;
    if (count > 1) {
      frame.append(
        el(`<button class="edge prev" aria-label="Предыдущее фото">${icons.chevronLeft}</button>`),
        el(`<button class="edge next" aria-label="Следующее фото">${icons.chevronRight}</button>`),
      );
    }
  }
  function change(d: 1 | -1) {
    const len = item.photos.length;
    if (index < len && len > 1) show((index + d + len) % len);
  }
  const off = gestures(frame, 'photos', change, 'button');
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
      rail.innerHTML = item.photos
        .map(
          (p, j) =>
            `<button data-media="${j}" aria-label="Фото ${j + 1}"><img src="${esc(asset(p))}" alt=""></button>`,
        )
        .join('');
      rail.hidden = item.photos.length === 1;
      show(0);
    },
    dispose() {
      off();
    },
  };
}
