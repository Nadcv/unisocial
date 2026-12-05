import type { Vec2, Vec3 } from "./types.ts";

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: Vec3): Vec3 => {
  const l = len(a);
  return l < 1e-12 ? [0, 0, 0] : [a[0] / l, a[1] / l, a[2] / l];
};
export const dist = (a: Vec3, b: Vec3): number => len(sub(a, b));

export const add2 = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sub2 = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const len2 = (a: Vec2): number => Math.hypot(a[0], a[1]);
export const dist2 = (a: Vec2, b: Vec2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const DEG = Math.PI / 180;

/** Matriz 3x3 em linhas. */
export type Mat3 = [Vec3, Vec3, Vec3];

export const matMulVec = (m: Mat3, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];

export const matMul = (a: Mat3, b: Mat3): Mat3 => {
  const bt: Mat3 = [
    [b[0][0], b[1][0], b[2][0]],
    [b[0][1], b[1][1], b[2][1]],
    [b[0][2], b[1][2], b[2][2]],
  ];
  return [
    [dot(a[0], bt[0]), dot(a[0], bt[1]), dot(a[0], bt[2])],
    [dot(a[1], bt[0]), dot(a[1], bt[1]), dot(a[1], bt[2])],
    [dot(a[2], bt[0]), dot(a[2], bt[1]), dot(a[2], bt[2])],
  ];
};

export const transpose = (m: Mat3): Mat3 => [
  [m[0][0], m[1][0], m[2][0]],
  [m[0][1], m[1][1], m[2][1]],
  [m[0][2], m[1][2], m[2][2]],
];

const rotX = (a: number): Mat3 => [
  [1, 0, 0],
  [0, Math.cos(a), -Math.sin(a)],
  [0, Math.sin(a), Math.cos(a)],
];
const rotY = (a: number): Mat3 => [
  [Math.cos(a), 0, Math.sin(a)],
  [0, 1, 0],
  [-Math.sin(a), 0, Math.cos(a)],
];
const rotZ = (a: number): Mat3 => [
  [Math.cos(a), -Math.sin(a), 0],
  [Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
];

/** Rotação Euler em graus: primeiro X, depois Y, depois Z (eixos fixos), R = Rz·Ry·Rx.
 *  No three.js corresponde a Euler com ordem "ZYX". */
export const eulerToMat = (r: Vec3): Mat3 => matMul(rotZ(r[2] * DEG), matMul(rotY(r[1] * DEG), rotX(r[0] * DEG)));

/** Inverso de eulerToMat. */
export const matToEuler = (m: Mat3): Vec3 => {
  const sy = -m[2][0];
  const y = Math.asin(Math.max(-1, Math.min(1, sy)));
  let x: number, z: number;
  if (Math.abs(sy) < 0.9999999) {
    x = Math.atan2(m[2][1], m[2][2]);
    z = Math.atan2(m[1][0], m[0][0]);
  } else {
    x = Math.atan2(-m[1][2], m[1][1]);
    z = 0;
  }
  return [x / DEG, y / DEG, z / DEG].map((v) => Math.round(v * 1e6) / 1e6) as Vec3;
};

/** Rotação que leva o vetor unitário a até b (Rodrigues). */
export const rotationBetween = (a: Vec3, b: Vec3): Mat3 => {
  const v = cross(a, b);
  const c = dot(a, b);
  if (c > 1 - 1e-12) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  if (c < -1 + 1e-12) {
    // 180°: escolher um eixo perpendicular qualquer
    let axis = cross(a, [1, 0, 0]);
    if (len(axis) < 1e-6) axis = cross(a, [0, 1, 0]);
    return axisAngle(norm(axis), Math.PI);
  }
  const s = len(v);
  return axisAngle(scale(v, 1 / s), Math.atan2(s, c));
};

export const axisAngle = (k: Vec3, ang: number): Mat3 => {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const t = 1 - c;
  const [x, y, z] = k;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
};

export const fmt = (v: number, digits = 2): string => {
  const r = Number(v.toFixed(digits));
  return Object.is(r, -0) ? "0" : String(r);
};

let idCounter = 0;
export const uid = (prefix = "id"): string =>
  `${prefix}_${Date.now().toString(36)}${(idCounter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
