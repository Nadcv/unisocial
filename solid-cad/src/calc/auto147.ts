// Automação: fonte de alimentação de 24 V CC (consumos, picos, reserva, queda de tensão e proteção
// por circuito), malha de corrente 4–20 mA (tensão disponível, carga, comprimento máximo do cabo),
// tempo de ciclo e tempo de resposta de um autómato, e lista de entradas/saídas com o número de
// módulos e reserva.

import { chk, f, fx, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

const num = (x?: string) => Number((x ?? "").replace(",", ".")) || 0;
const lines = (t: string) => t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 2 && v[0] && !v[0].startsWith("//"));
const RHO_CU = 0.0175; // Ω·mm²/m

export const PSU_SIZES = [1.3, 2.5, 3.8, 5, 7.5, 10, 20, 40];

const psu: Calc = fx({
  id: "psu_24v",
  area: "auto",
  group: "Alimentação e sinais",
  name: "Fonte de alimentação de 24 V CC: potência, picos, cabos e proteção",
  desc: "Lista de consumidores (autómato, módulos, sensores, eletroválvulas, relés, consolas) com corrente, quantidade, simultaneidade e pico de ligação: corrente total, fonte normalizada com reserva, queda de tensão no circuito mais afastado e calibre do disjuntor eletrónico ou fusível por circuito.",
  keywords: "fonte de alimentacao 24 v cc dimensionamento consumos autómato sensores eletrovalvulas reles corrente de pico reserva queda de tensao cabo de comando fusivel disjuntor eletronico sinais",
  inputs: [
    { key: "loads", label: "Consumidores: nome; corrente (A); quantidade; simultaneidade (%); pico (× corrente); circuito", def: "CPU e módulos; 0.8; 1; 100; 3; C1\nSensores indutivos; 0.02; 24; 100; 1; C2\nEletroválvulas; 0.25; 8; 60; 1; C3\nRelés de interface; 0.02; 16; 50; 1; C3\nConsola tátil; 0.5; 1; 100; 4; C1", text: "area", rows: 6 },
    ["res", "Reserva para ampliações", "%", 25],
    ["L", "Comprimento até ao consumidor mais afastado (ida)", "m", 20],
    ["S", "Secção do cabo", "mm²", "1.5", [["0.5", "0,5 mm²"], ["0.75", "0,75 mm²"], ["1", "1 mm²"], ["1.5", "1,5 mm²"], ["2.5", "2,5 mm²"]]],
    ["Ic", "Corrente nesse circuito", "A", 2],
    ["dumax", "Queda de tensão admissível", "%", 5],
  ],
  calc(n, s) {
    const L = lines(s.loads).map((v) => ({ name: v[0], I: num(v[1]), q: num(v[2]) || 1, k: (num(v[3]) || 100) / 100, pk: num(v[4]) || 1, c: v[5] || "C1" }));
    const Itot = L.reduce((a, x) => a + x.I * x.q * x.k, 0);
    const Ipk = L.reduce((a, x) => a + x.I * x.q * x.k * x.pk, 0);
    const Ineed = Itot * (1 + n.res / 100);
    const psuA = PSU_SIZES.find((x) => x >= Ineed && x * 1.5 >= Ipk) ?? PSU_SIZES[PSU_SIZES.length - 1];
    const circ = [...new Set(L.map((x) => x.c))].map((c) => { const it = L.filter((x) => x.c === c); const I = it.reduce((a, x) => a + x.I * x.q * x.k, 0); const pk = it.reduce((a, x) => a + x.I * x.q * x.k * x.pk, 0); return { c, I, pk, prot: [1, 2, 3, 4, 6, 8, 10].find((p) => p >= I * 1.25) ?? 10 }; });
    const R = (2 * RHO_CU * n.L) / Number(s.S);
    const dU = R * n.Ic;
    const dUp = (100 * dU) / 24;
    return {
      main: ["Fonte recomendada", `24 V · ${String(psuA).replace(".", ",")} A (${f(psuA * 24, 0)} W)`],
      rows: [
        ["Corrente em regime / com reserva", `${f(Itot, 2)} / ${f(Ineed, 2)} A`],
        ["Corrente de pico na ligação", u(Ipk, "A", 2)],
        ["Potência em regime", u(Itot * 24, "W", 0)],
        ["Queda de tensão no circuito mais afastado", `${f(dU, 2)} V (${f(dUp, 1)} %) → ${f(24 - dU, 1)} V no consumidor`],
        ["Comprimento máximo com essa secção", u(((n.dumax / 100) * 24 * Number(s.S)) / (2 * RHO_CU * Math.max(1e-6, n.Ic)), "m", 0)],
      ],
      tables: [{ title: "Circuitos e proteção", head: ["Circuito", "Corrente (A)", "Pico (A)", "Proteção (A)"], rows: circ.map((c) => [c.c, f(c.I, 2), f(c.pk, 2), String(c.prot)]) }],
      checks: [
        chk(dUp <= n.dumax, "Queda de tensão admissível.", "Queda de tensão excessiva: maior secção ou fonte mais próxima."),
        chk(Ipk <= psuA * 1.5, "A fonte aguenta os picos de ligação (reserva dinâmica de 150 %).", "Picos acima de 150 % da fonte: fonte maior ou arranques escalonados.", "warn"),
        chk(circ.length > 1, "Consumidores repartidos por vários circuitos protegidos.", "Um só circuito: um curto-circuito num sensor desliga tudo.", "warn"),
      ],
      steps: [
        st("Corrente em regime", "I = Σ corrente · quantidade · simultaneidade", "I = Σ i * n * k", {}, Itot, "A"),
        st("Com reserva", "I' = I · (1 + reserva)", "I' = I * (1 + r)", { I: [Itot, "A"], r: n.res / 100 }, Ineed, "A"),
        st("Resistência do circuito (ida e volta)", "R = 2 · ρ · L / S", "R = 2 * 0.0175 * L / S", { L: [n.L, "m"], S: [Number(s.S), "mm²"] }, R, "Ω"),
        st("Queda de tensão", "ΔU = R · I", "dU = R * I", { R: [R, "Ω"], I: [n.Ic, "A"] }, dU, "V"),
        note("Proteção", "Calibre ≥ 1,25 × corrente do circuito, com módulo de proteção eletrónica ou fusível; a fonte deve conseguir disparar a proteção (corrente de curto-circuito da fonte ≥ 1,5 × calibre)."),
      ],
    };
  },
});

