import { attachSwipe } from './utils';

type Step = 1 | -1;
// One macOS wheel gesture can continue after the route mounts a new carousel.
const bursts = new Map<string, { last: number; sum: number; fired: boolean }>();
export function gestures(
  node: HTMLElement,
  scope: string,
  move: (dir: Step) => void,
  skip = 'canvas, input, textarea, select',
) {
  const b = bursts.get(scope) ?? { last: -Infinity, sum: 0, fired: false };
  bursts.set(scope, b);
  let ignoreUntil = 0;
  let ignorePointer = false;
  function down(e: PointerEvent) {
    ignorePointer = !!(e.target as Element).closest(skip);
  }
  function guard(e: MouseEvent) {
    if (e.detail && performance.now() < ignoreUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || e.metaKey || e.defaultPrevented || (e.target as Element).closest(skip)) return;
    const dx = e.deltaX,
      dy = e.deltaY;
    if (!dx || Math.abs(dx) < 1.35 * Math.abs(dy)) return;
    if (e.cancelable) e.preventDefault();
    const now = performance.now();
    if (now - b.last > 190) {
      b.sum = 0;
      b.fired = false;
    }
    b.last = now;
    if (b.fired) return;
    if (dx * b.sum < 0) b.sum = 0;
    b.sum += dx * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? node.clientWidth : 1);
    if (Math.abs(b.sum) >= 42) {
      b.fired = true;
      move(b.sum > 0 ? 1 : -1);
    }
  }
  node.addEventListener('pointerdown', down, true);
  node.addEventListener('click', guard, true);
  node.addEventListener('wheel', wheel, { passive: false });
  const preventDrag = (e: DragEvent) => e.preventDefault();
  node.addEventListener('dragstart', preventDrag);
  const detach = attachSwipe(node, {
    onSwipe(dir) {
      if (ignorePointer) return;
      ignoreUntil = performance.now() + 450;
      move(dir);
    },
    onGestureEnd(moved) {
      if (moved && !ignorePointer) ignoreUntil = performance.now() + 300;
    },
  });
  return () => {
    detach();
    node.removeEventListener('dragstart', preventDrag);
    node.removeEventListener('pointerdown', down, true);
    node.removeEventListener('click', guard, true);
    node.removeEventListener('wheel', wheel);
  };
}
