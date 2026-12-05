import type { ReactNode } from "react";

export function Section({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20 space-y-3">
      <div className="space-y-1">
        <h2 id={`${id}-heading`} className="text-base font-semibold tracking-tight text-zinc-950">
          <a
            href={`#${id}`}
            className="group focus-visible:outline-2 focus-visible:outline-zinc-900"
          >
            {title}
            <span
              aria-hidden="true"
              className="ml-2 text-zinc-400 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
              #
            </span>
          </a>
        </h2>
        {description === undefined ? null : <p className="text-sm text-zinc-600">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="text-sm text-zinc-600">{children}</p>;
}
