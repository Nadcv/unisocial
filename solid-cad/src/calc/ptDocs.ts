// Peças escritas de um projeto elétrico em Portugal geradas a partir do quadro de circuitos: quadro de
// cargas (com verificação de corrente, calibre, secção e queda de tensão), ficha eletrotécnica, termo de
// responsabilidade e memória descritiva — em HTML para imprimir ou editar, mais o quadro em CSV.
// Os campos do técnico e do requerente ficam em branco para serem preenchidos.

import { chk, f, fx, u } from "./kit.ts";
import type { Calc } from "./types.ts";
import { note, st } from "./steps.ts";

/** corrente admissível, cobre/PVC embebido (método B): [2 condutores carregados, 3 carregados] */
export const IZ_B: Record<number, [number, number]> = { 1.5: [17.5, 15.5], 2.5: [24, 21], 4: [32, 28], 6: [41, 36], 10: [57, 50], 16: [76, 68], 25: [101, 89], 35: [125, 110], 50: [151, 134] };
const KIND: Record<string, string> = { I: "Iluminação", T: "Tomadas", C: "Cozinha / fogão", M: "Máquinas (lavar)", AQ: "Água quente", AC: "Climatização", VE: "Carregador de veículo elétrico", F: "Força motriz", O: "Outros" };

export interface PtCircuit { name: string; kind: string; P: number; S: number; In: number; L: number; tri: boolean; Ib: number; Iz: number; dU: number; ok: boolean }

