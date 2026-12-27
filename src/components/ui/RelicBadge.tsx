import { relicDescription, relicName } from "@/i18n/content";
import type { Relic } from "@/engine/combatEngine";
import { Sprite } from "./Sprite";

export function RelicBadge({ relic, tooltip = "below" }: { relic: Relic; tooltip?: "above" | "below" }) {
  const name = relicName(relic);
  const description = relicDescription(relic);
  return (
    <div
      tabIndex={0}
      aria-label={`${name}: ${description}`}
      className="group relative border border-amber-500/50 bg-slate-800 p-0.5"
    >
      <Sprite name={relic.sprite} label={name} compact className="size-8" />
      <div
        className={`pointer-events-none absolute left-1/2 z-40 hidden -translate-x-1/2 whitespace-nowrap border border-slate-600 bg-slate-900 px-3 py-2 text-xs group-hover:block group-focus:block ${
          tooltip === "above" ? "bottom-full mb-2" : "top-full mt-2"
        }`}
      >
        <p className="font-bold text-amber-300">{name}</p>
        <p className="text-slate-300">{description}</p>
      </div>
    </div>
  );
}
