import Image from "next/image";
import { cn } from "@/lib/cn";

const SIZE_MAP = {
  xs: { px: 20, cls: "size-5 text-[10px]" },
  sm: { px: 24, cls: "size-6 text-xs" },
  md: { px: 32, cls: "size-8 text-sm" },
  lg: { px: 40, cls: "size-10 text-base" },
  xl: { px: 56, cls: "size-14 text-lg" },
};

export function Avatar({ src, name, size = "md", className }) {
  const meta = SIZE_MAP[size] || SIZE_MAP.md;
  const initials = (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  if (src) {
    return (
      <Image
        src={src}
        alt={name || "avatar"}
        width={meta.px}
        height={meta.px}
        unoptimized
        className={cn(
          "rounded-full bg-slate-200 object-cover ring-2 ring-white",
          meta.cls,
          className
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#2684FF] to-[#8777D9] font-semibold text-white ring-2 ring-white",
        meta.cls,
        className
      )}
    >
      {initials}
    </span>
  );
}