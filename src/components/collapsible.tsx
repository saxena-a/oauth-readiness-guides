import type { ReactNode } from "react";

// Native <details>: works without JavaScript and keeps long lists out of the way.
export function Collapsible({
  id,
  title,
  meta,
  children,
}: {
  id: string;
  title: string;
  meta: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20">
      <details id={`${id}-details`} className="group rounded-2xl border border-zinc-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 focus-visible:outline-2 focus-visible:outline-zinc-900">
          <h2 id={`${id}-heading`} className="font-semibold tracking-tight text-zinc-950">
            {title} <span className="font-normal text-zinc-500">{meta}</span>
          </h2>
          <span aria-hidden="true" className="text-zinc-400 transition group-open:rotate-180">
            ⌄
          </span>
        </summary>
        <div className="border-t border-zinc-100">{children}</div>
      </details>
    </section>
  );
}
