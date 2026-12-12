import { asset, category, itemOf, scene } from '../data';
import { go } from '../router';
import { el, escapeHtml, icons, toast } from '../utils';
import * as selection from '../selection';
import type { Screen } from '../screen';

function plural(n: number, forms: [string, string, string]): string {
  const n10 = n % 10;
  const n100 = n % 100;
  if (n10 === 1 && n100 !== 11) return forms[0];
  if (n10 >= 2 && n10 <= 4 && (n100 < 10 || n100 >= 20)) return forms[1];
  return forms[2];
}

export function renderSelection(): Screen {
  const node = el(`
    <section class="screen selection" aria-label="Подборка">
      <div class="selection-head">
        <div>
          <p class="eyebrow">Мой проект</p>
          <h1 class="title-h2">Подборка</h1>
        </div>
        <p class="selection-count" data-count></p>
      </div>
      <div class="selection-scroll" data-list></div>
      <div class="selection-foot">
        <p class="saved-note" data-saved></p>
        <button type="button" class="btn" data-copy>Скопировать список ${icons.arrowRight}</button>
      </div>
      <div data-copy-area></div>
    </section>
  `);

  const list = node.querySelector('[data-list]') as HTMLElement;
  const count = node.querySelector('[data-count]') as HTMLElement;
  const saved = node.querySelector('[data-saved]') as HTMLElement;
  const copyBtn = node.querySelector('[data-copy]') as HTMLButtonElement;
  const copyArea = node.querySelector('[data-copy-area]') as HTMLElement;

  const draw = () => {
    const groups = selection.grouped();
    const positions = selection.positions();
    count.textContent = positions
      ? `${positions} ${plural(positions, ['позиция', 'позиции', 'позиций'])}`
      : '';
    saved.textContent = selection.isStorageAvailable()
      ? 'Сохранено в этом браузере'
      : 'Хранилище недоступно: подборка живёт только до перезагрузки страницы';
    copyBtn.hidden = positions === 0;
    list.textContent = '';

    if (!positions) {
      list.appendChild(
        el(`<p class="empty">Подборка пуста. Откройте помещение или каталог и добавьте товары.</p>`),
      );
      const links = el('<div class="added-routes"></div>');
      links.appendChild(el('<a href="#/building/hotel">К зданиям</a>'));
      links.appendChild(el('<a href="#/catalog">В каталог</a>'));
      list.appendChild(links);
      return;
    }

    for (const group of groups) {
      list.appendChild(el(`<p class="group-title">${escapeHtml(group.title)}</p>`));
      const ul = el('<ul class="sel-list"></ul>');
      for (const entry of group.items) {
        const cat = category(entry.categoryId);
        const item = itemOf(entry.categoryId, entry.itemId);
        const poster = item?.photos[0] ||
          (entry.color && item?.posters?.[entry.color]) ||
          (item ? scene(item.scene)?.poster : '') ||
          '';
        const info = selection.describe(entry);
        const key = selection.keyOf(entry);
        const li = el(`
          <li class="sel-item" data-key="${escapeHtml(key)}">
            <img src="${asset(poster)}" alt="" loading="lazy" />
            <div>
              <div class="sel-name"><button type="button" data-open>${escapeHtml(info.name)}</button></div>
              <div class="sel-meta">${info.meta.map(escapeHtml).join(' <span aria-hidden="true">/</span> ')}</div>
              ${
                entry.embroidery && entry.note?.trim()
                  ? `<div class="sel-meta" data-note></div>`
                  : ''
              }
            </div>
            <span class="sel-room">${escapeHtml(group.title)}</span>
            <span class="sel-qty">
              <button type="button" class="sel-remove" data-dec aria-label="Уменьшить количество">−</button>
              <b>${entry.qty} шт.</b>
              <button type="button" class="sel-remove" data-inc aria-label="Увеличить количество">+</button>
            </span>
            <button type="button" class="sel-remove" data-remove aria-label="Удалить позицию: ${escapeHtml([info.name, ...info.meta].join(', '))}">${icons.close}</button>
          </li>
        `);
        const noteEl = li.querySelector('[data-note]');
        if (noteEl) noteEl.textContent = `Вышивка: ${entry.note!.trim()}`;
        li.querySelector('[data-open]')!.addEventListener('click', () =>
          go({
            name: 'item',
            buildingId: entry.buildingId,
            roomId: entry.roomId,
            categoryId: entry.categoryId,
            model: entry.itemId,
            color: entry.color,
          }),
        );
        li.querySelector('[data-remove]')!.addEventListener('click', () => {
          selection.remove(key);
          if (cat) toast(`${cat.title}: позиция удалена`);
        });
        li.querySelector('[data-dec]')!.addEventListener('click', () =>
          selection.setQty(key, entry.qty - 1),
        );
        li.querySelector('[data-inc]')!.addEventListener('click', () =>
          selection.setQty(key, entry.qty + 1),
        );
        ul.appendChild(li);
      }
      list.appendChild(ul);
    }
  };

  copyBtn.addEventListener('click', async () => {
    const text = selection.asText();
    try {
      await navigator.clipboard.writeText(text);
      toast('Список скопирован');
      copyArea.textContent = '';
    } catch {
      copyArea.textContent = '';
      const area = el<HTMLTextAreaElement>('<textarea class="copy-area" readonly></textarea>');
      area.value = text;
      copyArea.appendChild(el('<p class="note-hint">Копирование недоступно — выделите текст вручную.</p>'));
      copyArea.appendChild(area);
      area.focus();
      area.select();
    }
  });

  draw();
  const off = selection.subscribe(draw);

  return {
    element: node,
    stageIndex: 3,
    stageLabel: 'Подборка',
    focusTarget: copyBtn.hidden ? null : copyBtn,
    dispose() {
      off();
    },
  };
}
