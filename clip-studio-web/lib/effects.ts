// Camera effects. Mirrors the ar_effects table seed (supabase/migrations/0007).
// - color_grade effects apply a canvas filter
// - overlay effects draw on top of the video (scanlines, sparkles)
// - face_filter effects place a sticker on the face; until face tracking loads (or on devices that
//   can't run it) they fall back to a fixed position, which is the "fallback" from the brief.

export type EffectKind = "none" | "color_grade" | "overlay" | "face_filter";

export interface Effect {
  slug: string;
  name: string;
  kind: EffectKind;
  filter?: string;          // CSS/canvas filter
  overlay?: "scanlines" | "sparkles";
  sticker?: string;         // emoji drawn on the face
  anchor?: "eyes" | "forehead" | "cheeks";
  swatch: string;           // tile color in the picker
}

export const EFFECTS: Effect[] = [
  { slug: "none", name: "None", kind: "none", swatch: "#292d35" },
  { slug: "golden-hour", name: "Golden Hour", kind: "color_grade", filter: "sepia(0.25) saturate(1.4) hue-rotate(-10deg) brightness(1.05)", swatch: "#f59e0b" },
  { slug: "noir", name: "Noir", kind: "color_grade", filter: "grayscale(1) contrast(1.2)", swatch: "#52525b" },
  { slug: "vhs", name: "Retro VHS", kind: "overlay", overlay: "scanlines", filter: "saturate(1.3) contrast(1.1)", swatch: "#8b5cf6" },
  { slug: "sparkles", name: "Sparkles", kind: "overlay", overlay: "sparkles", swatch: "#ff8b91" },
  { slug: "shades", name: "Cool Shades", kind: "face_filter", sticker: "🕶️", anchor: "eyes", swatch: "#0ea5e9" },
  { slug: "crown", name: "Golden Crown", kind: "face_filter", sticker: "👑", anchor: "forehead", swatch: "#eab308" },
  { slug: "blush", name: "Soft Blush", kind: "face_filter", sticker: "🌸", anchor: "cheeks", filter: "saturate(1.15) brightness(1.04)", swatch: "#f472b6" },
];

export const effectBySlug = (slug: string) => EFFECTS.find((e) => e.slug === slug) ?? EFFECTS[0];

export interface FaceBox { x: number; y: number; w: number; h: number } // 0..1 of the frame

/** Draws one frame: video (cover-fit, optionally mirrored), the effect filter, overlays and face stickers. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  effect: Effect,
  opts: { mirror: boolean; t: number; face?: FaceBox | null }
) {
  const { width: W, height: H } = ctx.canvas;
  const vw = video.videoWidth || W;
  const vh = video.videoHeight || H;
  const scale = Math.max(W / vw, H / vh);
  const dw = vw * scale;
  const dh = vh * scale;

  ctx.save();
  ctx.filter = effect.filter ?? "none";
  if (opts.mirror) {
    ctx.translate(W, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
  ctx.restore();
  ctx.filter = "none";

  if (effect.overlay === "scanlines") {
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.5);
    ctx.fillStyle = `rgba(255,91,100,${0.05 + 0.03 * Math.sin(opts.t / 300)})`;
    ctx.fillRect(0, 0, W, H);
  }

  if (effect.overlay === "sparkles") {
    ctx.font = `${Math.round(W * 0.05)}px sans-serif`;
    ctx.textAlign = "center";
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 97) % 100) / 100;
      const speed = 0.00004 + (i % 5) * 0.00001;
      const sy = 1 - ((opts.t * speed + i * 0.13) % 1);
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(opts.t / 200 + i);
      ctx.fillText(i % 3 ? "✨" : "⭐", sx * W, sy * H);
    }
    ctx.globalAlpha = 1;
  }

  if (effect.kind === "face_filter" && effect.sticker) {
    // Fallback face position: centered, upper half (where a selfie face usually is).
    const f = opts.face ?? { x: 0.3, y: 0.24, w: 0.4, h: 0.3 };
    const fx = (opts.mirror && opts.face ? 1 - f.x - f.w : f.x) * W;
    const fy = f.y * H;
    const fw = f.w * W;
    const fh = f.h * H;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (effect.anchor === "eyes") {
      ctx.font = `${Math.round(fw * 0.9)}px sans-serif`;
      ctx.fillText(effect.sticker, fx + fw / 2, fy + fh * 0.4);
    } else if (effect.anchor === "forehead") {
      ctx.font = `${Math.round(fw * 0.75)}px sans-serif`;
      ctx.fillText(effect.sticker, fx + fw / 2, fy - fh * 0.15);
    } else {
      ctx.font = `${Math.round(fw * 0.28)}px sans-serif`;
      ctx.fillText(effect.sticker, fx + fw * 0.18, fy + fh * 0.66);
      ctx.fillText(effect.sticker, fx + fw * 0.82, fy + fh * 0.66);
    }
    ctx.textBaseline = "alphabetic";
  }
}
