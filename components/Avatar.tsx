import type { Creator } from "@/lib/mock";

// Gradient circle with initials, until real profile photos are uploaded.
export default function Avatar({ user, size = 40, ring = false }: { user: Creator; size?: number; ring?: boolean }) {
  const initials = user.displayName
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className={`inline-grid shrink-0 place-items-center rounded-full font-semibold text-white ${ring ? "ring-2 ring-white" : ""}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `linear-gradient(135deg, hsl(${user.hue} 85% 66%), hsl(${(user.hue + 40) % 360} 80% 48%))`,
      }}
      aria-label={user.displayName}
    >
      {initials}
    </span>
  );
}
