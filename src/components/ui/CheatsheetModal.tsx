import { strings } from "@/data/strings";
import { Button } from "./Button";
import { Modal } from "./Modal";

export function CheatsheetModal({ onClose }: { onClose: () => void }) {
  const t = strings.cheatsheet;
  return (
    <Modal title={t.title} onClose={onClose} wide>
      <p className="mt-3 border border-slate-700 bg-slate-950 px-3 py-2 text-xs leading-5 text-sky-300">
        {t.flow}
      </p>
      <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {t.rows.map(([command, meaning]) => (
          <div key={command} className="contents">
            <dt className="whitespace-nowrap text-emerald-300">{command}</dt>
            <dd className="text-slate-300">{meaning}</dd>
          </div>
        ))}
      </dl>
      <h3 className="mt-5 font-pixel text-2xl text-amber-300">{t.rulesTitle}</h3>
      <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-300">
        {t.rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
      <p className="mt-4 border-l-2 border-slate-600 pl-3 text-xs leading-5 text-slate-400">{t.realGit}</p>
      <div className="mt-5 flex justify-end">
        <Button onClick={onClose}>{strings.common.close}</Button>
      </div>
    </Modal>
  );
}
