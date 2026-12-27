import type { ParseKeys } from "i18next";
import { type ChapterNode, type EnemyIntent, FORGE_RULES, type Relic } from "@/engine/combatEngine";
import { t } from ".";

/*
 * The text of the game data, looked up by id. These keys are built at run time, so TypeScript
 * cannot check them; `i18n.test.ts` checks that every id has its text in every language.
 */
const text = (key: string, values: Record<string, unknown> = {}) =>
  t(key as ParseKeys, values) as unknown as string;

export const chapterTitle = (id: number) => text(`chapters.${id}.title`);
export const chapterDoneBody = (id: number) => text(`chapters.${id}.doneBody`);

export const nodeTitle = (node: ChapterNode) => text(`nodes.${node.id}.title`);
export const nodeSubtitle = (node: ChapterNode) => text(`nodes.${node.id}.subtitle`);
export const nodeBriefing = (node: ChapterNode) => text(`nodes.${node.id}.briefing`);

export const enrageLabel = (id: string) => text(`enrages.${id}`);

export const relicName = (relic: Relic) => text(`relics.${relic.id}.name`);
export const relicDescription = (relic: Relic) => text(`relics.${relic.id}.description`);

/** The numbers an intent's text quotes come from its actions. */
function intentValues({ actions }: EnemyIntent) {
  const values: Record<string, string | number> = {};
  for (const action of actions) {
    if (action.type === "attack") values.damage = action.damage;
    else if (action.type === "block") values.armor = action.amount;
    else if (action.type === "lock_main") values.turns = action.turns;
    else if (action.type === "conflict") values.file = action.file;
  }
  return values;
}
export const intentLabel = (intent: EnemyIntent) => text(`intents.${intent.id}.label`, intentValues(intent));
export const intentDescription = (intent: EnemyIntent) =>
  text(`intents.${intent.id}.description`, intentValues(intent));

export function rewardLabel(node: ChapterNode): string {
  const { reward } = node;
  if (reward.type === "maxHp") return text("reward.maxHp", { amount: reward.amount });
  if (reward.type === "relic") return text("reward.relic", { name: relicName(reward.relic) });
  const rules = (node.kind === "rest" && node.rest) || FORGE_RULES;
  return text(`nodes.${node.id}.reward`, { atk: rules.atk, maxHp: rules.fullHpMaxHp });
}
