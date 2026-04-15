import { cn } from "@/lib/utils";

export function StatusIndicator({
  status,
}: {
  status: "online" | "idle" | "dnd" | "offline" | "active" | "inactive";
}) {
  const className =
    status === "active" || status === "online"
      ? "bg-emerald-400"
      : status === "idle"
        ? "bg-amber-400"
        : status === "dnd"
          ? "bg-rose-400"
          : "bg-slate-500";

  return (
    <span className={cn("inline-block h-2.5 w-2.5 rounded-full", className)} />
  );
}
