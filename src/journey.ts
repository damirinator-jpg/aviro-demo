import type { Route } from './router';
import { prefersReducedMotion } from './utils';
import './journey.css';

type Category = Extract<Route, { name: 'category' }>;

// One easing for every transition on the site: a calm acceleration that settles
// without overshoot. No springs, no bounce.
const EASE = 'cubic-bezier(.42,0,.25,1)';
const RISE = 16;

function layer(host: HTMLElement, name: string) {
  const node = document.createElement('div');
  node.className = name;
  host.append(node);
  return node;
}

let interrupt: (() => void) | undefined;

class Shot {
  host: HTMLElement;
  effects: Animation[] = [];
  release: Array<() => void> = [];
  running = true;
  constructor(
    readonly ms: number,
    host?: HTMLElement,
  ) {
    this.host = host ?? layer(document.body, 'passage');
    this.host.setAttribute('aria-hidden', 'true');
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    preference.addEventListener('change', this.stop);
    this.release.push(() => preference.removeEventListener('change', this.stop));
    // Release the interface even if the browser suspends the animation timeline.
    const deadline = window.setTimeout(this.stop, ms + 450);
    this.release.push(() => window.clearTimeout(deadline));
    interrupt = this.stop;
    window.addEventListener('resize', this.stop);
    window.addEventListener('pagehide', this.stop);
    document.addEventListener('visibilitychange', this.stop);
  }
  tween(node: HTMLElement, keys: Keyframe[], duration: number, delay = 0, reverse = false) {
    if (!this.running || !node.isConnected) return;
    this.effects.push(
      node.animate(keys, {
        duration,
        delay,
        easing: EASE,
        fill: 'both',
        direction: reverse ? 'reverse' : 'normal',
      }),
    );
  }
  play() {
    if (!this.running) return;
    if (!this.effects.length) return this.stop();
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
    if (interrupt === this.stop) interrupt = undefined;
  };
}

const fade = (from: number, to: number): Keyframe[] => [{ opacity: from }, { opacity: to }];
const rise = (): Keyframe[] => [
  { opacity: 0, transform: `translate3d(0,${RISE}px,0)` },
  { opacity: 1, transform: 'translate3d(0,0,0)' },
];

/**
 * Hold the leaving screen in place while the next one appears underneath it.
 * The header and the logo are never part of this layer, so they stay still.
 */
function holdOutgoing(old: HTMLElement, frozen: { height: number; headerH: string; paper: string }) {
  const main = document.querySelector<HTMLElement>('.main');
  if (!main) return null;
  const host = layer(main, 'passage inline');
  host.style.height = frozen.height.toFixed(2) + 'px';
  if (frozen.headerH) host.style.setProperty('--header-h', frozen.headerH);
  if (frozen.paper) host.style.setProperty('--paper', frozen.paper);
  const inner = document.createElement('div');
  inner.className = 'inner';
  old.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  if (old.id) old.removeAttribute('id');
  inner.append(old);
  host.append(inner);
  host.inert = true;
  return host;
}

function freeze() {
  const main = document.querySelector<HTMLElement>('.main');
  const shell = document.querySelector<HTMLElement>('.shell');
  const footer = document.querySelector<HTMLElement>('.footer');
  const style = shell ? getComputedStyle(shell) : null;
  return {
    height: main ? main.getBoundingClientRect().height : 0,
    headerH: style?.getPropertyValue('--header-h').trim() ?? '',
    paper: style?.getPropertyValue('--paper').trim() ?? '',
    footer: footer ? getComputedStyle(footer).display : '',
  };
}

/**
 * The home page gives the header a little less height and hides the footer.
 * Carry both over the first half of the dissolve, so the logo and the frame
 * stay where they were while the spheres are still on screen, and let them
 * settle at the one moment when neither screen is visible.
 */