const loop: Calc = fx({
  id: "loop_420",
  area: "auto",
  group: "Alimentação e sinais",
  name: "Malha de corrente 4–20 mA: tensão disponível, carga e comprimento do cabo",
  desc: "Transmissor a dois fios alimentado pela malha: tensão mínima do transmissor, resistência de entrada do cartão analógico (e resistência de 250 Ω para comunicação digital), barreira, cabo e queda de tensão a 20 mA (ou 22 mA de alarme): tensão de reserva e comprimento máximo do cabo.",
  keywords: "4-20 ma malha de corrente transmissor dois fios carga resistencia de entrada cartao analogico hart 250 ohm barreira cabo comprimento maximo queda de tensao sinal analogico",
  inputs: [
    ["Us", "Tensão de alimentação da malha", "V", 24],
    ["Ut", "Tensão mínima do transmissor", "V", 10.5],
    ["Rin", "Resistência de entrada do cartão analógico", "Ω", 250],
    ["Rb", "Barreira ou isolador (resistência equivalente)", "Ω", 0],
    ["S", "Secção do cabo", "mm²", "0.5", [["0.25", "0,25 mm²"], ["0.5", "0,5 mm²"], ["0.75", "0,75 mm²"], ["1", "1 mm²"]]],
    ["L", "Comprimento do cabo (ida)", "m", 300],
    ["Imax", "Corrente máxima (alarme NAMUR 21–22 mA)", "mA", 22],
  ],
  calc(n, s) {
    const Rc = (2 * RHO_CU * n.L) / Number(s.S);
    const I = n.Imax / 1000;
    const drop = I * (n.Rin + n.Rb + Rc);
    const spare = n.Us - n.Ut - drop;
    const Rmax = (n.Us - n.Ut) / I;
    const Lmax = ((Rmax - n.Rin - n.Rb) * Number(s.S)) / (2 * RHO_CU);
    return {
      main: ["Tensão de reserva no transmissor", `${f(spare, 2)} V`],
      rows: [
        ["Resistência do cabo (ida e volta)", u(Rc, "Ω", 1)],
        ["Queda de tensão a " + f(n.Imax, 0) + " mA", u(drop, "V", 2)],
        ["Carga máxima admissível", u(Rmax, "Ω", 0)],
        ["Comprimento máximo do cabo", u(Math.max(0, Lmax), "m", 0)],
        ["Tensão no transmissor a 22 mA", u(n.Us - drop, "V", 2)],
      ],
      checks: [
        chk(spare >= 0, "O transmissor recebe tensão suficiente em toda a gama.", "Tensão insuficiente no transmissor: o sinal satura abaixo de 20 mA."),
        chk(spare >= 1 || spare < 0, "Folga de pelo menos 1 V.", "Folga pequena (< 1 V): atenção à tolerância da fonte.", "warn"),
        chk(n.Rin >= 230 || n.Rin === 0, "Carga compatível com comunicação digital sobreposta (≥ 230 Ω).", "Carga abaixo de 230 Ω: a comunicação digital sobreposta pode não funcionar.", "warn"),
      ],
      steps: [
        st("Resistência do cabo", "Rc = 2 · ρ · L / S", "Rc = 2 * 0.0175 * L / S", { L: [n.L, "m"], S: [Number(s.S), "mm²"] }, Rc, "Ω"),
        st("Queda na malha", "ΔU = Imáx · (Rentrada + Rbarreira + Rcabo)", "dU = I * (Rin + Rb + Rc)", { I: [I, "A"], Rin: [n.Rin, "Ω"], Rb: [n.Rb, "Ω"], Rc: [Rc, "Ω"] }, drop, "V"),
        st("Reserva", "Ureserva = Us − Utransmissor − ΔU", "Ur = Us - Ut - dU", { Us: [n.Us, "V"], Ut: [n.Ut, "V"], dU: [drop, "V"] }, spare, "V"),
        st("Carga máxima", "Rmáx = (Us − Ut) / Imáx", "Rmax = (Us - Ut) / I", { Us: [n.Us, "V"], Ut: [n.Ut, "V"], I: [I, "A"] }, Rmax, "Ω"),
      ],
      notes: ["Use cabo blindado em par entrançado, blindagem ligada à terra só num lado (no quadro). Afastar dos cabos de potência e dos variadores."],
    };
  },
});

