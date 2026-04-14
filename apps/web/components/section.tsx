import { ReactNode } from 'react';

export function Section({
  eyebrow,
  title,
  description,
  children,
  className,
  contentClassName,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <section className={`app-section ${className ?? ''}`}>
      <div className={`mb-8 flex flex-col gap-3 ${contentClassName ?? ''}`}>
        {eyebrow ? <p className="text-[11px] font-medium uppercase tracking-[0.32em] text-sky-500">{eyebrow}</p> : null}
        <h2 className="font-display text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{title}</h2>
        {description ? <p className="max-w-3xl text-sm leading-7 text-slate-600 sm:text-[15px]">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
