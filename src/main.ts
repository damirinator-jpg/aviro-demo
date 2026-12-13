import { startJourney } from './journey';
import './styles.css';
import './showroom.css';
import { asset, data } from './data';
import { currentRoute, goBack, parentOf, toHash, type Route } from './router';
import { renderBuildings } from './screens/buildings';
import { renderPlan } from './screens/plan';
import { renderRoom } from './screens/room';
import { renderProduct } from './screens/product';
import { renderCompare } from './screens/compare';
import { renderCatalog } from './screens/catalog';
import { renderSelection } from './screens/selection';
import type { Screen } from './screen';
import * as selection from './selection';
import { el, escapeHtml, icons } from './utils';
import { renderChooser } from './screens/chooser';
import './shop.css';
import './company.css';
import { renderAbout, renderPersonalization } from './screens/company';
import { attachCatalogMenu } from './megamenu';

const root = document.getElementById('root')!;

const shell = el(`
  <div class="shell">
    <header class="header">
      <div class="inner">
        <a class="mark" href="#/building/${data.buildings[0].id}" aria-label="AVIRO, к выбору пространства">
          <img src="${asset(data.mark)}" width="32" height="32" alt="" />
          <span>AVIRO</span>
        </a>
        <nav class="nav" aria-label="Разделы">
          <a class="nav-link" data-nav="spaces" href="#/building/${data.buildings[0].id}">Пространства</a>
          <a class="nav-link" data-nav="catalog" href="#/catalog">${icons.grid} Каталог товаров</a>
          <a class="nav-link" data-nav="personalization" href="#/personalization">Персонализация</a>
          <a class="nav-link" data-nav="about" href="#/about">О нас</a>
        </nav>
        <div class="header-tools">
          <a class="nav-link" data-nav="selection" aria-label="Подборка" href="#/selection">
            ${icons.bookmark} <span class="nav-text">Подборка</span>
            <span class="badge" data-badge>0</span>
          </a>
          <button type="button" class="burger" data-burger aria-label="Меню" aria-expanded="false">${icons.burger}</button>
        </div>
      </div>
    </header>
    <main class="main" id="main" tabindex="-1">
      <div class="inner" data-screen></div>
    </main>
    <footer class="footer">
      <div class="inner">
        <div class="company-line">SIA AVIRO · Рига <a href="tel:+37167622571">+371 6762 2571</a></div>
        <div class="stage">
          <b data-stage-num>01</b>
          <span class="stage-rail"><span data-stage-fill style="width:33%"></span></span>
          <i>03</i>
          <span class="stage-label" data-stage-label>Здание</span>
        </div>
        <p class="notice">${escapeHtml(data.notice)}</p>
      </div>
    </footer>
  </div>
`);
root.appendChild(shell);

const screenHost = shell.querySelector('[data-screen]') as HTMLElement;
const badge = shell.querySelector('[data-badge]') as HTMLElement;
const stageNum = shell.querySelector('[data-stage-num]') as HTMLElement;
const stageFill = shell.querySelector('[data-stage-fill]') as HTMLElement;
const stageLabel = shell.querySelector('[data-stage-label]') as HTMLElement;
const burger = shell.querySelector('[data-burger]') as HTMLButtonElement;

// выпадающий каталог — только там, где есть настоящее наведение курсора
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  attachCatalogMenu(
    shell.querySelector('[data-nav="catalog"]') as HTMLAnchorElement,
    shell.querySelector('.header') as HTMLElement,
  );
}

let current: Screen | null = null;
const focusMemory = new Map<string, string>();
const FK = '[data-room],[data-category],[data-cta],[data-pick],[data-dup],[data-variant]';

function signatureOf(node: HTMLElement): string | null {
  for (const attr of ['data-room', 'data-category', 'data-pick', 'data-dup', 'data-variant']) {
    const v = node.getAttribute(attr);
    if (v) return `${attr}="${v}"`;
  }
  if (node.hasAttribute('data-cta')) return 'data-cta';
  return null;
}

document.addEventListener(
  'click',
  (ev) => {
    const node = (ev.target as HTMLElement | null)?.closest<HTMLElement>(FK);
    if (!node) return;
    const sig = signatureOf(node);
    if (sig) focusMemory.set(window.location.hash || '#/', sig);
  },
  true,
);

function syncBadge(): void {
  const n = selection.positions();
  badge.textContent = String(n);
  badge.setAttribute('aria-label', `позиций в подборке: ${n}`);
}
selection.subscribe(syncBadge);
syncBadge();

