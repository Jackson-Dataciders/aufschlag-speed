import type { ReactNode } from "react";

interface Props {
  number: number;
  title: string;
  /** One sentence telling the user what to do in this step. */
  instruction: string;
  done: boolean;
  /** Shown instead of the content hint while the step is locked. */
  lockedReason?: string;
  children: ReactNode;
}

export function StepCard({ number, title, instruction, done, lockedReason, children }: Props) {
  const locked = Boolean(lockedReason);
  return (
    <section
      className={`rounded-2xl border bg-white p-4 shadow-sm transition sm:p-5 ${
        done ? "border-emerald-300" : "border-slate-200"
      }`}
      aria-labelledby={`step-${number}-title`}
    >
      <header className="mb-3 flex items-start gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            done ? "bg-emerald-500 text-white" : locked ? "bg-slate-200 text-slate-500" : "bg-blue-600 text-white"
          }`}
          aria-hidden
        >
          {done ? "✓" : number}
        </span>
        <div>
          <h2 id={`step-${number}-title`} className="text-lg font-semibold leading-8 text-slate-900">
            Schritt {number}: {title}
            <span className="sr-only">{done ? " (erledigt)" : locked ? " (gesperrt)" : " (offen)"}</span>
          </h2>
          <p className="text-sm text-slate-600">{locked ? lockedReason : instruction}</p>
        </div>
      </header>
      <div className={locked ? "pointer-events-none opacity-40" : ""} aria-disabled={locked} inert={locked}>
        {children}
      </div>
    </section>
  );
}