const scan: Calc = fx({
  id: "plc_cycle",
  area: "auto",
  group: "Autómatos",
  name: "Tempo de ciclo e tempo de resposta do autómato",
  desc: "Tempo de ciclo a partir do número de instruções, das entradas e saídas, da comunicação e do sistema; tempo de resposta máximo desde a mudança de uma entrada até à saída (filtro de entrada, dois ciclos, atraso da saída) e o mais curto impulso que se pode detetar com segurança.",
  keywords: "tempo de ciclo scan autómato plc tempo de resposta filtro de entrada impulso minimo contagem rapida instrucoes comunicacao cão de guarda watchdog",
  inputs: [
    ["ins", "Instruções booleanas e de palavra", "", 3000],
    ["tins", "Tempo médio por instrução", "µs", 0.08],
    ["io", "Entradas e saídas locais", "", 64],
    ["tio", "Atualização das entradas/saídas (por cada 16)", "µs", 25],
    ["comm", "Comunicação no ciclo", "ms", 1.5],
    ["sys", "Tempo do sistema", "ms", 0.5],
    ["fin", "Filtro das entradas", "ms", 3],
    ["tout", "Atraso da saída (relé ≈ 10 ms, transístor ≈ 0,5 ms)", "ms", 10],
    ["wd", "Cão de guarda (tempo máximo de ciclo)", "ms", 150],
  ],
  calc(n) {
    const tc = (n.ins * n.tins) / 1000 + (Math.ceil(n.io / 16) * n.tio) / 1000 + n.comm + n.sys;
    const tr = n.fin + 2 * tc + n.tout;
    const pulse = n.fin + tc;
    return {
      main: ["Tempo de ciclo", `${f(tc, 2)} ms`],
      rows: [["Tempo de resposta máximo", u(tr, "ms", 1)], ["Impulso mínimo detetável com segurança", u(pulse, "ms", 1)], ["Frequência máxima de contagem por ciclo", u(1000 / (2 * pulse), "Hz", 0)]],
      checks: [chk(tc < n.wd / 3, "Ciclo com folga face ao cão de guarda.", "Ciclo próximo do cão de guarda: divida o programa em tarefas.", "warn"), chk(pulse <= 20, "Deteta impulsos de 20 ms (botões, fins de curso).", "Impulsos curtos podem perder-se: use entradas rápidas ou interrupções.", "warn")],
      steps: [
        st("Tempo de ciclo", "tc = N·t_instr + ⌈E/S/16⌉·t_E/S + comunicação + sistema", "tc = N*ti + io*tio + comm + sys", { N: n.ins, ti: [n.tins, "µs"] }, tc, "ms"),
        st("Tempo de resposta (pior caso)", "tr = filtro + 2·tc + atraso da saída (a entrada muda logo depois de ser lida)", "tr = fin + 2*tc + tout", { fin: [n.fin, "ms"], tc: [tc, "ms"], tout: [n.tout, "ms"] }, tr, "ms"),
        st("Impulso mínimo", "timp ≥ filtro + tc", "timp = fin + tc", { fin: [n.fin, "ms"], tc: [tc, "ms"] }, pulse, "ms"),
      ],
    };
  },
});

