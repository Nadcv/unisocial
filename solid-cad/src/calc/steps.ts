// Passos dos cálculos: cada passo diz a regra usada, a fórmula, a substituição dos valores e o
// resultado. Inclui a resolução passo a passo de qualquer expressão (prioridade das operações:
// parênteses, funções, potências, multiplicação/divisão e soma/subtração, da esquerda para a direita).

import { CONSTS, factorial, type Scope } from "./expr.ts";
import type { Step } from "./types.ts";

/** número curto, com vírgula decimal */
export const nf = (x: number, sig = 6): string => {
  if (!Number.isFinite(x)) return Number.isNaN(x) ? "indefinido" : x > 0 ? "∞" : "−∞";
  if (x === 0) return "0";
  const a = Math.abs(x);
  if (a >= 1e9 || a < 1e-5) {
    const e = Math.floor(Math.log10(a)), m = x / 10 ** e;
    const sup = String(e).replace(/-/g, "⁻").replace(/\d/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]);
    return `${Number(m.toPrecision(4)).toLocaleString("pt-PT")}·10${sup}`;
  }
  return Number(x.toPrecision(sig)).toLocaleString("pt-PT", { maximumFractionDigits: 10, useGrouping: false }).replace("-", "−");
};

/**
 * Um passo: `formula` com símbolos; `vars` dá o valor (e unidade) de cada símbolo para a substituição;
 * o resultado é `res` (com unidade). Ex.: st("Corrente", "Lei de Ohm", "I = V / R", { V: [12, "V"], R: [24, "Ω"] }, 0.5, "A").
 */
export function st(title: string, rule: string, formula: string, vars: Record<string, number | [number, string?]>, res?: number | string, unit = ""): Step {
  const [lhs, rhs] = formula.includes("=") ? [formula.slice(0, formula.indexOf("=")).trim(), formula.slice(formula.indexOf("=") + 1).trim()] : ["", formula];
  // substitui os símbolos (os mais compridos primeiro) por valores entre parênteses quando negativos
  const keys = Object.keys(vars).sort((a, b) => b.length - a.length);
  let sub = rhs;
  if (keys.length) {
    const re = new RegExp(`(?<![A-Za-zÀ-ɏ_0-9])(${keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![A-Za-zÀ-ɏ_0-9])`, "g");
    sub = rhs.replace(re, (k) => {
      const v = vars[k];
      const [x, u] = Array.isArray(v) ? v : [v, undefined];
      const t = nf(x);
      const w = x < 0 ? `(${t})` : t;
      return u ? `${w} ${u}` : w;
    });
  }
  const r = typeof res === "number" ? `${nf(res)}${unit ? " " + unit : ""}` : res;
  return { title, rule, formula, subst: keys.length ? `${lhs ? lhs + " = " : ""}${sub}` : undefined, result: r !== undefined ? `${lhs ? lhs + " = " : ""}${r}` : undefined };
}

/** passo só com texto (decisão, escolha de tabela, verificação) */
export const note = (title: string, rule: string, text?: string): Step => ({ title, rule, result: text });

// ------------------------------------------------------------------ expressão passo a passo

type N =
  | { k: "num"; v: number }
  | { k: "var"; n: string }
  | { k: "neg"; a: N }
  | { k: "bin"; op: "+" | "-" | "*" | "/" | "^" | "%"; a: N; b: N }
  | { k: "fn"; n: string; args: N[] }
  | { k: "fact"; a: N };

function lex(src: string) {
  const s = src.replace(/(\d),(\d)/g, "$1.$2").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/²/g, "^2").replace(/³/g, "^3");
  const out: { t: "num" | "id" | "op"; v: string }[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
    if (m) { out.push({ t: "num", v: m[0] }); i += m[0].length; continue; }
    const id = /^[A-Za-z_πÀ-ɏ][A-Za-z0-9_À-ɏ]*/.exec(s.slice(i));
    if (id) { out.push({ t: "id", v: id[0] }); i += id[0].length; continue; }
    if ("+-*/^%(),;!".includes(c)) { out.push({ t: "op", v: c === ";" ? "," : c }); i++; continue; }
    throw new Error(`Carácter inesperado "${c}"`);
  }
  return out;
}

