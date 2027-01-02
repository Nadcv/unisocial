// Oficina: apalpador (zero e comprimento de ferramenta), envio de G-code para a máquina pela porta
// série, comandos manuais, e relatório de produção com o desgaste das ferramentas.

import { download, h, modal, toast } from "../ui/dom.ts";
import { group, numField, selectField, textField } from "../ui/forms.ts";
import { fmt } from "../core/math.ts";
import { DEFAULT_PROBE, PROBE_ROUTINES, probeCode, type ProbeOptions, type ProbeRoutine } from "./probe.ts";
import { GcodeSender, lastProgram, openSerial, serialAvailable, type SenderStatus, type Transport } from "./sender.ts";
import { addRecord, loadLog, loadWear, logCsv, matchTool, saveLog, saveWear, summary } from "./prodlog.ts";
import { loadTools } from "./toolLib.ts";

// ------------------------------------------------------------ apalpador

export function openProbe() {
  let o: ProbeOptions & { routine: ProbeRoutine } = { ...DEFAULT_PROBE, routine: "z" };
  try {
    o = { ...o, ...JSON.parse(localStorage.getItem("solidcad.camProbe") ?? "{}") };
  } catch {
    /* */
  }
  const optsCol = h("div", { class: "cnc-opts" });
  const out = h("div", { class: "cnc-right" });
  const body = h("div", { class: "cnc" }, optsCol, out);
  let code = "";
  const compute = () => {
    localStorage.setItem("solidcad.camProbe", JSON.stringify(o));
    const r = probeCode(o.routine, o);
    code = r.code;
    out.innerHTML = "";
    const ta = h("textarea", { class: "cnc-code", readonly: true, rows: "22" }) as HTMLTextAreaElement;
    ta.value = code;
    out.append(...r.notes.map((n) => h("div", { class: "msg warn" }, "ℹ " + n)), ta, h("div", { class: "cnc-note" }, "Experimente primeiro com avanço baixo e a mão no botão de paragem. G38.2 para ao tocar; se não tocar dentro do curso, o controlador dá alarme."));
  };
  const render = () => {
    optsCol.innerHTML = "";
    const set = <K extends keyof typeof o>(k: K, v: (typeof o)[K], re = false) => {
      o[k] = v;
      if (re) render();
      compute();
    };
    const tool = o.routine === "tool" || o.routine === "toolRef";
    optsCol.append(
      group(
        "Rotina",
        selectField("Rotina", o.routine, PROBE_ROUTINES, (v) => set("routine", v, true)),
        selectField("Controlador", o.dialect, [["novars", "Sem variáveis (só G38.2 e G10 L20)"], ["vars", "Com variáveis (#5061…)"]], (v) => set("dialect", v)),
      ),
      group(
        "Apalpador",
        !tool && numField("Espessura da placa de toque", o.plate, (v) => set("plate", v), { unit: "mm", min: 0, step: 0.5 }),
        numField("Ø da ponta / da ferramenta", o.tipD, (v) => set("tipD", Math.max(0, v)), { unit: "mm", min: 0, step: 0.5 }),
        numField("Avanço de procura", o.fast, (v) => set("fast", Math.max(1, v)), { unit: "mm/min", min: 1, step: 25 }),
        numField("Avanço de confirmação", o.slow, (v) => set("slow", Math.max(1, v)), { unit: "mm/min", min: 1, step: 5 }),
        numField("Curso máximo", o.travel, (v) => set("travel", Math.max(1, v)), { unit: "mm", min: 1, step: 5 }),
        numField("Recuo entre toques", o.retract, (v) => set("retract", Math.max(0.2, v)), { unit: "mm", min: 0.2, step: 0.5 }),
        o.routine === "corner" && numField("Largura da placa em X", o.cornerX, (v) => set("cornerX", v), { unit: "mm", min: 1, step: 1 }),
        o.routine === "corner" && numField("Largura da placa em Y", o.cornerY, (v) => set("cornerY", v), { unit: "mm", min: 1, step: 1 }),
        o.routine === "hole" && numField("Ø aproximado do furo", o.holeD, (v) => set("holeD", Math.max(1, v)), { unit: "mm", min: 1, step: 1 }),
      ),
      tool
        ? group(
          "Apalpador de ferramentas",
          textField("Posição (máquina, G53): X, Y, Z", o.setter.join(", "), (v) => {
            const a = v.split(/[,; ]+/).map(Number);
            if (a.length === 3 && a.every(isFinite)) set("setter", a as [number, number, number]);
          }),
          o.dialect === "novars" && numField("Altura do apalpador acima do Z0 da peça", o.setterH, (v) => set("setterH", v), { unit: "mm", step: 0.1 }),
        )
        : "",
    );
  };
  render();
  compute();
  modal("Apalpador: zero e comprimento de ferramenta", body, [
    { label: "Enviar para a máquina", action: () => (openSender(code, `apalpador_${o.routine}`), false) },
    { label: "Exportar", primary: true, action: () => (download(`apalpador_${o.routine}.nc`, code, "text/plain"), false) },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

// ------------------------------------------------------------ envio para a máquina

let tr: Transport | null = null;
let sender: GcodeSender | null = null;

export function openSender(code?: string, name?: string) {
  let prog = code ?? lastProgram()?.code ?? "";
  let progName = name ?? lastProgram()?.name ?? "";
  let baud = 115200;
  let step = 1;
  const logBox = h("div", { class: "cnc-console" });
  const statusEl = h("div", { class: "cnc-sender-status" });
  const bar = h("div", { class: "cnc-progress" }, h("div", { class: "cnc-progress-fill" }));
  const progInfo = h("div", { class: "cnc-note" });
  const log = (dir: "in" | "out" | "info", t: string) => {
    logBox.append(h("div", { class: "cnc-log-" + dir }, (dir === "out" ? "→ " : dir === "in" ? "← " : "· ") + t));
    while (logBox.childElementCount > 400) logBox.firstElementChild?.remove();
    logBox.scrollTop = logBox.scrollHeight;
  };
  const showStatus = (s?: SenderStatus) => {
    const st = s ?? sender?.st;
    const names: Record<string, string> = { idle: "Parada", running: "A enviar", paused: "Em pausa", done: "Terminado", error: "Erro", stopped: "Interrompido" };
    statusEl.textContent = !tr ? "Sem ligação" : st ? `${names[st.state]} · ${st.acked}/${st.total} linhas${st.machine ? ` · máquina: ${st.machine}` : ""}${st.pos ? ` · posição ${st.pos}` : ""}${st.errors.length ? ` · ${st.errors.length} erro(s)` : ""}` : "Ligada";
    (bar.firstElementChild as HTMLElement).style.width = st && st.total ? `${(100 * st.acked) / st.total}%` : "0%";
  };
  const showProg = () => {
    const n = prog.split(/\r?\n/).filter((l) => l.trim() && !/^\(.*\)$/.test(l.trim())).length;
    progInfo.textContent = prog ? `Programa: ${progName || "sem nome"} · ${n} linhas` : "Sem programa: exporte um G-code numa das janelas de CNC ou abra um ficheiro.";
  };
  let poll = 0;
  const connect = async () => {
    if (!serialAvailable()) return void toast("Este navegador não tem acesso à porta série. Use a aplicação de computador ou um navegador com porta série.", "error");
    try {
      tr = await openSerial(baud);
      sender = new GcodeSender(tr);
      sender.onLog = (d, t) => log(d, t);
      sender.onChange = (s) => showStatus(s);
      log("info", `Ligada a ${baud} baud`);
      clearInterval(poll);
      poll = window.setInterval(() => {
        if (!tr || !logBox.isConnected) return clearInterval(poll);
        void sender?.realtime("?");
      }, 500);
      showStatus();
    } catch (e) {
      toast("Não foi possível abrir a porta: " + (e as Error).message, "error");
    }
  };
  const disconnect = async () => {
    clearInterval(poll);
    await tr?.close();
    tr = null;
    sender = null;
    log("info", "Desligada");
    showStatus();
  };
  const need = (f: () => unknown) => () => {
    if (!sender) return void toast("Ligue primeiro à máquina", "error");
    f();
  };
  const jog = (axis: string, d: number) => need(() => sender!.command(`$J=G91 G21 ${axis}${fmt(d * step, 3)} F${axis === "Z" ? 500 : 2000}`));
  const cmdIn = h("input", { type: "text", placeholder: "Comando manual (Enter para enviar)", onkeydown: (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Enter" && sender) {
      const v = (e.target as HTMLInputElement).value.trim();
      if (v) void sender.command(v);
      (e.target as HTMLInputElement).value = "";
    }
  } }) as HTMLInputElement;
  const openFile = () => {
    const inp = h("input", { type: "file", accept: ".nc,.gcode,.ngc,.tap,.txt,.cnc" }) as HTMLInputElement;
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      prog = await f.text();
      progName = f.name;
      showProg();
    };
    inp.click();
  };
  const btn = (l: string, f: () => unknown, cls = "btn") => h("button", { class: cls, onclick: f }, l);
  const stepSel = h("select", { onchange: (e: Event) => (step = Number((e.target as HTMLSelectElement).value)) }) as HTMLSelectElement;
  for (const v of [0.01, 0.1, 1, 10, 50]) stepSel.append(h("option", { value: String(v), selected: v === step }, `${v} mm`));
  const body = h(
    "div",
    { class: "cnc-sender" },
    h(
      "div",
      { class: "cnc-sender-left" },
      group(
        "Ligação",
        selectField("Velocidade (baud)", String(baud), ["9600", "19200", "38400", "57600", "115200", "250000"].map((b) => [b, b] as [string, string]), (v) => (baud = Number(v))),
        h("div", { class: "cnc-btnrow" }, btn("Ligar", connect, "btn primary"), btn("Desligar", disconnect)),
        statusEl,
        bar,
      ),
      group(
        "Programa",
        progInfo,
        h("div", { class: "cnc-btnrow" }, btn("Abrir ficheiro", openFile), btn("Último exportado", () => ((prog = lastProgram()?.code ?? prog), (progName = lastProgram()?.name ?? progName), showProg()))),
        h(
          "div",
          { class: "cnc-btnrow" },
          btn("▶ Iniciar", need(() => (prog ? sender!.start(prog) : toast("Sem programa", "error"))), "btn primary"),
          btn("⏸ Pausa", need(() => sender!.pause())),
          btn("⏵ Retomar", need(() => sender!.resume())),
          btn("⏹ Parar", need(() => sender!.stop())),
        ),
      ),
      group(
        "Comandos manuais",
        h("div", { class: "cnc-jog" },
          h("span"), btn("Y+", jog("Y", 1)), h("span"), btn("Z+", jog("Z", 1)),
          btn("X−", jog("X", -1)), h("span", { class: "cnc-jog-c" }, "XY"), btn("X+", jog("X", 1)), h("span"),
          h("span"), btn("Y−", jog("Y", -1)), h("span"), btn("Z−", jog("Z", -1)),
        ),
        h("div", { class: "field" }, h("label", {}, "Passo"), stepSel),
        h(
          "div",
          { class: "cnc-btnrow" },
          btn("Referência ($H)", need(() => sender!.command("$H"))),
          btn("Desbloquear ($X)", need(() => sender!.command("$X"))),
          btn("Zero X Y Z aqui", need(() => sender!.command("G10 L20 P1 X0 Y0 Z0"))),
          btn("Ir a X0 Y0", need(() => sender!.command("G90 G0 X0 Y0"))),
        ),
        cmdIn,
      ),
    ),
    h("div", { class: "cnc-sender-right" }, logBox),
  );
  showProg();
  showStatus();
  if (sender) {
    sender.onLog = (d, t) => log(d, t);
    sender.onChange = (s) => showStatus(s);
  }
  if (!serialAvailable()) log("info", "Este navegador não tem acesso à porta série (Web Serial). Na aplicação de computador e em navegadores com porta série a ligação funciona.");
  log("info", "Protocolo: envia uma linha e espera pela resposta «ok» (controladores de bancada). Pausa = !, retoma = ~, paragem = reinício por software.");
  modal("Enviar para a máquina", body, [{ label: "Fechar" }]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}

// ------------------------------------------------------------ relatório de produção

export function openProduction() {
  const log = loadLog();
  const wear = loadWear();
  const lib = loadTools();
  const lp = lastProgram();
  const form = {
    part: lp?.name ?? "",
    qty: 1,
    estMin: lp ? Math.round(lp.minutes * 100) / 100 : 0,
    realMin: lp ? Math.round(lp.minutes * 100) / 100 : 0,
    notes: "",
  };
  const left = h("div", { class: "cnc-opts" });
  const right = h("div", { class: "cnc-right" });
  const body = h("div", { class: "cnc" }, left, right);
  const render = () => {
    left.innerHTML = "";
    right.innerHTML = "";
    const toolsOfLast = (lp?.tools ?? []).map((t) => ({ t, rec: matchTool(lib, t.name, t.d) }));
    left.append(
      group(
        "Registar produção",
        textField("Peça / programa", form.part, (v) => (form.part = v)),
        numField("Quantidade", form.qty, (v) => (form.qty = Math.max(1, Math.round(v))), { min: 1, step: 1 }),
        numField("Tempo estimado por peça", form.estMin, (v) => (form.estMin = Math.max(0, v)), { unit: "min", min: 0, step: 0.5 }),
        numField("Tempo real por peça", form.realMin, (v) => (form.realMin = Math.max(0, v)), { unit: "min", min: 0, step: 0.5 }),
        textField("Notas", form.notes, (v) => (form.notes = v)),
        toolsOfLast.length
          ? h("div", { class: "cnc-note" }, "Ferramentas do último programa: " + toolsOfLast.map(({ t, rec }) => `${t.name} ${fmt(t.minutes, 1)} min${rec ? ` → ${rec.name}` : " (sem correspondência na biblioteca)"}`).join(" · "))
          : h("div", { class: "cnc-note" }, "Exporte um programa para as ferramentas e o tempo estimado virem preenchidos."),
        h(
          "button",
          {
            class: "btn primary",
            onclick: () => {
              if (!form.part.trim()) return toast("Indique a peça", "error");
              const k = form.estMin > 0 && lp && lp.minutes > 0 ? form.realMin / lp.minutes : 1;
              addRecord(log, wear, {
                date: new Date().toISOString().slice(0, 10),
                part: form.part.trim(),
                qty: form.qty,
                estMin: form.estMin,
                realMin: form.realMin,
                tools: toolsOfLast.filter((x) => x.rec).map(({ t, rec }) => ({ id: rec!.id, name: rec!.name, minutes: t.minutes * k })),
                notes: form.notes,
              });
              saveLog(log);
              saveWear(wear);
              toast("Produção registada", "ok");
              render();
            },
          },
          "Registar",
        ),
      ),
    );
    const s = summary(log, wear, lib);
    const row = (a: string, b: string) => h("tr", {}, h("td", {}, a), h("td", {}, b));
    right.append(
      h("table", { class: "cnc-table" }, row("Peças feitas", String(s.parts)), row("Registos", String(s.records)), row("Tempo estimado / real", `${fmt(s.estTotal / 60, 2)} h / ${fmt(s.realTotal / 60, 2)} h`), row("Real ÷ estimado", s.ratio ? `${fmt(s.ratio * 100, 0)} %` : "—")),
      h("div", { class: "group-title" }, "Desgaste das ferramentas"),
      s.tools.length
        ? h(
            "div",
            { class: "cnc-wear" },
            ...s.tools.map(({ tool, used, pct }) =>
              h(
                "div",
                { class: "cnc-wear-row" },
                h("span", {}, tool.name),
                h("div", { class: "cnc-progress" }, h("div", { class: "cnc-progress-fill" + (pct >= 100 ? " over" : pct >= 80 ? " warn" : ""), style: `width:${Math.min(100, pct)}%` })),
                h("span", {}, `${fmt(used, 0)} / ${fmt(tool.life, 0)} min (${fmt(pct, 0)} %)`),
                h("button", { class: "btn small", title: "Ferramenta substituída: pôr o desgaste a zero", onclick: () => ((wear[tool.id] = 0), saveWear(wear), render()) }, "Substituída"),
              ),
            ),
          )
        : h("div", { class: "cnc-note" }, "Ainda não há desgaste registado."),
      h("div", { class: "group-title" }, "Registos"),
      h(
        "table",
        { class: "cam-cost-table" },
        h("tr", {}, ...["Data", "Peça", "Qtd.", "Estimado", "Real", ""].map((t) => h("th", {}, t))),
        ...log.slice(0, 60).map((r) =>
          h(
            "tr",
            {},
            h("td", {}, r.date),
            h("td", {}, r.part),
            h("td", {}, String(r.qty)),
            h("td", {}, `${fmt(r.estMin, 1)} min`),
            h("td", { style: r.estMin > 0 && r.realMin > r.estMin * 1.15 ? "color:#c92a2a" : "" }, `${fmt(r.realMin, 1)} min`),
            h("td", {}, h("button", { class: "btn small", onclick: () => {
              log.splice(log.indexOf(r), 1);
              for (const t of r.tools) wear[t.id] = Math.max(0, (wear[t.id] ?? 0) - t.minutes * r.qty);
              saveLog(log);
              saveWear(wear);
              render();
            } }, "Apagar")),
          ),
        ),
      ),
    );
  };
  render();
  modal("Relatório de produção", body, [
    { label: "Exportar CSV", action: () => (download("producao_cnc.csv", logCsv(log), "text/csv"), false) },
    { label: "Fechar" },
  ]);
  (body.closest(".modal") as HTMLElement | null)?.classList.add("modal-wide");
}
