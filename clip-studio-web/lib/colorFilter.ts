// CSS colour filters on a canvas. Most browsers can do this with ctx.filter; Safari can't, so
// there the same filter is worked out as one colour matrix and applied to the pixels.

/** 3 rows of [r, g, b, offset], with colours from 0 to 1. */
export type ColorMatrix = number[];
const IDENTITY: ColorMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

/** `next` applied after `first`. */
function chain(first: ColorMatrix, next: ColorMatrix): ColorMatrix {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      let v = c === 3 ? next[r * 4 + 3] : 0;
      for (let k = 0; k < 3; k++) v += next[r * 4 + k] * first[k * 4 + c];
      out.push(v);
    }
  }
  return out;
}

const saturate = (s: number): ColorMatrix => [
  0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0,
  0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0,
  0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0,
];

// The matrices from the CSS Filter Effects specification.
const STEPS: Record<string, (v: number) => ColorMatrix> = {
  saturate,
  grayscale: (v) => saturate(1 - v),
  brightness: (v) => [v, 0, 0, 0, 0, v, 0, 0, 0, 0, v, 0],
  contrast: (v) => { const o = 0.5 - 0.5 * v; return [v, 0, 0, o, 0, v, 0, o, 0, 0, v, o]; },
  sepia: (v) => {
    const k = 1 - v;
    return [
      0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0,
      0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0,
      0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k, 0,
    ];
  },
  "hue-rotate": (deg) => {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return [
      0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928, 0,
      0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283, 0,
      0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072, 0,
    ];
  },
};

/** "sepia(0.3) saturate(1.3)" as one matrix. Steps that aren't about colour (blur) are skipped. */
export function filterMatrix(css: string): ColorMatrix {
  let m = IDENTITY;
  for (const [, name, value] of css.matchAll(/([a-z-]+)\(([-\d.]+)[a-z]*\)/g)) {
    const step = STEPS[name];
    if (step) m = chain(m, step(Number(value)));
  }
  return m;
}

export const canvasFilterSupported = (ctx: CanvasRenderingContext2D) => typeof ctx.filter === "string";

/** Applies the matrix to everything drawn so far. */
export function applyMatrix(ctx: CanvasRenderingContext2D, m: ColorMatrix) {
  const { width, height } = ctx.canvas;
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data; // clamps to 0..255 by itself
  const [a, b, c, o1, e, f, g, o2, h, i, j, o3] = m;
  const p = o1 * 255, q = o2 * 255, s = o3 * 255;
  for (let n = 0; n < d.length; n += 4) {
    const r = d[n], gr = d[n + 1], bl = d[n + 2];
    d[n] = a * r + b * gr + c * bl + p;
    d[n + 1] = e * r + f * gr + g * bl + q;
    d[n + 2] = h * r + i * gr + j * bl + s;
  }
  ctx.putImageData(img, 0, 0);
}
