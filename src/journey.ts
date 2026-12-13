import { asset, data } from './data';
import type { Route } from './router';
import { coverPoint, prefersReducedMotion } from './utils';
import './journey.css';

type Plan = Extract<Route, { name: 'plan' }>;
type Category = Extract<Route, { name: 'category' }>;
type Frame = (t: number) => Keyframe;
const mix = (x: number, y: number, t: number) => x + (y - x) * t;
function ease(t: number, start: number, end: number) {
  const x = Math.max(0, Math.min(1, (t - start) / (end - start)));
  return x * x * (3 - 2 * x);
}
const px = (n: number) => n.toFixed(2) + 'px';
const move = (x: number, y: number, s: number) => `translate3d(${px(x)},${px(y)},0) scale(${s})`;
function layer(host: HTMLElement, name: string) {
  const n = document.createElement('div');
  n.className = name;
  host.append(n);
  return n;
}
// Lay out the whole image before animating. Cropping a portrait viewport first
// would throw away the side pixels needed when the crop returns to landscape.
function fitPlane(img: HTMLImageElement, w: number, h: number, iw: number, ih: number) {
  const scale = Math.max(w / iw, h / ih);
  const x = iw * scale,
    y = ih * scale;
  Object.assign(img.style, {
    position: 'absolute',
    maxWidth: 'none',
    maxHeight: 'none',
    width: px(x),
    height: px(y),
    left: px((w - x) / 2),
    top: px((h - y) / 2),
  });
  return scale;
}
function copyCanvases(from: HTMLElement, to: HTMLElement) {
  const copies = to.querySelectorAll('canvas');
  from.querySelectorAll('canvas').forEach((src, i) => copies[i]?.getContext('2d')?.drawImage(src, 0, 0));
}
// Snapshot only the small navigation screens. Do not copy the catalog, its listeners or IDs.
function still(host: HTMLElement, source: HTMLElement) {
  const frame = layer(host, 'still');
  frame.inert = true;
  const shell = source.closest<HTMLElement>('.shell')!;
  const clone = shell.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  clone.style.top = px(shell.getBoundingClientRect().top);
  clone.style.width = px(shell.offsetWidth);
  copyCanvases(shell, clone);
  shell.querySelectorAll<HTMLElement>('.room-pair img').forEach((photo, i) => {
    clone.querySelectorAll<HTMLElement>('.room-pair img')[i].style.transform =
      getComputedStyle(photo).transform;
  });
  // The clone uses the selected photo immediately. Freezing the first frame
  // of the CSS fade would leave white text on an empty background on fast taps.
  const crystals = clone.querySelectorAll<HTMLElement>('.orb .crystal');
  shell.querySelectorAll('.orb .crystal').forEach((crystal, i) => {
    crystals[i].style.transform = getComputedStyle(crystal).transform;
  });
  frame.append(clone);
  return frame;
}
let interrupt: (() => void) | undefined;
class Shot {
  host: HTMLElement;
  w = document.documentElement.clientWidth;
  h = window.innerHeight;
  effects: Animation[] = [];
  release: Array<() => void> = [];
  running = true;
  constructor(
    readonly ms: number,
    readonly reverse: boolean,
  ) {
    this.host = layer(document.body, 'passage');
    this.host.setAttribute('aria-hidden', 'true');
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    preference.addEventListener('change', this.stop);
    this.release.push(() => preference.removeEventListener('change', this.stop));
    const lock = (e: WheelEvent) => {
      if (!e.ctrlKey) e.preventDefault();
    };
    this.host.addEventListener('wheel', lock, { passive: false });
    // Release the UI even if a browser suspends the animation timeline.
    const deadline = window.setTimeout(this.stop, ms + 650);
    this.release.push(() => window.clearTimeout(deadline));
    interrupt = this.stop;
    window.addEventListener('resize', this.stop);
    window.addEventListener('pagehide', this.stop);
    document.addEventListener('visibilitychange', this.stop);
  }
  // Sample perspective paths once, then hand the whole timeline to the browser.
  run(node: HTMLElement, frame: Frame, steps = 36) {
    if (!this.running) return;
    const keys = Array.from({ length: steps + 1 }, (_, i) => frame(i / steps));
    this.effects.push(
      node.animate(keys, { duration: this.ms, fill: 'both', direction: this.reverse ? 'reverse' : 'normal' }),
    );
  }
  play() {
    if (!this.running) return;
    Promise.all(this.effects.map((a) => a.finished)).then(this.stop, this.stop);
  }
  stop = () => {
    if (!this.running) return;
    this.running = false;
    this.effects.forEach((a) => a.cancel());
    this.release.forEach((fn) => fn());
    this.host.remove();
    window.removeEventListener('resize', this.stop);
    window.removeEventListener('pagehide', this.stop);
    document.removeEventListener('visibilitychange', this.stop);
    interrupt = undefined;
  };
}

