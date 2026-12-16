import { cn } from "@/lib/utils";

export function TypingIndicator({
  names,
  className,
}: {
  names: string[];
  className?: string;
}) {
  if (names.length === 0) return null;

  const label =
    names.length === 1
      ? `${names[0]} is typing`
      : names.length === 2
        ? `${names[0]} and ${names[1]} are typing`
        : "Several people are typing";

  return (
    <span className={cn("inline-flex items-center gap-1.5 text-brand", className)}>
      <span className="flex items-center gap-0.5" aria-hidden="true">
        <span className="size-1 animate-bounce-dot rounded-full bg-brand" />
        <span className="size-1 animate-bounce-dot rounded-full bg-brand [animation-delay:150ms]" />
        <span className="size-1 animate-bounce-dot rounded-full bg-brand [animation-delay:300ms]" />
      </span>
      <span>{label}…</span>
    </span>
  );
}
