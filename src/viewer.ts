import type * as THREE_NS from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { asset, scene as sceneSpec } from './data';
import { prefersReducedMotion } from './utils';

type THREE = typeof THREE_NS;

let threePromise: Promise<{
  THREE: THREE;
  Loader: typeof GLTFLoader;
  Room: typeof RoomEnvironment;
}> | null = null;

async function loadThree() {
  if (!threePromise) {
    threePromise = (async () => {
      const [THREE, mod, env] = await Promise.all([
        import('three'),
        import('three/examples/jsm/loaders/GLTFLoader.js'),
        import('three/examples/jsm/environments/RoomEnvironment.js'),
      ]);
      return { THREE: THREE as unknown as THREE, Loader: mod.GLTFLoader, Room: env.RoomEnvironment };
    })();
  }
  return threePromise;
}

export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

function connection(): { saveData?: boolean; effectiveType?: string } | undefined {
  return (navigator as unknown as { connection?: { saveData?: boolean; effectiveType?: string } })
    .connection;
}

/** Режим экономии трафика: модель грузится только по кнопке. */
export function saveDataMode(): boolean {
  return connection()?.saveData === true;
}

/** Медленная сеть — рисуем в меньшем разрешении. */
function slowNetwork(): boolean {
  const type = connection()?.effectiveType;
  return type === 'slow-2g' || type === '2g';
}

function pixelRatioCap(): number {
  const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  if (mem <= 4 || cores <= 4 || slowNetwork()) return 1;
  return 1.5;
}

const DEG = Math.PI / 180;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export interface SceneOptions {
  sceneId: string;
  /** Вращение мышью и кнопками. */
  interactive?: boolean;
  /** Плавный заход камеры от стартового ракурса к рабочему. */
  intro?: boolean;
  /** Цвета материалов fabric/trim. */
  colors?: { fabric: string; trim: string } | null;
  /** Узлы, которые можно выбрать кликом. */
  pickNodes?: string[];
  onPick?: (node: string) => void;
  onHover?: (node: string | null) => void;
  onCameraMove?: (moving: boolean) => void;
  onReady?: () => void;
  onError?: (err: unknown) => void;
}

export interface SceneHandle {
  dispose(): void;
  rotateBy(deltaAzimuth: number): void;
  resetView(): void;
  setColors(colors: { fabric: string; trim: string }): void;
  setHighlight(node: string | null): void;
  readonly ready: boolean;
}

interface Core {
  THREE: THREE;
  renderer: THREE_NS.WebGLRenderer;
  canvas: HTMLCanvasElement;
}

let core: Core | null = null;
let activeToken = 0;