// Optical centre of each photo, normalized in the original (uncropped) image.
const views: Record<string, [number, number, number]> = {
  hotel: [0.5, 0.69, 3.25],
  office: [0.5, 0.826, 3.45],
  terrace: [0.435, 0.565, 1.43],
  restaurant: [0.699, 0.48, 1.57],
  spa: [0.565, 0.429, 1.42],
};

function entrance(shot: Shot, dial: HTMLElement, plan: HTMLElement, id: string) {
  const { w, h, host } = shot;
  const cx = w / 2, cy = h / 2;
  const index = data.buildings.findIndex(b => b.id === id);
  const scene = data.buildings[index];
  const orb = dial.querySelector<HTMLElement>(`[data-orb="${index}"] .crystal`)!;
  const rect = orb.getBoundingClientRect();
  if (!rect.width || !w || !h) return shot.stop();
  const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
  const radius = Math.hypot(cx, cy) + 4;
  const photo = dial.querySelectorAll<HTMLImageElement>('.scene-back img')[index];
  const hero = photo.cloneNode() as HTMLImageElement;
  hero.removeAttribute('style');
  const firstRoom = data.rooms[data.plans[scene.plan].rooms[0]];
  const facade = scene.photo !== firstRoom.image;
  const [iw, ih] = photo.naturalWidth ? [photo.naturalWidth, photo.naturalHeight] :
    facade ? [1250, 623] : firstRoom.imageSize;
  const base = fitPlane(hero, w, h, iw, ih);
  const [fx, fy, zoom] = views[id] ?? [0.5, 0.5, 1.4];

  // Rearrange the view behind the photograph only while it covers the viewport.
  shot.run(plan, t => ({ opacity: ease(t, 0.41, 0.49) }), 16);
  const iris = layer(host, 'threshold');
  const outside = layer(iris, 'plane');
  outside.append(hero);
  const lens = layer(iris, 'lens-copy picked');
  lens.style.width = lens.style.height = px(rect.width);
  const paint = () => {
    if (!shot.running) return;
    const glass = orb.cloneNode(true) as HTMLElement;
    glass.style.transform = 'none';
    copyCanvases(orb, glass);
    lens.replaceChildren(glass);
  };
  paint();
  if (shot.reverse) requestAnimationFrame(paint);
  function circle(t: number) {
    const shift = ease(t, 0, 0.35);
    const grow = ease(t, 0, 0.402);
    return {
      x: mix(x, cx, shift), y: mix(y, cy, shift),
      r: mix(rect.width / 2, radius, grow ** 1.35),
    };
  }
  shot.run(lens, t => {
    const p = circle(t);
    return { transform: move(p.x - p.r, p.y - p.r, 2 * p.r / rect.width),
      opacity: 1 - ease(t, 0.083, 0.19) };
  }, 50);
  shot.run(iris, t => {
    const p = circle(t);
    return { clipPath: `circle(${px(p.r)} at ${px(p.x)} ${px(p.y)})` };
  }, 50);

  // The lens and photograph travel together. While the iris is opening, the
  // image must span its visible diameter on both axes, including in portrait.
  function push(t: number) {
    const p = circle(t);
    const advance = ease(t, 0.224, facade ? 0.754 : 0.666);
    const scale = Math.max(
      mix(Math.min(1, rect.width * 1.35 / Math.min(w, h)), 1, ease(t, 0.012, 0.338)),
      Math.min(1, (2 * p.r + 2) / Math.min(iw * base, ih * base)),
    ) + (zoom - 1) * (facade ? advance ** 1.5 : advance);
    function offset(center: number, focal: number, size: number, viewport: number) {
      const travel = size * scale;
      const min = Math.min(viewport * 0.5, center + p.r) - travel * 0.5;
      const max = Math.max(-viewport * 0.5, center - p.r) + travel * 0.5;
      const target = center * (1 - ease(t, 0.18, 0.34)) + (0.5 - focal) * travel * advance;
      return Math.max(min, Math.min(target, max));
    }
    return {
      dx: offset(p.x - cx, fx, iw * base, w),
      dy: offset(p.y - cy, fy, ih * base, h), scale,
    };
  }
  const cards = plan.querySelectorAll<HTMLElement>('.room-pair a');
  const tile = cards[0];
  const finish = tile.getBoundingClientRect();
  const showPhotos = finish.width > 0;
  let landing = outside, stillImage = hero;
  // Split the actual exterior at the entrance. Both halves share the same
  // projection until the doors slide apart to reveal the room behind them.
  if (facade) {
    const portal = layer(iris, 'threshold');
    iris.prepend(portal);
    landing = layer(portal, 'plane');
    stillImage = tile.querySelector('img')!.cloneNode() as HTMLImageElement;
    stillImage.removeAttribute('style');
    landing.append(stillImage);
    fitPlane(stillImage, w, h, ...firstRoom.imageSize);
    const right = outside.cloneNode(true) as HTMLElement;
    iris.insertBefore(right, lens);
    for (const [pane, sign] of [[outside, -1], [right, 1]] as const) {
      pane.style.clipPath = sign < 0
        ? 'inset(0 calc(50% - .5px) 0 0)'
        : 'inset(0 0 0 calc(50% - .5px))';
      const edge = layer(pane, 'door-edge');
      if (sign > 0) edge.style.transform = 'scaleX(-1)';
      shot.run(pane.querySelector('img')!, t => {
        const { dx, dy, scale } = push(t);
        return { transform: move(dx, dy, scale) };
      }, 54);
      shot.run(pane, t => {
        const open = ease(t, 0.515, 0.76);
        return { transform: move((cx + 2) * sign * open, 0, 1), opacity: 1 - ease(t, 0.683, 0.759) };
      }, 54);
      shot.run(edge, t => ({ opacity: ease(t, 0.482, 0.535) * (1 - ease(t, 0.68, 0.76)) }));
    }
    shot.run(portal, t => ({ opacity: ease(t, 0.403, 0.509) }));
  }
  if (showPhotos) {
    const [rw, rh] = firstRoom.imageSize;
    const finalScale = Math.max(finish.width / rw, finish.height / rh) / Math.max(w / rw, h / rh);
    const settle = (t: number) => ease(t, facade ? 0.76 : 0.677, 0.985);
    const sides = [finish.top, w - finish.right, h - finish.bottom, finish.left];
    shot.run(landing, t => {
      const s = settle(t);
      const inset = sides.map(v => px(v * s)).join(' ');
      return { clipPath: `inset(${inset} round ${px(s * 17)})`, opacity: 1 - ease(t, 0.955, 1) };
    }, 52);
    shot.run(stillImage, t => {
      const s = settle(t);
      const pose = facade ? { dx: 0, dy: 0, scale: 1 + 0.14 * ease(t, 0.51, 0.766) } : push(t);
      return { transform: move(
        mix(pose.dx, finish.x + finish.width / 2 - cx, s),
        mix(pose.dy, finish.y + finish.height / 2 - cy, s),
        mix(pose.scale, finalScale, s),
      ) };
    }, 54);
    cards.forEach((card, index) => {
      shot.run(card.querySelector('span')!, t => ({ opacity: ease(t, index ? 0.797 : 0.86, 1) }));
    });
  } else {
    // When returning from the schematic map there is no photo tile to land on.
    if (!facade) shot.run(hero, t => {
      const p = push(t);
      return { transform: move(p.dx, p.dy, p.scale) };
    });
    shot.run(iris, t => ({ opacity: 1 - ease(t, 0.764, 1) }));
  }
  shot.play();
}


