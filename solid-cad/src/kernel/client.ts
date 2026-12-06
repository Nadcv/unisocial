import type { BuildReply, Interference, ProfileReply, StepSolid, PlacedPart, Reply, Request, ViewReply, ViewRequest } from "./protocol.ts";
import type { PartDoc, ViewDir } from "../core/types.ts";

export const CANCELLED = "CANCELADO";
const FATAL = /Aborted|out of memory|memory access out of bounds|Cannot enlarge memory|OOM|RuntimeError|unreachable/i;

type Pending = { resolve: (v: any) => void; reject: (e: Error) => void; req: Request; label: string };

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

  /** Trabalho que o kernel está a fazer agora (o pedido mais antigo por responder) e desde quando. */
  private runningSince = performance.now();
  current(): { label: string; since: number } | null {
    for (const [id, p] of this.pending) if (id > 0 && p.req.type !== "init") return { label: p.label, since: this.runningSince };
    return null;
  }

  /**
   * Para o trabalho em curso (termina o worker) e arranca um kernel novo. Só o pedido que estava a ser
   * calculado falha (com CANCELADO); os que estavam à espera são enviados de novo ao kernel novo.
   */
  restart(reason = CANCELLED) {
    this.worker.terminate();
    const waiting = [...this.pending.entries()].sort((a, b) => a[0] - b[0]);
    this.pending.clear();
    const running = waiting.find(([, p]) => p.req.type !== "init");
    if (running) running[1].reject(new Error(reason));
    this.busy = 0;
    this.spawn();
    for (const [id, p] of waiting) {
      if (p === running?.[1] || p.req.type === "init") continue;
      this.busy++;
      this.pending.set(id, p);
      this.worker.postMessage({ id, ...p.req });
    }
    this.runningSince = performance.now();
    this.onBusy?.(this.busy > 0);
  }

  /** Kernel parou (sem memória ou erro interno): os pedidos pendentes falham e arranca outro, sem fechar o programa. */
  private crashes: number[] = [];
  private crashed(msg: string) {
    const now = Date.now();
    this.crashes = this.crashes.filter((t) => now - t < 60000);
    this.crashes.push(now);
    this.onCrash?.(msg);
    if (this.crashes.length > 3) return; // a falhar seguidas vezes: não insistir
    this.restart(`O kernel ficou sem memória ou parou (${msg}). Foi reiniciado; o modelo pode ser grande de mais para este computador.`);
  }
  onCrash?: (msg: string) => void;

  private spawn() {
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = (ev: MessageEvent<Reply>) => {
      const r = ev.data;
      const p = this.pending.get(r.id);
      if (!p) return;
      this.pending.delete(r.id);
      this.runningSince = performance.now();
      this.busy--;
      this.onBusy?.(this.busy > 0);
      if (r.ok) p.resolve(r.result);
      else {
        p.reject(new Error(r.error));
        // o OpenCascade (WASM) fica inutilizável depois de ficar sem memória: arranca um kernel novo
        if (FATAL.test(r.error)) this.crashed(r.error);
      }
    };
    this.worker.onerror = (e) => {
      console.error("kernel worker", e);
      e.preventDefault?.();
      this.crashed(e.message || "erro no kernel");
    };
    this.ready = this.call({ type: "init" }) as Promise<void>;
  }

  private call(req: Request, label = ""): Promise<unknown> {
    const id = this.nextId++;
    if (!this.busy) this.runningSince = performance.now();
    this.busy++;
    this.onBusy?.(true);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, req, label });
      this.worker.postMessage({ id, ...req });
    });
  }

  build(part: PartDoc): Promise<BuildReply> {
    return this.call({ type: "build", part: stripForWorker(part) }, `a construir "${part.name}"`) as Promise<BuildReply>;
  }

  /** tolerance: desvio da triangulação do STL (mm); por omissão 0,02 (impressão 3D) */
  export(format: "step" | "stl", items: PlacedPart[], tolerance?: number): Promise<ArrayBuffer> {
    return this.call({ type: "export", format, items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })), tolerance }, `a exportar ${format.toUpperCase()}`) as Promise<ArrayBuffer>;
  }

  project(items: PlacedPart[], views: ViewRequest[]): Promise<ViewReply[]> {
    return this.call({ type: "project", items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })), views }, "a projetar as vistas do desenho") as Promise<ViewReply[]>;
  }

  profile(items: PlacedPart[], dir: ViewDir, at = 0.5): Promise<ProfileReply> {
    return this.call({ type: "profile", items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })), dir, at }, "a calcular o corte") as Promise<ProfileReply>;
  }

  interference(items: (PlacedPart & { key: string })[], minVolume = 1): Promise<Interference[]> {
    return this.call({ type: "interference", items: items.map((i) => ({ ...i, part: stripForWorker(i.part) })), minVolume }, "a verificar interferências") as Promise<Interference[]>;
  }

  /** Separa um STEP nos seus sólidos; os mais pequenos além de maxParts ficam juntos numa só peça. */
  splitStep(data: string, maxParts = 60): Promise<StepSolid[]> {
    return this.call({ type: "splitStep", data, maxParts }, "a separar o STEP em peças") as Promise<StepSolid[]>;
  }

  /** Peças de um nível da árvore de montagem do STEP (null se o ficheiro não tiver árvore). */
  splitTree(data: string, path: number[] = [], maxParts = 120): Promise<StepSolid[] | null> {
    return this.call({ type: "splitTree", data, path, maxParts }, "a separar o modelo pelos conjuntos do fabricante") as Promise<StepSolid[] | null>;
  }

  checkStep(data: string): Promise<number> {
    return this.call({ type: "checkStep", data }, "a ler o ficheiro STEP") as Promise<number>;
  }
}

/** Só o que o kernel precisa (evita copiar nome/material). */
const stripForWorker = (p: PartDoc): PartDoc => ({ ...p });
