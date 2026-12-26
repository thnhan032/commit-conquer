/** Pieces both commit graphs draw with. */

export const COLORS = {
  clean: { fill: "#10b981", stroke: "#6ee7b7" },
  trash: { fill: "#52525b", stroke: "#a1a1aa" },
  poison: { fill: "#a21caf", stroke: "#f87171" },
};

export const truncate = (s: string) => (s.length > 13 ? `${s.slice(0, 12)}…` : s);

export const Legend = ({ color, label }: { color: string; label: string }) => (
  <span className="flex items-center gap-1">
    <span className="size-2 rounded-full" style={{ background: color }} />
    {label}
  </span>
);