function intoRoom(shot: Shot, plan: HTMLElement, room: HTMLElement, id: string) {
  const { w, h, host } = shot;
  const tile = plan.querySelector<HTMLElement>(`.room-pair [data-room="${id}"]`)!;
  const map = tile.offsetWidth === 0;
  const start = map ? plan.querySelector<HTMLElement>(`.flat-map a[href$="/${id}"]`)! : tile;
  const a = start.getBoundingClientRect();
  const b = room.querySelector('.room-figure')!.getBoundingClientRect();
  const box = layer(host, 'plane');
  const img = new Image();
  img.src = asset(data.rooms[id].image);
  box.append(img);
  const [iw, ih] = data.rooms[id].imageSize;
  const factor = fitPlane(img, w, h, iw, ih);
  const cover = (width: number, height: number) => Math.max(width / iw, height / ih) / factor;
  const initial =
    cover(a.width, a.height) * (map ? 1 : tile.querySelector('img')!.getBoundingClientRect().width / a.width);
  const final = cover(b.width, b.height);
  // A single, continuous picture changes crop, without stretching to the card's aspect ratio.
  shot.run(box, (t) => {
    const f = ease(t, 0, 0.59),
      g = ease(t, 0.54, 0.945);
    const gutter = (from: number, to: number) => px(from * (1 - f) + to * g);
    return {
      clipPath: `inset(${gutter(a.top, b.top)} ${gutter(w - a.right, w - b.right)} ${gutter(h - a.bottom, h - b.bottom)} ${gutter(a.left, b.left)} round ${gutter(17, 14)})`,
      opacity: ease(t, 0, 0.14) * (1 - ease(t, 0.883, 1)),
    };
  });
  shot.run(img, (t) => {
    const f = ease(t, 0, 0.59),
      g = ease(t, 0.54, 0.945);
    const x = (a.x + (a.width - w) * 0.5) * (1 - f) + (b.x + (b.width - w) * 0.5) * g;
    const y = (a.y + (a.height - h) * 0.5) * (1 - f) + (b.y + (b.height - h) * 0.5) * g;
    return { transform: move(x, y, mix(mix(initial, 1.065, f), final, g)) };
  });
  shot.play();
}

