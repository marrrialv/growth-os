export default function AppTemplate({ children }: { children: React.ReactNode }) {
  // A CSS animation, so content is visible even before the page hydrates.
  return <div className="animate-in fade-in slide-in-from-bottom-1 duration-300 ease-out">{children}</div>;
}
