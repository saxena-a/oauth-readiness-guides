import { CopyButton } from "./copy-button";

export function CodeBlock({ label, code }: { label: string; code: string }) {
  return (
    <figure className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-950">
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-2">
        <span className="label-mono text-zinc-400">{label}</span>
        <CopyButton text={code} label="Copy" description={label} compact tone="dark" />
      </figcaption>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-zinc-100">
        <code>{code}</code>
      </pre>
    </figure>
  );
}
