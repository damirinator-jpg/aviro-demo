import { asset, data, roomsOfBuilding } from '../data';
import { type Route } from '../router';
import { el, icons } from '../utils';
import { gestures } from '../gestures';
import type { Screen } from '../screen';
import '../orbit.css';

const spaces = data.buildings.map((b) => ({
  title: b.title,
  desc: b.description,
  building: b.id,
  action: b.id === 'hotel' || b.id === 'office' ? 'Выбрать комнату' : 'Выбрать зону',
  image: b.photo,
  href: `#/plan/${b.id}`,
}));
const count = spaces.length;
const warmed = new Set<string>();
function warmRooms(index: number) {
  if (index < 0 || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
    return;
  for (const { room } of roomsOfBuilding(spaces[index].building)) {
    if (warmed.has(room.image)) continue;
    warmed.add(room.image);
    const img = new Image();
    img.decoding = 'async';
    img.src = asset(room.image);
    img.decode().catch(() => warmed.delete(room.image));
  }
}
const number = (n: number) => String(n).padStart(2, '0');
// A fixed ray map projects an interior into a convex glass lens. Only transforms change in motion.
const N = 400;
const projection = new Int32Array(N * N);
for (let y = 0; y < N; y++)
  for (let x = 0; x < N; x++) {
    const u = (2 * x + 1) / N - 1,
      v = (2 * y + 1) / N - 1;
    const r = Math.min(1, Math.hypot(u, v));
    const bend = 0.83 + 0.17 * r * r + 0.34 * (1 - Math.sqrt(1 - r * r)) ** 3;
    const sx = Math.floor(N * (1.5 + u * bend * 1.1)),
      sy = Math.floor(N * (0.75 + v * bend * 0.555));
    projection[y * N + x] = 4 * (sy * 3 * N + sx);
  }
const textures = new Map<string, Promise<HTMLCanvasElement>>();
function lens(src: string) {
  if (!textures.has(src))
    textures.set(
      src,
      (async () => {
        const photo = new Image();
        photo.src = asset(src);
        await photo.decode();
        const temp = document.createElement('canvas');
        temp.width = N * 3;
        temp.height = N * 1.5;
        const ctx = temp.getContext('2d', { willReadFrequently: true })!;
        const scale = Math.max(temp.width / photo.width, temp.height / photo.height);
        const w = photo.width * scale,
          h = photo.height * scale;
        ctx.drawImage(photo, (temp.width - w) / 2, (temp.height - h) / 2, w, h);
        const pixels = ctx.getImageData(0, 0, temp.width, temp.height).data;
        const out = document.createElement('canvas');
        out.width = out.height = N;
        const draw = out.getContext('2d')!,
          dest = draw.createImageData(N, N);
        for (let i = 0; i < projection.length; i++) {
          const j = projection[i],
            k = i * 4;
          dest.data[k] = pixels[j];
          dest.data[k + 1] = pixels[j + 1];
          dest.data[k + 2] = pixels[j + 2];
          dest.data[k + 3] = 255;
        }
        draw.putImageData(dest, 0, 0);
        return out;
      })(),
    );
  return textures.get(src)!;
}
let visited = false;
const pose = (i: number, turn = 0, scale = 1) => {
  const angle = i * 2 * Math.PI / count + turn;
  const x = (100 * Math.sin(angle)).toFixed(4);
  const y = (-100 * Math.cos(angle)).toFixed(4);
  return `translate3d(calc(var(--rx) * ${x}% - 50%),calc(var(--ry) * ${y}% - 50%),0) scale(${scale})`;
};

export function renderBuildings(route: Extract<Route, { name: 'building' }>): Screen {
  const node = el(`<section class="orbit" aria-label="Пространства">
    <div class="scene-back" aria-hidden="true">${spaces.map(s => `<img draggable="false" alt="" src="${asset(s.image)}">`).join('')}</div>
    <div class="dial">
      <div class="orb-center">
        <div aria-live="polite" aria-atomic="true" class="orb-info"><div class="orb-index"></div><h1></h1><p></p></div>
        <a data-cta class="orb-link"></a>
      </div>
      ${spaces.map((s, i) => `<a class="orb" data-orb="${i}" href="${s.href}" aria-label="${s.title}" draggable="false"><span class="crystal"><span class="glass"></span></span></a>`).join('')}
    </div>
    <button class="orbit-prev" aria-label="Предыдущее пространство">${icons.chevronLeft}</button>
    <button class="orbit-next" aria-label="Следующее пространство">${icons.chevronRight}</button>
    <div class="orbit-bottom">
      <span class="orbit-help"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"><path d="M4 3l16 8-7 2-3 7z"/></svg><span>Наведите на сферу</span></span>
      <button class="replay" aria-label="Повторить анимацию">${icons.reset}<span>Повторить анимацию</span></button>
    </div>
  </section>`);
  const orbs = Array.from(node.querySelectorAll<HTMLAnchorElement>('.orb'));
  const photos = Array.from(node.querySelectorAll<HTMLImageElement>('.scene-back img'));
  const center = node.querySelector<HTMLElement>('.orb-info')!;
  const link = node.querySelector<HTMLAnchorElement>('[data-cta]')!;
  const replay = node.querySelector<HTMLButtonElement>('.replay')!;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let active = -1;
  let preview = -1;
  let timer: number | undefined;
  let entrance: Animation[] = [];
  let textEffect: Animation | undefined;
  let lastPointer = '';
  let downOnPreview = false;

  function choose(i: number) {
    if (i === active) return;
    const initial = active === -1;
    active = i;
    const s = spaces[i];
    orbs.forEach((orb, j) => {
      orb.classList.toggle('picked', i === j);
      if (i === j) orb.setAttribute('aria-current', 'true');
      else orb.removeAttribute('aria-current');
    });
    center.querySelector('.orb-index')!.textContent = `Пространство ${number(i + 1)} / ${number(count)}`;
    center.querySelector('h1')!.textContent = s.title;
    center.querySelector('p')!.textContent = s.desc;
    link.href = s.href;
    link.innerHTML = s.action + icons.arrowRight;
    link.setAttribute('aria-label', s.action + ' · ' + s.title);
    if (!initial && !motion.matches && center.animate) {
      textEffect?.cancel();
      textEffect = center.animate([{ opacity: 0.4, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
        { duration: 235, easing: 'cubic-bezier(.16,.76,.23,1)' });
    }
  }
  // The chosen space and the transient photograph are independent. Moving from
  // a sphere to its link clears the picture without changing the destination.
  function background(index: number) {
    window.clearTimeout(timer);
    if (preview === index) return;
    preview = index;
    if (index >= 0) warmRooms(index);
    photos.forEach((photo, i) => photo.classList.toggle('on', i === index));
    node.classList.toggle('has-scene', index >= 0);
  }
  function hide() { background(-1); }
  function settle() {
    entrance.forEach(effect => effect.cancel());
    entrance = [];
    node.classList.remove('in-flight');
  }
  function play(full = false) {
    settle();
    hide();
    if (motion.matches || !node.animate) return;
    node.classList.add('in-flight');
    // Keep the final transforms in the layout. Cancelling for a click, a
    // keyboard command or a route change always yields exact sphere bounds.
    entrance = orbs.map((orb, i) => {
      const keys = Array.from({ length: 41 }, (_, k) => {
        const t = k / 40, u = (1 - t) ** 3;
        return {
          transform: pose(i, -(full ? 2.05 : 0.52) * u, 1 - u * 0.21),
          opacity: Math.min(1, (full ? 0 : 0.3) + t * 3.9),
        };
      });
      return orb.animate(keys, { duration: full ? 1250 : 830, delay: i * (full ? 63 : 28), fill: 'backwards' });
    });
    const batch = entrance;
    Promise.all(batch.map(a => a.finished)).then(() => {
      if (batch === entrance) settle();
    }, () => {});
  }
  function previewSpace(i: number) {
    settle();
    choose(i);
    background(i);
  }
  function step(d: number) {
    const next = (active + d + count) % count;
    if (document.activeElement?.matches('.orb')) orbs[next].focus({ preventScroll: true });
    previewSpace(next);
    if (!orbs[next].matches(':focus-visible')) timer = window.setTimeout(hide, 1800);
  }
  choose(Math.max(0, spaces.findIndex(s => s.building === route.buildingId)));
  for (const [i, orb] of orbs.entries()) {
    orb.style.transform = pose(i);
    const glass = orb.querySelector<HTMLElement>('.glass')!;
    glass.style.backgroundImage = 'url("' + photos[i].src + '")';
    lens(spaces[i].image).then(canvas => {
      if (!node.isConnected) return;
      glass.replaceChildren(canvas);
      glass.style.backgroundImage = '';
    }).catch(() => { /* Keep the native photograph if canvas is unavailable. */ });
    const hover = (ev: PointerEvent) => {
      if (ev.pointerType === 'touch' || ev.buttons) return;
      if (preview !== i) previewSpace(i);
    };
    orb.addEventListener('pointerenter', ev => {
      if (!entrance.length && !document.querySelector('.passage')) hover(ev);
    });
    orb.addEventListener('pointermove', hover);
    orb.addEventListener('pointerleave', ev => {
      if (ev.pointerType !== 'touch' && preview === i) hide();
    });
    orb.addEventListener('focus', () => {
      if (orb.matches(':focus-visible') && lastPointer !== 'touch') previewSpace(i);
    });
    orb.addEventListener('blur', () => {
      if (preview === i) hide();
    });
    orb.addEventListener('click', ev => {
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
      if (lastPointer === 'touch' && ev.detail && !downOnPreview) {
        ev.preventDefault();
        previewSpace(i);
        return;
      }
      settle();
      choose(i);
    });
  }
  node.addEventListener('pointerdown', e => {
    const target = e.target as Element;
    lastPointer = e.pointerType;
    const orb = target.closest<HTMLElement>('.orb');
    downOnPreview = !!orb && preview === Number(orb.dataset.orb);
    if (!target.closest('.orb,.orb-link,button')) hide();
  }, true);
  node.addEventListener('pointercancel', hide);
  node.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hide(); });
  const detach = gestures(node, 'orbit', step, '.replay,.orbit-next,.orbit-prev');
  link.addEventListener('click', settle);
  replay.onclick = () => play(true);
  node.querySelector('.orbit-prev')!.addEventListener('click', () => step(-1));
  node.querySelector('.orbit-next')!.addEventListener('click', () => step(1));
  function key(ev: KeyboardEvent) {
    lastPointer = '';
    if (ev.altKey || ev.ctrlKey || ev.metaKey || ev.defaultPrevented || document.querySelector('.menu-sheet,.passage,.megamenu:not([hidden])'))
      return;
    if (ev.key === 'Escape') hide();
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') {
      ev.preventDefault();
      step(ev.key === 'ArrowRight' ? 1 : -1);
    }
    if (ev.key === 'Enter' && !ev.repeat && (document.activeElement === document.body || document.activeElement?.id === 'main')) {
      ev.preventDefault();
      link.click();
    }
  }
  function motionChanged() {
    replay.hidden = motion.matches;
    settle();
    textEffect?.cancel();
  }
  motionChanged();
  // The template initially belongs to an inert document without an animation
  // timeline. Wait for the router to mount it in the live document first.
  if (!visited && !document.querySelector('.passage')) queueMicrotask(() => {
    if (node.isConnected) play();
  });
  visited = true;
  motion.addEventListener('change', motionChanged);
  window.addEventListener('keydown', key);
  window.addEventListener('blur', hide);
  document.addEventListener('visibilitychange', hide);
  return {
    element: node,
    stageIndex: 1,
    stageLabel: 'Пространства',
    dispose() {
      settle();
      textEffect?.cancel();
      detach();
      motion.removeEventListener('change', motionChanged);
      window.removeEventListener('keydown', key);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', hide);
      window.clearTimeout(timer);
    },
  };
}
