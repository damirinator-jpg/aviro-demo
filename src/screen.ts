export interface Screen {
  element: HTMLElement;
  /** 1 — здание, 2 — комната, 3 — товары. */
  stageIndex: number;
  stageLabel: string;
  focusTarget?: HTMLElement | null;
  dispose(): void;
}