function modal(shot: Shot, picker: HTMLDialogElement, cat: Category, screen: HTMLElement, product: boolean) {
  const { host } = shot;
  const shade = layer(host, 'shade');
  if (shot.reverse) host.prepend(shade);
  const figure = screen.querySelector<HTMLElement>('.room-figure');
  if (figure && !product) {
    const room = data.rooms[cat.roomId];
    const pin = room.hotspots.find((h) => h.category === cat.categoryId);
    const { left, top } = coverPoint(
      figure.clientWidth,
      figure.clientHeight,
      ...room.imageSize,
      ...(pin?.xyPct ?? ([50, 50] as [number, number])),
    );
    const image = figure.querySelector('img')!;
    const clip = (n: number, s: number) => Math.max(0, Math.min(n, s));
    const x = clip(left, figure.clientWidth),
      y = clip(top, figure.clientHeight);
    const rect = figure.getBoundingClientRect();
    picker.style.transformOrigin = `${px(rect.left + x - picker.getBoundingClientRect().left)} ${px(rect.top + y - picker.getBoundingClientRect().top)}`;
    image.style.transformOrigin = px(x) + ' ' + px(y);
    if (!shot.reverse) {
      image.style.transform = 'scale(1.155)';
      figure.querySelectorAll<HTMLElement>('.hotspot').forEach((n) => (n.style.opacity = '0'));
    }
    shot.run(image, (t) => ({ transform: `scale(${1 + 0.155 * ease(t, 0, 0.83)})` }));
    figure
      .querySelectorAll<HTMLElement>('.hotspot')
      .forEach((n) => shot.run(n, (t) => ({ opacity: 1 - ease(t, 0, 0.34) })));
  }
  shot.run(shade, (t) => ({ opacity: ease(t, product ? 0 : 0.26, 0.9) }));
  shot.run(picker, (t) => {
    const s = ease(t, product ? 0 : 0.29, 1);
    return {
      opacity: ease(t, product ? 0.05 : 0.32, 0.85),
      transform: move(0, product ? 0 : (1 - s) * 18, mix(product ? 1.08 : 0.87, 1, 1 - (1 - s) ** 1.5)),
    };
  });
  shot.play();
}

