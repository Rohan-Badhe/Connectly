import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-[13px] bg-[linear-gradient(135deg,#7868ff_0%,#5a49e8_52%,#ff7a59_135%)] text-white shadow-[0_8px_20px_-8px_rgba(108,92,231,0.8)]",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="size-[21px]" fill="none">
        <path
          d="M4.2 7.4A4.4 4.4 0 0 1 8.6 3h6.8a4.4 4.4 0 0 1 4.4 4.4v3.2a4.4 4.4 0 0 1-4.4 4.4h-4.7l-4.1 3.1c-.66.5-1.62.03-1.62-.8L4.2 7.4Z"
          fill="currentColor"
        />
        <circle cx="9" cy="9.1" r="1.15" fill="#6252e6" />
        <circle cx="12.2" cy="9.1" r="1.15" fill="#6252e6" />
        <circle cx="15.4" cy="9.1" r="1.15" fill="#6252e6" />
      </svg>
    </span>
  );
}

export function Logo({
  className,
  tone = "dark",
  compact = false,
}: {
  className?: string;
  tone?: "dark" | "light";
  compact?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      {!compact && (
        <span
          className={cn(
            "text-[19px] font-semibold tracking-[-0.035em]",
            tone === "light" ? "text-white" : "text-ink",
          )}
        >
          Connectly
        </span>
      )}
    </span>
  );
}
