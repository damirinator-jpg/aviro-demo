import { asset, data } from '../data';
import { go, toHash, type Route } from '../router';
import { createStage, type Stage } from '../stage';
import { el, escapeHtml as esc, icons, prefersReducedMotion } from '../utils';
import { gestures } from '../gestures';
import type { Screen } from '../screen';

let model = false;
let last = -1;
let step = 0;
export function renderBuildings(route: Extract<Route, { name: 'building' }>): Screen {
  const list = data.buildings;
  const i = Math.max(
    0,
    list.findIndex((x) => x.id === route.buildingId),
  );
  const b = list[i];
  const single = !b.scene;
  const dir = step || Math.sign(i - last);
  const changed = last >= 0 && last !== i;
  last = i;
  step = 0;
  const enter: Route = single
    ? { name: 'room', buildingId: b.id, roomId: data.plans[b.plan].rooms[0] }
    : { name: 'plan', buildingId: b.id };
  const action = single ? 'Выбрать товары' : 'Выбрать комнату';
  const node = el(`<section class="screen explore" aria-label="Пространства">
    <div class="explore-main">
      <div class="explore-frame" data-frame></div>
      <div class="explore-copy">
        <p class="eyebrow">Пространство ${String(i + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}</p>
        <h1>${esc(b.title)}</h1>
        <p>${esc(b.description)}</p>
        <a class="btn" href="${toHash(enter)}" data-cta>${action} ${icons.arrowRight}</a>
      </div>
      <button class="edge prev" aria-label="Предыдущее здание" data-prev>${icons.chevronLeft}</button>
      <button class="edge next" aria-label="Следующее здание" data-next>${icons.chevronRight}</button>
    </div>
    <div class="explore-foot">
      <nav class="tabs" aria-label="Выбор пространства">${list.map((x, j) => `<button data-index="${j}" aria-pressed="${i === j}">${esc(x.title)}</button>`).join('')}</nav>
      <div class="toggle" role="group" aria-label="Вид здания" ${single ? 'hidden' : ''}>
        <button data-mode="photo">Визуализация</button><button data-mode="model">Макет 3D</button>
      </div>
    </div>
  </section>`);
  const frame = node.querySelector<HTMLElement>('[data-frame]')!;
  let stage: Stage | null = null;
  function draw() {
    stage?.dispose();
    stage = null;
    frame.replaceChildren();
    const live = model && !single;
    node.classList.toggle('is-model', live);
    node
      .querySelectorAll<HTMLElement>('[data-mode]')
      .forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.mode === 'model') === live)));
    if (live) {
      stage = createStage({ sceneId: b.scene, alt: esc(b.title), interactive: true, intro: true });
      frame.append(stage.element);
    } else {
      const cover = el(
        `<a href="${toHash(enter)}" class="hero-photo" draggable="false" aria-label="${esc(b.title)}. ${action}"><img fetchpriority="high" src="${asset(b.photo)}" alt="" draggable="false"></a>`,
      );
      frame.append(cover);
    }
    if (!prefersReducedMotion() && changed) {
      frame.animate(
        [
          { transform: `scale(1.055) translateX(${dir * 2}%)`, opacity: 0.65 },
          { transform: 'scale(1) translateX(0)', opacity: 1 },
        ],
        { duration: 430, easing: 'cubic-bezier(.22,.7,.25,1)' },
      );
    }
  }
  draw();
  function move(direction: 1 | -1) {
    step = direction;
    go({ name: 'building', buildingId: list[(i + direction + list.length) % list.length].id });
  }
  node.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('[data-prev]')) return move(-1);
    if (t.closest('[data-next]')) return move(1);
    const index = t.closest<HTMLElement>('[data-index]');
    if (index) return go({ name: 'building', buildingId: list[Number(index.dataset.index)].id });
    const mode = t.closest<HTMLElement>('[data-mode]');
    if (mode) {
      model = mode.dataset.mode === 'model';
      draw();
      return;
    }
    if (t.closest('.stage-box') && !t.closest('button') && !drag) go(enter);
  });
  let drag = false,
    x = 0,
    y = 0;
  frame.addEventListener('pointerdown', (e) => {
    drag = false;
    x = e.clientX;
    y = e.clientY;
  });
  frame.addEventListener('pointermove', (e) => {
    if (e.buttons && Math.hypot(x - e.clientX, y - e.clientY) > 6) drag = true;
  });
  const detach = gestures(node, 'spaces', move);
  function key(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.defaultPrevented) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      move(e.key === 'ArrowRight' ? 1 : -1);
    }
  }
  window.addEventListener('keydown', key);
  return {
    element: node,
    stageIndex: 1,
    stageLabel: 'Пространство',
    focusTarget: node.querySelector<HTMLElement>('[data-cta]'),
    dispose() {
      stage?.dispose();
      detach();
      window.removeEventListener('keydown', key);
    },
  };
}
