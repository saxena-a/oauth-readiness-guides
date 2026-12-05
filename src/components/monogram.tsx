// A neutral initial tile: provider logos are trademarks, so none are fetched or shown.
export function Monogram({ name, size = "sm" }: { name: string; size?: "sm" | "lg" }) {
  const letter = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-sm border border-zinc-200 bg-white font-semibold text-zinc-900 ${
        size === "lg" ? "size-14 text-2xl shadow-xs" : "size-7 text-xs"
      }`}
    >
      {letter}
    </span>
  );
}