export function parseAst(src: string): N {
  const tk = lex(src);
  let p = 0;
  const isOp = (v: string) => tk[p]?.t === "op" && tk[p].v === v;
  const eat = (v: string) => {
    if (!isOp(v)) throw new Error(`Esperado "${v}"`);
    p++;
  };
  const expr = (): N => {
    let a = term();
    while (isOp("+") || isOp("-")) {
      const op = tk[p++].v as "+" | "-";
      a = { k: "bin", op, a, b: term() };
    }
    return a;
  };
  const startsFactor = () => tk[p] && (tk[p].t === "num" || tk[p].t === "id" || isOp("("));
  const term = (): N => {
    let a = unary();
    for (;;) {
      if (isOp("*") || isOp("/") || isOp("%")) {
        const op = tk[p++].v as "*" | "/" | "%";
        a = { k: "bin", op, a, b: unary() };
      } else if (startsFactor()) a = { k: "bin", op: "*", a, b: unary() }; // multiplicação implícita
      else return a;
    }
  };
  const unary = (): N => {
    if (isOp("-")) { p++; return { k: "neg", a: unary() }; }
    if (isOp("+")) { p++; return unary(); }
    return power();
  };
  const power = (): N => {
    const a = post();
    if (isOp("^")) { p++; return { k: "bin", op: "^", a, b: unary() }; }
    return a;
  };
  const post = (): N => {
    let a = atom();
    while (isOp("!")) { p++; a = { k: "fact", a }; }
    return a;
  };
  const atom = (): N => {
    const t = tk[p];
    if (!t) throw new Error("Expressão incompleta");
    if (t.t === "num") { p++; return { k: "num", v: parseFloat(t.v) }; }
    if (isOp("(")) { p++; const e = expr(); eat(")"); return e; }
    if (t.t === "id") {
      p++;
      if (isOp("(")) {
        p++;
        const args: N[] = [];
        if (!isOp(")")) { args.push(expr()); while (isOp(",")) { p++; args.push(expr()); } }
        eat(")");
        return { k: "fn", n: t.v, args };
      }
      return { k: "var", n: t.v };
    }
    throw new Error(`Inesperado "${t.v}"`);
  };
  const e = expr();
  if (p < tk.length) throw new Error(`Inesperado "${tk[p].v}"`);
  return e;
}

const PREC: Record<string, number> = { "+": 1, "-": 1, "*": 2, "/": 2, "%": 2, "^": 4 };
const SYM: Record<string, string> = { "+": " + ", "-": " − ", "*": " × ", "/": " ÷ ", "%": " mod ", "^": "^" };

/** escreve a expressão com os parênteses necessários */
export function show(n: N, parent = 0, right = false): string {
  switch (n.k) {
    case "num": return n.v < 0 && (parent >= 2 || right) ? `(${nf(n.v)})` : nf(n.v);
    case "var": return n.n;
    case "neg": {
      const s = `−${show(n.a, 3)}`;
      return parent >= 2 || right ? `(${s})` : s;
    }
    case "fact": return `${show(n.a, 5)}!`;
    case "fn": return `${n.n}(${n.args.map((a) => show(a)).join("; ")})`;
    case "bin": {
      const pr = PREC[n.op];
      const s = `${show(n.a, n.op === "^" ? pr + 1 : pr)}${SYM[n.op]}${show(n.b, n.op === "^" ? pr : pr + (n.op === "-" || n.op === "/" || n.op === "%" ? 1 : 0), true)}`;
      return pr < parent ? `(${s})` : s;
    }
  }
}

