// Envio de G-code para a máquina linha a linha (protocolo "enviar e esperar ok"), independente do
// meio de transporte: a porta série do navegador (Web Serial) ou um transporte de teste.
// Pausa de avanço (!), retoma (~), paragem (reinício por software, 0x18) e pedido de estado (?).

export interface Transport {
  write(data: string): Promise<void>;
  /** chamado com cada linha recebida da máquina */
  onLine(cb: (line: string) => void): void;
  close(): Promise<void>;
}

export type SenderState = "idle" | "running" | "paused" | "done" | "error" | "stopped";

export interface SenderStatus {
  state: SenderState;
  sent: number;
  acked: number;
  total: number;
  errors: { line: number; text: string }[];
  machine: string;
  pos: string;
}

/** limpa uma linha: tira comentários ( ) e ;, espaços nas pontas; vazia → null */
export function cleanLine(l: string): string | null {
  const s = l.replace(/\([^)]*\)/g, "").replace(/;.*$/, "").trim();
  return s && s !== "%" ? s : null;
}

export class GcodeSender {
  private lines: string[] = [];
  private src: number[] = [];
  private i = 0;
  private waiting = false;
  private paused = false;
  st: SenderStatus = { state: "idle", sent: 0, acked: 0, total: 0, errors: [], machine: "", pos: "" };
  onChange: (s: SenderStatus) => void = () => {};
  onLog: (dir: "in" | "out", text: string) => void = () => {};
  /** parar ao primeiro erro */
  stopOnError = true;

  private t: Transport;
  constructor(t: Transport) {
    this.t = t;
    t.onLine((l) => this.receive(l));
  }

  private emit() {
    this.onChange({ ...this.st, errors: [...this.st.errors] });
  }

  /** comando manual (fora do programa): não espera pela fila */
  async command(c: string) {
    this.onLog("out", c);
    await this.t.write(c + "\n");
  }
  /** carateres em tempo real (sem fim de linha) */
  async realtime(c: "!" | "~" | "?" | "\x18") {
    if (c !== "?") this.onLog("out", c === "\x18" ? "[reinício]" : c);
    await this.t.write(c);
  }

  start(code: string) {
    this.lines = [];
    this.src = [];
    code.split(/\r?\n/).forEach((l, k) => {
      const c = cleanLine(l);
      if (c) this.lines.push(c), this.src.push(k + 1);
    });
    this.i = 0;
    this.waiting = false;
    this.paused = false;
    this.st = { ...this.st, state: this.lines.length ? "running" : "done", sent: 0, acked: 0, total: this.lines.length, errors: [] };
    this.emit();
    void this.pump();
  }

  async pause() {
    if (this.st.state !== "running") return;
    this.paused = true;
    this.st.state = "paused";
    await this.realtime("!");
    this.emit();
  }
  async resume() {
    if (this.st.state !== "paused") return;
    this.paused = false;
    this.st.state = "running";
    await this.realtime("~");
    this.emit();
    void this.pump();
  }
  async stop() {
    this.paused = false;
    this.i = this.lines.length;
    this.waiting = false;
    this.st.state = "stopped";
    await this.realtime("\x18");
    this.emit();
  }

  private async pump() {
    if (this.waiting || this.paused || this.st.state !== "running") return;
    if (this.i >= this.lines.length) {
      if (this.st.acked >= this.st.total) {
        this.st.state = this.st.errors.length ? "error" : "done";
        this.emit();
      }
      return;
    }
    const l = this.lines[this.i++];
    this.waiting = true;
    this.st.sent++;
    this.onLog("out", l);
    await this.t.write(l + "\n");
    this.emit();
  }

