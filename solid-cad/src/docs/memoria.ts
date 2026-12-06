// Memória descritiva e justificativa gerada a partir dos esquemas e plantas do projeto: o que existe
// (contado dos símbolos), quadros e circuitos (cálculo do unifilar), compartimentos e áreas,
// verificações de segurança contra incêndio e a regulamentação aplicável. É um texto base para o
// técnico rever e completar. Puro (sem DOM): devolve HTML.

import type { SchematicDoc } from "../core/types.ts";
import { symbolDef } from "../schematic/symbols.ts";
import { boardOf, boardTotals, circuitRows, KIND_NAMES } from "../schematic/loads.ts";
import { checkPlan, planOf, roomArea } from "../schematic/plan.ts";

export interface MemoriaInfo {
  obra: string;
  local: string;
  dono: string;
  tecnico: string;
  inscricao: string;
  data: string;
}

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n1 = (v: number, d = 1) => v.toLocaleString("pt-PT", { minimumFractionDigits: d, maximumFractionDigits: d });
const table = (head: string[], rows: (string | number)[][], numCols: number[] = []) =>
  `<table><tr>${head.map((h, i) => `<th${numCols.includes(i) ? ' class="n"' : ""}>${esc(h)}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c, i) => `<td${numCols.includes(i) ? ' class="n"' : ""}>${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`;

/** Contagem de símbolos por grupo da paleta, para uma disciplina. */
function counts(docs: SchematicDoc[], pred: (sym: string, group: string) => boolean) {
  const m = new Map<string, { group: string; name: string; n: number }>();
  for (const d of docs)
    for (const s of d.symbols) {
      const def = symbolDef(s.sym);
      if (!def || !pred(def.id, def.group)) continue;
      const k = def.id;
      const e = m.get(k) ?? { group: def.group, name: def.name, n: 0 };
      e.n++;
      m.set(k, e);
    }
  return [...m.values()].sort((a, b) => a.group.localeCompare(b.group, "pt") || a.name.localeCompare(b.name, "pt"));
}
const listOf = (c: { name: string; n: number }[]) => (c.length ? `<ul>${c.map((x) => `<li>${esc(x.name)}: ${x.n}</li>`).join("")}</ul>` : "");