// A native dialog must stay in the top layer when active. Only the closing view
// uses a detached, inert copy so that browser Back works without a second history entry.
function toChooser(old: HTMLElement, cat: Category, leaving: boolean, product: boolean) {
  const shot = new Shot(product ? 360 : 540, leaving);
  const src = old.querySelector<HTMLDialogElement>('dialog.chooser');
  const copy = src?.cloneNode(true) as HTMLDialogElement | undefined;
  const positions = ['.p-scroll', '.facet-scroll'].map(
    (s) => [s, src?.querySelector(s)?.scrollTop || 0] as const,
  );
  const scrollY = window.scrollY;
  return (screen: HTMLElement) => {
    if (!product) window.scrollTo(0, scrollY);
    const picker = copy ?? screen.querySelector<HTMLDialogElement>('dialog.chooser');
    if (!picker) return shot.stop();
    picker.classList.add('travelling');
    if (copy) {
      copy.inert = true;
      copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
      copy.setAttribute('open', '');
      shot.host.appendChild(copy);
      for (const [s, pos] of positions) copy.querySelector(s)!.scrollTop = pos;
      modal(shot, copy, cat, screen, product);
    } else {
      shot.release.push(() => {
        picker.style.transformOrigin = '';
        // Keep the CSS entry animation disabled until this instance is closed.
        picker.style.animation = 'none';
        picker.classList.remove('travelling');
      });
      queueMicrotask(() => {
        if (shot.running && picker.isConnected) modal(shot, picker, cat, screen, product);
      });
    }
  };
}

let mapOf: string | undefined;
let planScroll = 0;
export function startJourney(before: Route | undefined, after: Route, old?: HTMLElement) {
  interrupt?.();
  if (!old || !before) return;
  if (before.name === 'plan' && after.name === 'room') {
    mapOf = old.querySelector('.room-pair[hidden]') ? before.buildingId : undefined;
    planScroll = window.scrollY;
  }
  const restorePlan = (next: HTMLElement) => {
    if (after.name !== 'plan' || before.name !== 'room' || before.buildingId !== after.buildingId) return;
    if (mapOf === after.buildingId) next.querySelector<HTMLButtonElement>('[data-map]')?.click();
    window.scrollTo(0, planScroll);
  };
  if (!Element.prototype.animate || prefersReducedMotion() || document.hidden)
    return after.name === 'plan' && before.name === 'room' ? restorePlan : undefined;
  if (before.name === 'category' || after.name === 'category') {
    const cat = (before.name === 'category' ? before : after) as Category;
    const other = before.name === 'category' ? after : before;
    if (
      cat.from === 'catalog' ||
      (other.name !== 'room' && other.name !== 'item') ||
      cat.roomId !== other.roomId ||
      (other.name === 'item' && other.categoryId !== cat.categoryId)
    )
      return;
    return toChooser(old, cat, before.name === 'category', other.name === 'item');
  }
  const plan = (before.name === 'plan' ? before : after.name === 'plan' ? after : null) as Plan | null;
  if (!plan) return;
  const isPlan = before.name === 'plan';
  const other = isPlan ? after : before;
  if (other.name === 'building') {
    const shot = new Shot(isPlan ? 960 : 1420, isPlan);
    const previous = still(shot.host, old);
    if (!isPlan) {
      const lens = previous.querySelector<HTMLElement>(`a[href="#/plan/${plan.buildingId}"].orb`);
      if (lens) lens.style.visibility = 'hidden';
      previous
        .querySelectorAll<HTMLElement>('.orb,.orb-center,.orbit-bottom,.orbit-prev,.orbit-next')
        .forEach((node) => shot.run(node, (t) => ({ opacity: 1 - ease(t, 0.01, 0.27) })));
    }
    return (next: HTMLElement) => {
      const dial = isPlan ? next : previous;
      if (isPlan) {
        const lens = next.querySelector<HTMLElement>(`a[href="#/plan/${plan.buildingId}"].orb`);
        if (lens) {
          lens.style.visibility = 'hidden';
          shot.release.push(() => (lens.style.visibility = ''));
        }
        next
          .querySelectorAll<HTMLElement>('.orb,.orb-center,.orbit-bottom,.orbit-prev,.orbit-next')
          .forEach((n) => shot.run(n, (t) => ({ opacity: 1 - ease(t, 0.01, 0.27) })));
      }
      const picker = isPlan ? previous : still(shot.host, next);
      entrance(shot, dial, picker, plan.buildingId);
    };
  }
  if (other.name === 'room' && other.buildingId === plan.buildingId) {
    const shot = new Shot(865, !isPlan);
    const previous = still(shot.host, old);
    return (next: HTMLElement) => {
      if (!isPlan) restorePlan(next);
      shot.run(previous, (t) => ({ opacity: isPlan ? 1 - ease(t, 0.43, 0.65) : ease(t, 0.43, 0.65) }));
      intoRoom(shot, isPlan ? previous : next, isPlan ? next : previous, other.roomId);
    };
  }
}
