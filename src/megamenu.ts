import { category, data, placementOf, roomsOfBuilding } from './data';
import { presetCatalog } from './screens/catalog';
import { go } from './router';
import { el, escapeHtml as esc, icons } from './utils';

interface Group {
  title: string;
  categories: string[];
}

/** Разделы пространства, сгруппированные по помещениям. */
function groupsOfBuilding(buildingId: string): Group[] {
  return roomsOfBuilding(buildingId).flatMap(({ id, room }) => {
    const seen = new Set<string>();
    const categories = room.hotspots
      .map((h) => h.category)
      .filter((c) => placementOf(c)?.roomId === id && !seen.has(c) && (seen.add(c), true));
    return categories.length ? [{ title: room.title, categories }] : [];
  });
}

/** Для «Все» колонки — это пространства. */
function groupsOfEverything(): Group[] {
  return data.buildings.map((b) => ({
    title: b.title,
    categories: groupsOfBuilding(b.id).flatMap((g) => g.categories),
  }));
}

function positions(categoryIds: string[]): number {
  return categoryIds.reduce((sum, id) => sum + (category(id)?.items.length ?? 0), 0);
}

function plural(n: number, one: string, few: string, many: string): string {
  const t = n % 100;
  if (t > 10 && t < 20) return many;
  const d = n % 10;
  return d === 1 ? one : d > 1 && d < 5 ? few : many;
}

function countLabel(categoryIds: string[]): string {
  const n = positions(categoryIds);
  return `${categoryIds.length} ${plural(categoryIds.length, 'раздел', 'раздела', 'разделов')} · ${n} ${plural(n, 'позиция', 'позиции', 'позиций')}`;
}

function linkOf(categoryId: string): string {
  const place = placementOf(categoryId);
  if (!place) return '#/catalog';
  return `#/category/${place.buildingId}/${place.roomId}/${categoryId}?from=catalog`;
}

/** Короткая подпись раздела: первые позиции внутри. */
function hintOf(categoryId: string): string {
  const cat = category(categoryId);
  if (!cat) return '';
  const names = cat.items.slice(0, 2).map((i) => i.name);
  const rest = cat.items.length - names.length;
  return rest > 0 ? `${names.join(', ')} и ещё ${rest}` : names.join(', ');
}

function columns(groups: Group[]): string {
  return groups
    .map(
      (g) => `<div class="mega-col">
        <h3>${esc(g.title)}</h3>
        <ul>
          ${g.categories
            .map((id) => {
              const cat = category(id);
              if (!cat) return '';
              return `<li><a href="${linkOf(id)}" data-mega-link>
                <span class="mega-text">
                  <span class="mega-name">${esc(cat.title)}</span>
                  <span class="mega-hint">${esc(hintOf(id))}</span>
                </span>
                <span class="mega-count">${cat.items.length}</span>
              </a></li>`;
            })
            .join('')}
        </ul>
      </div>`,
    )
    .join('');
}

/**
 * Выпадающий каталог в шапке: слева пространства и «Все»,
 * справа разделы выбранного пространства. Открывается наведением
 * и с клавиатуры, на сенсорных экранах не используется.
 */
