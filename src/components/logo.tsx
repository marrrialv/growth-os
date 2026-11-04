import { SproutMark } from "@/components/sprout";
import { cn } from "@/lib/utils";

export { SproutMark as LogoMark };

export function Logo({ className }: { className?: string; onDark?: boolean }) {
  return (
    <span className={cn("font-display inline-flex items-center gap-2 text-[1.0625rem] font-semibold tracking-[-0.02em]", className)}>
      <SproutMark />
      Growth OS
    </span>
  );
}
