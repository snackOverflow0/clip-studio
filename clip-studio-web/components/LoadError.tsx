// Shown when a screen's data couldn't be loaded, so a bad connection doesn't look like an empty app.
export default function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <div role="alert" className="grid flex-1 place-items-center bg-bg px-8 py-16 text-center text-fg">
      <div>
        <p className="text-lg font-bold">Couldn&apos;t load {what}</p>
        <p className="mt-1 text-sm text-muted">Check your connection and try again.</p>
        <button onClick={onRetry} className="mt-5 rounded-lg bg-coral-fill px-6 py-2.5 text-sm font-bold text-white hover:bg-coral-fill-hover">Try again</button>
      </div>
    </div>
  );
}