const ioList: Calc = fx({
  id: "plc_io",
  area: "auto",
  group: "Autómatos",
  name: "Lista de entradas e saídas e número de módulos",
  desc: "Sinais da instalação por tipo (entradas e saídas digitais e analógicas): contagem, reserva, número de módulos de 8/16 canais, endereços sugeridos e consumo dos módulos no barramento, com a lista exportada em CSV.",
  keywords: "lista de entradas e saidas io list autómato modulos digitais analogicos reserva enderecamento canais di do ai ao contagem sinais",
  inputs: [
    { key: "sig", label: "Sinais: etiqueta; tipo (DI, DO, AI, AO); descrição", def: "S0; DI; Paragem\nS1; DI; Marcha\nF2; DI; Relé térmico\nB1; DI; Pressostato de alta\nB2; DI; Pressostato de baixa\nKM1; DO; Contactor do compressor\nY1; DO; Eletroválvula de líquido\nH1; DO; Alarme\nPT1; AI; Pressão de aspiração 4–20 mA\nTT1; AI; Temperatura da câmara\nFV1; AO; Velocidade dos ventiladores 0–10 V", text: "area", rows: 8 },
    ["res", "Reserva", "%", 20],
    ["dch", "Canais por módulo digital", "", "16", [["8", "8"], ["16", "16"], ["32", "32"]]],
    ["ach", "Canais por módulo analógico", "", "4", [["2", "2"], ["4", "4"], ["8", "8"]]],
  ],
  calc(n, s) {
    const S = lines(s.sig).map((v) => ({ tag: v[0], t: (v[1] || "DI").toUpperCase(), d: v[2] ?? "" }));
    const types = ["DI", "DO", "AI", "AO"];
    const rows = types.map((t) => {
      const c = S.filter((x) => x.t === t).length;
      const need = Math.ceil(c * (1 + n.res / 100));
      const per = t.startsWith("A") ? Number(s.ach) : Number(s.dch);
      return { t, c, need, mods: need ? Math.ceil(need / per) : 0, per };
    });
    const addr: string[] = [];
    const ctr: Record<string, number> = { DI: 0, DO: 0, AI: 0, AO: 0 };
    for (const x of S) {
      const k = ctr[x.t] ?? 0;
      ctr[x.t] = k + 1;
      addr.push(x.t === "DI" ? `I${Math.floor(k / 8)}.${k % 8}` : x.t === "DO" ? `Q${Math.floor(k / 8)}.${k % 8}` : x.t === "AI" ? `IW${64 + 2 * k}` : x.t === "AO" ? `QW${64 + 2 * k}` : "?");
    }
    const unknown = S.filter((x) => !types.includes(x.t));
    const csv = ["Etiqueta;Tipo;Endereço;Descrição", ...S.map((x, i) => [x.tag, x.t, addr[i], x.d].join(";"))].join("\n");
    return {
      main: ["Módulos", rows.filter((r) => r.mods).map((r) => `${r.mods} × ${r.t}${r.per}`).join(" · ") || "—"],
      rows: rows.map((r) => [r.t, `${r.c} sinais → ${r.need} com reserva`] as [string, string]),
      tables: [{ title: "Endereços sugeridos", head: ["Etiqueta", "Tipo", "Endereço", "Descrição"], rows: S.map((x, i) => [x.tag, x.t, addr[i], x.d]) }],
      files: [{ name: "lista_io.csv", text: csv, mime: "text/csv" }],
      checks: [chk(!unknown.length, "Todos os tipos reconhecidos.", `Tipo desconhecido em: ${unknown.map((x) => x.tag).join(", ")}.`, "warn"), chk(new Set(S.map((x) => x.tag)).size === S.length, "Etiquetas únicas.", "Há etiquetas repetidas.", "warn")],
      steps: [st("Canais com reserva", "N' = ⌈N · (1 + reserva)⌉", "N' = ceil(N * (1 + r))", { N: rows[0].c, r: n.res / 100 }, rows[0].need), st("Módulos", "m = ⌈N' / canais por módulo⌉", "m = ceil(N' / c)", { "N'": rows[0].need, c: rows[0].per }, rows[0].mods)],
    };
  },
});

export const AUTO147_CALCS: Calc[] = [psu, loop, scan, ioList];