async function ensureCore(): Promise<Core> {
  if (core) return core;
  const { THREE } = await loadThree();
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearAlpha(0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.96;
  core = { THREE, renderer, canvas };
  return core;
}

export function disposeViewer(): void {
  if (!core) return;
  core.renderer.dispose();
  core.renderer.forceContextLoss();
  core = null;
}

function shadowTexture(THREE: THREE): THREE_NS.Texture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(23,38,33,0.34)');
  g.addColorStop(0.45, 'rgba(23,38,33,0.16)');
  g.addColorStop(1, 'rgba(23,38,33,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Показывает сцену в контейнере `.scene`: постер уже в разметке,
 * canvas появляется только после первого отрисованного кадра.
 */
export function mountScene(host: HTMLElement, opts: SceneOptions): SceneHandle {
  const spec = sceneSpec(opts.sceneId);
  const token = ++activeToken;
  let disposed = false;
  let ready = false;

  let azimuth = spec?.camera.azimuth ?? 0;
  let elevation = spec?.camera.elevation ?? 20;
  let widthScale = 1;

  const handle: SceneHandle = {
    dispose() {
      disposed = true;
    },
    rotateBy() {},
    resetView() {},
    setColors() {},
    setHighlight() {},
    get ready() {
      return ready;
    },
  };

  if (!spec) return handle;

  (async () => {
    let cleanup: (() => void) | null = null;
    try {
      const { THREE, renderer, canvas } = await ensureCore();
      if (disposed || token !== activeToken) return;
      const { Loader } = await loadThree();
      const loader = new Loader();
      const gltf = await loader.loadAsync(asset(spec.model));
      if (disposed || token !== activeToken) return;

      const scene = new THREE.Scene();
      const root = gltf.scene;
      scene.add(root);

      // мягкое окружение вместо HDRI: поднимает полутона как в Blender
      const { Room } = await loadThree();
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTexture = pmrem.fromScene(new Room(), 0.04).texture;
      scene.environment = envTexture;
      scene.environmentIntensity = 0.35;
      pmrem.dispose();

      // свет: нейтральный рассеянный и мягкий направленный сбоку
      const hemi = new THREE.HemisphereLight(0xf7f9ff, 0x8e8d86, 1.0);
      scene.add(hemi);
      const key = new THREE.DirectionalLight(0xfffaf1, 2.0);
      key.position.set(-1.1, 1.5, 1.4);
      scene.add(key);
      const fill = new THREE.DirectionalLight(0xdfe7e4, 0.75);
      fill.position.set(1.6, 0.8, -0.9);
      scene.add(fill);

      // контактная тень
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);
      const shadowTex = shadowTexture(THREE);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
      });
      const shadowGeo = new THREE.PlaneGeometry(
        Math.max(size.x, size.z) * 1.65,
        Math.max(size.x, size.z) * 1.65,
      );
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(center.x, box.min.y + Math.max(size.y * 0.002, 0.0015), center.z);
      scene.add(shadow);

      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);

      // материалы полотенец — клонируем, чтобы не красить общие
      const tinted: { fabric: THREE_NS.MeshStandardMaterial[]; trim: THREE_NS.MeshStandardMaterial[] } = {
        fabric: [],
        trim: [],
      };
      root.traverse((obj) => {
        const mesh = obj as THREE_NS.Mesh;
        if (!mesh.isMesh) return;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const next = mats.map((m) => {
          const name = (m as THREE_NS.Material).name;
          if (name === 'fabric' || name === 'trim') {
            const clone = (m as THREE_NS.MeshStandardMaterial).clone();
            tinted[name as 'fabric' | 'trim'].push(clone);
            return clone;
          }
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? next : next[0];
      });

      // Подсветка выбираемых узлов: материалы клонируем, чтобы не красить соседей.
      const nodeMaterials = new Map<string, THREE_NS.MeshStandardMaterial[]>();
      for (const name of opts.pickNodes ?? []) {
        const target = root.getObjectByName(name);
        if (!target) continue;
        const list: THREE_NS.MeshStandardMaterial[] = [];
        target.traverse((obj) => {
          const mesh = obj as THREE_NS.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const next = mats.map((m) => {
            const clone = (m as THREE_NS.MeshStandardMaterial).clone();
            list.push(clone);
            return clone;
          });
          mesh.material = Array.isArray(mesh.material) ? next : next[0];
        });
        nodeMaterials.set(name, list);
      }
      const baseEmissive = new Map<THREE_NS.MeshStandardMaterial, number>();
      let highlighted: string | null = null;
      const setHighlight = (name: string | null) => {
        if (name === highlighted) return;
        highlighted = name;
        for (const [node, mats] of nodeMaterials) {
          const on = node === name;
          for (const m of mats) {
            if (!m.emissive) continue;
            if (!baseEmissive.has(m)) baseEmissive.set(m, m.emissiveIntensity ?? 1);
            m.emissive.set(on ? 0x2a4b40 : 0x000000);
            m.emissiveIntensity = on ? 0.32 : baseEmissive.get(m) ?? 1;
          }
        }
        requestFrame();
      };

      const applyColors = (colors: { fabric: string; trim: string }) => {
        for (const m of tinted.fabric) m.color.set(colors.fabric);
        for (const m of tinted.trim) m.color.set(colors.trim);
      };
      if (opts.colors) applyColors(opts.colors);

      let needsRender = true;
      let frame = 0;
      let animating = false;
      let animStart = 0;
      const introDuration = 720;
      const reduced = prefersReducedMotion();
      const useIntro = !!opts.intro && !reduced;

      const target = new THREE.Vector3(0, spec.camera.targetY, 0);
      const dir = new THREE.Vector3();

      const sizeOf = () => {
        const rect = host.getBoundingClientRect();
        return {
          w: Math.max(1, Math.round(rect.width)),
          h: Math.max(1, Math.round(rect.height)),
        };
      };

      const applyCamera = () => {
        const { w, h } = sizeOf();
        const aspect = w / h;
        const baseWidth = spec.camera.width * widthScale;
        const visibleWidth = baseWidth * Math.max(1, aspect * 0.86);
        const visibleHeight = visibleWidth / aspect;
        camera.left = -visibleWidth / 2;
        camera.right = visibleWidth / 2;
        camera.top = visibleHeight / 2;
        camera.bottom = -visibleHeight / 2;
        camera.near = 0.01;
        camera.far = spec.camera.width * 14;
        const a = azimuth * DEG;
        const e = elevation * DEG;
        dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
        camera.position.copy(target).addScaledVector(dir, spec.camera.width * 3);
        camera.lookAt(target);
        camera.updateProjectionMatrix();
      };

      const render = () => {
        const { w, h } = sizeOf();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatioCap()));
        renderer.setSize(w, h, false);
        applyCamera();
        renderer.render(scene, camera);
        if (!ready) {
          ready = true;
          host.classList.add('is-live');
          opts.onReady?.();
        }
      };

      const requestFrame = () => {
        if (disposed || document.hidden) return;
        needsRender = true;
        if (frame) return;
        frame = requestAnimationFrame(tick);
      };

      const tick = (now: number) => {
        frame = 0;
        if (disposed || token !== activeToken) return;
        if (animating) {
          const t = clamp((now - animStart) / introDuration, 0, 1);
          const k = easeOut(t);
          azimuth = spec.camera.startAzimuth + (spec.camera.azimuth - spec.camera.startAzimuth) * k;
          elevation =
            spec.camera.startElevation + (spec.camera.elevation - spec.camera.startElevation) * k;
          widthScale = 1.07 + (1 - 1.07) * k;
          if (t >= 1) {
            animating = false;
            opts.onCameraMove?.(false);
          }
          needsRender = true;
        }
        if (needsRender) {
          needsRender = false;
          render();
        }
        if (animating) frame = requestAnimationFrame(tick);
      };

      // canvas в контейнер
      if (canvas.parentElement !== host) host.appendChild(canvas);
      canvas.style.opacity = '';

      if (useIntro) {
        azimuth = spec.camera.startAzimuth;
        elevation = spec.camera.startElevation;
        widthScale = 1.07;
        animating = true;
        animStart = performance.now();
        opts.onCameraMove?.(true);
      }
      requestFrame();

      // ресайз
      const ro = new ResizeObserver(() => requestFrame());
      ro.observe(host);

      const onVisible = () => {
        if (!document.hidden) requestFrame();
      };
      document.addEventListener('visibilitychange', onVisible);

      // вращение
      let dragging = false;
      let lastX = 0;
      let lastY = 0;
      let pointerId = -1;
      let moved = 0;

      const onDown = (ev: PointerEvent) => {
        if (!opts.interactive) return;
        dragging = true;
        moved = 0;
        pointerId = ev.pointerId;
        lastX = ev.clientX;
        lastY = ev.clientY;
        host.classList.add('is-dragging');
        canvas.setPointerCapture(ev.pointerId);
      };
      const onMove = (ev: PointerEvent) => {
        if (!dragging || ev.pointerId !== pointerId) return;
        const dx = ev.clientX - lastX;
        const dy = ev.clientY - lastY;
        lastX = ev.clientX;
        lastY = ev.clientY;
        moved += Math.abs(dx) + Math.abs(dy);
        azimuth -= dx * 0.4;
        elevation = clamp(elevation + dy * 0.22, 4, 78);
        requestFrame();
      };
      const endDrag = (ev: PointerEvent) => {
        if (ev.pointerId !== pointerId) return;
        dragging = false;
        host.classList.remove('is-dragging');
        try {
          canvas.releasePointerCapture(ev.pointerId);
        } catch {
          /* already released */
        }
      };

      if (opts.interactive) {
        canvas.addEventListener('pointerdown', onDown);
        canvas.addEventListener('pointermove', onMove);
        canvas.addEventListener('pointerup', endDrag);
        canvas.addEventListener('pointercancel', endDrag);
      }

      // выбор узлов (план)
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const nodeAt = (ev: PointerEvent): string | null => {
        if (!opts.pickNodes?.length) return null;
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObject(root, true);
        for (const hit of hits) {
          let obj: THREE_NS.Object3D | null = hit.object;
          while (obj) {
            if (obj.name && opts.pickNodes.includes(obj.name)) return obj.name;
            obj = obj.parent;
          }
        }
        return null;
      };

      const onClick = (ev: PointerEvent) => {
        if (moved > 10) return;
        const node = nodeAt(ev);
        if (node) opts.onPick?.(node);
      };
      const onHoverMove = (ev: PointerEvent) => {
        if (dragging) return;
        opts.onHover?.(nodeAt(ev));
      };
      const onLeave = () => opts.onHover?.(null);

      if (opts.pickNodes?.length) {
        canvas.addEventListener('click', onClick as unknown as EventListener);
        if (opts.onHover) {
          canvas.addEventListener('pointermove', onHoverMove);
          canvas.addEventListener('pointerleave', onLeave);
        }
      }

      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        host.classList.remove('is-live');
        ready = false;
      };
      const onContextRestored = () => requestFrame();
      canvas.addEventListener('webglcontextlost', onContextLost);
      canvas.addEventListener('webglcontextrestored', onContextRestored);

      handle.rotateBy = (delta: number) => {
        azimuth += delta;
        requestFrame();
      };
      handle.resetView = () => {
        azimuth = spec.camera.azimuth;
        elevation = spec.camera.elevation;
        widthScale = 1;
        requestFrame();
      };
      handle.setColors = (colors) => {
        applyColors(colors);
        requestFrame();
      };
      handle.setHighlight = setHighlight;

      cleanup = () => {
        ro.disconnect();
        document.removeEventListener('visibilitychange', onVisible);
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', endDrag);
        canvas.removeEventListener('pointercancel', endDrag);
        canvas.removeEventListener('click', onClick as unknown as EventListener);
        canvas.removeEventListener('pointermove', onHoverMove);
        canvas.removeEventListener('pointerleave', onLeave);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        canvas.removeEventListener('webglcontextrestored', onContextRestored);
        if (frame) cancelAnimationFrame(frame);
        if (canvas.parentElement === host) host.removeChild(canvas);
        host.classList.remove('is-live', 'is-dragging');
        scene.traverse((obj) => {
          const mesh = obj as THREE_NS.Mesh;
          if (!mesh.isMesh) return;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            const std = m as THREE_NS.MeshStandardMaterial;
            std.map?.dispose();
            std.normalMap?.dispose();
            std.roughnessMap?.dispose();
            std.dispose();
          }
        });
        shadowGeo.dispose();
        shadowMat.dispose();
        shadowTex.dispose();
        envTexture.dispose();
      };

      if (disposed) cleanup();
      else {
        const prevDispose = handle.dispose;
        handle.dispose = () => {
          prevDispose.call(handle);
          cleanup?.();
          cleanup = null;
        };
      }
    } catch (err) {
      if (!disposed) opts.onError?.(err);
      cleanup?.();
    }
  })();

  return handle;
}