export function parseCircuits(t: string, tri: boolean): PtCircuit[] {
  return t.split(/\r?\n/).map((l) => l.split(/[;\t]/).map((x) => x.trim())).filter((v) => v.length >= 5).map((v) => {
    const num = (x: string | undefined, d = 0) => { const n = Number((x ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : d; };
    const ctri = tri && /tri|3/i.test(v[6] ?? "");
    const P = num(v[2]), S = num(v[3], 2.5), In = num(v[4], 16), L = num(v[5], 15);
    const Ib = ctri ? P / (Math.sqrt(3) * 400 * 0.9) : P / 230;
    const Iz = (IZ_B[S] ?? [S * 7, S * 6])[ctri ? 1 : 0];
    const dU = ctri ? (100 * Math.sqrt(3) * L * Ib * 0.0225 * 0.9) / S / 400 : (100 * 2 * L * Ib * 0.0225) / S / 230;
    return { name: v[0], kind: v[1].toUpperCase(), P, S, In, L, tri: ctri, Ib, Iz, dU, ok: Ib <= In && In <= Iz };
  });
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const page = (title: string, body: string) => `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:12px Arial,sans-serif;margin:18mm;color:#111}h1{font-size:17px}h2{font-size:14px;margin-top:16px}table{border-collapse:collapse;width:100%;margin:6px 0}td,th{border:1px solid #888;padding:3px 5px;text-align:left}th{background:#eee}.blank{display:inline-block;min-width:60mm;border-bottom:1px solid #000}.sig{margin-top:30mm}</style></head><body>${body}</body></html>`;
const B = '<span class="blank">&nbsp;</span>';

const ficha: Calc = fx({
  id: "pt_ficha",
  area: "elec",
  group: "Projeto (Portugal)",
  name: "Ficha eletrotécnica, termo de responsabilidade, memória descritiva e quadro de cargas",
  desc: "A partir da lista de circuitos: quadro de cargas com verificação Ib ≤ In ≤ Iz e da queda de tensão, potência a contratar e as peças escritas (ficha eletrotécnica, termo de responsabilidade e memória descritiva) para descarregar, imprimir e completar.",
  keywords: "ficha eletrotecnica termo de responsabilidade memoria descritiva quadro de cargas projeto eletrico portugal rtiebt dgeg certificacao instalacao eletrica habitacao",
  inputs: [
    ["use", "Utilização", "", "hab", [["hab", "Habitação"], ["com", "Comércio / serviços"], ["ind", "Pequena indústria / oficina"], ["cond", "Partes comuns de condomínio"]]],
    ["sup", "Alimentação", "", "mono", [["mono", "Monofásica 230 V"], ["tri", "Trifásica 400 V"]]],
    ["Pc", "Potência a contratar", "kVA", 6.9],
    ["ks", "Coeficiente de simultaneidade", "", 0.35],
    ["earth", "Sistema de ligação à terra", "", "TT", [["TT", "TT"], ["TN-C-S", "TN-C-S"]]],
    ["Ra", "Resistência de terra prevista", "Ω", 20],
    { key: "obra", label: "Designação da obra (sem dados pessoais)", def: "Moradia unifamiliar T3", text: "line" },
    { key: "circ", label: "Circuitos: nome; tipo (I, T, C, M, AQ, AC, VE, F, O); P (W); secção (mm²); disjuntor (A); comprimento (m); tri", def: "Iluminação 1; I; 800; 1.5; 10; 20\nIluminação 2; I; 600; 1.5; 10; 18\nTomadas sala; T; 2500; 2.5; 16; 22\nTomadas quartos; T; 2500; 2.5; 16; 25\nCozinha; C; 3500; 4; 20; 12\nMáq. lavar roupa; M; 2500; 2.5; 16; 10\nMáq. lavar loiça; M; 2500; 2.5; 16; 12\nTermoacumulador; AQ; 2000; 2.5; 16; 8\nAr condicionado; AC; 2000; 2.5; 16; 15", text: "area", rows: 9 },
  ],
  calc(n, s) {
    const tri = s.sup === "tri";
    const C = parseCircuits(s.circ, tri);
    const Ptot = C.reduce((a, c) => a + c.P, 0);
    const Psim = (Ptot * n.ks) / 1000;
    const Imain = tri ? (n.Pc * 1000) / (Math.sqrt(3) * 400) : (n.Pc * 1000) / 230;
    const maxDu = Math.max(0, ...C.map((c) => c.dU));
    const rcd = n.Ra * 0.3 <= 50 ? "300 mA (geral, seletivo) + 30 mA nos circuitos de tomadas, cozinha, máquinas e casas de banho" : "30 mA";
    const tbl = `<table><tr><th>Circuito</th><th>Tipo</th><th>P (W)</th><th>Ib (A)</th><th>Disjuntor (A)</th><th>Cabo</th><th>Iz (A)</th><th>L (m)</th><th>ΔU (%)</th><th>Verificação</th></tr>${C.map((c) => `<tr><td>${esc(c.name)}</td><td>${KIND[c.kind] ?? c.kind}</td><td>${f(c.P, 0)}</td><td>${f(c.Ib, 1)}</td><td>${c.In}${c.tri ? " (4P)" : " (2P)"}</td><td>${c.tri ? "5G" : "3G"}${String(c.S).replace(".", ",")}</td><td>${f(c.Iz, 0)}</td><td>${f(c.L, 0)}</td><td>${f(c.dU, 2)}</td><td>${c.ok ? "cumpre" : "rever"}</td></tr>`).join("")}</table>`;
    const useTxt = { hab: "habitação", com: "comércio / serviços", ind: "pequena indústria / oficina", cond: "partes comuns de condomínio" }[s.use] ?? s.use;
    const fichaHtml = page("Ficha eletrotécnica", `<h1>Ficha eletrotécnica</h1><p>Obra: <b>${esc(s.obra)}</b> · Utilização: ${useTxt}</p><p>Local: ${B} · Concelho: ${B}</p><h2>Alimentação</h2><table><tr><th>Tensão</th><td>${tri ? "3 × 400/230 V" : "230 V"}</td><th>Potência a contratar</th><td>${f(n.Pc, 2)} kVA</td></tr><tr><th>Corrente de entrada</th><td>${f(Imain, 1)} A</td><th>Sistema de terras</th><td>${s.earth}</td></tr><tr><th>Resistência de terra</th><td>≤ ${f(n.Ra, 0)} Ω</td><th>Diferencial</th><td>${rcd}</td></tr><tr><th>Potência instalada</th><td>${f(Ptot / 1000, 2)} kW</td><th>Potência simultânea</th><td>${f(Psim, 2)} kW (ks ${f(n.ks, 2)})</td></tr></table><h2>Quadro de circuitos</h2>${tbl}<h2>Técnico responsável</h2><p>Nome: ${B} · Inscrição n.º ${B}</p><p class="sig">Data: ${B} &nbsp;&nbsp; Assinatura: ${B}</p>`);
    const termoHtml = page("Termo de responsabilidade", `<h1>Termo de responsabilidade pelo projeto da instalação elétrica</h1><p>${B}, técnico responsável inscrito com o n.º ${B}, declara, para os efeitos previstos no regime jurídico das instalações elétricas de serviço particular (Decreto-Lei n.º 96/2017), que o projeto da instalação elétrica de <b>${esc(s.obra)}</b>, utilização ${useTxt}, com potência a contratar de ${f(n.Pc, 2)} kVA, foi elaborado de acordo com as Regras Técnicas das Instalações Elétricas de Baixa Tensão (Portaria n.º 949-A/2006) e demais legislação e normas aplicáveis.</p><p class="sig">Local e data: ${B}</p><p>Assinatura: ${B}</p>`);
    const memHtml = page("Memória descritiva", `<h1>Memória descritiva e justificativa — instalação elétrica</h1><p><b>Obra:</b> ${esc(s.obra)} (${useTxt}).</p><h2>1. Objeto</h2><p>A presente memória descreve a instalação elétrica de utilização em baixa tensão, alimentada a partir da rede pública de distribuição em ${tri ? "trifásico 3 × 400/230 V" : "monofásico 230 V"}, com potência a contratar de ${f(n.Pc, 2)} kVA.</p><h2>2. Regulamentação</h2><p>RTIEBT (Portaria 949-A/2006), Decreto-Lei 96/2017, RSRDEEBT para a ligação à rede e ITED para as telecomunicações.</p><h2>3. Quadro elétrico e proteções</h2><p>Quadro de entrada com interruptor geral, proteção diferencial ${rcd} e disjuntores por circuito conforme o quadro. Corrente de entrada ${f(Imain, 1)} A.</p><h2>4. Canalizações</h2><p>Condutores de cobre H07V-U/R (ou cabo XV) em tubo VD embebido, secções conforme o quadro, cores segundo a RTIEBT (azul — neutro, verde/amarelo — proteção).</p><h2>5. Terras</h2><p>Sistema ${s.earth}, elétrodo de terra com resistência prevista ≤ ${f(n.Ra, 0)} Ω, ligações equipotenciais principal e suplementares (casas de banho).</p><h2>6. Quedas de tensão</h2><p>Queda máxima calculada ${f(maxDu, 2)} % (limites: 3 % iluminação, 5 % outros usos).</p><h2>7. Quadro de cargas</h2>${tbl}`);
    const csv = ["Circuito;Tipo;P (W);Ib (A);Disjuntor (A);Seccao (mm2);Iz (A);L (m);dU (%);Verificacao", ...C.map((c) => [c.name, KIND[c.kind] ?? c.kind, f(c.P, 0), f(c.Ib, 1), c.In, c.S, f(c.Iz, 0), c.L, f(c.dU, 2), c.ok ? "cumpre" : "rever"].join(";"))].join("\n");
    return {
      main: ["Potência simultânea", `${f(Psim, 2)} kW de ${f(Ptot / 1000, 2)} kW instalados`],
      rows: [
        ["Corrente de entrada", u(Imain, "A", 1)],
        ["Circuitos", String(C.length)],
        ["Queda de tensão máxima", u(maxDu, "%", 2)],
        ["Diferencial", rcd],
      ],
      tables: [{ title: "Quadro de cargas", head: ["Circuito", "Tipo", "P (W)", "Ib (A)", "In (A)", "Secção", "Iz (A)", "ΔU (%)", "OK"], rows: C.map((c) => [c.name, KIND[c.kind] ?? c.kind, f(c.P, 0), f(c.Ib, 1), String(c.In), `${String(c.S).replace(".", ",")} mm²`, f(c.Iz, 0), f(c.dU, 2), c.ok ? "sim" : "rever"]) }],
      checks: [
        chk(C.every((c) => c.ok), "Todos os circuitos cumprem Ib ≤ In ≤ Iz.", `Rever: ${C.filter((c) => !c.ok).map((c) => c.name).join(", ")}.`),
        chk(C.every((c) => c.dU <= (c.kind === "I" ? 3 : 5)), "Quedas de tensão dentro de 3 % (iluminação) / 5 % (outros).", "Há circuitos acima do limite de queda de tensão."),
        chk(Psim <= n.Pc * 1.0, "Potência simultânea dentro da potência a contratar.", "A potência simultânea excede a potência a contratar.", "warn"),
        chk(C.every((c) => c.kind !== "I" || c.S >= 1.5) && C.every((c) => c.kind === "I" || c.S >= 2.5), "Secções mínimas: 1,5 mm² iluminação, 2,5 mm² tomadas.", "Secção abaixo do mínimo habitual.", "warn"),
      ],
      files: [
        { name: "ficha_eletrotecnica.html", text: fichaHtml, mime: "text/html" },
        { name: "termo_responsabilidade.html", text: termoHtml, mime: "text/html" },
        { name: "memoria_descritiva.html", text: memHtml, mime: "text/html" },
        { name: "quadro_de_cargas.csv", text: csv, mime: "text/csv" },
      ],
      steps: [
        st("Corrente de serviço (monofásico)", "Ib = P / 230 V", "Ib = P / 230", { P: [C[0]?.P ?? 0, "W"] }, C[0]?.Ib ?? 0, "A"),
        note("Proteção contra sobrecargas", "RTIEBT 433: Ib ≤ In ≤ Iz (e I2 ≤ 1,45·Iz, garantido nos disjuntores)."),
        st("Queda de tensão (monofásico)", "ΔU% = 2 · L · Ib · ρ / S / 230 × 100, ρ = 0,0225 Ω·mm²/m (70 °C)", "dU = 200 * L * Ib * 0.0225 / S / 230", { L: [C[0]?.L ?? 0, "m"], Ib: [C[0]?.Ib ?? 0, "A"], S: [C[0]?.S ?? 0, "mm²"] }, C[0]?.dU ?? 0, "%"),
        st("Potência simultânea", "Ps = Σ P · ks", "Ps = Ptot * ks", { Ptot: [Ptot / 1000, "kW"], ks: n.ks }, Psim, "kW"),
      ],
      notes: ["Os documentos saem com os campos do técnico e do local em branco. Confirme os modelos em vigor junto da entidade de certificação antes de submeter."],
    };
  },
});

export const PT_DOC_CALCS: Calc[] = [ficha];
