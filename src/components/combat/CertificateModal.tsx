import { Award, Bug, CloudUpload } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { MODE_ICONS } from "@/components/ui/ModeBadge";
import { Modal } from "@/components/ui/Modal";
import { Sprite } from "@/components/ui/Sprite";
import { useTranslation } from "react-i18next";
import { gameSummary, useGameStore } from "@/store/gameStore";

/** Shown when the final boss of the game falls. */
export function CertificateModal() {
  const { t, i18n } = useTranslation();
  const { saves, controlMode, exitToMap, openMenu } = useGameStore();
  const { commitsPushed, bugsCleansed, favorite } = gameSummary(saves, controlMode);
  const ModeIcon = MODE_ICONS[favorite];
  const toMenu = () => {
    exitToMap();
    openMenu();
  };

  return (
    <Modal title={t("certificate.title")} titleClass="text-emerald-300">
      <p className="mt-2 text-sm leading-6 text-slate-300">{t("certificate.intro")}</p>
      <section
        aria-label={t("certificate.heading")}
        className="mt-3 border-4 border-double border-amber-400 bg-slate-950 px-6 py-4 text-center"
      >
        <Award className="mx-auto size-9 text-amber-300" aria-hidden />
        <h3 className="font-pixel text-4xl text-amber-300">{t("certificate.heading")}</h3>
        <p className="text-xs uppercase tracking-widest text-slate-400">{t("certificate.awarded")}</p>
        <p className="mt-1 flex items-center justify-center gap-2">
          <Sprite name="hero-idle" label={t("combat.hero")} compact className="size-12" />
          <span className="font-pixel text-3xl text-slate-100">{t("combat.hero")}</span>
        </p>
        <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-slate-400">{t("certificate.body")}</p>
        <dl className="mt-3 grid grid-cols-3 divide-x divide-slate-800 border-y border-slate-800 py-2">
          <Figure icon={<CloudUpload className="size-4 text-sky-300" aria-hidden />} label={t("certificate.commits")}>
            {commitsPushed}
          </Figure>
          <Figure icon={<Bug className="size-4 text-fuchsia-300" aria-hidden />} label={t("certificate.bugs")}>
            {bugsCleansed}
          </Figure>
          <Figure icon={<ModeIcon className="size-4 text-emerald-300" aria-hidden />} label={t("certificate.mode")}>
            {t(`menu.modeNames.${favorite}`)}
          </Figure>
        </dl>
        <p className="mt-2 text-xs text-slate-500">{t("certificate.date", { date: new Date().toLocaleDateString(i18n.language) })}</p>
      </section>
      <div className="mt-4 flex justify-end gap-3">
        <Button onClick={toMenu}>{t("map.menu")}</Button>
        <Button variant="primary" onClick={exitToMap}>
          {t("result.toMap")}
        </Button>
      </div>
    </Modal>
  );
}

function Figure({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    // The number comes first on screen, its label first for screen readers.
    <div className="flex flex-col-reverse items-center px-2">
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="flex items-center gap-1.5 font-pixel text-3xl leading-8 text-slate-100">
        {icon}
        {children}
      </dd>
    </div>
  );
}