const FN: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, sen: Math.sin, tg: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, asen: Math.asin, atg: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  sind: (x) => Math.sin((x * Math.PI) / 180), cosd: (x) => Math.cos((x * Math.PI) / 180), tand: (x) => Math.tan((x * Math.PI) / 180),
  exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, sqrt: Math.sqrt, raiz: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, trunc: Math.trunc,
  deg: (x) => (x * 180) / Math.PI, rad: (x) => (x * Math.PI) / 180, fact: factorial,
  min: Math.min, max: Math.max, pow: Math.pow, hypot: Math.hypot, atan2: Math.atan2, mod: (a, b) => a - b * Math.floor(a / b),
  logb: (x, b) => Math.log(x) / Math.log(b), root: (x, n) => Math.sign(x) * Math.abs(x) ** (1 / n),
  ncr: (n, r) => factorial(n) / (factorial(r) * factorial(n - r)), npr: (n, r) => factorial(n) / factorial(n - r),
};

const FN_RULE: Record<string, string> = {
  sqrt: "Raiz quadrada: √a é o número que ao quadrado dá a", raiz: "Raiz quadrada", cbrt: "Raiz cúbica",
  sin: "Seno (ângulo em radianos)", cos: "Cosseno (ângulo em radianos)", tan: "Tangente (ângulo em radianos)", sen: "Seno (radianos)", tg: "Tangente (radianos)",
  sind: "Seno (ângulo em graus)", cosd: "Cosseno (ângulo em graus)", tand: "Tangente (ângulo em graus)",
  ln: "Logaritmo natural: ln a = b ⇔ eᵇ = a", log: "Logaritmo decimal: log a = b ⇔ 10ᵇ = a", exp: "Exponencial: exp(a) = eᵃ",
  abs: "Valor absoluto (módulo)", fact: "Fatorial: n! = 1·2·…·n", ncr: "Combinações: C(n,r) = n!/(r!(n−r)!)", npr: "Arranjos: A(n,r) = n!/(n−r)!",
  hypot: "Hipotenusa: √(a² + b²)", pow: "Potência aᵇ", round: "Arredondamento", min: "Mínimo", max: "Máximo",
};

const OP_RULE: Record<string, string> = {
  "^": "Potência (resolve-se antes da multiplicação; várias potências, da direita para a esquerda)",
  "*": "Multiplicação (com a divisão, da esquerda para a direita, antes da soma)",
  "/": "Divisão (com a multiplicação, da esquerda para a direita, antes da soma)",
  "%": "Resto da divisão (prioridade da multiplicação)",
  "+": "Soma (com a subtração, da esquerda para a direita, no fim)",
  "-": "Subtração (com a soma, da esquerda para a direita, no fim)",
};

