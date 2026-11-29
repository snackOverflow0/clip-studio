// Placeholder shown while a screen that depends on the URL is loading.
export default function Loading() {
  return (
    <div className="grid flex-1 place-items-center" role="status" aria-label="Loading">
      <span className="size-8 animate-spin rounded-full border-[3px] border-coral border-t-transparent" />
    </div>
  );
}
