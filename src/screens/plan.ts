import { asset, building, categoryOfRoom, category, planOf, roomsOfBuilding } from '../data';
import { go, type Route } from '../router';
import { createStage, type Stage } from '../stage';
import { el, escapeHtml, icons } from '../utils';
import type { Screen } from '../screen';

export function renderPlan(route: Extract<Route, { name: 'plan' }>): Screen {
  const b = building(route.buildingId)!;
  const plan = planOf(route.buildingId)!;
  const rooms = roomsOfBuilding(route.buildingId);

  const node = el(`
    <section class="screen plan" aria-label="${escapeHtml(plan.title)}">
      <div class="plan-head">
        <a class="back" href="#/building/${b.id}">${icons.arrowLeft}<b>К зданиям</b></a>
        <p class="eyebrow" style="margin-top:clamp(18px,3vw,42px)">${escapeHtml(b.title)}</p>
        <h1 class="title-plan">${escapeHtml(plan.title)}</h1>
        <ul class="room-list">
          ${rooms
            .map((r, i) => {
              const catId = categoryOfRoom(r.id);
              const catTitle = catId ? category(catId)?.title ?? '' : '';
              return `
            <li>
              <button type="button" data-room="${r.id}" data-node="${r.room.nodes[0]}">
                <span class="num">${String(i + 1).padStart(2, '0')}</span>
                <span>
                  <span class="name">${escapeHtml(r.room.title)}</span>
                  <span class="sub">${escapeHtml(catTitle)}</span>
                </span>
                <span class="arrow">${icons.arrowRight}</span>
              </button>
            </li>`;
            })
            .join('')}
        </ul>
        <p class="note-hint" style="margin-top:14px">Условная схема помещений.</p>
      </div>
      <div class="plan-stage" data-stage></div>
    </section>
  `);

  const stageHost = node.querySelector('[data-stage]') as HTMLElement;
  const openRoom = (roomId: string) => go({ name: 'room', buildingId: b.id, roomId });

  const stage: Stage = createStage({
    sceneId: plan.scene,
    alt: `${plan.title}: объёмная схема`,
    interactive: true,
    intro: true,
    pickNodes: rooms.flatMap((r) => r.room.nodes),
    onPick: (nodeName) => {
      const found = rooms.find((r) => r.room.nodes.includes(nodeName));
      if (found) openRoom(found.id);
    },
    onHover: (nodeName) => {
      const found = nodeName ? rooms.find((r) => r.room.nodes.includes(nodeName)) : null;
      setActive(found?.id ?? null, false);
      stageHost.style.cursor = found ? 'pointer' : '';
    },
    onCameraMove: (moving) => {
      stageHost.classList.toggle('markers-hidden', moving);
    },
  });
  stageHost.appendChild(stage.element);

  // метки 01 / 02 на кадре плана
  const markers = rooms.map((r, i) => {
    const marker = el<HTMLButtonElement>(`
      <button type="button" class="marker" data-room="${r.id}"
        style="left:${r.room.planMarkerPct[0]}%; top:${r.room.planMarkerPct[1]}%"
        aria-label="${escapeHtml(r.room.title)}">${String(i + 1).padStart(2, '0')}</button>
    `);
    marker.addEventListener('click', () => openRoom(r.id));
    marker.addEventListener('pointerenter', () => setActive(r.id, false));
    marker.addEventListener('pointerleave', () => setActive(null, false));
    marker.addEventListener('focus', () => setActive(r.id, true));
    marker.addEventListener('blur', () => setActive(null, true));
    stage.element.appendChild(marker);
    return marker;
  });

  const rows = Array.from(node.querySelectorAll<HTMLButtonElement>('[data-room]')).filter(
    (btn) => !btn.classList.contains('marker'),
  );

  function setActive(roomId: string | null, _fromFocus: boolean) {
    for (const row of rows) row.classList.toggle('is-active', row.dataset.room === roomId);
    for (const m of markers) m.classList.toggle('is-active', m.dataset.room === roomId);
    const nodeName = roomId ? rooms.find((r) => r.id === roomId)?.room.nodes[0] ?? null : null;
    stage.setHighlight(nodeName);
  }

  for (const row of rows) {
    row.addEventListener('click', () => openRoom(row.dataset.room!));
    row.addEventListener('pointerenter', () => setActive(row.dataset.room!, false));
    row.addEventListener('pointerleave', () => setActive(null, false));
    row.addEventListener('focus', () => setActive(row.dataset.room!, true));
    row.addEventListener('blur', () => setActive(null, true));
  }

  // запасной вариант: если постер не открылся, показываем SVG плана
  const poster = stage.element.querySelector('img.poster') as HTMLImageElement;
  poster.addEventListener('error', async () => {
    try {
      const res = await fetch(asset(plan.svg));
      const svg = await res.text();
      const holder = el(`<div class="plan-svg">${svg}</div>`);
      for (const r of rooms) {
        const group = holder.querySelector<SVGElement>(`#${CSS.escape(r.id)}`);
        if (!group) continue;
        group.style.cursor = 'pointer';
        group.addEventListener('click', () => openRoom(r.id));
      }
      stage.element.appendChild(holder);
    } catch {
      /* без схемы остаётся список комнат */
    }
  });

  return {
    element: node,
    stageIndex: 2,
    stageLabel: 'Комната',
    focusTarget: rows[0],
    dispose() {
      stage.dispose();
    },
  };
}
