import { useState } from "react";
import { PIXEL_ART } from "./pixelArt";

/** Sprites known to be absent, so we only ask the server once per session. */
const missing = new Set<string>();
const url = (name: string) => `/sprites/${name}.png`;

export function preloadSprites(names: string[]) {
  for (const name of names) {
    if (missing.has(name)) continue;
    const img = new Image();
    img.onerror = () => missing.add(name);
    img.src = url(name);
  }
}

interface SpriteProps {
  /** File name in public/sprites, without extension. */
  name: string;
  label: string;
  /** Tried when `name` is missing, e.g. the idle pose for an attack pose. */
  base?: string;
  /** Hide the placeholder frame and label where there is no room for them. */
  compact?: boolean;
  className?: string;
}

export function Sprite({ name, label, base, compact, className = "" }: SpriteProps) {
  const [, rerender] = useState(0);
  const markMissing = (sprite: string) => {
    missing.add(sprite);
    rerender((n) => n + 1);
  };
  const source = [name, base].find((n) => n && !missing.has(n));

  if (source) {
    return (
      <img
        key={source}
        src={url(source)}
        alt={label}
        draggable={false}
        // The error can fire before React hydrates, so also check on mount.
        ref={(img) => {
          if (img?.complete && img.naturalWidth === 0) markMissing(source);
        }}
        onError={() => markMissing(source)}
        className={`object-contain text-transparent [image-rendering:pixelated] ${className}`}
      />
    );
  }

  const art = PIXEL_ART[name] ?? (base ? PIXEL_ART[base] : undefined);
  return (
    <div
      role="img"
      aria-label={label}
      className={`relative flex items-center justify-center ${
        compact ? "" : "rounded-sm border border-dashed border-slate-500/40 bg-slate-900/30"
      } ${className}`}
    >
      {art && (
        <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className="h-full w-full">
          {art.rows.flatMap((row, y) =>
            [...row].map((ch, x) =>
              art.palette[ch] ? (
                <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={art.palette[ch]} />
              ) : null,
            ),
          )}
        </svg>
      )}
      {!compact && (
        <span className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-slate-950/80 px-1 text-[10px] leading-4 text-slate-400">
          {label}
        </span>
      )}
    </div>
  );
}