export function attachCatalogMenu(trigger: HTMLAnchorElement, host: HTMLElement): void {
  const spaces = [{ id: '', title: 'Все' }, ...data.buildings.map((b) => ({ id: b.id, title: b.title }))];
  const allCategories = groupsOfEverything().flatMap((g) => g.categories);

  const panel = el(`
    <div class="megamenu" data-megamenu hidden aria-label="Каталог по пространствам">
      <div class="inner mega-grid">
        <div class="mega-spaces">
          ${spaces
            .map((s) => {
              const ids = s.id ? groupsOfBuilding(s.id).flatMap((g) => g.categories) : allCategories;
              return `<button type="button" class="mega-space" data-space="${s.id}" aria-pressed="false">
                <span class="mega-space-title">${esc(s.title)}</span>
                <span class="mega-space-count">${positions(ids)}</span>
              </button>`;
            })
            .join('')}
        </div>
        <div class="mega-items">
          <p class="mega-head" data-head></p>
          <div class="mega-cols" data-cols></div>
          <a class="mega-all" href="#/catalog" data-mega-link>Весь каталог ${icons.arrowRight}</a>
        </div>
      </div>
    </div>
  `);

  const cols = panel.querySelector<HTMLElement>('[data-cols]')!;
  const head = panel.querySelector<HTMLElement>('[data-head]')!;
  const buttons = Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-space]'));
  // Сохраняем панель рядом с навигацией. Стрелка вниз переводит фокус к выбору пространства.
  const nav = trigger.closest('nav');
  if (nav && nav.parentElement) nav.after(panel);
  else host.appendChild(panel);

  const rendered = new Map<string, string>();
  let active = '';
  let closeTimer = 0;
  let open = false;

  function show(spaceId: string): void {
    active = spaceId;
    const ids = spaceId ? groupsOfBuilding(spaceId).flatMap((g) => g.categories) : allCategories;
    head.textContent = countLabel(ids);
    let html = rendered.get(spaceId);
    if (html === undefined) {
      html = columns(spaceId ? groupsOfBuilding(spaceId) : groupsOfEverything());
      rendered.set(spaceId, html);
    }
    cols.innerHTML = html;
    cols.scrollTop = 0;
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.space === spaceId));
    const all = panel.querySelector<HTMLAnchorElement>('.mega-all')!;
    all.textContent = spaceId ? 'Весь каталог ' : 'Открыть каталог ';
    all.insertAdjacentHTML('beforeend', icons.arrowRight);
  }

  const wide = window.matchMedia('(min-width: 901px)');
  function openPanel(): void {
    if (!wide.matches) return;
    window.clearTimeout(closeTimer);
    if (open) return;
    open = true;
    show(active);
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
  }

  function closePanel(): void {
    window.clearTimeout(closeTimer);
    if (!open) return;
    open = false;
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
  }

  function closeSoon(): void {
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(closePanel, 180);
  }

  trigger.setAttribute('aria-haspopup', 'true');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.classList.add('has-mega');
  trigger.insertAdjacentHTML(
    'beforeend',
    '<svg class="mega-chevron" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  );

  for (const node of [trigger, panel] as HTMLElement[]) {
    node.addEventListener('pointerenter', (e) => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      openPanel();
    });
    node.addEventListener('pointerleave', (e) => {
      if ((e as PointerEvent).pointerType === 'touch') return;
      closeSoon();
    });
  }

  let silentFocus = false;
  trigger.addEventListener('focus', () => {
    if (!silentFocus) openPanel();
  });
  trigger.addEventListener('blur', (e) => {
    if (!panel.contains(e.relatedTarget as Node | null)) closeSoon();
  });
  trigger.addEventListener('click', closePanel);
  trigger.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' || !wide.matches) return;
    e.preventDefault();
    openPanel();
    buttons.find(b => b.dataset.space === active)?.focus();
  });
  wide.addEventListener('change', closePanel);
  panel.addEventListener('focusin', () => window.clearTimeout(closeTimer));
  panel.addEventListener('focusout', (e) => {
    const next = e.relatedTarget as Node | null;
    if (next && (panel.contains(next) || next === trigger)) return;
    closePanel();
  });

  panel.addEventListener('pointerover', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-space]');
    if (button && button.dataset.space !== active) show(button.dataset.space ?? '');
  });

  panel.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-space]');
    if (button) {
      presetCatalog(button.dataset.space ?? '');
      closePanel();
      go({ name: 'catalog' });
      return;
    }
    const link = (e.target as Element).closest<HTMLAnchorElement>('[data-mega-link]');
    if (!link) return;
    if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
      presetCatalog(link.classList.contains('mega-all') ? '' : active);
    }
    closePanel();
  });

  panel.addEventListener('keydown', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-space]');
    if (!button || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const i = buttons.indexOf(button as HTMLButtonElement);
    const next = buttons[(i + (e.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length];
    next.focus();
    show(next.dataset.space ?? '');
  });

  // перехват до общего обработчика, иначе Escape ещё и уводит на экран выше
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || !open) return;
      e.stopPropagation();
      closePanel();
      silentFocus = true;
      trigger.focus();
      silentFocus = false;
    },
    true,
  );
  window.addEventListener('hashchange', closePanel);
}
