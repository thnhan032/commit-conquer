import {
  BASE_ATK,
  BUFF_MULTIPLIER,
  HEAL_AMOUNT,
  POISON_DAMAGE,
  SHIELD_BLOCK,
} from "@/engine/combatEngine";
import type { FileStatus } from "@/engine/gitSimulator";
import { t } from "@/i18n";

/** The number each label quotes. Weapons are worked out per file. */
const VALUES: Partial<Record<FileStatus, number>> = {
  shield: SHIELD_BLOCK,
  buff: BUFF_MULTIPLIER,
  heal: HEAL_AMOUNT,
  poisoned: POISON_DAMAGE,
};

/** What a file does, as a short label such as `15 DMG`. Weapons hit with the hero's `atk`, plus `boost`. */
export const fileStat = (status: FileStatus, atk = BASE_ATK, boost = 0) =>
  t(`fileStat.${status}`, { n: status === "weapon" ? atk + boost : VALUES[status] });