export function memoriaHtml(all: SchematicDoc[], info: MemoriaInfo): string {
  const by = (disc: string) => all.filter((d) => d.discipline === disc || d.symbols.some((s) => symbolDef(s.sym)?.disc === disc));
  const elec = by("elec"), tele = by("tele"), fire = by("fire"), refr = by("refr");
  const has = (list: SchematicDoc[], disc: string) => list.some((d) => d.symbols.some((s) => symbolDef(s.sym)?.disc === disc));
  const out: string[] = [];
  let sec = 0;
  const H = (t: string) => `<h2>${++sec}. ${esc(t)}</h2>`;

  out.push(`<h1>Memória descritiva e justificativa</h1>`);
  out.push(`<table class="kv"><tr><td>Obra</td><td>${esc(info.obra || "—")}</td></tr><tr><td>Local</td><td>${esc(info.local || "—")}</td></tr><tr><td>Dono de obra</td><td>${esc(info.dono || "—")}</td></tr><tr><td>Técnico responsável</td><td>${esc(info.tecnico || "—")}${info.inscricao ? ` (${esc(info.inscricao)})` : ""}</td></tr><tr><td>Data</td><td>${esc(info.data)}</td></tr></table>`);

  out.push(H("Objeto"));
  const parts = [has(elec, "elec") && "instalações elétricas", has(tele, "tele") && "infraestruturas de telecomunicações", has(fire, "fire") && "segurança contra incêndio (equipamentos e sinalização)", has(refr, "refr") && "instalação frigorífica"].filter(Boolean) as string[];
  out.push(`<p>A presente memória descreve e justifica o projeto de ${esc(parts.length ? parts.join(", ").replace(/, ([^,]*)$/, " e $1") : "instalações técnicas")} ${info.obra ? `da obra «${esc(info.obra)}»` : "da obra em referência"}${info.local ? `, sita em ${esc(info.local)}` : ""}, de acordo com as peças desenhadas que a acompanham.</p>`);

  out.push(H("Regulamentação aplicável"));
  const regs: string[] = [];
  if (has(elec, "elec")) regs.push("Regras Técnicas das Instalações Elétricas de Baixa Tensão (RTIEBT), Portaria n.º 949-A/2006, de 11 de setembro", "Decreto-Lei n.º 96/2017, de 10 de agosto (instalações elétricas de serviço particular)");
  if (has(tele, "tele")) regs.push("Decreto-Lei n.º 123/2009, de 21 de maio, na redação atual (ITED / ITUR)", "Manual ITED em vigor (ANACOM)");
  if (has(fire, "fire")) regs.push("Regime Jurídico de SCIE, Decreto-Lei n.º 220/2008, de 12 de novembro, na redação atual", "Regulamento Técnico de SCIE, Portaria n.º 1532/2008, de 29 de dezembro, na redação da Portaria n.º 135/2020, de 2 de junho", "Notas Técnicas da ANEPC (NT 11 — Sinalização de segurança, NT 12 — Sistemas automáticos de deteção de incêndio)", "NP EN 54 (sistemas de deteção e alarme de incêndio), NP EN 1838 e EN 50172 (iluminação de emergência)");
  if (has(refr, "refr")) regs.push("Regulamento (UE) 2024/573 (gases fluorados com efeito de estufa) e Decreto-Lei n.º 145/2017", "NP EN 378 (sistemas de refrigeração — segurança e ambiente)");
  out.push(regs.length ? `<ul>${regs.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>` : "<p>—</p>");

  // compartimentos
  const rooms = all.flatMap((d) => planOf(d).rooms.map((r) => ({ d, r, A: roomArea(planOf(d), r) })));
  if (rooms.length) {
    out.push(H("Compartimentos"));
    out.push(table(["Planta", "Compartimento", "Utilização", "Área (m²)"], rooms.map((x) => [x.d.name, x.r.name, x.r.use ?? "", n1(x.A, 2)]), [3]));
    out.push(`<p>Área total: <b>${n1(rooms.reduce((s, x) => s + x.A, 0), 2)} m²</b>.</p>`);
  }

  if (has(elec, "elec")) {
    out.push(H("Instalações elétricas"));
    const plan = counts(elec, (id, g) => id.startsWith("ip") || /Instalações/.test(g));
    const appar = counts(elec, (id) => id.startsWith("e_") && !id.startsWith("e_ul"));
    out.push(`<p>A instalação é alimentada a partir da rede de distribuição pública em baixa tensão, sendo constituída pelos quadros, circuitos e aparelhagem indicados nas peças desenhadas.</p>`);
    if (plan.length) out.push(`<h3>Aparelhagem e pontos de utilização</h3>${listOf(plan)}`);
    const boards = elec.filter((d) => d.symbols.some((s) => circuitRows([{ ...d, symbols: [s] }]).length));
    for (const d of boards) {
      const rows = circuitRows([d]);
      const t = boardTotals(d, rows);
      const b = boardOf(d);
      out.push(`<h3>Quadro — ${esc(d.name)}</h3>`);
      out.push(table(["Circuito", "Descrição", "Tipo", "P (W)", "Ib (A)", "Proteção", "Cabo", "L (m)", "ΔU (%)", "Verificação"], rows.map((r) => [r.sym.tag, r.sym.label ?? "", KIND_NAMES.find(([k]) => k === r.load.kind)?.[1] ?? "", Math.round(r.load.P), n1(r.Ib), `${r.load.curve}${r.r.In}`, `H07V-U / XV ${r.value.split(" · ")[1]}`, n1(r.load.L, 0), n1(r.r.dUpct, 2), r.r.ok ? "cumpre" : "verificar"]), [3, 4, 7, 8]));
      out.push(`<p>Potência instalada ${n1(t.Pinst / 1000, 2)} kW; com coeficiente de simultaneidade ${n1(b.ks, 2)}, potência simultânea ${n1(t.Psim / 1000, 2)} kW e corrente de serviço ${n1(t.Ib)} A ${b.supply === "3~400" ? "na fase mais carregada" : ""}. Alimentação do quadro: proteção ${t.supply.In} A e cabo ${b.supply === "3~400" ? "5G" : "3G"}${String(t.supply.S).replace(".", ",")} mm² (${n1(b.supplyL, 0)} m, ΔU ${n1(t.supply.dUpct, 2)} %).</p>`);
      out.push(`<p>Os cabos foram dimensionados pela corrente admissível (RTIEBT, secção 52, condutores de cobre isolados a PVC, temperatura ambiente de 30 °C), pela queda de tensão (3 % para iluminação e 5 % para os restantes usos) e pela proteção contra curto-circuitos (corrente de curto-circuito mínima no fim do circuito superior à corrente de disparo magnético).</p>`);
    }
    if (appar.length && !boards.length) out.push(`<h3>Aparelhagem de comando e proteção</h3>${listOf(appar)}`);
    out.push(`<h3>Proteção das pessoas</h3><p>A proteção contra contactos indiretos é assegurada por corte automático da alimentação, através de dispositivos diferenciais de alta sensibilidade (30 mA) nos circuitos de tomadas e locais húmidos, associados ao sistema de ligação à terra TT, com elétrodo de terra cuja resistência deverá ser compatível com a sensibilidade dos diferenciais. Todas as massas e tomadas são ligadas ao condutor de proteção. Nas casas de banho são respeitados os volumes de proteção e a ligação equipotencial suplementar.</p>`);
  }

  if (has(tele, "tele")) {
    out.push(H("Infraestruturas de telecomunicações (ITED)"));
    out.push(`<p>A rede de tubagem e cablagem é constituída pelos elementos seguintes, cumprindo as dimensões, raios de curvatura e afastamentos às redes de energia previstos no Manual ITED.</p>${listOf(counts(tele, (id) => id.startsWith("it_") || id.startsWith("t_")))}`);
  }

  if (has(fire, "fire")) {
    out.push(H("Segurança contra incêndio — equipamentos e sinalização"));
    const grp = (re: RegExp) => counts(fire, (id, g) => id.startsWith("f_") && re.test(g));
    const sadi = grp(/Deteção/), ext = grp(/extinção|Extinção/), smoke = grp(/fumo/), emerg = grp(/emergência/i);
    const signs = counts(fire, (id) => id.startsWith("s_"));
    if (sadi.length) out.push(`<h3>Sistema automático de deteção de incêndio</h3><p>Constituído por central de deteção, detetores pontuais adequados ao risco de cada espaço, botoneiras manuais junto às saídas e difusores de alarme, interligados em laço com isoladores de curto-circuito.</p>${listOf(sadi)}`);
    if (ext.length) out.push(`<h3>Meios de intervenção</h3><p>Extintores distribuídos de modo a que a distância a percorrer de qualquer ponto até ao mais próximo não exceda 15 m, colocados a cerca de 1,2 m do pavimento, e demais meios indicados.</p>${listOf(ext)}`);
    if (smoke.length) out.push(`<h3>Controlo de fumo e compartimentação</h3>${listOf(smoke)}`);
    if (emerg.length) out.push(`<h3>Iluminação de emergência</h3><p>Blocos autónomos de segurança com autonomia mínima de 1 hora, assegurando a iluminação de ambiente e de balizagem dos caminhos de evacuação.</p>${listOf(emerg)}`);
    if (signs.length) out.push(`<h3>Sinalização de segurança</h3><p>Placas fotoluminescentes conforme a NT 11 da ANEPC, com área mínima A ≥ d²/2000 em função da distância de visibilidade, montadas entre 2,1 m e 3,0 m de altura.</p>${listOf(signs)}`);
    const checks = fire.flatMap((d) => (planOf(d).rooms.length ? checkPlan(d).issues : []));
    if (checks.length) {
      const bad = checks.filter((i) => i.level === "error");
      out.push(`<h3>Verificações</h3><p>${bad.length ? `Foram identificadas ${bad.length} situação(ões) a corrigir:` : "As verificações automáticas de cobertura, distâncias e dimensão das placas não identificaram falhas."}</p>${bad.length ? `<ul>${bad.map((i) => `<li class="warn">${esc(i.text)}</li>`).join("")}</ul>` : ""}`);
    }
  }

  if (has(refr, "refr")) {
    out.push(H("Instalação frigorífica"));
    out.push(`<p>A instalação frigorífica é constituída pelos equipamentos seguintes, devendo a sua montagem, ensaio de estanquidade, carga de fluido e colocação em serviço ser realizados por técnico certificado.</p>${listOf(counts(refr, (id) => id.startsWith("r_")))}`);
  }

  out.push(H("Disposições finais"));
  out.push(`<p>Todos os materiais e equipamentos serão de boa qualidade, com marcação CE e adequados às condições de instalação. A execução obedecerá às peças desenhadas, a esta memória e à regulamentação em vigor; os casos omissos serão resolvidos de acordo com as regras da boa arte.</p>`);
  out.push(`<table style="margin-top:14mm"><tr><td style="height:22mm;width:50%">${esc(info.local ? `${info.local}, ` : "")}${esc(info.data)}</td><td>O técnico responsável<br><br><br>${esc(info.tecnico)}${info.inscricao ? `<br>${esc(info.inscricao)}` : ""}</td></tr></table>`);
  return out.join("\n");
}
