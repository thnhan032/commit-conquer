import {
  BASE_ATK,
  BUFF_MULTIPLIER,
  HEAL_AMOUNT,
  POISON_DAMAGE,
  SHIELD_BLOCK,
} from "@/engine/combatEngine";
import type { FileStatus } from "@/engine/gitSimulator";
import { strings } from "./strings";

const t = strings.fileStat;

const STATS: Record<Exclude<FileStatus, "weapon">, string> = {
  clean: t.clean,
  shield: t.shield(SHIELD_BLOCK),
  buff: t.buff(BUFF_MULTIPLIER),
  heal: t.heal(HEAL_AMOUNT),
  trash: t.trash,
  poisoned: t.poisoned(POISON_DAMAGE),
};

/** What a file does, as a short label such as `15 DMG`. Weapons hit with the hero's `atk`, plus `boost`. */
export const fileStat = (status: FileStatus, atk = BASE_ATK, boost = 0) =>
  status === "weapon" ? t.weapon(atk + boost) : STATS[status];
