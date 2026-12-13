import { asset, building, planOf, roomsOfBuilding } from '../data';
import { type Route } from '../router';
import { el, escapeHtml as esc, icons } from '../utils';
import type { Screen } from '../screen';

export function renderPlan(route: Extract<Route, { name: 'plan' }>): Screen {
  const b = building(route.buildingId)!,
    plan = planOf(b.id)!,
    rooms = roomsOfBuilding(b.id);
  const node = el(`<section class="screen room-choice">
  <nav class="crumbs"><a class="back" href="#/building/${b.id}">${icons.arrowLeft} <b>${esc(b.title)}</b></a></nav>
  <div class="room-top"><h1>${b.id === 'hotel' || b.id === 'office' ? 'Выберите комнату' : 'Выберите зону'}</h1>
   <button class="source" data-map aria-pressed="false">${icons.grid} ${esc(plan.title)}</button>
  </div>
  <div class="room-pair">${rooms
    .map(
      ({ id, room }) => `<a href="#/room/${b.id}/${id}" data-room="${id}">
   <img src="${asset(room.image)}" alt=""><span>${esc(room.title)} ${icons.arrowRight}</span></a>`,
    )
    .join('')}</div>
  <div class="flat-map" hidden><img alt="${esc(plan.title)}" src="${asset(plan.svg)}">
  ${rooms.map(({ id, room }) => `<a href="#/room/${b.id}/${id}" style="left:${room.planMarkerPct[0]}%;top:${room.planMarkerPct[1]}%">${esc(room.title)} ${icons.arrowRight}</a>`).join('')}</div>
 </section>`);
  const btn = node.querySelector('button')!,
    map = node.querySelector<HTMLElement>('.flat-map')!,
    pair = node.querySelector<HTMLElement>('.room-pair')!;
  btn.onclick = () => {
    map.hidden = !map.hidden;
    pair.hidden = !map.hidden;
    btn.setAttribute('aria-pressed', String(!map.hidden));
    btn.innerHTML = icons.grid + (map.hidden ? ' ' + esc(plan.title) : ' Фотографии');
  };
  return { element: node, stageIndex: 2, stageLabel: 'Помещения', dispose() {} };
}
