// Avaliador de expressões matemáticas seguro (sem eval): + − * / ^ %, parênteses, multiplicação
// implícita (2x, 3(x+1), 2pi), funções, constantes e variáveis. Decimais com ponto ou com vírgula
// entre algarismos ("2,5"); argumentos separados por ";" ou por ", " (vírgula seguida de espaço).

export type Scope = Record<string, number>;
type Node = (s: Scope) => number;

const FN1: Record<string, (x: number) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sen: Math.sin, tg: Math.tan, asen: Math.asin, atg: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, asinh: Math.asinh, acosh: Math.acosh, atanh: Math.atanh,
  sind: (x) => Math.sin((x * Math.PI) / 180), cosd: (x) => Math.cos((x * Math.PI) / 180), tand: (x) => Math.tan((x * Math.PI) / 180),
  exp: Math.exp, ln: Math.log, log: Math.log10, log10: Math.log10, log2: Math.log2, sqrt: Math.sqrt, raiz: Math.sqrt, cbrt: Math.cbrt,
  abs: Math.abs, floor: Math.floor, ceil: Math.ceil, round: Math.round, sign: Math.sign, trunc: Math.trunc,
  deg: (x) => (x * 180) / Math.PI, rad: (x) => (x * Math.PI) / 180,
  fact: (x) => factorial(x),
};
const FNN: Record<string, (...a: number[]) => number> = {
  min: Math.min, max: Math.max, pow: Math.pow, hypot: Math.hypot, atan2: Math.atan2, mod: (a, b) => a - b * Math.floor(a / b),
  logb: (x, b) => Math.log(x) / Math.log(b), root: (x, n) => Math.sign(x) * Math.abs(x) ** (1 / n),
  ncr: (n, r) => factorial(n) / (factorial(r) * factorial(n - r)), npr: (n, r) => factorial(n) / factorial(n - r),
};
export const CONSTS: Scope = { pi: Math.PI, π: Math.PI, e: Math.E, g: 9.80665, c: 299792458, inf: Infinity };

export function factorial(n: number): number {
  if (n < 0 || !Number.isInteger(n)) return NaN;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

type Tok = { t: "num"; v: number } | { t: "id"; v: string } | { t: "op"; v: string };

function lex(src: string): Tok[] {
  const s = src.replace(/(\d),(\d)/g, "$1.$2").replace(/[×·]/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/²/g, "^2").replace(/³/g, "^3");
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i));
    if (m) { out.push({ t: "num", v: parseFloat(m[0]) }); i += m[0].length; continue; }
    const id = /^[A-Za-z_πÀ-ɏ][A-Za-z0-9_À-ɏ]*/.exec(s.slice(i));
    if (id) { out.push({ t: "id", v: id[0] }); i += id[0].length; continue; }
    if ("+-*/^%(),;!".includes(c)) { out.push({ t: "op", v: c === ";" ? "," : c }); i++; continue; }
    throw new Error(`Carácter inesperado "${c}"`);
  }
  return out;
}

/** Compila a expressão numa função do âmbito (variáveis). Lança Error com mensagem em português. */
export function compile(src: string): Node {
  const tk = lex(src);
  let p = 0;
  const peek = () => tk[p];
  const isOp = (v: string) => peek()?.t === "op" && peek()!.v === v;
  const eat = (v: string) => {
    if (!isOp(v)) throw new Error(`Esperado "${v}"`);
    p++;
  };
  // expr := term (('+'|'-') term)*
  function expr(): Node {
    let a = term();
    while (isOp("+") || isOp("-")) {
      const o = tk[p++].v, l = a, r = term();
      a = o === "+" ? (s) => l(s) + r(s) : (s) => l(s) - r(s);
    }
    return a;
  }
  const startsFactor = () => {
    const t = peek();
    return !!t && (t.t === "num" || t.t === "id" || (t.t === "op" && t.v === "("));
  };
  function term(): Node {
    let a = unary();
    for (;;) {
      if (isOp("*") || isOp("/") || isOp("%")) {
        const o = tk[p++].v, l = a, r = unary();
        a = o === "*" ? (s) => l(s) * r(s) : o === "/" ? (s) => l(s) / r(s) : (s) => l(s) % r(s);
      } else if (startsFactor()) {
        const l = a, r = power(); // multiplicação implícita
        a = (s) => l(s) * r(s);
      } else return a;
    }
  }
  function unary(): Node {
    if (isOp("-")) { p++; const a = unary(); return (s) => -a(s); }
    if (isOp("+")) { p++; return unary(); }
    return power();
  }
  function power(): Node {
    let b = postfix();
    if (isOp("^")) {
      p++;
      const e = unary(); // direita-associativo: 2^3^2 = 2^9, 2^-1
      const l = b;
      b = (s) => Math.pow(l(s), e(s));
    }
    return b;
  }
  function postfix(): Node {
    let a = atom();
    while (isOp("!")) { p++; const l = a; a = (s) => factorial(l(s)); }
    return a;
  }
  function atom(): Node {
    const t = tk[p++];
    if (!t) throw new Error("Expressão incompleta");
    if (t.t === "num") { const v = t.v; return () => v; }
    if (t.t === "op" && t.v === "(") { const a = expr(); eat(")"); return a; }
    if (t.t === "id") {
      const name = t.v;
      if (isOp("(") && (name.toLowerCase() in FN1 || name.toLowerCase() in FNN)) {
        p++;
        const args: Node[] = [];
        if (!isOp(")")) {
          args.push(expr());
          while (isOp(",")) { p++; args.push(expr()); }
        }
        eat(")");
        const k = name.toLowerCase();
        if (FN1[k] && args.length === 1) { const fn = FN1[k], a = args[0]; return (s) => fn(a(s)); }
        if (FNN[k]) { const fn = FNN[k]; return (s) => fn(...args.map((a) => a(s))); }
        throw new Error(`Número de argumentos errado em ${name}`);
      }
      return (s) => {
        if (name in s) return s[name];
        if (name in CONSTS) return CONSTS[name];
        throw new Error(`Variável sem valor: ${name}`);
      };
    }
    throw new Error(`Símbolo inesperado "${t.v}"`);
  }
  const root = expr();
  if (p < tk.length) throw new Error(`Símbolo a mais "${tk[p].v}"`);
  return root;
}

export const evaluate = (src: string, scope: Scope = {}) => compile(src)(scope);

/** "a = 2; b = 3*a" ou uma por linha → âmbito (cada linha pode usar as anteriores). */
export function parseAssignments(src: string, base: Scope = {}): Scope {
  const s: Scope = { ...base };
  for (const line of src.split(/[\n;]+/)) {
    const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/.exec(line);
    if (m) s[m[1]] = evaluate(m[2], s);
    else if (line.trim()) throw new Error(`Linha inválida: "${line.trim()}" (use nome = valor)`);
  }
  return s;
}
