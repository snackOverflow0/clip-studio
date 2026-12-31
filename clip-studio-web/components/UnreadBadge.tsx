/** The number of unread things, for a corner of an icon or the end of a row. Nothing at zero. */
export default function UnreadBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span className={`grid h-5 min-w-5 place-items-center rounded-full bg-coral-fill px-1.5 text-[11px] font-bold leading-none text-white ${className}`}>
      {count > 99 ? "99+" : count}<span className="sr-only"> unread</span>
    </span>
  );
}
