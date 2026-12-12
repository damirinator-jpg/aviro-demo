export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const tpl = document.createElement('template');
  tpl.innerHTML = html.trim();
  return tpl.content.firstElementChild as T;
}

export function qs<T extends Element = HTMLElement>(root: ParentNode, sel: string): T | null {
  return root.querySelector(sel) as T | null;
}

export function qsa<T extends Element = HTMLElement>(root: ParentNode, sel: string): T[] {
  return Array.from(root.querySelectorAll(sel)) as T[];
}

/**
 * Положение точки на фото при object-fit: cover.
 * Координаты заданы в процентах от исходного кадра.
 */
export function coverPoint(
  boxW: number,
  boxH: number,
  imgW: number,
  imgH: number,
  xPct: number,
  yPct: number,
): { left: number; top: number } {
  const s = Math.max(boxW / imgW, boxH / imgH);
  const left = (boxW - imgW * s) / 2 + (xPct * imgW * s) / 100;
  const top = (boxH - imgH * s) / 2 + (yPct * imgH * s) / 100;
  return { left, top };
}

export interface SwipeOptions {
  onSwipe: (direction: 1 | -1) => void;
  /** Блокировать клик сразу после жеста. */
  onGestureEnd?: (moved: boolean) => void;
}

/** Горизонтальный свайп: сдвиг от 48 CSS px и преобладание по X в 1,35 раза. */
export function attachSwipe(node: HTMLElement, opts: SwipeOptions): () => void {
  let startX = 0;
  let startY = 0;
  let tracking = false;
  let fired = false;

  const down = (ev: PointerEvent) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    tracking = true;
    fired = false;
    startX = ev.clientX;
    startY = ev.clientY;
  };

  const move = (ev: PointerEvent) => {
    if (!tracking || fired) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (Math.abs(dx) >= 48 && Math.abs(dx) >= Math.abs(dy) * 1.35) {
      fired = true;
      opts.onSwipe(dx < 0 ? 1 : -1);
    }
  };

  const up = () => {
    if (!tracking) return;
    tracking = false;
    opts.onGestureEnd?.(fired);
  };

  node.addEventListener('pointerdown', down);
  node.addEventListener('pointermove', move);
  node.addEventListener('pointerup', up);
  node.addEventListener('pointercancel', up);
  node.addEventListener('pointerleave', up);

  return () => {
    node.removeEventListener('pointerdown', down);
    node.removeEventListener('pointermove', move);
    node.removeEventListener('pointerup', up);
    node.removeEventListener('pointercancel', up);
    node.removeEventListener('pointerleave', up);
  };
}

let toastTimer = 0;
export function toast(message: string): void {
  const prev = document.querySelector('.toast');
  if (prev) prev.remove();
  const node = el(`<div class="toast" role="status">${escapeHtml(message)}</div>`);
  document.body.appendChild(node);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.remove(), 2600);
}

export const icons = {
  arrowRight:
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M5 19 19 5M9 5h10v10"/></svg>',
  arrowLeft:
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>',
  chevronLeft:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M20 12H4m6-6-6 6 6 6"/></svg>',
  chevronRight:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 12h16m-6-6 6 6-6 6"/></svg>',
  plus:
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  grid:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.6"/><rect x="14" y="3" width="7" height="7" rx="1.6"/><rect x="3" y="14" width="7" height="7" rx="1.6"/><rect x="14" y="14" width="7" height="7" rx="1.6"/></svg>',
  bookmark:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 3.8h12v17l-6-4.4-6 4.4z"/></svg>',
  burger:
    '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7h18M3 17h18"/></svg>',
  rotateLeft:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 5 5 9l4 4"/><path d="M5 9h8a6 6 0 1 1 0 12h-3"/></svg>',
  rotateRight:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m15 5 4 4-4 4"/><path d="M19 9h-8a6 6 0 1 0 0 12h3"/></svg>',
  reset:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M4 12a8 8 0 1 1 2.6 5.9"/><path d="M4 19v-5h5"/></svg>',
};
