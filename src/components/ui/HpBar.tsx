import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";

export function HpBar({ hp, maxHp }: { hp: number; maxHp: number }) {
  const { t } = useTranslation();
  const ratio = hp / maxHp;
  const color = ratio > 0.5 ? "bg-emerald-500" : ratio > 0.25 ? "bg-amber-500" : "bg-red-500";
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs font-bold text-slate-400">{t("common.hp")}</span>
      <div
        role="progressbar"
        aria-label={t("common.hp")}
        aria-valuenow={hp}
        aria-valuemin={0}
        aria-valuemax={maxHp}
        className="h-3 min-w-10 flex-1 border border-slate-600 bg-slate-950 p-px"
      >
        <motion.div
          className={`h-full transition-colors ${color}`}
          initial={false}
          animate={{ width: `${ratio * 100}%` }}
          transition={{ duration: 0.4 }}
        />
      </div>
      <span className="w-16 text-right text-xs tabular-nums text-slate-200">
        {hp}/{maxHp}
      </span>
    </div>
  );
}
