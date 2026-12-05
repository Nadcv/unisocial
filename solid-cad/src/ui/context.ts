import type { Store } from "../core/store.ts";
import type { Kernel } from "../kernel/client.ts";
import type { BuildReply } from "../kernel/protocol.ts";
import type { PartDoc } from "../core/types.ts";
import type { Viewport3D } from "./Viewport3D.ts";

export type RibbonItem =
  | {
      kind: "btn";
      icon: string;
      label: string;
      action: () => void;
      active?: boolean;
      disabled?: boolean;
      small?: boolean;
      title?: string;
    }
  | { kind: "el"; el: HTMLElement }
  | { kind: "stack"; items: RibbonItem[] };

export interface RibbonTab {
  id: string;
  label: string;
  groups: RibbonItem[][];
}

export interface AppCtx {
  store: Store;
  kernel: Kernel;
  vp: Viewport3D;
  center: HTMLElement;
  left: HTMLElement;
  /** texto na barra de estado */
  status(text: string): void;
  /** dica no fundo do viewport */
  hint(text: string): void;
  /** indicador de estado do esboço (null = esconder) */
  sketchStatus(s: { status: string; dof: number } | null): void;
  refreshRibbon(): void;
  selectRibbonTab(id: string): void;
  /** reconstrução com cache, partilhada por todos os modos */
  build(part: PartDoc): Promise<BuildReply>;
  cachedBuild(partId: string): BuildReply | undefined;
}

export interface Mode {
  tabs(): RibbonTab[];
  activate(): void;
  deactivate(): void;
  onStoreChange(): void;
  onKey(e: KeyboardEvent): boolean;
}
