export default function AppLoading() {
  return (
    <div aria-label="Loading" role="status">
      <div className="shimmer h-7 w-56 rounded-md" />
      <div className="shimmer mt-2.5 h-4 w-96 max-w-full rounded-md" />
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {[0, 1, 2].map((i) => (<div key={i} className="shimmer h-32 rounded-xl" />))}
      </div>
      <div className="shimmer mt-4 h-72 rounded-xl" />
    </div>
  );
}
