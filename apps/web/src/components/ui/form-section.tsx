import type { KeyboardEventHandler, ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Settings block: title and a short explanation on the left, the controls on the right. */
export function FormSection({
  id,
  title,
  description,
  note,
  footer,
  onKeyDown,
  children,
  className,
}: {
  /** For a link straight to this block (/profile#api-keys). */
  id?: string;
  title: ReactNode;
  description?: ReactNode;
  /** A quiet side note under the explanation, for example how something works. */
  note?: ReactNode;
  /** Under the controls, such as the line that saves this block (BlockSave). */
  footer?: ReactNode;
  onKeyDown?: KeyboardEventHandler<HTMLElement>;
  children: ReactNode;
  className?: string;
}) {
  const controls = <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-[18px]">{children}</div>;

  return (
    <section
      id={id}
      onKeyDown={onKeyDown}
      className={cn(
        "grid scroll-mt-8 gap-4 border-t border-line py-7 first:border-t-0 first:pt-0 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10 md:py-8",
        className
      )}
    >
      <header>
        <h2 className="font-sans text-[14.5px] font-semibold tracking-normal">{title}</h2>
        {description && <p className="mt-1 max-w-[30ch] text-[13px] text-ink-3 max-md:max-w-none">{description}</p>}
        {note}
      </header>
      {footer ? (
        <div className="min-w-0">
          {controls}
          {footer}
        </div>
      ) : (
        controls
      )}
    </section>
  );
}

/** The small dot after the label of a field that differs from what is stored. */
export function ChangedDot({ on }: { on: boolean }) {
  return (
    <i
      aria-hidden="true"
      className={cn(
        "ml-1.5 inline-block size-1.5 shrink-0 rounded-full bg-primary align-[2px] transition-[opacity,scale] duration-300 ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none",
        on ? "scale-100 opacity-100" : "scale-30 opacity-0"
      )}
    />
  );
}

/** Label, optional hint and one control stacked. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  changed,
  flash,
  children,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  /** Set in a form that saves per block: a dot after the label while the value is not saved. */
  changed?: boolean;
  /** A short sign on the control: just saved, or just put back. */
  flash?: "ok" | "back";
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5" data-flash={flash}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-2">
        {label}
        {changed !== undefined && <ChangedDot on={changed} />}
      </label>
      {children}
      {error ? (
        // The control can point at this with aria-describedby: `${htmlFor}-error`.
        <p id={htmlFor && `${htmlFor}-error`} className="text-[12.5px] text-bad">
          {error}
        </p>
      ) : (
        hint && <p className="text-[12.5px] text-ink-3">{hint}</p>
      )}
    </div>
  );
}
