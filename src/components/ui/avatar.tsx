import { UsersRound } from "lucide-react";

import { cn, gradientFor, initialsFor } from "@/lib/utils";

const SIZE_CLASSES = {
  xs: "size-7 text-[10px]",
  sm: "size-8 text-[11px]",
  md: "size-10 text-xs",
  lg: "size-12 text-sm",
  xl: "size-16 text-lg",
  "2xl": "size-24 text-2xl",
} as const;

const ICON_SIZES = {
  xs: 13,
  sm: 14,
  md: 18,
  lg: 20,
  xl: 26,
  "2xl": 36,
} as const;

const DOT_SIZES = {
  xs: "size-2",
  sm: "size-2.5",
  md: "size-3",
  lg: "size-3.5",
  xl: "size-4",
  "2xl": "size-5",
} as const;

export type AvatarSize = keyof typeof SIZE_CLASSES;

export function Avatar({
  name,
  src,
  size = "md",
  online,
  className,
  ringClass = "ring-white",
}: {
  name: string;
  src?: string | null;
  size?: AvatarSize;
  online?: boolean;
  className?: string;
  ringClass?: string;
}) {
  const sizeClass = SIZE_CLASSES[size];
  const ring = ringClass ? `ring-2 ${ringClass}` : "";

  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      {src ? (
        <img
          src={src}
          alt={name}
          className={cn("rounded-full object-cover", sizeClass, ring)}
          loading="lazy"
        />
      ) : (
        <span
          className={cn(
            "grid place-items-center rounded-full bg-gradient-to-br font-semibold text-white",
            gradientFor(name),
            sizeClass,
            ring,
          )}
          aria-label={name}
        >
          {initialsFor(name)}
        </span>
      )}
      {online !== undefined && (
        <span
          className={cn(
            "absolute bottom-0 right-0 rounded-full border-2 border-white",
            DOT_SIZES[size],
            online ? "bg-emerald-400" : "bg-ink/20",
          )}
          aria-label={online ? "Online" : "Offline"}
        />
      )}
    </span>
  );
}

export function GroupAvatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: AvatarSize;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-gradient-to-br text-white ring-2 ring-card",
        gradientFor(name || "group"),
        SIZE_CLASSES[size],
        className,
      )}
      aria-label={name}
    >
      <UsersRound size={ICON_SIZES[size]} strokeWidth={2.1} />
    </span>
  );
}
