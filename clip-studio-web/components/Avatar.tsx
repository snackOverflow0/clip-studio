import type { Creator } from "@/lib/mock";

// Profile photo if there is one, otherwise a gradient circle with initials.
export default function Avatar({ user, size = 40, ring = false }: { user: Creator; size?: number; ring?: boolean }) {
  const initials = (user.displayName || user.username)
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  if (user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={user.avatarUrl}
        alt={user.displayName}
        width={size}
        height={size}
        className={`inline-block shrink-0 rounded-full object-cover ${ring ? "ring-2 ring-white" : ""}`}
        style={{ width: size, height: size }}
      />
    );
  }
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
