import { Play, RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { MODE_ICONS } from "@/components/ui/ModeBadge";
import { Modal } from "@/components/ui/Modal";
import { Sprite } from "@/components/ui/Sprite";
import { CHAPTER_1 } from "@/data/chapter1";
import { ALL_NODES } from "@/data/chapters";
import { isEncounter } from "@/engine/combatEngine";
import { strings } from "@/data/strings";
import { type ControlMode, type Save, useGameStore } from "@/store/gameStore";

const t = strings.menu;

const MODES: ControlMode[] = ["cards", "terminal"];
const progressOf = (save: Save) =>
  save.started ? t.progress(save.completed.length, ALL_NODES.length) : t.noSave;

export function MainMenu() {
  const { saves, controlMode, setControlMode, newGame, openMap } = useGameStore();
  const save = saves[controlMode];
  const hasSave = save.started;
  const [confirming, setConfirming] = useState(false);
  const boss = CHAPTER_1.filter(isEncounter).at(-1)!.enemy;

  return (
    <div className="relative flex h-full flex-col items-center justify-center gap-7 overflow-y-auto bg-[radial-gradient(circle_at_1px_1px,rgb(51_65_85/0.45)_1px,transparent_0)] bg-[size:28px_28px] p-6">
      <header className="flex items-end gap-10">
        <Sprite name="hero-idle" label={strings.combat.hero} className="size-40 object-bottom" />
        <div className="pb-2 text-center">
          <h1 className="font-pixel text-7xl leading-none text-emerald-300">{strings.meta.title}</h1>
          <p className="mt-3 text-sm text-slate-400">{t.tagline}</p>
        </div>
        <Sprite name={boss.sprite} label={boss.name} className="size-40 object-bottom" />
      </header>

      <fieldset className="w-full max-w-2xl">
        <legend className="mb-2 text-sm text-slate-300">{t.chooseMode}</legend>
        <div className="grid grid-cols-2 gap-4">
          {MODES.map((mode) => (
            <ModeOption
              key={mode}
              mode={mode}
              progress={progressOf(saves[mode])}
              selected={mode === controlMode}
              onSelect={() => setControlMode(mode)}
            />
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-400">{t.modeNote}</p>
      </fieldset>

      <nav aria-label={strings.meta.title} className="flex w-full max-w-sm flex-col gap-3">
        <Button
          variant={hasSave ? "primary" : "secondary"}
          disabled={!hasSave}
          onClick={openMap}
          className="flex-col gap-0! py-2!"
        >
          <span className="flex items-center gap-2 font-pixel text-3xl leading-8 font-normal">
            <Play className="size-5" aria-hidden />
            {t.continue}
          </span>
          <span className="text-xs font-normal">
            {t.modeNames[controlMode]} · {progressOf(save)}
          </span>
        </Button>
        <Button
          variant={hasSave ? "secondary" : "primary"}
          onClick={() => (hasSave ? setConfirming(true) : newGame())}
          className="py-2! font-pixel text-3xl! leading-8! font-normal!"
        >
          <RotateCcw className="size-5" aria-hidden />
          {t.newGame}
        </Button>
      </nav>

      {confirming && (
        <Modal title={t.confirmTitle} onClose={() => setConfirming(false)}>
          <p className="mt-3 text-sm leading-6 text-slate-300">
            {t.confirmBody(t.modeNames[controlMode], save.completed.length, ALL_NODES.length)}
          </p>
          <div className="mt-6 flex justify-end gap-3">
            <Button onClick={() => setConfirming(false)}>{t.cancel}</Button>
            <Button variant="primary" onClick={newGame}>
              {t.confirm}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}

interface ModeOptionProps {
  mode: ControlMode;
  progress: string;
  selected: boolean;
  onSelect: () => void;
}

function ModeOption({ mode, progress, selected, onSelect }: ModeOptionProps) {
  const Icon = MODE_ICONS[mode];
  return (
    <label
      className={`flex cursor-pointer items-center gap-4 border-2 p-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-amber-400 ${
        selected ? "border-sky-400 bg-slate-800" : "border-slate-700 bg-slate-900 hover:border-slate-500"
      }`}
    >
      <input
        type="radio"
        name="control-mode"
        value={mode}
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      <Icon className="size-7 shrink-0 text-sky-300" aria-hidden />
      <span>
        <span className="block font-pixel text-2xl leading-6 text-slate-100">
          {t.modeNames[mode]}
        </span>
        <span className="mt-1 block text-xs leading-5 text-slate-400">{t.modes[mode]}</span>
        <span className="mt-1.5 block text-xs text-amber-300">{progress}</span>
      </span>
    </label>
  );
}
