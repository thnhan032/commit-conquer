import { chapterById } from "@/data/chapters";
import { useTranslation } from "react-i18next";
import { glossary } from "@/i18n/glossary";
import { canBranch, canTimeTravel } from "@/engine/commandParser";
import { Button } from "./Button";
import { Modal } from "./Modal";

export function CheatsheetModal({ chapter, onClose }: { chapter: number; onClose: () => void }) {
  const { t } = useTranslation();
  const unlocked = { chapter, branchCost: 1 };
  const branching = canBranch(unlocked);
  const timeTravel = canTimeTravel(unlocked);
  const remote = !!chapterById(chapter).unlocked;
  const rows = [
    ...t("cheatsheet.rows", { returnObjects: true }),
    ...(branching ? t("cheatsheet.branchRows", { returnObjects: true }) : []),
    ...(timeTravel ? t("cheatsheet.timeRows", { returnObjects: true }) : []),
    ...(remote ? t("cheatsheet.remoteRows", { returnObjects: true }) : []),
  ];
  const rules = [
    ...(remote ? t("cheatsheet.remoteRules", { returnObjects: true }) : []),
    ...t("cheatsheet.rules", { returnObjects: true }),
    ...(branching ? t("cheatsheet.branchRules", { returnObjects: true }) : []),
    ...(timeTravel ? t("cheatsheet.timeRules", { returnObjects: true }) : []),
  ];
  return (
    <Modal title={t("cheatsheet.title")} onClose={onClose} wide>
      <p className="mt-3 border border-slate-700 bg-slate-950 px-3 py-2 text-xs leading-5 text-sky-300">
        {t("cheatsheet.flow")}
      </p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        {rows.map(([command, meaning]) => (
          <div key={command} className="contents">
            <dt className="whitespace-nowrap text-emerald-300">{command}</dt>
            <dd className="text-slate-300">{meaning}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-3 font-pixel text-2xl text-amber-300">{t("cheatsheet.rulesTitle")}</h3>
      <ul className="mt-1 columns-2 list-inside list-disc gap-8 space-y-0.5 text-[13px] leading-[18px] text-slate-300">
        {rules.map((rule) => (
          <li key={rule} className="break-inside-avoid">
            {rule}
          </li>
        ))}
      </ul>
      <p className="mt-2 border-l-2 border-slate-600 pl-3 text-xs leading-5 text-slate-400">
        {t("cheatsheet.realGit")}
        {branching && ` ${t("cheatsheet.branchRealGit")}`}
        {timeTravel && ` ${t("cheatsheet.timeRealGit")}`}
      </p>
      <h3 className="mt-3 font-pixel text-2xl text-amber-300">{t("cheatsheet.glossaryTitle")}</h3>
      <dl className="mt-1 columns-2 gap-8 text-[13px] leading-[18px]">
        {glossary().map(([id, { term, meaning }]) => (
          <div key={id} className="mb-1 break-inside-avoid">
            <dt className="inline text-sky-300">{term}: </dt>
            <dd className="inline text-slate-300">{meaning}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex justify-end">
        <Button onClick={onClose}>{t("common.close")}</Button>
      </div>
    </Modal>
  );
}
