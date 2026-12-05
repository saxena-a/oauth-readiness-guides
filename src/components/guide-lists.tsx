import type { Claim, Gotcha, Requirement } from "@/lib/schema";
import { Checklist } from "./checklist";
import { ClaimRefs } from "./claim-refs";
import { Collapsible } from "./collapsible";
import { EmptyNote, Section } from "./section";

type Claims = ReadonlyMap<string, Claim>;

export function Requirements({
  slug,
  requirements,
  claims,
}: {
  slug: string;
  requirements: readonly Requirement[];
  claims: Claims;
}) {
  const groups = [
    { key: "dev", title: "For dev" },
    { key: "production", title: "For production" },
  ] as const;
  return (
    <Section id="requirements" title="Requirements">
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((group) => {
          const items = requirements.filter((requirement) => requirement.requiredFor === group.key);
          return (
            <div key={group.key} className="rounded-2xl border border-zinc-200 bg-white p-5">
              <h3 className="mb-1 text-sm font-semibold text-zinc-900">{group.title}</h3>
              {items.length === 0 ? (
                <EmptyNote>None listed.</EmptyNote>
              ) : (
                <Checklist
                  slug={slug}
                  items={items.map((requirement) => ({
                    id: requirement.id,
                    content: (
                      <>
                        {requirement.item}
                        <ClaimRefs ids={requirement.claimIds} claims={claims} />
                      </>
                    ),
                  }))}
                />
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

export function Gotchas({ gotchas, claims }: { gotchas: readonly Gotcha[]; claims: Claims }) {
  return (
    <Section id="gotchas" title="Gotchas">
      {gotchas.length === 0 ? (
        <EmptyNote>None found in the sources.</EmptyNote>
      ) : (
        <ul className="space-y-3">
          {gotchas.map((gotcha) => (
            <li key={gotcha.id} className="rounded-xl border border-zinc-200 bg-white p-4 text-sm">
              <h3 className="font-medium text-zinc-900">{gotcha.title}</h3>
              <p className="text-zinc-700">
                {gotcha.detail}
                <ClaimRefs ids={gotcha.claimIds} claims={claims} />
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function Uncertainties({ items }: { items: readonly string[] }) {
  return (
    <Collapsible id="uncertainties" title="Open questions" meta={`${items.length}`}>
      {items.length === 0 ? (
        <div className="px-5 py-4">
          <EmptyNote>None recorded.</EmptyNote>
        </div>
      ) : (
        <ul className="list-disc space-y-1.5 py-4 pr-5 pl-10 text-sm text-zinc-700">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </Collapsible>
  );
}
