import { CopyButton } from "./copy-button";
import { Section } from "./section";

export function QuickStart({ config }: { config: string }) {
  return (
    <Section id="quick-start" title="Quick start">
      <div className="overflow-hidden rounded-2xl bg-zinc-950">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
          <span className="font-mono text-xs text-zinc-400">.env</span>
          <CopyButton text={config} label="Copy" description="Quick start configuration" compact />
        </div>
        <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-zinc-100">
          <code>{config}</code>
        </pre>
      </div>
    </Section>
  );
}
