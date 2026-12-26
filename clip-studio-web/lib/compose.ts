// Draws an edited clip: the video frame with its filter, then the effect, text and stickers.
// The cover picker and the final video both use this, so they always match.

import type { Draft } from "./draft";
import { applyMatrix, canvasFilterSupported, filterMatrix } from "./colorFilter";
import { filterCss } from "./filters";

/** Text and sticker sizes are pixels on a stage this wide; they scale with the real width. */
export const STAGE_WIDTH = 360;
export const TEXT_LINE_HEIGHT = 1.2;
const TEXT_MAX_WIDTH = STAGE_WIDTH * 0.88;
const textFont = (px: number) => `700 ${px}px "Onest Variable", system-ui, sans-serif`;

/** Font size for the editor preview, whose stage is a size container. */
export const stageSize = (size: number) => `${(size / STAGE_WIDTH) * 100}cqw`;

/** Breaks long text into lines that fit the frame. Saved with the text, so every view agrees. */
export function wrapText(text: string, size: number): string {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return text;
  ctx.font = textFont(size);
  const fits = (s: string) => ctx.measureText(s).width <= TEXT_MAX_WIDTH;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) { line = joined; continue; }
    if (line) lines.push(line);
    line = "";
    // A single word wider than the frame is split between letters.
    for (const ch of word) {
      if (line && !fits(line + ch)) { lines.push(line); line = ""; }
      line += ch;
    }
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

type Look = Pick<Draft, "filter" | "overlay" | "texts" | "stickers">;

function layer(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) draw(ctx);
  return c;
}

// The same looks as overlayStyle() in lib/filters.ts.
function overlayLayer(slug: string, W: number, H: number): { image: HTMLCanvasElement; blend: GlobalCompositeOperation } | null {
  const k = W / STAGE_WIDTH;
  switch (slug) {
    case "scanlines":
      return { blend: "multiply", image: layer(W, H, (ctx) => {
        ctx.fillStyle = "rgba(0,0,0,0.18)";
        for (let y = H; y > 0; y -= 4 * k) ctx.fillRect(0, y - k, W, k);
      }) };
    case "glow":
      return { blend: "screen", image: layer(W, H, (ctx) => {
        const g = ctx.createRadialGradient(W / 2, H * 1.1, 0, W / 2, H * 1.1, Math.hypot(W / 2, H * 1.1));
        g.addColorStop(0, "rgba(255,91,100,0.45)"); g.addColorStop(0.6, "rgba(255,91,100,0)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }) };
    case "vignette":
      return { blend: "source-over", image: layer(W, H, (ctx) => {
        const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W / 2, H / 2));
        g.addColorStop(0.55, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.55)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      }) };
    case "grain":
      return { blend: "overlay", image: layer(W, H, (ctx) => {
        const tile = layer(120, 120, (t) => {
          const img = t.createImageData(120, 120);
          for (let i = 0; i < img.data.length; i += 4) {
            const v = 60 + Math.random() * 135;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
            img.data[i + 3] = 60;
          }
          t.putImageData(img, 0, 0);
        });
        ctx.scale(k, k);
        const p = ctx.createPattern(tile, "repeat");
        if (p) { ctx.fillStyle = p; ctx.fillRect(0, 0, W / k, H / k); }
      }) };
    default:
      return null;
  }
}

/** Prepares everything that stays still, and returns a function that draws one video frame. */
export async function createCompositor(canvas: HTMLCanvasElement, look: Look): Promise<(video: HTMLVideoElement) => void> {
  const { width: W, height: H } = canvas;
  const css = filterCss(look.filter);
  const probe = document.createElement("canvas").getContext("2d");
  const native = !!probe && canvasFilterSupported(probe);
  const matrix = css !== "none" && !native ? filterMatrix(css) : null;
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: !!matrix });
  if (!ctx) throw new Error("This browser can't edit video.");

  if (look.texts.length) await document.fonts.load(textFont(26), look.texts.map((t) => t.text).join("")).catch(() => []);
  const k = W / STAGE_WIDTH;
  const overlay = overlayLayer(look.overlay, W, H);
  const stickers = look.texts.length + look.stickers.length === 0 ? null : layer(W, H, (c) => {
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.shadowColor = "rgba(0,0,0,0.45)"; c.shadowOffsetY = 2 * k; c.shadowBlur = 8 * k;
    for (const t of look.texts) {
      c.font = textFont(t.size * k);
      c.fillStyle = t.color;
      const lines = t.text.split("\n");
      lines.forEach((s, i) => c.fillText(s, t.x * W, t.y * H + (i - (lines.length - 1) / 2) * t.size * k * TEXT_LINE_HEIGHT));
    }
    c.shadowColor = "transparent";
    c.fillStyle = "#000";
    for (const s of look.stickers) {
      c.font = `${s.size * k}px "Onest Variable", system-ui, sans-serif`;
      c.fillText(s.emoji, s.x * W, s.y * H);
    }
  });

  return (video) => {
    const vw = video.videoWidth || W, vh = video.videoHeight || H;
    const scale = Math.max(W / vw, H / vh);
    if (native) ctx.filter = css;
    ctx.drawImage(video, (W - vw * scale) / 2, (H - vh * scale) / 2, vw * scale, vh * scale);
    if (native) ctx.filter = "none";
    if (matrix) applyMatrix(ctx, matrix);
    if (overlay) {
      ctx.globalCompositeOperation = overlay.blend;
      ctx.drawImage(overlay.image, 0, 0);
      ctx.globalCompositeOperation = "source-over";
    }
    if (stickers) ctx.drawImage(stickers, 0, 0);
  };
}
