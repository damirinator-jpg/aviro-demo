import { asset, building, data } from '../data';
import { go, type Route } from '../router';
import { createStage, type Stage } from '../stage';
import { attachSwipe, el, escapeHtml, icons, prefersReducedMotion } from '../utils';
import type { Screen } from '../screen';

type Mode = 'model' | 'photo';
let mode: Mode = 'model';
let lastIndex = 0;

export function renderBuildings(route: Extract<Route, { name: 'building' }>): Screen {
  const index = Math.max(0, data.buildings.findIndex((b) => b.id === route.buildingId));
  const item = data.buildings[index] ?? data.buildings[0];
  const direction = index === lastIndex ? 0 : index > lastIndex ? 1 : -1;
  lastIndex = index;

  const node = el(`
    <section class="screen building" aria-label="Выбор здания">
      <div class="building-copy">
        <p class="eyebrow">Выбор здания</p>
        <h1 class="display">${escapeHtml(item.title)}</h1>
        <p class="lead">${escapeHtml(item.description)}</p>
        <div class="building-cta">
          <a class="btn" href="#/plan/${item.id}" data-cta>Выбрать комнату ${icons.arrowRight}</a>
        </div>
        <div class="carousel-controls">
          <button type="button" class="icon-btn" data-prev aria-label="Предыдущее здание">${icons.chevronLeft}</button>
          <button type="button" class="icon-btn" data-next aria-label="Следующее здание">${icons.chevronRight}</button>
          <p class="count">
            <b>${String(index + 1).padStart(2, '0')}</b>
            <span class="rail"></span>
            <i>${String(data.buildings.length).padStart(2, '0')}</i>
          </p>
        </div>
      </div>
      <div class="building-stage" data-stage></div>
    </section>
  `);

  const stageHost = node.querySelector('[data-stage]') as HTMLElement;
  let stage: Stage | null = null;
  let suppressClick = false;

  const buildStage = () => {
    stage?.dispose();
    stageHost.textContent = '';
    if (mode === 'model') {
      stage = createStage({
        sceneId: item.scene,
        alt: `Архитектурный макет: ${item.title}`,
        interactive: true,
      });
      stageHost.appendChild(stage.element);
    } else {
      stage = null;
      const box = el(`
        <div class="stage-box">
          <div class="scene is-live">
            <img class="poster" src="${asset(item.photo)}" alt="Визуализация фасада: ${escapeHtml(item.title)}" draggable="false" style="opacity:1" />
            <p class="scene-fallback">Визуализация фасада</p>
          </div>
        </div>
      `);
      stageHost.appendChild(box);
    }
    const frame = stageHost.querySelector('.stage-box') as HTMLElement;
    if (frame && direction !== 0 && !prefersReducedMotion()) {
      frame.style.setProperty('--swap-from', `${direction * 48}px`);
      frame.classList.add('scene-swap');
    }
    frame?.addEventListener('click', (ev) => {
      if (suppressClick) return;
      const target = ev.target as HTMLElement;
      if (target.closest('button')) return;
      go({ name: 'plan', buildingId: item.id });
    });
    stageHost.appendChild(toggle);
  };

  const toggle = el(`
    <div class="toggle stage-toggle" role="group" aria-label="Вид здания">
      <button type="button" data-mode="model" aria-pressed="${mode === 'model'}">Макет</button>
      <button type="button" data-mode="photo" aria-pressed="${mode === 'photo'}">Фото</button>
    </div>
  `);
  toggle.addEventListener('click', (ev) => {
    const btn = (ev.target as HTMLElement).closest('button');
    if (!btn) return;
    const next = btn.dataset.mode as Mode;
    if (next === mode) return;
    mode = next;
    for (const b of Array.from(toggle.querySelectorAll('button'))) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode));
    }
    buildStage();
  });

  buildStage();

  const move = (step: 1 | -1) => {
    const next = (index + step + data.buildings.length) % data.buildings.length;
    go({ name: 'building', buildingId: data.buildings[next].id });
  };

  (node.querySelector('[data-prev]') as HTMLButtonElement).addEventListener('click', () => move(-1));
  (node.querySelector('[data-next]') as HTMLButtonElement).addEventListener('click', () => move(1));

  const detachSwipe = attachSwipe(node, {
    onSwipe: (dir) => move(dir),
    onGestureEnd: (moved) => {
      if (!moved) return;
      suppressClick = true;
      window.setTimeout(() => {
        suppressClick = false;
      }, 320);
    },
  });

  const onKey = (ev: KeyboardEvent) => {
    const target = ev.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
    if (ev.key === 'ArrowLeft') move(-1);
    if (ev.key === 'ArrowRight') move(1);
  };
  window.addEventListener('keydown', onKey);

  return {
    element: node,
    stageIndex: 1,
    stageLabel: 'Здание',
    focusTarget: node.querySelector<HTMLElement>('[data-cta]'),
    dispose() {
      detachSwipe();
      window.removeEventListener('keydown', onKey);
      stage?.dispose();
    },
  };
}

export function currentBuildingTitle(id: string): string {
  return building(id)?.title ?? '';
}
