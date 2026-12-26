import {
  AnimatePresence,
  type AnimationOptions,
  type DOMKeyframesDefinition,
  motion,
  useAnimate,
} from "framer-motion";
import { type ReactNode, useEffect, useState } from "react";
import { BlockImpact, BarrierRaise, Burst, PoisonBubbles, SlashArc } from "@/components/combat/Vfx";
import type { Aura, FloatTone, Fx, Pose } from "@/store/gameStore";

const FLOAT_COLOR: Record<FloatTone, string> = {
  damage: "text-red-400",
  poison: "text-fuchsia-400",
  muted: "text-slate-300",
  file: "text-amber-300",
  block: "text-sky-300",
  heal: "text-emerald-300",
};

/** How long each sprite pose is held before falling back to idle. */
const POSE_MS: Record<Pose, number> = { idle: 0, attack: 350, hit: 400 };

export function useTimedPose(key: number, pose: Pose): Pose {
  const [expired, setExpired] = useState<number>();
  useEffect(() => {
    const timer = setTimeout(() => setExpired(key), POSE_MS[pose]);
    return () => clearTimeout(timer);
  }, [key, pose]);
  return expired === key ? "idle" : pose;
}

/** `direction` points toward the opponent: 1 = up-right (hero), -1 = down-left (enemy). */
function poseMotion(pose: Pose, direction: 1 | -1): [DOMKeyframesDefinition, AnimationOptions] {
  if (pose === "attack") {
    return [
      { x: [0, -10 * direction, 90 * direction, 0], y: [0, 4 * direction, -24 * direction, 0] },
      { duration: 0.35, times: [0, 0.2, 0.65, 1] },
    ];
  }
  if (pose === "hit") return [{ x: [-6, 6, -4, 4, 0], y: 0 }, { duration: 0.35 }];
  return [{ x: 0, y: 0 }, { duration: 0.15 }];
}

// Every keyframe lists the same filter functions, so they can be interpolated.
const flashFrame = (brightness: number, sepia: number, saturate: number, hue: number) =>
  `brightness(${brightness}) sepia(${sepia}) saturate(${saturate}) hue-rotate(${hue}deg)`;
const glow = (px: number, color: string) => `drop-shadow(0 0 ${px}px ${color})`;
const venom = (sepia: number, saturate: number, hue: number, px: number) =>
  `sepia(${sepia}) saturate(${saturate}) hue-rotate(${hue}deg) ${glow(px, "#a855f7")}`;

/** White, red, white: the enemy took a hit. */
const HIT_FLASH = [
  flashFrame(1, 0, 1, 0),
  flashFrame(2.2, 0, 1, 0),
  flashFrame(1.2, 1, 6, -50),
  flashFrame(2, 0, 1, 0),
  flashFrame(1, 0, 1, 0),
];

const AURA: Record<Aura, { frames: string[]; duration: number }> = {
  power: {
    frames: [glow(0, "#f59e0b"), glow(12, "#f59e0b"), glow(12, "#f59e0b"), glow(0, "#f59e0b")],
    duration: 0.5,
  },
  poison: {
    frames: [venom(0, 1, 0, 0), venom(1, 3, 220, 10), venom(1, 3, 220, 10), venom(0, 1, 0, 0)],
    duration: 0.4,
  },
  relief: { frames: [glow(0, "#34d399"), glow(14, "#34d399"), glow(0, "#34d399")], duration: 0.5 },
};

interface FighterProps {
  fx: Fx;
  side: "hero" | "enemy";
  /** Keeps the barrier ring up while there is block. */
  shielded?: boolean;
  children: ReactNode;
}

export function Fighter({ fx, side, shielded = false, children }: FighterProps) {
  const float = fx.floats?.find((f) => f.target === side);
  const [body, animateBody] = useAnimate<HTMLDivElement>();
  const [tint, animateTint] = useAnimate<HTMLDivElement>();
  const pose = fx[side];
  const hero = side === "hero";
  const aura = hero ? fx.aura : undefined;
  const flashed = !hero && pose === "hit";
  const beat = (on: boolean) => (on ? fx.key : undefined);

  useEffect(() => {
    const [keyframes, options] = poseMotion(pose, hero ? 1 : -1);
    animateBody(body.current, keyframes, options);
  }, [fx.key, pose, hero, body, animateBody]);

  // Separate from the movement, so a tint outlives the beat that started it.
  useEffect(() => {
    const effect = aura ? AURA[aura] : flashed ? { frames: HIT_FLASH, duration: 0.4 } : undefined;
    const el = tint.current;
    if (!effect || !el) return;
    void animateTint(el, { filter: effect.frames }, { duration: effect.duration }).then(() => {
      el.style.filter = "";
    });
  }, [fx.key, aura, flashed, tint, animateTint]);

  return (
    <div className="relative z-10 aspect-square h-full max-w-[44%] shrink-0">
      <div
        aria-hidden
        className="absolute -inset-x-5 -bottom-[10%] -z-10 h-[34%] rounded-[50%] border-2 border-slate-600/50 bg-slate-700/50"
      />
      <AnimatePresence>
        {shielded && (
          <motion.div
            aria-hidden
            className="pointer-events-none absolute inset-[3%] rounded-full border-2 border-cyan-300/50 shadow-[0_0_14px_rgb(34_211_238/0.45),inset_0_0_18px_rgb(34_211_238/0.3)]"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.15 }}
            transition={{ duration: 0.25 }}
          />
        )}
      </AnimatePresence>
      <div ref={body} className="relative h-full w-full">
        <div ref={tint} className="h-full w-full">
          {children}
        </div>
      </div>
      {hero ? (
        <>
          {/* In front of the hero, on the side facing the enemy. */}
          <Burst id={beat(fx.barrier === "raise")} ms={500} className="-right-[22%] inset-y-[4%] w-[70%]">
            <BarrierRaise />
          </Burst>
          <Burst id={beat(fx.barrier === "block")} ms={500} className="-right-[22%] inset-y-[4%] w-[70%]">
            <BlockImpact />
          </Burst>
          <Burst id={beat(aura === "poison")} ms={500}>
            <PoisonBubbles />
          </Burst>
        </>
      ) : (
        <Burst id={beat(!!fx.slash)} ms={400} className="-inset-[10%]">
          <SlashArc />
        </Burst>
      )}
      <AnimatePresence>
        {float && (
          <motion.div
            key={fx.key}
            className={`pointer-events-none absolute left-1/2 top-1/4 z-20 flex flex-col items-center whitespace-nowrap font-pixel [text-shadow:2px_2px_0_#020617] ${FLOAT_COLOR[float.tone]}`}
            initial={{ opacity: 0, y: 16, x: "-50%", scale: float.badge ? 1.8 : 0.7 }}
            animate={{ opacity: 1, y: -14, x: "-50%", scale: 1 }}
            exit={{ opacity: 0, y: -34, x: "-50%" }}
            transition={{ duration: 0.25 }}
          >
            {float.badge && (
              <span className="border-2 border-slate-950 bg-amber-400 px-2 text-2xl leading-6 text-slate-950 [text-shadow:none]">
                {float.badge}
              </span>
            )}
            <span className={float.badge ? "text-6xl" : float.tone === "poison" ? "text-3xl" : "text-4xl"}>
              {float.text}
            </span>
            {float.note && <span className="text-2xl leading-6 text-sky-300">{float.note}</span>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