/** Resolve a expressão um passo de cada vez, dizendo a regra de cada passo. */
export function exprSteps(src: string, scope: Scope = {}, maxSteps = 80): { steps: Step[]; value: number } {
  let ast = parseAst(src);
  const steps: Step[] = [];
  const sc = { ...CONSTS, ...scope };
  // 1) substituição das variáveis e constantes
  const usedVars = new Set<string>();
  const subst = (n: N): N => {
    switch (n.k) {
      case "var": {
        if (!(n.n in sc)) throw new Error(`Variável desconhecida "${n.n}"`);
        usedVars.add(n.n);
        return { k: "num", v: sc[n.n] };
      }
      case "neg": return { k: "neg", a: subst(n.a) };
      case "fact": return { k: "fact", a: subst(n.a) };
      case "fn": return { ...n, args: n.args.map(subst) };
      case "bin": return { ...n, a: subst(n.a), b: subst(n.b) };
      default: return n;
    }
  };
  const orig = show(ast);
  steps.push({ title: "Expressão", rule: "Ordem das operações: 1.º parênteses e funções, 2.º potências, 3.º multiplicações e divisões, 4.º somas e subtrações (no mesmo nível, da esquerda para a direita).", formula: orig });
  const s0 = subst(ast);
  if (usedVars.size) {
    ast = s0;
    steps.push({ title: "Substituir os valores", rule: `Cada letra é trocada pelo seu valor: ${[...usedVars].map((k) => `${k} = ${nf(sc[k])}`).join(", ")}`, formula: orig, result: show(ast) });
  } else ast = s0;
  // 2) reduz um nó de cada vez (o primeiro, em pós-ordem, cujos filhos já são números)
  const isNum = (n: N): n is { k: "num"; v: number } => n.k === "num";
  const reduce = (n: N): { n: N; rule: string; what: string } | null => {
    switch (n.k) {
      case "num": case "var": return null;
      case "neg": {
        const r = reduce(n.a);
        if (r) return { ...r, n: { k: "neg", a: r.n } };
        if (isNum(n.a)) return { n: { k: "num", v: -n.a.v }, rule: "Sinal menos (troca o sinal)", what: `−${show(n.a, 3)} = ${nf(-n.a.v)}` };
        return null;
      }
      case "fact": {
        const r = reduce(n.a);
        if (r) return { ...r, n: { k: "fact", a: r.n } };
        if (isNum(n.a)) { const v = factorial(n.a.v); return { n: { k: "num", v }, rule: FN_RULE.fact, what: `${nf(n.a.v)}! = ${nf(v)}` }; }
        return null;
      }
      case "fn": {
        for (let i = 0; i < n.args.length; i++) {
          const r = reduce(n.args[i]);
          if (r) { const args = n.args.slice(); args[i] = r.n; return { ...r, n: { ...n, args } }; }
        }
        const fn = FN[n.n];
        if (!fn) throw new Error(`Função desconhecida "${n.n}"`);
        const xs = n.args.map((a) => (a as { v: number }).v), v = fn(...xs);
        return { n: { k: "num", v }, rule: `Função ${n.n}: ${FN_RULE[n.n] ?? "aplica a função ao valor"}`, what: `${n.n}(${xs.map((x) => nf(x)).join("; ")}) = ${nf(v)}` };
      }
      case "bin": {
        // o lado esquerdo primeiro, exceto nas potências (da direita para a esquerda)
        const order = n.op === "^" ? (["b", "a"] as const) : (["a", "b"] as const);
        for (const side of order) {
          const r = reduce(n[side]);
          if (r) return { ...r, n: { ...n, [side]: r.n } as N };
        }
        if (isNum(n.a) && isNum(n.b)) {
          const a = n.a.v, b = n.b.v;
          const v = n.op === "+" ? a + b : n.op === "-" ? a - b : n.op === "*" ? a * b : n.op === "/" ? a / b : n.op === "%" ? a - b * Math.floor(a / b) : a ** b;
          let rule = OP_RULE[n.op];
          if (n.op === "/" && b === 0) rule = "Divisão por zero: não está definida";
          else if (n.op === "*" && (a < 0) !== (b < 0) && a !== 0 && b !== 0) rule += " · regra dos sinais: (−)×(+) = (−)";
          else if (n.op === "*" && a < 0 && b < 0) rule += " · regra dos sinais: (−)×(−) = (+)";
          else if (n.op === "^" && Number.isInteger(b) && b >= 2 && b <= 4) rule += ` · ${nf(a)}^${nf(b)} = ${Array(b).fill(nf(a)).join(" × ")}`;
          else if (n.op === "^" && b === 0.5) rule += " · expoente ½ = raiz quadrada";
          else if (n.op === "^" && b < 0) rule += ` · expoente negativo: a⁻ⁿ = 1/aⁿ`;
          return { n: { k: "num", v }, rule, what: `${show(n.a, PREC[n.op] + 1)}${SYM[n.op]}${show(n.b, PREC[n.op] + 1)} = ${nf(v)}` };
        }
        return null;
      }
    }
  };
  let guard = 0;
  for (;;) {
    const r = reduce(ast);
    if (!r) break;
    ast = r.n;
    if (++guard > maxSteps) {
      steps.push({ title: "…", rule: "Demasiados passos: mostram-se só os primeiros." });
      let v = ast;
      for (let g = 0; g < 10000; g++) { const q = reduce(v); if (!q) break; v = q.n; }
      ast = v;
      break;
    }
    // trocar o sinal a um número já escrito não é um passo
    if (r.rule.startsWith("Sinal menos") && /^−[\d,]+ = −[\d,]+$/.test(r.what)) { guard--; continue; }
    steps.push({ title: `Passo ${guard}`, rule: r.rule, formula: r.what, result: show(ast) });
  }
  const value = ast.k === "num" ? ast.v : NaN;
  return { steps, value };
}
