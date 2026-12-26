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

const STATS: Record<FileStatus, string> = {
  clean: t.clean,
  weapon: t.weapon(BASE_ATK),
  shield: t.shield(SHIELD_BLOCK),
  buff: t.buff(BUFF_MULTIPLIER),
  heal: t.heal(HEAL_AMOUNT),
  trash: t.trash,
  poisoned: t.poisoned(POISON_DAMAGE),
};

/** What a file does, as a short label such as `15 DMG`. */
export const fileStat = (status: FileStatus) => STATS[status];
