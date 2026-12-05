import type { BuildReply, Interference, ProfileReply, StepSolid, PlacedPart, Reply, Request, ViewReply, ViewRequest } from "./protocol.ts";
import type { PartDoc, ViewDir } from "../core/types.ts";

export const CANCELLED = "CANCELADO";

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void };

/** Cliente RPC do Web Worker do kernel. */
export class Kernel {
  private worker!: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  ready!: Promise<void>;
  busy = 0;
  onBusy?: (busy: boolean) => void;

  constructor() {
    this.spawn();
  }

  /** Para o trabalho em curso (termina o worker) e arranca um kernel novo. Os pedidos pendentes falham com CANCELADO. */
  restart() {
    this.worker.terminate();
    for (const p of this.pending.values()) p.reject(new Error(CANCELLED));
    this.pending.clear();
    this.busy = 0;
    this.onBusy?.(false);
    this.spawn();
  }

  private spawn() {
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (ev: MessageEvent<Reply>) => {
      const r = ev.data;
      const p = this.pending.get(r.id);
      if (!p) return;
      this.pending.delete(r.id);
      this.busy--;
      this.onBusy?.(this.busy > 0);
      if (r.ok) p.resolve(r.result);
      else p.reject(new Error(r.error));
    };
    this.worker.onerror = (e) => {
      console.error("kernel worker", e);
    };
    this.ready = this.call({ type: "init" }) as Promise<void>;
  }

  private call(req: Request): Promise<unknown> {
    const id = this.nextId++;
    this.busy++;
    this.onBusy?.(true);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, ...req });
    });
  }

  build(part: PartDoc): Promise<BuildReply> {
    return this.call({ type: "build", part: stripForWorker(part) }) as Promise<BuildReply>;
  }

  export(format: "step" | "stl", items: PlacedPart[]): Promise<ArrayBuffer> {
    return this.call({ type: "export", format, items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })) }) as Promise<ArrayBuffer>;
  }

  project(items: PlacedPart[], views: ViewRequest[]): Promise<ViewReply[]> {
    return this.call({ type: "project", items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })), views }) as Promise<ViewReply[]>;
  }

  profile(items: PlacedPart[], dir: ViewDir, at = 0.5): Promise<ProfileReply> {
    return this.call({ type: "profile", items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })), dir, at }) as Promise<ProfileReply>;
  }

  interference(items: (PlacedPart & { key: string })[], minVolume = 1): Promise<Interference[]> {
    return this.call({ type: "interference", items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })), minVolume }) as Promise<Interference[]>;
  }

  /** Separa um STEP nos seus sólidos; os mais pequenos além de maxParts ficam juntos numa só peça. */
  splitStep(data: string, maxParts = 60): Promise<StepSolid[]> {
    return this.call({ type: "splitStep", data, maxParts }) as Promise<StepSolid[]>;
  }

  checkStep(data: string): Promise<number> {
    return this.call({ type: "checkStep", data }) as Promise<number>;
  }
}

/** Só o que o kernel precisa (evita copiar nome/material). */
const stripForWorker = (p: PartDoc): PartDoc => ({ ...p });