function navState(route: Route): 'spaces' | 'catalog' | 'selection' | 'about' | 'personalization' {
  if (route.name === 'about' || route.name === 'personalization') return route.name;
  if (route.name === 'selection') return 'selection';
  if (route.name === 'catalog') return 'catalog';
  if (
    (route.name === 'category' || route.name === 'item' || route.name === 'compare') &&
    route.from === 'catalog'
  )
    return 'catalog';
  return 'spaces';
}

function renderScreen(route: Route): Screen {
  switch (route.name) {
    case 'about':
      return renderAbout();
    case 'personalization':
      return renderPersonalization(route);
    case 'building':
      return renderBuildings(route);
    case 'plan':
      return renderPlan(route);
    case 'room':
      return renderRoom(route);
    case 'category':
      return renderChooser(route);
    case 'item':
      return renderProduct(route);
    case 'compare':
      return renderCompare(route);
    case 'catalog':
      return renderCatalog();
    case 'selection':
      return renderSelection();
  }
}

let prior: Route | undefined;
let rendering = false;
let renderedHash = '';

function update(): void {
  if (rendering) return;
  const route = currentRoute();
  const expected = toHash(route);
  if (window.location.hash !== expected) {
    window.history.replaceState(history.state, '', expected);
  }
  if (renderedHash === expected && current && route.name !== 'item') return;
  rendering = true;
  renderedHash = expected;
  const travel = startJourney(prior, route, current?.element);
  prior = route;

  current?.dispose();
  screenHost.textContent = '';
  shell.classList.toggle('info-page', route.name === 'about' || route.name === 'personalization');
  shell.classList.toggle('orbit-page', route.name === 'building');
  const screen = renderScreen(route);
  current = screen;
  if (travel) screen.element.style.animation = 'none';
  screenHost.appendChild(screen.element);
  window.scrollTo(0, 0);

  stageNum.textContent = String(screen.stageIndex).padStart(2, '0');
  stageFill.style.width = `${(screen.stageIndex / 3) * 100}%`;
  stageLabel.textContent = screen.stageLabel;
  shell.querySelector('.notice')!.textContent = shell.classList.contains('info-page')
    ? 'Демонстрационная версия'
    : data.notice;

  const active = navState(route);
  for (const link of Array.from(shell.querySelectorAll<HTMLAnchorElement>('[data-nav]'))) {
    if (link.dataset.nav === active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  const sig = focusMemory.get(expected);
  const restore = sig ? screen.element.querySelector<HTMLElement>(`[${sig}]`) : null;
  if (restore) restore.focus({ preventScroll: true });

  document.title = `AVIRO · ${screen.stageLabel}`;
  closeMenu();
  travel?.(screen.element);
  rendering = false;
}

// Replace the current carousel address on actual entry only, never on hover.
// This preserves native links, modified clicks and browser Back/Forward.
shell.addEventListener('click', event => {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const a = (event.target as Element).closest<HTMLAnchorElement>('a.orb, a.orb-link');
  if (!a || !a.hash.startsWith('#/plan/')) return;
  const buildingId = a.hash.slice('#/plan/'.length);
  history.replaceState(history.state, '', '#/building/' + buildingId);
});
document.querySelector('.skip-link')?.addEventListener('click', e => {
  e.preventDefault();
  shell.querySelector<HTMLElement>('#main')?.focus({ preventScroll: true });
});
window.addEventListener('hashchange', update);

window.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape' || ev.defaultPrevented || document.querySelector('dialog[open]')) return;
  const target = ev.target as HTMLElement | null;
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
  if (menuOpen) {
    closeMenu();
    return;
  }
  const route = currentRoute();
  const parent = parentOf(route);
  if (toHash(parent) !== toHash(route)) goBack(parent);
});

// мобильное меню
let menuOpen = false;
let menuNode: HTMLElement | null = null;

function closeMenu(): void {
  menuOpen = false;
  burger.setAttribute('aria-expanded', 'false');
  menuNode?.remove();
  menuNode = null;
}

burger.addEventListener('click', () => {
  if (menuOpen) {
    closeMenu();
    return;
  }
  menuOpen = true;
  burger.setAttribute('aria-expanded', 'true');
  menuNode = el(`
    <nav class="menu-sheet" aria-label="Разделы">
      <a href="#/building/${data.buildings[0].id}">Пространства</a>
      <a href="#/catalog">Каталог товаров</a>
      <a href="#/personalization">Персонализация</a>
      <a href="#/about">О нас</a>
      <a href="#/selection">Подборка</a>
    </nav>
  `);
  menuNode.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement).tagName === 'A') closeMenu();
  });
  shell.querySelector('.header')!.appendChild(menuNode);
  menuNode.querySelector('a')?.focus();
});

window.addEventListener('beforeunload', () => {
  current?.dispose();
});

update();