  private receive(raw: string) {
    const l = raw.trim();
    if (!l) return;
    if (l.startsWith("<") && l.endsWith(">")) {
      // estado: <Idle|MPos:0.000,0.000,0.000|…>
      const parts = l.slice(1, -1).split("|");
      this.st.machine = parts[0];
      this.st.pos = (parts.find((p) => /^(MPos|WPos):/.test(p)) ?? "").replace(/^(MPos|WPos):/, "");
      this.emit();
      return;
    }
    this.onLog("in", l);
    if (l === "ok" || l.startsWith("error")) {
      if (!this.waiting) return;
      this.waiting = false;
      this.st.acked++;
      if (l.startsWith("error")) {
        this.st.errors.push({ line: this.src[this.st.acked - 1] ?? 0, text: l });
        if (this.stopOnError) {
          this.st.state = "error";
          this.i = this.lines.length;
          this.emit();
          return;
        }
      }
      this.emit();
      void this.pump();
    } else if (/^ALARM/i.test(l)) {
      this.st.state = "error";
      this.st.errors.push({ line: this.src[this.st.sent - 1] ?? 0, text: l });
      this.i = this.lines.length;
      this.waiting = false;
      this.emit();
    }
  }
}

// ------------------------------------------------------------ porta série do navegador

interface SerialPortLike {
  open(o: { baudRate: number }): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  close(): Promise<void>;
}

export const serialAvailable = () => typeof navigator !== "undefined" && "serial" in navigator;

/** Pede ao utilizador uma porta série e abre-a (Web Serial). */
export async function openSerial(baud: number): Promise<Transport> {
  const port = (await (navigator as unknown as { serial: { requestPort(): Promise<SerialPortLike> } }).serial.requestPort()) as SerialPortLike;
  await port.open({ baudRate: baud });
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const writer = port.writable!.getWriter();
  const reader = port.readable!.getReader();
  let cb: (l: string) => void = () => {};
  let buf = "";
  let open = true;
  void (async () => {
    try {
      while (open) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let k: number;
        while ((k = buf.search(/\r?\n/)) >= 0) {
          const line = buf.slice(0, k);
          buf = buf.slice(k + (buf[k] === "\r" ? 2 : 1));
          cb(line);
        }
      }
    } catch {
      /* porta fechada */
    }
  })();
  return {
    write: (d) => writer.write(enc.encode(d)),
    onLine: (f) => (cb = f),
    close: async () => {
      open = false;
      try {
        await reader.cancel();
        reader.releaseLock();
        writer.releaseLock();
        await port.close();
      } catch {
        /* */
      }
    },
  };
}

// ------------------------------------------------------------ último programa exportado

export interface LastProgram {
  name: string;
  code: string;
  minutes: number;
  tools: { name: string; d: number; minutes: number }[];
  date: string;
}
let last: LastProgram | null = null;
const LKEY = "solidcad.lastProgram";
export function rememberProgram(p: Omit<LastProgram, "date">) {
  last = { ...p, date: new Date().toISOString() };
  try {
    // só os dados (o código pode ser grande): guarda até 2 MB
    localStorage.setItem(LKEY, JSON.stringify(last.code.length < 2e6 ? last : { ...last, code: "" }));
  } catch {
    /* */
  }
}
export function lastProgram(): LastProgram | null {
  if (last) return last;
  try {
    const v = JSON.parse(localStorage.getItem(LKEY) ?? "null");
    if (v && typeof v.name === "string") return (last = v);
  } catch {
    /* */
  }
  return null;
}

/** Tempo de um programa e minutos de corte por ferramenta (T1, T2…), com nomes e Ø quando se sabem. */
export function programTools(prog: { moves: { rapid: boolean; tool: number; t0: number; t1: number }[]; minutes: number }, defs: { t: number; name: string; d: number }[]): LastProgram["tools"] {
  const by = new Map<number, number>();
  for (const m of prog.moves) if (!m.rapid) by.set(m.tool, (by.get(m.tool) ?? 0) + (m.t1 - m.t0));
  return [...by.entries()].sort((a, b) => a[0] - b[0]).map(([t, min]) => {
    const d = defs.find((x) => x.t === t) ?? defs[0];
    return { name: d?.name ?? `T${t}`, d: d?.d ?? 0, minutes: min };
  });
}
