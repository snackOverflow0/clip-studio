// Editor color filters and motion effects (applied on playback; stored with the clip).
import type { CSSProperties } from "react";

export const FILTERS = [
  { slug: "none", name: "Normal", css: "none" },
  { slug: "vivid", name: "Vivid", css: "saturate(1.5) contrast(1.08)" },
  { slug: "warm", name: "Warm", css: "sepia(0.3) saturate(1.3) hue-rotate(-12deg)" },
  { slug: "cool", name: "Cool", css: "saturate(1.1) hue-rotate(18deg) brightness(1.03)" },
  { slug: "mono", name: "Mono", css: "grayscale(1) contrast(1.15)" },
  { slug: "fade", name: "Fade", css: "contrast(0.85) brightness(1.1) saturate(0.8)" },
  { slug: "dream", name: "Dream", css: "saturate(1.3) brightness(1.08) blur(0.4px)" },
] as const;

export const OVERLAYS = [
  { slug: "none", name: "None" },
  { slug: "scanlines", name: "Retro VHS" },
  { slug: "glow", name: "Coral Glow" },
  { slug: "vignette", name: "Vignette" },
  { slug: "grain", name: "Film Grain" },
] as const;

export type FilterSlug = (typeof FILTERS)[number]["slug"];
export type OverlaySlug = (typeof OVERLAYS)[number]["slug"];

export const filterCss = (slug: string) => FILTERS.find((f) => f.slug === slug)?.css ?? "none";

/** CSS background for an overlay layer drawn on top of the video. */
export function overlayStyle(slug: string): CSSProperties | null {
  switch (slug) {
    case "scanlines":
      return { background: "repeating-linear-gradient(0deg, rgba(0,0,0,0.18) 0 1px, transparent 1px 4px)", mixBlendMode: "multiply" };
    case "glow":
      return { background: "radial-gradient(circle at 50% 110%, rgba(255,91,100,0.45), transparent 60%)", mixBlendMode: "screen" };
    case "vignette":
      return { background: "radial-gradient(circle, transparent 55%, rgba(0,0,0,0.55) 100%)" };
    case "grain":
      return {
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.35'/></svg>\")",
        mixBlendMode: "overlay",
      };
    default:
      return null;
  }
}
