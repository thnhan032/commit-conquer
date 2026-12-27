import { Fragment, useId } from "react";
import { splitTerms } from "@/i18n/glossary";

/** A sentence whose unfamiliar words are underlined and explained on hover or focus. */
export function Glossed({ text }: { text: string }) {
  const id = useId();
  return splitTerms(text).map((segment, i) =>
    segment.term ? (
      <span
        key={i}
        tabIndex={0}
        aria-describedby={`${id}-${i}`}
        className="group relative cursor-help underline decoration-sky-400 decoration-dotted underline-offset-4"
      >
        {segment.text}
        <span
          id={`${id}-${i}`}
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 hidden w-64 -translate-x-1/2 whitespace-normal border border-slate-600 bg-slate-900 px-3 py-2 text-left font-sans text-xs leading-5 group-hover:block group-focus:block"
        >
          <span className="block font-bold text-amber-300">{segment.term.name}</span>
          <span className="block text-slate-300">{segment.term.meaning}</span>
        </span>
      </span>
    ) : (
      <Fragment key={i}>{segment.text}</Fragment>
    ),
  );
}
