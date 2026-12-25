/** Shown the moment a tab is tapped, while the server prepares the screen (D-041). Plain shapes: never invented figures. */
export default function Loading() {
  return (
    <div role="status" className="flex animate-pulse flex-col gap-8">
      <span className="sr-only">Loading</span>
      <div aria-hidden="true" className="flex flex-col gap-3">
        <div className="h-11 w-3/4 max-w-md rounded-xl bg-glass" />
        <div className="h-5 w-1/2 max-w-xs rounded-lg bg-glass" />
      </div>
      <div aria-hidden="true" className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-28 rounded-panel bg-glass" />
        ))}
      </div>
      <div aria-hidden="true" className="h-56 rounded-panel bg-glass" />
    </div>
  );
}