function holdChrome(shot: Shot, frozen: ReturnType<typeof freeze>, at: number) {
  const shell = document.querySelector<HTMLElement>('.shell');
  const footer = document.querySelector<HTMLElement>('.footer');
  const restore: Array<() => void> = [];
  if (shell && frozen.headerH && getComputedStyle(shell).getPropertyValue('--header-h').trim() !== frozen.headerH) {
    shell.style.setProperty('--header-h', frozen.headerH);
    restore.push(() => shell.style.removeProperty('--header-h'));
  }
  if (footer && frozen.footer && getComputedStyle(footer).display !== frozen.footer) {
    footer.style.display = frozen.footer;
    restore.push(() => (footer.style.display = ''));
  }
  if (!restore.length) return;
  const settle = () => restore.splice(0).forEach((fn) => fn());
  const id = window.setTimeout(settle, at);
  shot.release.push(() => {
    window.clearTimeout(id);
    settle();
  });
}

function modal(shot: Shot, picker: HTMLDialogElement, reverse: boolean) {
  const shade = layer(shot.host, 'shade');
  if (reverse) shot.host.prepend(shade);
  shot.tween(shade, fade(0, 1), Math.round(shot.ms * 0.8), 0, reverse);
  shot.tween(
    picker,
    [
      { opacity: 0, transform: 'translate3d(0,12px,0)' },
      { opacity: 1, transform: 'translate3d(0,0,0)' },
    ],
    shot.ms,
    0,
    reverse,
  );
  shot.play();
}

// A native dialog must stay in the top layer while it is open. Only the closing
// view uses a detached, inert copy, so browser Back needs no extra history entry.
function toChooser(old: HTMLElement, product: boolean) {
  const shot = new Shot(product ? 300 : 360);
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
      for (const [s, pos] of positions) {
        const box = copy.querySelector(s);
        if (box) box.scrollTop = pos;
      }
      modal(shot, copy, true);
    } else {
      shot.release.push(() => {
        // Keep the CSS entry animation disabled until this instance is closed.
        picker.style.animation = 'none';
        picker.classList.remove('travelling');
      });
      queueMicrotask(() => {
        if (shot.running && picker.isConnected) modal(shot, picker, false);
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
    return toChooser(old, other.name === 'item');
  }

  const plan = before.name === 'plan' ? before : after.name === 'plan' ? after : null;
  if (!plan) return;
  const isPlan = before.name === 'plan';
  const other = isPlan ? after : before;
  if (other.name !== 'building' && !(other.name === 'room' && other.buildingId === plan.buildingId)) return;

  // Spheres → rooms is the long dissolve; every other step is the same move, shorter.
  const toOrbit = isPlan && other.name === 'building';
  const fromOrbit = !isPlan && other.name === 'building';
  const ms = fromOrbit ? 850 : toOrbit ? 700 : 560;
  const out = fromOrbit ? 400 : toOrbit ? 330 : 260;
  const inDelay = fromOrbit ? 300 : toOrbit ? 250 : 200;
  const frozen = freeze();

  return (next: HTMLElement) => {
    if (!isPlan && other.name === 'room') restorePlan(next);
    const host = holdOutgoing(old, frozen);
    if (!host) return;
    const shot = new Shot(ms, host);
    holdChrome(shot, frozen, Math.round((out + inDelay) / 2));
    // The spheres and the caption leave first; the photograph behind them
    // dissolves a little later, so the milk-white background returns calmly.
    const scene = fromOrbit ? old.querySelector<HTMLElement>('.scene-back') : null;
    const leaving = scene
      ? Array.from(old.children).filter((n): n is HTMLElement => n !== scene && n instanceof HTMLElement)
      : [old];
    leaving.forEach((node) => shot.tween(node, fade(1, 0), out));
    if (scene) shot.tween(scene, fade(1, 0), 400, 150);
    // Cards lift a little as they appear; the orbit only breathes in.
    shot.tween(next, toOrbit ? fade(0, 1) : rise(), ms - inDelay, inDelay);
    shot.play();
  };
}
