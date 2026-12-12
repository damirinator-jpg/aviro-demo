import { asset, scene as sceneSpec } from './data';
import { el, prefersReducedMotion } from './utils';
import { hasWebGL, mountScene, saveDataMode, type SceneHandle } from './viewer';

export interface StageOptions {
  sceneId: string;
  alt: string;
  /** Постер вместо указанного в сцене (например, цвет полотенец). */
  poster?: string;
  interactive?: boolean;
  intro?: boolean;
  colors?: { fabric: string; trim: string } | null;
  pickNodes?: string[];
  onPick?: (node: string) => void;
  onHover?: (node: string | null) => void;
  onCameraMove?: (moving: boolean) => void;
  onReady?: () => void;
  onUnavailable?: (reason: 'webgl' | 'error' | 'savedata') => void;
  /** Класс-модификатор для контейнера. */
  className?: string;
}

export interface Stage {
  element: HTMLElement;
  /** Сам кадр сцены (для расчёта координат меток). */
  frame: HTMLElement;
  setPoster(src: string): void;
  setColors(colors: { fabric: string; trim: string }): void;
  setHighlight(node: string | null): void;
  rotateBy(delta: number): void;
  resetView(): void;
  /** Доступно ли вращение в этот момент. */
  readonly live: boolean;
  dispose(): void;
}

export function createStage(opts: StageOptions): Stage {
  const spec = sceneSpec(opts.sceneId);
  const posterSrc = opts.poster ?? spec?.poster ?? '';
  const box = el(`
    <div class="stage-box ${opts.className ?? ''}">
      <div class="scene" data-interactive="${opts.interactive ? 'true' : 'false'}">
        <img class="poster"${posterSrc ? ` src="${asset(posterSrc)}"` : ' hidden'} alt="${opts.alt}" draggable="false" />
      </div>
    </div>
  `);
  const sceneEl = box.querySelector('.scene') as HTMLElement;
  const poster = box.querySelector('img.poster') as HTMLImageElement;

  let handle: SceneHandle | null = null;
  let disposed = false;
  let idle = 0;
  let pendingColors = opts.colors ?? null;

  const showNote = (text: string) => {
    const old = sceneEl.querySelector('.scene-fallback');
    if (old) old.remove();
    sceneEl.appendChild(el(`<p class="scene-fallback">${text}</p>`));
  };

  const start = () => {
    if (disposed || handle) return;
    handle = mountScene(sceneEl, {
      sceneId: opts.sceneId,
      interactive: opts.interactive,
      intro: opts.intro && !prefersReducedMotion(),
      colors: pendingColors,
      pickNodes: opts.pickNodes,
      onPick: opts.onPick,
      onHover: opts.onHover,
      onCameraMove: opts.onCameraMove,
      onReady: opts.onReady,
      onError: () => {
        showNote('3D-модель недоступна · показана визуализация');
        opts.onCameraMove?.(false);
        opts.onUnavailable?.('error');
      },
    });
  };

  if (!spec) {
    showNote('Сцена не найдена');
  } else if (!hasWebGL()) {
    showNote('3D недоступно в этом браузере · показана визуализация');
    opts.onUnavailable?.('webgl');
  } else if (saveDataMode()) {
    const btn = el<HTMLButtonElement>(
      '<button type="button" class="btn btn--ghost scene-load">Открыть 3D</button>',
    );
    btn.addEventListener('click', () => {
      btn.remove();
      start();
    });
    sceneEl.appendChild(btn);
    opts.onUnavailable?.('savedata');
  } else {
    const kick = () => {
      if (poster.complete) start();
      else poster.addEventListener('load', start, { once: true });
      poster.addEventListener('error', start, { once: true });
    };
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: object) => number })
      .requestIdleCallback;
    idle = ric ? ric(kick, { timeout: 600 }) : window.setTimeout(kick, 120);
  }

  return {
    element: box,
    frame: sceneEl,
    setPoster(src: string) {
      poster.hidden = !src;
      if (src) poster.src = asset(src);
    },
    setColors(colors) {
      pendingColors = colors;
      handle?.setColors(colors);
    },
    setHighlight(node) {
      handle?.setHighlight(node);
    },
    rotateBy(delta) {
      handle?.rotateBy(delta);
    },
    resetView() {
      handle?.resetView();
    },
    get live() {
      return !!handle?.ready;
    },
    dispose() {
      disposed = true;
      if (idle) {
        const cic = (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback;
        if (cic) cic(idle);
        window.clearTimeout(idle);
      }
      handle?.dispose();
      handle = null;
    },
  };
}
